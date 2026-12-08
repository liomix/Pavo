/**
 * 搜索弹窗的行为层。
 *
 * 壳子在 Popup，结构在 Search.astro，结果行原型在 SearchSuggestion.astro。
 * 这里做四件事：
 *  - 取索引：构建期生成的 /search-index.json，第一次打开才拉
 *  - 检索：词表 + 打分交给 lib/search（纯函数），这里只管把结果画出来
 *  - 键盘：↑↓ 选择、↵ 打开、esc 关闭，外加 `/` 与 ⌘/Ctrl+K 唤起
 *  - 动效：从触发的按钮位置长出来，关闭时原路缩回去（WAAPI，时序只在这里定义）
 */

import { searchIndex, tokenize, type SearchEntry, type SearchHit } from '@/lib/search';

const INDEX_URL = '/search-index.json';
/** 没输入时给几条「最近更新」，空面板也要有东西可看 */
const IDLE_LIMIT = 6;

interface SearchRefs {
  dialog: HTMLDialogElement;
  panel: HTMLElement;
  input: HTMLInputElement;
  list: HTMLOListElement;
  empty: HTMLElement;
  template: HTMLTemplateElement;
}

const dialog = document.querySelector<HTMLDialogElement>('[data-popup="search"]');

if (dialog) {
  const refs = collectRefs(dialog);
  if (refs) initSearch(refs);
}

/** 一次把节点查齐、类型收窄好，后面的事件回调里就不用反复判空 */
function collectRefs(dialog: HTMLDialogElement): SearchRefs | null {
  const panel = dialog.querySelector<HTMLElement>('.popup-panel');
  const input = dialog.querySelector<HTMLInputElement>('[data-search-input]');
  const list = dialog.querySelector<HTMLOListElement>('[data-search-list]');
  const empty = dialog.querySelector<HTMLElement>('[data-search-empty]');
  const template = document.querySelector<HTMLTemplateElement>('[data-search-template]');

  if (!panel || !input || !list || !empty || !template) return null;

  return { dialog, panel, input, list, empty, template };
}

