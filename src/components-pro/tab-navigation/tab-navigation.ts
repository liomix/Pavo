/**
 * 多标签导航栏的行为层（对标参考站 tab-bar.ts，按 MPA 重写）。
 *
 * 组件只搭外壳 —— home 按钮、分隔线、标签轨道、右键菜单容器、标签原型；
 * 这里负责全部的「活」：
 *  - 标签从哪来：进文章页就记一条（标题取 h1），存 localStorage，刷新还在
 *  - 标签怎么用：关闭 / 中键关闭 / 右键菜单（刷新 · 关闭各种 · 固定）/ 拖动排序
 *  - 固定的标签排在最前，与普通标签之间隔一条竖线
 *  - 吸顶时给外壳打 is-stuck，半透明底换实色 + 投影
 *
 * 只依赖 data-tab-* 与 .tab-item 这些约定，不依赖组件作用域，所以能独立成模块。
 */

/** 标签各自记住读到哪儿（scroll），切回来时落回去 */
type Tab = { key: string; title: string; pinned: boolean; scroll?: number };

/** 每个标签节点建一次就复用，重排只改属性和顺序 */
interface TabNode {
  item: HTMLElement;
  link: HTMLAnchorElement;
  close: HTMLButtonElement;
  /** 固定态下显示的标题首字 */
  pin: HTMLElement;
  /** 上次写入的标题，用来跳过无变化的 DOM 写入 */
  title: string;
}

interface MenuEntry {
  label?: string;
  separator?: boolean;
  disabled?: boolean;
  run?: () => void;
}

const STORAGE_KEY = 'pavo:tabs';
const HOME_KEY = '/';

/** 标签地址一律用「路径 + 查询」，hash 与域名不参与比较 */
const normalizeKey = (url: URL) => `${url.pathname}${url.search}`;
const keyOfLocation = () => normalizeKey(new URL(location.href));

const bar = document.querySelector<HTMLElement>('[data-tab-bar]');

if (bar) {
  initTabBar(bar);
}

