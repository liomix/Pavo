/**
 * 面板壁纸：把一段 Lottie 当整块区域的画布背景。
 *
 * 走 canvas 而不是 svg：壁纸是铺满整块区域的画面，几百个图层做成 SVG 节点
 * 会拖慢滚动；canvas 只画一张位图。
 * 素材是「一次性生长」的动画，所以播一遍就停（loop=false），循环会回绕成闪白。
 */
export async function mountCanvasWallpaper(layer: HTMLElement): Promise<void> {
  const path = layer.dataset.wallpaperSrc;
  if (!path) return;

  /* 面板可能还关着（dialog 是 display:none），这时容器是 0×0，画布会跟着建成 0×0。
     等它真正有尺寸再挂载 —— 打开抽屉的那一下才开始下载与播放 */
  if (layer.clientWidth === 0 || layer.clientHeight === 0) {
    await new Promise<void>((resolve) => {
      const observer = new ResizeObserver(() => {
        if (layer.clientWidth === 0 || layer.clientHeight === 0) return;
        observer.disconnect();
        resolve();
      });
      observer.observe(layer);
    });
  }

  const { default: lottie } = await import('lottie-web');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const animation = lottie.loadAnimation({
    container: layer,
    renderer: 'canvas',
    loop: false,
    autoplay: !reduced,
    path,
    rendererSettings: {
      /* 铺满整块区域（裁切而不是留黑边）；没有它画布会按原比例缩在中间 */
      preserveAspectRatio: 'xMidYMid slice',
      clearCanvas: true,
    },
  });

  /* 播完停在末帧，再交给 CSS 的缓慢漂移 —— 静止的画布读起来像张图 */
  const settle = () => {
    layer.dataset.bloom = 'done';
  };

  if (reduced) {
    animation.addEventListener('DOMLoaded', () => {
      animation.goToAndStop(Math.max(animation.totalFrames - 1, 0), true);
      settle();
    });
  } else {
    animation.addEventListener('complete', settle);
  }

  /* 抽屉宽度会随窗口变：画布不跟着重算就只剩左上角一块。
     要等 DOM 加载完再挂 —— 渲染器还没建好的时候调 resize 会直接抛错 */
  animation.addEventListener('DOMLoaded', () => {
    const resizeObserver = new ResizeObserver(() => {
      try {
        animation.resize();
      } catch {
        /* 渲染器已经销毁（抽屉重建）时忽略这一次 */
      }
    });
    resizeObserver.observe(layer);
  });
}
