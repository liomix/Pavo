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
 * 滚动高亮：正文里正在视口里的标题全部点亮，色块从第一条盖到最后一条。
 *
 * 判据跟参考站一致 —— 「在视口内」而不是「越过某条线」：一节很长时，标题早就划出视口，
 * 若只认最后一个越线的标题，目录会在长段落里停住不动；换成视口判据，读到哪段亮哪段。
 * 视口里一个标题都没有（两节之间的大段正文）时，退回离上沿最近的那一节。
 *
 * 另外两件事也照参考站做：色块跨多条（一节夹子标题时是一整段），高亮跑出卡片时目录自己跟着滚。
 */
export function watchToc(nav: HTMLElement): () => void {
  const links = [...nav.querySelectorAll<HTMLElement>('[data-toc-link]')];
  const indicator = nav.querySelector<HTMLElement>('[data-toc-indicator]');
  if (links.length === 0) return () => {};

  const headings = links.map((link) => document.getElementById(link.dataset.tocLink ?? ''));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  /** 当前算「读到」的行号 */
  const visibleIndexes = (): number[] => {
    const visible: number[] = [];

    headings.forEach((heading, index) => {
      if (!heading) return;
      const rect = heading.getBoundingClientRect();
      if (rect.top < window.innerHeight && rect.bottom > 0) visible.push(index);
    });

    if (visible.length > 0) return visible;

    let closest = -1;
    let distance = Number.POSITIVE_INFINITY;
    headings.forEach((heading, index) => {
      if (!heading) return;
      const gap = Math.abs(heading.getBoundingClientRect().top);
      if (gap < distance) {
        distance = gap;
        closest = index;
      }
    });

    return closest >= 0 ? [closest] : [];
  };

  let frame = 0;
  let activeKey = '';
  let followTimer = 0;

  /* 列表跟随：高亮行跑出卡片可视区就把目录滚过去，居中；100ms 节流，免得和滚动对打 */
  const follow = (index: number) => {
    const link = links[index];
    if (!link) return;

    window.clearTimeout(followTimer);
    followTimer = window.setTimeout(() => {
      const box = nav.getBoundingClientRect();
      const rect = link.getBoundingClientRect();
      if (rect.top >= box.top && rect.bottom <= box.bottom) return;

      nav.scrollTo({
        top: link.offsetTop - nav.clientHeight / 2 + link.offsetHeight / 2,
        behavior: reduced.matches ? 'auto' : 'smooth',
      });
    }, 100);
  };

  const paint = () => {
    frame = 0;

    const active = visibleIndexes();
    const key = active.join(',');
    if (key === activeKey) return;
    activeKey = key;

    links.forEach((link, index) => {
      const on = active.includes(index);
      /* data-active 只管画，aria-current 负责告诉读屏「现在读到这儿」 */
      link.toggleAttribute('data-active', on);
      if (on) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });

    if (indicator) {
      if (active.length === 0) {
        indicator.style.opacity = '0';
      } else {
        /* 色块从第一个可见标题盖到最后一个：中间夹着子标题时读成一整段 */
        const first = links[active[0]];
        const last = links[active[active.length - 1]];
        indicator.style.top = `${first.offsetTop}px`;
        indicator.style.height = `${last.offsetTop + last.offsetHeight - first.offsetTop}px`;
        indicator.style.opacity = '1';
      }
    }

    if (active.length > 0) follow(active[0]);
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
    window.clearTimeout(followTimer);
    if (frame) cancelAnimationFrame(frame);
  };
}
