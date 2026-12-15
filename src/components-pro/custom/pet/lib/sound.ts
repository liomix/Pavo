/**
 * 奶蛙原版笑声：Web Audio 播放器。
 *
 * 不用 <audio>/Audio() 是为了绕开两件麻烦事：
 *  1. 自动播放策略：AudioContext 在首次用户手势里 resume 后一直可用；
 *  2. 播放 / 暂停 / 重新开始的时序竞态：一次笑声就是一个 BufferSource，停声直接 stop()，
 *     不会出现 play() Promise 晚到把第二次大笑的音频暂停掉。
 * 素材只有几百 KB，进页面就开始拉取并 decode，真正双击时直接 start()。
 */
export class LaughSound {
  private context: AudioContext | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private loading: Promise<void> | null = null;
  /** 每次 play/stop 递增；解码晚到的 start 发现 token 过期就直接作废 */
  private playToken = 0;

  constructor(private readonly url: string) {}

  /** 建上下文并预加载、解码；拿不到就静默降级（不影响画面） */
  prepare(): void {
    if (!this.url || this.loading) return;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    try {
      this.context = new Ctor();
    } catch {
      return;
    }

    this.loading = fetch(this.url)
      .then((response) => {
        if (!response.ok) throw new Error(`奶蛙笑声加载失败：${response.status}`);
        return response.arrayBuffer();
      })
      .then((data) => this.context!.decodeAudioData(data))
      .then((buffer) => {
        this.buffer = buffer;
      })
      .catch(() => undefined);
  }

  /** 在任意用户手势里调用：把被挂起的 AudioContext 唤醒 */
  unlock(): void {
    if (!this.context) this.prepare();
    if (this.context?.state === 'suspended') {
      void this.context.resume().catch(() => undefined);
    }
  }

  /** 从头播放；素材还在解码时等它落地再播（上下文已在手势里解锁） */
  play(): void {
    if (!this.url) return;
    if (!this.loading) this.prepare();
    this.unlock();

    const token = ++this.playToken;
    const start = () => {
      /* 解码期间被 stop() / 新的 play() 取代：这次启动作废，避免动画停了还在响 */
      if (token !== this.playToken) return;
      if (!this.context || !this.buffer) return;
      this.stopSource();
      const source = this.context.createBufferSource();
      source.buffer = this.buffer;
      source.connect(this.context.destination);
      source.start();
      this.source = source;
    };

    if (this.buffer) start();
    else if (this.loading) void this.loading.then(start);
  }

  stop(): void {
    this.playToken += 1;
    this.stopSource();
  }

  private stopSource(): void {
    if (!this.source) return;
    try {
      this.source.stop();
    } catch {
      /* 已经播完再 stop 会抛，忽略 */
    }
    this.source.disconnect();
    this.source = null;
  }
}