function initSearch(refs: SearchRefs): void {
  const { dialog, panel, input, list, empty, template } = refs;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const navSearch = document.querySelector<HTMLElement>('[data-nav-action="search"]');

  let entries: SearchEntry[] = [];
  let loading = false;
  let rows: HTMLElement[] = [];
  let active = -1;
  /** 触发按钮的位置：打开时量一次，关闭时原路缩回去 */
  let origin: DOMRect | null = null;

  // ── 索引 ──────────────────────────────────────────────
  async function ensureIndex(): Promise<void> {
    if (entries.length > 0 || loading) return;
    loading = true;
    try {
      const response = await fetch(INDEX_URL);
      entries = (await response.json()) as SearchEntry[];
    } catch {
      entries = [];
    }
    loading = false;
    // 拉索引期间用户可能已经打字了，回来就按当前输入重画一次
    render(input.value);
  }

  // ── 渲染 ──────────────────────────────────────────────
  const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** 把命中的词包成 <mark>：只用文本节点拼，不碰 innerHTML，索引内容再野也安全 */
  function highlight(text: string, tokens: string[]): DocumentFragment {
    const fragment = document.createDocumentFragment();
    if (tokens.length === 0) {
      fragment.append(text);
      return fragment;
    }

    const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
    let cursor = 0;

    for (const match of text.matchAll(pattern)) {
      const start = match.index ?? 0;
      if (start > cursor) fragment.append(text.slice(cursor, start));
      const mark = document.createElement('mark');
      mark.textContent = match[0];
      fragment.append(mark);
      cursor = start + match[0].length;
    }

    if (cursor < text.length) fragment.append(text.slice(cursor));
    return fragment;
  }

  function fill(node: Element | null, text: string, tokens: string[]): void {
    node?.replaceChildren(highlight(text, tokens));
  }

  function buildRow(hit: SearchHit, tokens: string[]): HTMLElement {
    const node = template.content.firstElementChild?.cloneNode(true) as HTMLElement | null;
    if (!node) throw new Error('search：结果模板里缺一个 .suggestion');

    const link = node.querySelector<HTMLAnchorElement>('[data-suggestion-link]');
    if (link) link.href = hit.entry.url;

    fill(node.querySelector('[data-suggestion-title]'), hit.entry.title, tokens);
    fill(node.querySelector('[data-suggestion-desc]'), hit.snippet, tokens);

    node.querySelector('[data-suggestion-category]')?.replaceChildren(hit.entry.category);
    node.querySelector('[data-suggestion-date]')?.replaceChildren(hit.entry.date);

    return node;
  }

  function render(query: string): void {
    const tokens = tokenize(query);
    const hits: SearchHit[] = tokens.length
      ? searchIndex(entries, tokens)
      : entries
          .slice(0, IDLE_LIMIT)
          .map((entry) => ({ entry, score: 0, snippet: entry.description }));

    rows = hits.map((hit) => buildRow(hit, tokens));
    list.replaceChildren(...rows);

    /* 不预选任何一条：默认高亮会让人以为「已经选中了」，
       实际光标还在输入框里。选择权交给 ↑↓ 和鼠标 hover。 */
    active = -1;
    syncActive();

    empty.hidden = !(tokens.length > 0 && rows.length === 0);
  }

  function syncActive(): void {
    rows.forEach((row, index) => {
      const on = index === active;
      if (on) row.dataset.active = '';
      else delete row.dataset.active;

      const link = row.querySelector('a');
      if (on) link?.setAttribute('aria-current', 'true');
      else link?.removeAttribute('aria-current');
    });

    rows[active]?.scrollIntoView({ block: 'nearest' });
  }

  // ── 开与关：从按钮长出来 / 缩回去 ──────────────────────
  /** 面板与触发点的位移差 + 缩放比；两个方向共用，算一次就够 */
  function growVector(): { dx: number; dy: number; scale: number } {
    const target = panel.getBoundingClientRect();
    const from = origin ?? target;
    return {
      dx: from.left + from.width / 2 - (target.left + target.width / 2),
      dy: from.top + from.height / 2 - (target.top + target.height / 2),
      scale: Math.min(1, Math.max(0.08, from.width / target.width)),
    };
  }

  function open(trigger: HTMLElement | null): void {
    if (dialog.open) return;

    dialog.showModal();
    lockScroll(true);

    origin = (trigger ?? input).getBoundingClientRect();
    render(input.value);
    input.focus({ preventScroll: true });

    if (!reduceMotion.matches) {
      const { dx, dy, scale } = growVector();
      panel.animate(
        [
          { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
      );
    }

    void ensureIndex();
  }

  /**
   * 关闭由 Popup 统一发起（× / 遮罩 / ESC 都走 popup:beforeclose）。
   * 拦下来播完退场动画，再自己 close —— 到时 Popup 那边的事件链已经结束，不会重复关。
   */
  dialog.addEventListener('popup:beforeclose', (event) => {
    if (reduceMotion.matches || !origin) return;

    event.preventDefault();
    const { dx, dy, scale } = growVector();

    // 让遮罩的 CSS 过渡一起跑起来（面板本身交给 WAAPI）
    dialog.dataset.closing = '';

    const animation = panel.animate(
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      ],
      { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
    );

    animation.finished.then(
      () => dialog.close(),
      () => dialog.close(),
    );
  });

  /* 不管从哪条路关掉，收尾都在这里：解锁滚动、清掉退场标记 */
  dialog.addEventListener('close', () => {
    delete dialog.dataset.closing;
    origin = null;
    lockScroll(false);
  });

  /**
   * 弹窗期间锁页面滚动。滚动条消失会让内容横向跳一下，
   * 用它占的宽度补 padding；fixed 的导航不受 padding 影响。
   */
  function lockScroll(lock: boolean): void {
    const root = document.documentElement;
    if (lock) {
      root.style.setProperty('--search-gutter', `${window.innerWidth - root.clientWidth}px`);
      root.classList.add('is-search-open');
    } else {
      root.classList.remove('is-search-open');
      root.style.removeProperty('--search-gutter');
    }
  }

  // ── 事件 ──────────────────────────────────────────────
  document.addEventListener('click', (event) => {
    const trigger = (event.target as Element | null)?.closest<HTMLElement>(
      '[data-nav-action="search"]',
    );
    if (!trigger) return;
    event.preventDefault();
    // 再点一次同一个按钮就收起：没有标题栏之后，这是最顺手的关闭入口
    if (dialog.open) {
      dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
      return;
    }
    open(trigger);
  });

  input.addEventListener('input', () => render(input.value));

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (rows.length === 0) return;
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      // 从「没选」出发：下是第一条，上是最后一条
      active = active < 0 ? (down ? 0 : rows.length - 1) : (active + (down ? 1 : -1) + rows.length) % rows.length;
      syncActive();
      return;
    }

    if (event.key === 'Enter') {
      // 没按过方向键就直接回车：当第一条，别让「打完字回车」落空
      const target = active >= 0 ? rows[active] : rows[0];
      const href = target?.querySelector('a')?.getAttribute('href');
      if (!href) return;
      event.preventDefault();
      location.href = href;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (dialog.open) return;

    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest('input, textarea, [contenteditable="true"]')
    ) {
      return;
    }

    const isShortcut =
      ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') || event.key === '/';
    if (!isShortcut) return;

    event.preventDefault();
    open(navSearch);
  });
}
