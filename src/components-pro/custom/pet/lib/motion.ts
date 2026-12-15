/**
 * 奶蛙的纯运动状态机 —— 从参考项目 Naiwa.cs 的 Motion 一比一搬到浏览器，
 * 不碰 DOM、不碰图片：时间单位是秒，坐标单位是素材逻辑空间（288 × 368）。
 *
 * 状态很多但关系简单：
 *   待机  ⇄ 转眼（look 向 0/1 缓动）· 眨眼（≈17 次/分，平均 3.5s 自然抖动）· 戳肚子（0.95s 弹性回弹）
 *   待机  → 捧腹大笑 → 自动站起（0.24s 从末尾帧交叉淡回待机）→ 待机
 *   任意  → 拖动（holding，1:1 跟手，不旋转不摇晃）→ 落地轻弹（0.9s）
 */

export const POKE_DURATION = 0.95;
export const WAKE_DURATION = 0.24;
export const LANDING_DURATION = 0.9;
/**
 * 人静息状态的自发眨眼约 15–20 次/分（平均 3–4 秒一次，单次 0.1–0.4 秒）。
 * 取均值 3.5s（≈17 次/分），±1.4s 的三角分布抖动，落在 2.0–5.2s 之间，
 * 避免机械等间隔，又保持和真人的眨眼密度一致。
 */
export const BLINK_MEAN = 3.5;
const BLINK_JITTER = 1.4;
const BLINK_MIN = 2.0;
const BLINK_MAX = 5.2;

/** 肚子判定椭圆（素材逻辑坐标）：只有戳中这里才有凹陷反馈 */
export const BELLY = { x: 144, y: 211, rx: 69, ry: 68 } as const;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export class NaiwaMotion {
  look = 0;
  start = -1;
  elapsed = 0;
  clock = 0;
  blinkStart = -1;
  nextBlink = BLINK_MEAN;
  wakeStart = -1;
  pokeStart = -1;
  pokeX: number = BELLY.x;
  pokeY: number = BELLY.y;
  landingStart = -1;
  holding = false;

  private previous = -1;

  get playing(): boolean {
    return this.start >= 0;
  }

  get blinking(): boolean {
    return this.blinkStart >= 0;
  }

  get poking(): boolean {
    return this.pokeStart >= 0;
  }

  get landing(): boolean {
    return this.landingStart >= 0;
  }

  get waking(): boolean {
    return this.wakeStart >= 0;
  }

  get moving(): boolean {
    return this.holding || this.landing;
  }

  /** 肚子凹陷量：先快速压下去（0.12s），再阻尼振荡回弹 */
  get pokeAmount(): number {
    const t = this.clock - this.pokeStart;
    if (!this.poking || t < 0 || t >= POKE_DURATION) return 0;
    return t < 0.12
      ? 0.6 * Math.sin((t / 0.12) * (Math.PI / 2))
      : 0.6 * Math.exp(-4.8 * (t - 0.12)) * Math.cos(18 * (t - 0.12));
  }

  /** 落地挤压量：0.9s 内衰减正弦 */
  get squash(): number {
    const t = this.clock - this.landingStart;
    return this.landing && t >= 0 ? 0.055 * Math.exp(-6 * t) * Math.sin(19 * t) : 0;
  }

  update(now: number, over: boolean, duration: number, blinkDuration: number): void {
    this.clock = now;
    const dt = this.previous < 0 ? 0 : clamp(now - this.previous, 0, 0.05);
    this.previous = now;

    /* 鼠标移到身上眼睛转过去，移开恢复；0.18s 走完全程 */
    const goal = over ? 1 : 0;
    const step = dt / 0.18;
    this.look += clamp(goal - this.look, -step, step);

    if (this.playing) {
      this.elapsed = Math.max(0, now - this.start);
      if (this.elapsed >= duration) {
        /* 笑完不躺尸：自然接 0.24s 的站起交叉淡出，回到待机 */
        this.start = -1;
        this.elapsed = duration;
        this.wakeStart = now;
        this.scheduleBlink(now);
      }
    }

    if (this.waking && now - this.wakeStart >= WAKE_DURATION) this.wakeStart = -1;
    if (this.poking && now - this.pokeStart >= POKE_DURATION) this.pokeStart = -1;
    if (this.landing && now - this.landingStart >= LANDING_DURATION) this.landingStart = -1;

    if (this.blinking && now - this.blinkStart >= blinkDuration) {
      this.blinkStart = -1;
      this.scheduleBlink(now);
    }

    if (
      !this.playing &&
      !this.holding &&
      !this.landing &&
      !this.poking &&
      !this.waking &&
      !this.blinking &&
      now >= this.nextBlink
    ) {
      this.blinkStart = now;
    }
  }

  private scheduleBlink(now: number): void {
    /* 两次均匀随机相减 → 三角分布，中心多、两头少，比 uniform 更像真人的自然间隔 */
    const jitter = Math.random() + Math.random() - 1;
    this.nextBlink = now + clamp(BLINK_MEAN + jitter * BLINK_JITTER, BLINK_MIN, BLINK_MAX);
  }

  private clearEffects(now: number): void {
    this.clock = now;
    this.blinkStart = -1;
    this.pokeStart = -1;
    this.wakeStart = -1;
    this.landingStart = -1;
    this.holding = false;
    this.scheduleBlink(now);
  }

  laugh(now: number): boolean {
    if (this.playing) return false;
    this.clearEffects(now);
    this.start = now;
    this.elapsed = 0;
    return true;
  }

  stop(): void {
    this.start = -1;
    this.elapsed = 0;
    this.clearEffects(this.clock);
  }

  static inBelly(x: number, y: number): boolean {
    const dx = (x - BELLY.x) / BELLY.rx;
    const dy = (y - BELLY.y) / BELLY.ry;
    return dx * dx + dy * dy <= 1;
  }

  poke(now: number, x: number, y: number): boolean {
    if (this.playing || this.holding || !NaiwaMotion.inBelly(x, y)) return false;
    this.clearEffects(now);
    this.pokeStart = now;
    this.pokeX = x;
    this.pokeY = y;
    return true;
  }

  beginDrag(now: number): void {
    this.start = -1;
    this.elapsed = 0;
    this.clearEffects(now);
    this.holding = true;
  }

  endDrag(now: number): void {
    if (!this.holding) return;
    this.holding = false;
    this.clock = now;
    this.landingStart = now;
    this.scheduleBlink(now);
  }

  suspend(now: number): void {
    this.start = -1;
    this.elapsed = 0;
    this.look = 0;
    this.clearEffects(now);
  }
}
