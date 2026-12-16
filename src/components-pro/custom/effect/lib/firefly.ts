import { isEffectActive, watchEffectActivation } from '@/lib/effects';

/**
 * 萤火虫微光：夜晚专属、底部 44vh 的低密度 CSS 动画光点，无 canvas / rAF / 定时器循环。
 * 光点由脚本按开启条件动态建：桌面 14 只、≤600px 8 只；位置 / 漂移 / 呼吸全走 CSS 变量。
 * 只有「开启 + 夜晚 + 页面可见 + 未要求减少动态」时显示；关闭或切白天清空调度节点，
 * 后台 / 减少动态只是隐藏暂停，回来继续。
 */

const MAX_MOBILE_WIDTH = 600;
const DESKTOP_MOTES = 14;
const MOBILE_MOTES = 8;
const GREEN = '178, 241, 158';
const GOLD = '255, 214, 117';

export function initFireflyEffect(): void {
  const stage = document.querySelector<HTMLElement>('[data-firefly-effect]');
  if (!stage) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let count = 0;
  let scheduled = false;

  const clearMotes = () => {
    stage.replaceChildren();
    count = 0;
  };

  const buildMotes = (total: number) => {
    clearMotes();
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < total; index++) {
      const mote = document.createElement('span');
      mote.className = 'ff-mote';
      mote.style.left = `${(3 + (index * 90) / total + Math.random() * 4).toFixed(2)}%`;
      mote.style.top = `${(12 + Math.random() * 70).toFixed(2)}%`;
      mote.style.setProperty('--ff-drift-time', `${(20 + Math.random() * 14).toFixed(2)}s`);
      mote.style.setProperty('--ff-delay', `${(-Math.random() * 30).toFixed(2)}s`);
      mote.style.setProperty('--ff-breathe-time', `${(4 + Math.random() * 4).toFixed(2)}s`);
      mote.style.setProperty('--ff-size', `${(2.2 + Math.random() * 1.4).toFixed(2)}px`);
      mote.style.setProperty('--ff-color', index % 3 === 0 ? GREEN : GOLD);

      const glow = document.createElement('i');
      glow.className = 'ff-glow';
      mote.appendChild(glow);
      fragment.appendChild(mote);
    }
    stage.appendChild(fragment);
    count = total;
  };

  const paint = () => {
    if (!isEffectActive('firefly')) {
      stage.hidden = true;
      stage.dataset.paused = 'true';
      clearMotes();
      return;
    }

    if (document.hidden || reducedMotion.matches) {
      stage.hidden = true;
      stage.dataset.paused = 'true';
      return;
    }

    const total = window.innerWidth <= MAX_MOBILE_WIDTH ? MOBILE_MOTES : DESKTOP_MOTES;
    if (count !== total) buildMotes(total);
    stage.hidden = false;
    stage.dataset.paused = 'false';
  };

  /* 所有触发都合并到下一帧：明暗切换的 View Transition 回调里不建 DOM */
  const schedulePaint = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      paint();
    });
  };

  watchEffectActivation(schedulePaint);
  reducedMotion.addEventListener('change', schedulePaint);
  document.addEventListener('visibilitychange', schedulePaint);
  window.addEventListener('resize', schedulePaint);

  schedulePaint();
}
