/**
 * 奶蛙的纯运动状态机 —— 从参考项目 Naiwa.cs 的 Motion 一比一搬到浏览器，
 * 不碰 DOM、不碰图片：时间单位是秒，坐标单位是素材逻辑空间（288 × 368）。
 *
 * 状态很多但关系简单：
 *   待机  ⇄ 转眼（look 向 0/1 缓动）· 眨眼（4–8s 随机）· 戳肚子（0.95s 弹性回弹）
 *   待机  → 捧腹大笑（14.07s）→ 笑倒（resting，停在最后一帧）
 *   任意  → 拖动（holding，水平位移换成倾角）→ 落地回弹（0.9s）
 *   笑倒  → 单击站起（0.24s 交叉淡入待机）
 */

export const POKE_DURATION = 0.95;
export const WAKE_DURATION = 0.24;
export const LANDING_DURATION = 0.9;
export const BLINK_MIN = 4;
export const BLINK_RANGE = 4;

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
  nextBlink = BLINK_MIN;
  wakeStart = -1;
  pokeStart = -1;
  pokeX: number = BELLY.x;
  pokeY: number = BELLY.y;
  landingStart = -1;
  dragAngle = 0;
  resting = false;
  holding = false;

  private previous = -1;
  private dragTarget = 0;
  private dragVelocity = 0;
  private lastDragTime = 0;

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
    return this.holding || this.landing || Math.abs(this.dragAngle) > 0.02;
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
        this.start = -1;
        this.elapsed = duration;
        this.resting = true;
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
      !this.resting &&
      !this.holding &&
      !this.landing &&
      !this.poking &&
      !this.waking &&
      !this.blinking &&
      now >= this.nextBlink
    ) {
      this.blinkStart = now;
    }

    if (!this.holding || now - this.lastDragTime > 0.1) this.dragTarget = 0;

    /* 临界阻尼弹簧：拖歪后松手能稳稳回正；分子步保证长间隔也稳定 */
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const stepTime = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      this.dragVelocity += (160 * (this.dragTarget - this.dragAngle) - 25 * this.dragVelocity) * stepTime;
      this.dragAngle += this.dragVelocity * stepTime;
    }
    this.dragAngle = clamp(this.dragAngle, -7, 7);

    if (!this.holding && Math.abs(this.dragAngle) < 0.02 && Math.abs(this.dragVelocity) < 0.05) {
      this.dragAngle = 0;
      this.dragVelocity = 0;
    }
  }

  private scheduleBlink(now: number): void {
    this.nextBlink = now + BLINK_MIN + Math.random() * BLINK_RANGE;
  }

  private clearEffects(now: number): void {
    this.clock = now;
    this.blinkStart = -1;
    this.pokeStart = -1;
    this.wakeStart = -1;
    this.landingStart = -1;
    this.holding = false;
    this.dragAngle = 0;
    this.dragTarget = 0;
    this.dragVelocity = 0;
    this.scheduleBlink(now);
  }

  laugh(now: number): boolean {
    if (this.playing) return false;
    this.clearEffects(now);
    this.resting = false;
    this.start = now;
    this.elapsed = 0;
    return true;
  }

  stop(): void {
    this.start = -1;
    this.elapsed = 0;
    this.resting = false;
    this.clearEffects(this.clock);
  }

  stand(now: number): void {
    if (!this.resting) return;
    this.resting = false;
    this.clearEffects(now);
    this.wakeStart = now;
  }

  static inBelly(x: number, y: number): boolean {
    const dx = (x - BELLY.x) / BELLY.rx;
    const dy = (y - BELLY.y) / BELLY.ry;
    return dx * dx + dy * dy <= 1;
  }

  poke(now: number, x: number, y: number): boolean {
    if (this.playing || this.resting || this.holding || !NaiwaMotion.inBelly(x, y)) return false;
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
    this.lastDragTime = now;
  }

  drag(now: number, dx: number): void {
    if (!this.holding) this.beginDrag(now);
    const dt = Math.max(1 / 120, now - this.lastDragTime);
    this.lastDragTime = now;
    /* px/s → 角度：横向滑动越快，倾向越大，最多 7° */
    this.dragTarget = clamp((dx / dt) * 0.013, -7, 7);
    this.clock = now;
  }

  endDrag(now: number): void {
    if (!this.holding) return;
    this.holding = false;
    this.dragTarget = 0;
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