function initTabBar(bar: HTMLElement): void {
  const foundStrip = bar.querySelector<HTMLElement>('[data-tab-strip]');
  const foundTemplate = document.querySelector<HTMLTemplateElement>('[data-tab-template]');
  if (!foundStrip || !foundTemplate) return;

  /* 收窄后另存一份非空引用，闭包里才不会被当成可能为 null */
  const strip = foundStrip;
  const template = foundTemplate;

  const menu = document.querySelector<HTMLElement>('[data-tab-menu]');
  const home = bar.querySelector<HTMLElement>('[data-tab-home]');

  const currentKey = keyOfLocation();

  let tabs: Tab[] = [];
  let activeKey = '';
  const nodes = new Map<string, TabNode>();
  let pinDivider: HTMLElement | null = null;
  /** 拖动收尾时抑制紧跟的那次 click，否则松手会误跳转 */
  let dragging = false;

  // ── 持久化 ──────────────────────────────────────────────
  function read(): void {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as {
        tabs?: Tab[];
        active?: string;
      };

      tabs = (Array.isArray(data.tabs) ? data.tabs : [])
        .filter((tab): tab is Tab => typeof tab?.key === 'string' && typeof tab?.title === 'string')
        .map((tab) => ({
          key: tab.key,
          title: tab.title,
          pinned: !!tab.pinned,
          scroll: typeof tab.scroll === 'number' ? tab.scroll : undefined,
        }))
        .filter((tab) => tab.key !== HOME_KEY);

      // 固定标签恒在最前：存储顺序可能被拖动打乱过
      tabs = [...tabs.filter((tab) => tab.pinned), ...tabs.filter((tab) => !tab.pinned)];

      if (typeof data.active === 'string') activeKey = data.active;
    } catch {
      /* 存储损坏就当空栏，别把整个页面拖垮 */
    }
  }

  /** 一轮事件里可能连着改几次状态，用微任务合并成一次写入 */
  let saveScheduled = false;
  function save(): void {
    if (saveScheduled) return;
    saveScheduled = true;
    queueMicrotask(() => {
      saveScheduled = false;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ tabs, active: activeKey }));
      } catch {
        /* 隐私模式下写入会抛错，忽略 */
      }
    });
  }

  // ── 滚动位置 ────────────────────────────────────────────
  /** 从标签栏点过去时，目标页靠这个标记知道「这次该落回哪」 */
  const RESTORE_KEY = 'pavo:tab-restore';

  /** 把当前阅读位置写回这次访问的标签。pagehide 时也要能跑，所以同步落盘、不走微任务 */
  function rememberScroll(): void {
    const tab = tabs.find((item) => item.key === currentKey);
    if (!tab) return;

    const top = Math.round(window.scrollY);
    if (tab.scroll === top) return;
    tab.scroll = top;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tabs, active: activeKey }));
    } catch {
      /* 隐私模式下写入会抛错，忽略 */
    }
  }

  /** 落回标签上次的位置。字体与图片会晚一步撑开高度，首帧之后多补几枪 */
  function restoreScroll(key: string): void {
    const top = tabs.find((item) => item.key === key)?.scroll ?? 0;
    if (top <= 0) return;

    const apply = () => window.scrollTo({ top, behavior: 'instant' });
    apply();
    requestAnimationFrame(apply);
    void document.fonts?.ready.then(apply);
    window.addEventListener('load', apply, { once: true });
  }

  // ── 标题 ────────────────────────────────────────────────
  /** 标题优先取正文 h1（带参路由由页面自己填），退回 <title> 的第一段 */
  function pageTitle(): string {
    const heading = document.querySelector<HTMLElement>('main h1')?.textContent?.trim();
    if (heading) return heading;

    const fromDocument = (document.title || '').split(/\s*[|｜·—]\s*/)[0]?.trim();
    return fromDocument || currentKey;
  }

  /** 固定标签只显示首字：按码点取，别把 emoji 切成半个 */
  function initialOf(title: string): string {
    return Array.from(title.trim())[0] ?? '?';
  }

  // ── 渲染 ────────────────────────────────────────────────
  function createNode(tab: Tab): TabNode {
    const item = template.content.firstElementChild?.cloneNode(true) as HTMLElement | null;
    if (!item) throw new Error('tab-navigation：模板里缺一个 .tab-item');

    const link = item.querySelector<HTMLAnchorElement>('a');
    const close = item.querySelector<HTMLButtonElement>('button');
    const pin = item.querySelector<HTMLElement>('.tab-pin');
    if (!link || !close || !pin) throw new Error('tab-navigation：标签模板结构不完整');

    item.dataset.key = tab.key;
    const node: TabNode = { item, link, close, pin, title: '' };
    applyState(node, tab);
    return node;
  }

  /** 只写变化的属性，避免每次都碰一遍 DOM */
  function applyState(node: TabNode, tab: Tab): void {
    if (node.title !== tab.title) {
      node.title = tab.title;
      node.link.textContent = tab.title;
      node.link.title = tab.title;
      node.item.title = tab.title;
      node.pin.textContent = initialOf(tab.title);
    }

    if (tab.pinned !== node.item.hasAttribute('data-pinned')) {
      if (tab.pinned) node.item.dataset.pinned = '';
      else delete node.item.dataset.pinned;
    }

    const active = tab.key === activeKey;
    if (active !== node.item.hasAttribute('data-active')) {
      if (active) {
        node.item.dataset.active = '';
        node.link.setAttribute('aria-current', 'page');
      } else {
        delete node.item.dataset.active;
        node.link.removeAttribute('aria-current');
      }
      node.item.setAttribute('aria-label', tab.title);
    }
  }

  function createPinDivider(): HTMLElement {
    const line = document.createElement('span');
    line.className = 'tab-pin-divider';
    line.setAttribute('aria-hidden', 'true');
    return line;
  }

  function render(): void {
    syncHome();

    const desired: HTMLElement[] = [];
    let lastPinned = -1;

    for (const tab of tabs) {
      let node = nodes.get(tab.key);
      if (node) applyState(node, tab);
      else {
        node = createNode(tab);
        nodes.set(tab.key, node);
      }
      if (tab.pinned) lastPinned = desired.length;
      desired.push(node.item);
    }

    if (lastPinned >= 0) {
      pinDivider ??= createPinDivider();
      desired.splice(lastPinned + 1, 0, pinDivider);
    }

    /* 最小移动：只有位置不对的节点才 insertBefore，其余零操作 */
    desired.forEach((want, index) => {
      if (strip.children[index] !== want) strip.insertBefore(want, strip.children[index] ?? null);
    });
    while (strip.children.length > desired.length) strip.lastElementChild?.remove();

    /* 回收已关闭的标签 */
    if (nodes.size !== tabs.length) {
      const alive = new Set(tabs.map((tab) => tab.key));
      for (const [key, node] of nodes) {
        if (alive.has(key)) continue;
        node.item.remove();
        nodes.delete(key);
      }
    }
  }

  function syncHome(): void {
    if (!home) return;
    const isHome = currentKey === HOME_KEY;
    if (isHome !== home.hasAttribute('data-active')) {
      if (isHome) home.dataset.active = '';
      else delete home.dataset.active;
    }
  }

  // ── 增删改 ──────────────────────────────────────────────
  function ensureTab(key: string, title: string): void {
    const existing = tabs.find((tab) => tab.key === key);
    if (existing) {
      // 带参路由 / 动态标题：每次进来都刷新名字
      if (title && existing.title !== title) existing.title = title;
      return;
    }

    const tab: Tab = { key, title: title || key, pinned: false };
    const at = tabs.findIndex((item) => item.key === activeKey);
    if (at < 0) {
      tabs.push(tab);
      return;
    }

    // 新标签紧跟当前标签；当前在固定组里就落到固定组之后，别插进固定区
    let insertAt = at + 1;
    while (tabs[insertAt]?.pinned) insertAt++;
    tabs.splice(insertAt, 0, tab);
  }

  function closeTab(key: string): void {
    const index = tabs.findIndex((tab) => tab.key === key);
    if (index < 0) return;

    const wasActive = key === activeKey;
    tabs.splice(index, 1);

    if (!wasActive) {
      save();
      render();
      return;
    }

    // 关掉当前页：优先右邻，其次左邻，都没有就回首页
    const next = tabs[index] ?? tabs[index - 1];
    activeKey = next?.key ?? '';
    save();
    render();
    location.href = next?.key ?? HOME_KEY;
  }

  /** 批量关闭时保留固定标签 —— 和浏览器习惯一致 */
  function keepOnly(keep: (tab: Tab, index: number) => boolean, fallbackKey: string): void {
    tabs = tabs.filter((tab, index) => tab.pinned || keep(tab, index));
    const target = tabs.find((tab) => tab.key === fallbackKey) ?? null;

    if (tabs.some((tab) => tab.key === activeKey)) {
      save();
      render();
      return;
    }

    // 当前页被关掉了：落到目标标签上，没有就回首页
    activeKey = target?.key ?? '';
    save();
    render();
    if (target) location.href = target.key;
    else if (currentKey !== HOME_KEY) location.href = HOME_KEY;
  }

  function closeOthers(key: string): void {
    keepOnly((tab) => tab.key === key, key);
  }

  function closeAll(): void {
    keepOnly(() => false, HOME_KEY);
  }

  function closeSide(key: string, side: 'left' | 'right'): void {
    const index = tabs.findIndex((tab) => tab.key === key);
    if (index < 0) return;
    keepOnly((_, i) => (side === 'left' ? i >= index : i <= index), key);
  }

  function togglePin(key: string): void {
    const tab = tabs.find((item) => item.key === key);
    if (!tab) return;
    tab.pinned = !tab.pinned;
    tabs = [...tabs.filter((item) => item.pinned), ...tabs.filter((item) => !item.pinned)];
    save();
    render();
  }

  function refreshTab(key: string): void {
    if (key === currentKey) location.reload();
    else location.href = key;
  }

  function navigate(key: string): void {
    activeKey = key === HOME_KEY ? '' : key;
    rememberScroll();
    save();
    render();

    if (key === currentKey) return;

    /* 只有「从标签栏点过去」才还原位置；普通链接照旧从头读 */
    try {
      sessionStorage.setItem(RESTORE_KEY, key);
    } catch {
      /* 忽略 */
    }
    location.href = key;
  }

  // ── 右键菜单 ────────────────────────────────────────────
  function hideMenu(): void {
    if (menu) menu.hidden = true;
  }

  function positionMenu(x: number, y: number): void {
    if (!menu) return;
    menu.style.left = '0px';
    menu.style.top = '0px';
    menu.hidden = false;

    const box = menu.getBoundingClientRect();
    const left = Math.min(x, window.innerWidth - box.width - 8);
    const top = Math.min(y, window.innerHeight - box.height - 8);
    menu.style.left = `${Math.max(8, left)}px`;
    menu.style.top = `${Math.max(8, top)}px`;
  }

  function buildMenu(entries: MenuEntry[]): void {
    if (!menu) return;
    const fragment = document.createDocumentFragment();

    for (const entry of entries) {
      if (entry.separator) {
        const line = document.createElement('div');
        line.className = 'tab-menu-separator';
        fragment.append(line);
        continue;
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tab-menu-item';
      button.textContent = entry.label ?? '';
      button.disabled = !!entry.disabled;
      button.addEventListener('click', () => {
        hideMenu();
        entry.run?.();
      });
      fragment.append(button);
    }

    menu.replaceChildren(fragment);
  }

  function openMenu(x: number, y: number, key: string): void {
    const index = tabs.findIndex((tab) => tab.key === key);
    const tab = tabs[index];
    if (!tab) return;

    const hasLeft = tabs.slice(0, index).some((item) => !item.pinned);
    const hasRight = tabs.slice(index + 1).some((item) => !item.pinned);

    buildMenu([
      { label: '刷新', run: () => refreshTab(key) },
      { separator: true },
      { label: '关闭标签', run: () => closeTab(key) },
      { label: '关闭其他', run: () => closeOthers(key) },
      { label: '关闭左侧', run: () => closeSide(key, 'left'), disabled: !hasLeft },
      { label: '关闭右侧', run: () => closeSide(key, 'right'), disabled: !hasRight },
      { label: '关闭全部', run: closeAll },
      { separator: true },
      { label: tab.pinned ? '取消固定' : '固定标签', run: () => togglePin(key) },
    ]);
    positionMenu(x, y);
  }

  // ── 拖动排序（只在同组内换位） ──────────────────────────
  function bindDrag(): void {
    let drag: {
      item: HTMLElement;
      pointerId: number;
      startX: number;
      startY: number;
      active: boolean;
      /** 同组兄弟标签，按下时取一次就够，避免每帧查 DOM */
      siblings: HTMLElement[];
      /** 指针相对标签左边界的偏移，拖动时保持抓取点跟手 */
      grab: number;
    } | null = null;

    // 一帧只量一次布局：pointermove 高频触发，直接在回调里量会疯狂强制重排
    let frame = 0;
    let pendingX = 0;

    // <a> 默认可拖，长按会触发浏览器原生拖拽，把我们的 pointer 手势 cancel 掉
    strip.addEventListener('dragstart', (event) => event.preventDefault());

    const sameGroup = (element: Element, pinned: boolean) =>
      element.hasAttribute('data-pinned') === pinned;

    /**
     * FLIP：量旧位 → 改 DOM → 量新位 → 用位移差补间。
     * 位移取「视觉位 - 布局位」，拖动途中连续换位也能从当前画面接着滑，不会跳。
     */
    function reorder(items: HTMLElement[], skip: HTMLElement | null, apply: () => void): void {
      const before = items.map((element) => element.getBoundingClientRect());

      for (const element of items) {
        for (const animation of element.getAnimations()) {
          // 只掐 transform 上的补间，别把 hover 的颜色过渡一起取消
          const property = (animation as CSSTransition).transitionProperty;
          if (property && property !== 'transform') continue;
          animation.cancel();
        }
      }

      apply();

      items.forEach((element, index) => {
        if (element === skip) return;
        const from = before[index];
        if (!from) return;

        const now = element.getBoundingClientRect();
        const dx = from.left - now.left;
        if (Math.abs(dx) < 0.5) return;
        element.animate(
          [{ transform: `translate(${dx}px, 0)` }, { transform: 'none' }],
          { duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
        );
      });
    }

    function moveTo(x: number): void {
      if (!drag) return;
      const { item, grab, siblings } = drag;

      /* 用 offsetLeft/offsetWidth 而不是 getBoundingClientRect：
         后者含正在跑的补间位移，拿它算中线会在动画期间来回抖 */
      const pointer = x - strip.getBoundingClientRect().left;
      const center = item.offsetWidth / 2 + pointer - grab;

      const next = siblings.find(
        (sibling) => center < sibling.offsetLeft + sibling.offsetWidth / 2,
      );
      if (next) {
        if (item.nextElementSibling !== next) {
          reorder(drag.siblings, item, () => strip.insertBefore(item, next));
        }
      } else {
        // 落在同组最后一个之后：插到它后面，固定组的分隔线会被顺势推开
        const last = siblings[siblings.length - 1];
        if (last && last.nextElementSibling !== item) reorder(drag.siblings, item, () => last.after(item));
      }

      // 换位后 offsetLeft 变了，重算一次，标签才能始终贴着指针
      item.style.transform = `translate3d(${pointer - (item.offsetLeft + grab)}px, 0, 0)`;
    }

    strip.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      const target = event.target as Element | null;
      if (target?.closest('[data-tab-close]')) return;

      const item = target?.closest<HTMLElement>('.tab-item');
      if (!item) return;

      const pinned = item.hasAttribute('data-pinned');
      drag = {
        item,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        active: false,
        siblings: Array.from(strip.querySelectorAll<HTMLElement>('.tab-item')).filter(
          (element) => element !== item && sameGroup(element, pinned),
        ),
        grab: event.clientX - item.getBoundingClientRect().left,
      };
    });

    window.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (!drag.active) {
        // 竖直方向占优就不动，把手势留给页面滚动
        if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return;
        drag.active = true;
        drag.item.classList.add('tab-dragging');
        strip.classList.add('tab-sorting');
        document.body.classList.add('tab-dragging-cursor');
        try {
          drag.item.setPointerCapture(drag.pointerId);
        } catch {
          /* 个别环境不支持捕获，靠 window 上的监听也能走完 */
        }
      }

      event.preventDefault();
      pendingX = event.clientX;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        moveTo(pendingX);
      });
    });

    const finish = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.pointerId) return;
      const { item, active } = drag;
      drag = null;

      if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }

      const visual = item.getBoundingClientRect();
      item.style.transform = '';
      if (active) {
        // 松手：让标签从指针位置滑回自己的槽位，别直接瞬移
        const dx = visual.left - item.getBoundingClientRect().left;
        if (Math.abs(dx) > 0.5) {
          item.animate(
            [{ transform: `translate(${dx}px, 0)` }, { transform: 'none' }],
            { duration: 170, easing: 'cubic-bezier(0.2, 0, 0, 1)' },
          );
        }
      }

      item.classList.remove('tab-dragging');
      strip.classList.remove('tab-sorting');
      document.body.classList.remove('tab-dragging-cursor');
      try {
        item.releasePointerCapture(event.pointerId);
      } catch {
        /* 已经释放 */
      }

      if (!active) return;

      dragging = true;
      setTimeout(() => {
        dragging = false;
      }, 0);

      // 以落定后的 DOM 顺序为准回写状态
      const order = Array.from(strip.querySelectorAll<HTMLElement>('.tab-item')).map(
        (element) => element.dataset.key ?? '',
      );
      tabs = [...tabs].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
      save();
      render();
    };

    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  }

  // ── 事件绑定 ────────────────────────────────────────────
  strip.addEventListener('click', (event) => {
    if (dragging) {
      event.preventDefault();
      return;
    }

    const target = event.target as Element | null;
    const item = target?.closest<HTMLElement>('.tab-item');
    if (!item) return;

    const key = item.dataset.key ?? '';
    if (target?.closest('[data-tab-close]')) {
      event.preventDefault();
      event.stopPropagation();
      closeTab(key);
      return;
    }

    // 带修饰键时交给浏览器（新标签打开等），只拦普通左键
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(key);
  });

  // 中键关闭，和浏览器标签一致
  strip.addEventListener('auxclick', (event) => {
    if (event.button !== 1) return;
    const item = (event.target as Element | null)?.closest<HTMLElement>('.tab-item');
    if (!item) return;
    event.preventDefault();
    closeTab(item.dataset.key ?? '');
  });

  strip.addEventListener('contextmenu', (event) => {
    const item = (event.target as Element | null)?.closest<HTMLElement>('.tab-item');
    if (!item) return;
    event.preventDefault();
    openMenu(event.clientX, event.clientY, item.dataset.key ?? '');
  });

  document.addEventListener('pointerdown', (event) => {
    if (!menu || menu.hidden) return;
    if (event.target instanceof Node && menu.contains(event.target)) return;
    hideMenu();
  });
  window.addEventListener('blur', hideMenu);
  window.addEventListener('resize', hideMenu);

  /* 竖排（文章页右列）不注册拖拽排序：横向手势在那儿和纵向滚动打架 */
  if (bar.dataset.orientation !== 'vertical') bindDrag();

  // ── 吸顶 ────────────────────────────────────────────────
  /* 外壳负责 sticky，这里只判断「确实吸住了」，好换成实色底 + 投影 */
  const dock = bar.closest<HTMLElement>('[data-tab-sticky]');
  const sticky = dock && dock.dataset.tabSticky !== 'false' ? dock : null;
  let stickyTop = 0;
  let stickyFrame = 0;

  function syncSticky(): void {
    if (!sticky) return;
    const stuck = sticky.getBoundingClientRect().top <= stickyTop + 0.5;
    sticky.classList.toggle('is-stuck', stuck);
  }

  function scheduleSticky(): void {
    if (stickyFrame) return;
    stickyFrame = requestAnimationFrame(() => {
      stickyFrame = 0;
      syncSticky();
    });
  }

  if (sticky) {
    stickyTop = Number.parseFloat(getComputedStyle(sticky).top) || 0;
    window.addEventListener(
      'scroll',
      () => {
        scheduleSticky();
      },
      { passive: true },
    );
    window.addEventListener('resize', () => {
      stickyTop = Number.parseFloat(getComputedStyle(sticky).top) || 0;
      scheduleSticky();
    });
  }

  // ── 启动 ────────────────────────────────────────────────
  if (menu && menu.parentElement !== document.body) document.body.append(menu);

  read();

  if (bar.hasAttribute('data-track')) {
    ensureTab(currentKey, pageTitle());
    activeKey = currentKey;
  } else if (currentKey !== HOME_KEY) {
    // 非文章页：栏还在，但不新增标签、也不点亮任何标签
    activeKey = '';
  }

  save();
  render();
  scheduleSticky();

  /* 从标签栏点过来的这一次：还原上一篇读到的地方。标记取完即清，
     普通访问（点卡片、搜索、外链）不会被拽到历史位置 */
  try {
    const pending = sessionStorage.getItem(RESTORE_KEY);
    if (pending) {
      sessionStorage.removeItem(RESTORE_KEY);
      if (pending === currentKey) restoreScroll(currentKey);
    }
  } catch {
    /* 忽略 */
  }

  /* 关页、刷新、切标签前都把阅读位置写回标签 */
  window.addEventListener('pagehide', rememberScroll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) rememberScroll();
  });
}
