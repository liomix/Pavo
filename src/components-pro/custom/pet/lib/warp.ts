/**
 * 戳肚子：对当前帧做局部像素变形 —— 脸和脚保持不动，只有肚子那一圈凹下去再弹回来。
 *
 * 对应 Naiwa.cs 的 Renderer.WarpBelly：以 (cx, cy) 为中心的椭圆影响区，
 * 上下用 smoothstep 羽化（避开 y<105 的脸和 y>300 的脚），采样点朝肚脐方向偏移
 * 并做双线性插值。浏览器侧拿 ImageData 直接操作，只在 0.95s 的反馈期逐帧跑。
 */

const RADIUS_X = 96;
const RADIUS_Y = 72;
const FACE_LINE = 105;
const FOOT_LINE = 300;
const NECK_FADE = 30;
const LEG_FADE = 20;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export function warpBelly(source: ImageData, cx: number, cy: number, amount: number): ImageData {
  const { width, height, data: src } = source;
  const result = new ImageData(new Uint8ClampedArray(src), width, height);
  const dst = result.data;

  const left = Math.max(0, Math.floor(cx - RADIUS_X));
  const right = Math.min(width - 2, Math.floor(cx + RADIUS_X));
  const top = Math.max(FACE_LINE, Math.floor(cy - RADIUS_Y));
  const bottom = Math.min(Math.min(FOOT_LINE, height - 2), Math.floor(cy + RADIUS_Y));

  for (let y = top; y <= bottom; y += 1) {
    const neckT = clamp((y - FACE_LINE) / NECK_FADE, 0, 1);
    const legT = clamp((FOOT_LINE - y) / LEG_FADE, 0, 1);
    const neck = neckT * neckT * (3 - 2 * neckT);
    const legs = legT * legT * (3 - 2 * legT);
    const fadeY = neck * legs;

    for (let x = left; x <= right; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const r = (dx * dx) / (RADIUS_X * RADIUS_X) + (dy * dy) / (RADIUS_Y * RADIUS_Y);
      if (r >= 1) continue;

      const fall = (1 - r) * (1 - r) * amount * fadeY;
      const sx = clamp(x + dx * fall, 0, width - 1.001);
      const sy = clamp(y + dy * fall * 0.6, 0, height - 1.001);

      const ix = Math.max(0, Math.min(width - 2, Math.floor(sx)));
      const iy = Math.max(0, Math.min(height - 2, Math.floor(sy)));
      const fx = sx - ix;
      const fy = sy - iy;

      const a = (iy * width + ix) * 4;
      const b = a + 4;
      const c = a + width * 4;
      const d = c + 4;
      const out = (y * width + x) * 4;

      for (let channel = 0; channel < 4; channel += 1) {
        const topMix = src[a + channel]! * (1 - fx) + src[b + channel]! * fx;
        const bottomMix = src[c + channel]! * (1 - fx) + src[d + channel]! * fx;
        dst[out + channel] = Math.max(0, Math.min(255, Math.round(topMix * (1 - fy) + bottomMix * fy)));
      }
    }
  }

  return result;
}
