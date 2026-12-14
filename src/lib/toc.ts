import type { MarkdownHeading } from 'astro';

/**
 * 目录项：层级已经归一化成 1/2/3，模板不必再碰标题的绝对级别。
 * 正文可能从 h3 起（h1 是文章标题、h2 才可能是小节），所以层级一律相对「最浅的那一级」算。
 */
export interface TocItem {
  /** 标题渲染后的锚点 id，也是滚动高亮回正文认领标题的钥匙 */
  id: string;
  /** 去掉尾随 # 的纯文本 */
  label: string;
  href: string;
  /** 1 = 最浅那级（带编号），2 / 3 = 往里缩一层（圆点） */
  level: 1 | 2 | 3;
  /** 只有 level 1 有编号 */
  ordinal?: number;
}

/**
 * 标题树：从最浅级别起取 maxLevel 层，浅的编号、深的走圆点。
 * 入参就是 render() 给的那份 headings，SSR 与客户端共用同一份数据，结构不会漂。
 */
export function buildToc(headings: MarkdownHeading[], maxLevel = 3): TocItem[] {
  const anchored = headings.filter((heading) => heading.slug);
  if (anchored.length === 0) return [];

  const minDepth = Math.min(...anchored.map((heading) => heading.depth));

  const items: TocItem[] = [];
  let ordinal = 0;

  for (const heading of anchored) {
    const step = heading.depth - minDepth;
    if (step >= maxLevel) continue;

    const level = (step + 1) as TocItem['level'];
    const label = heading.text.replace(/#+\s*$/, '').trim() || heading.slug;

    items.push({
      id: heading.slug,
      label,
      href: `#${heading.slug}`,
      level,
      ...(level === 1 ? { ordinal: ++ordinal } : {}),
    });
  }

  return items;
}

/**
 * 滚动高亮：正文读到哪一节，目录就把哪一行点亮，滑动色块跟着挪过去。
 *
 * 用「最后一个已经越过判定线的标题」判断当前小节 —— 比 IntersectionObserver 稳：
 * 长小节里标题早就划出视口，IO 会说「没有活跃项」，滚动位置不会。
 */
export function watchToc(nav: HTMLElement): () => void {
  const links = [...nav.querySelectorAll<HTMLElement>('[data-toc-link]')];
  const indicator = nav.querySelector<HTMLElement>('[data-toc-indicator]');
  if (links.length === 0) return () => {};

  const headings = links.map((link) => document.getElementById(link.dataset.tocLink ?? ''));

  /* 判定线：导航栏下沿再往下一点。标题碰到它就算「读到了」 */
  const threshold = () => {
    const offset = getComputedStyle(document.documentElement).getPropertyValue('--navbar-offset');
    return (Number.parseFloat(offset) || 0) + 96;
  };

  let frame = 0;
  let active = -1;

  const paint = () => {
    frame = 0;

    const line = threshold();
    let next = -1;

    headings.forEach((heading, index) => {
      if (heading && heading.getBoundingClientRect().top <= line) next = index;
    });

    /* 最后一节往往太短、永远碰不到判定线；到底了就认它 */
    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    if (atBottom) next = headings.length - 1;

    if (next === active) return;
    active = next;

    links.forEach((link, index) => link.toggleAttribute('data-active', index === active));

    if (!indicator) return;

    const current = links[active];
    if (!current) {
      indicator.style.opacity = '0';
      return;
    }

    indicator.style.top = `${current.offsetTop}px`;
    indicator.style.height = `${current.offsetHeight}px`;
    indicator.style.opacity = '1';
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(paint);
  };

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  paint();

  return () => {
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    if (frame) cancelAnimationFrame(frame);
  };
}
