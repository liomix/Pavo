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
/** 标签上限：轨道不是横向滚动的，挤不下的会被裁掉、点也点不到 */
const MAX_TABS = 12;

/** 标签地址一律用「路径 + 查询」，hash 与域名不参与比较 */
const normalizeKey = (url: URL) => `${url.pathname}${url.search}`;
const keyOfLocation = () => normalizeKey(new URL(location.href));

const bar = document.querySelector<HTMLElement>('[data-tab-nav-bar]');

if (bar) {
  initTabNavBar(bar);
}

function initTabNavBar(bar: HTMLElement): void {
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

    /* 沉浸态会先把页面带回顶部，这一趟的滚动不能算「读到哪儿」——
       记下去等于把标签的阅读位置清零，退出沉浸再点回来就落在开头 */
    if (document.documentElement.hasAttribute('data-immersive')) return;

    const top = Math.round(window.scrollY);
    if (tab.scroll === top) return;
    tab.scroll = top;

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tabs, active: activeKey }));
    } catch {
      /* 隐私模式下写入会抛错，忽略 */
    }
  }

  // ── 首页按钮：回首页落到内容区（约 56% 滚动进度）；图标动效由 LottieIcon 组件负责 ──
  const HOME_SCROLL_KEY = 'pavo:home-scroll-ratio';
  const HOME_SCROLL_RATIO = 0.56;

  /** 目标滚动位置：可滚动高度 × 比例；短页面自然夹到 0 */
  const homeScrollTop = (ratio: number): number => {
    const scrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return Math.round(scrollable * ratio);
  };

  /** 首页首次落地后按比例滚到位；用户一动手就放弃后续补位（字体 / 图片晚加载同理） */
  function restoreHomeScroll(ratio: number): void {
    let cancelled = false;
    const cancel = () => {
      cancelled = true;
    };
    const inputs = ['wheel', 'touchstart', 'keydown'] as const;
    for (const type of inputs) window.addEventListener(type, cancel, { passive: true, once: true });

    const apply = () => {
      if (!cancelled) window.scrollTo({ top: homeScrollTop(ratio), behavior: 'instant' });
    };

    apply();
    requestAnimationFrame(apply);
    void document.fonts?.ready.then(apply);
    window.addEventListener(
      'load',
      () => {
        apply();
        for (const type of inputs) window.removeEventListener(type, cancel);
      },
      { once: true },
    );
  }

  if (home) {
    let navigating = false;
    home.addEventListener('click', (event) => {
      event.preventDefault();
      if (navigating) return;
      navigating = true;

      /* 已经在首页：直接平滑滚到内容区，不再刷新页面 */
      if (currentKey === HOME_KEY) {
        window.scrollTo({ top: homeScrollTop(HOME_SCROLL_RATIO), behavior: 'smooth' });
        window.setTimeout(() => {
          navigating = false;
        }, 400);
        return;
      }

      /* 跨页场景：把比例记进 sessionStorage，首页启动时按它落位 */
      try {
        sessionStorage.setItem(HOME_SCROLL_KEY, String(HOME_SCROLL_RATIO));
      } catch {
        /* 忽略 */
      }
      location.href = HOME_KEY;
    });
  }

  /**
   * 落回标签上次的位置。字体与图片会晚一步撑开高度，首帧之后多补几枪。
   *
   * 补这几枪的代价是「用户一进页面就自己滚」会被拽回去，
   * 所以他一动手（滚轮 / 触摸 / 按键）就作废，余下的补位全部跳过。
   */
  function restoreScroll(key: string): void {
    const top = tabs.find((item) => item.key === key)?.scroll ?? 0;
    if (top <= 0) return;

    let cancelled = false;
    const cancel = () => {
      cancelled = true;
    };
    const inputs = ['wheel', 'touchstart', 'keydown'] as const;
    for (const type of inputs) {
      window.addEventListener(type, cancel, { passive: true, once: true });
    }

    const apply = () => {
      if (!cancelled) window.scrollTo({ top, behavior: 'instant' });
    };

    apply();
    requestAnimationFrame(apply);
    void document.fonts?.ready.then(apply);
    window.addEventListener(
      'load',
      () => {
        apply();
        for (const type of inputs) window.removeEventListener(type, cancel);
      },
      { once: true },
    );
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
    if (!item) throw new Error('tab-nav-bar：模板里缺一个 .tab-item');

    const link = item.querySelector<HTMLAnchorElement>('a');
    const close = item.querySelector<HTMLButtonElement>('button');
    const pin = item.querySelector<HTMLElement>('.tab-pin');
    if (!link || !close || !pin) throw new Error('tab-nav-bar：标签模板结构不完整');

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
      node.pin.textContent = initialOf(tab.title);
      // 十颗关闭钮长得一样，读屏得能听出关的是哪一颗
      node.close.setAttribute('aria-label', `关闭 ${tab.title}`);
    }

    if (tab.pinned !== node.item.hasAttribute('data-pinned')) {
      if (tab.pinned) node.item.dataset.pinned = '';
      else delete node.item.dataset.pinned;
    }

    /* 高亮只落在标签本身；名字由里面的链接承担，别再给外层 div 挂 aria-label */
    const active = tab.key === activeKey;
    if (active !== node.item.hasAttribute('data-active')) {
      if (active) {
        node.item.dataset.active = '';
        node.link.setAttribute('aria-current', 'page');
      } else {
        delete node.item.dataset.active;
        node.link.removeAttribute('aria-current');
      }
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

    /* 回收已关闭的标签：按 key 差集，而不是「数量对不上」——
       一轮里关一个又开一个时数量会相等，那样会漏回收 */
    const alive = new Set(tabs.map((tab) => tab.key));
    for (const [key, node] of nodes) {
      if (alive.has(key)) continue;
      node.item.remove();
      nodes.delete(key);
    }
  }

  function syncHome(): void {
    if (!home) return;
    const isHome = currentKey === HOME_KEY;
    if (isHome) {
      home.dataset.active = '';
      home.setAttribute('aria-current', 'page');
    } else {
      delete home.dataset.active;
      home.removeAttribute('aria-current');
    }
  }

  // ── 增删改 ──────────────────────────────────────────────
  /** 到顶就丢最旧的非固定标签：裁掉的那个既点不到也关不掉，留着只是个幽灵 */
  function capTabs(): void {
    for (let i = 0; i < tabs.length && tabs.length > MAX_TABS; i++) {
      const tab = tabs[i];
      if (!tab || tab.pinned || tab.key === activeKey || tab.key === currentKey) continue;
      tabs.splice(i, 1);
      i--; // 下一颗补位，光标留在原处
    }
  }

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
    } else {
      // 新标签紧跟当前标签；当前在固定组里就落到固定组之后，别插进固定区
      let insertAt = at + 1;
      while (tabs[insertAt]?.pinned) insertAt++;
      tabs.splice(insertAt, 0, tab);
    }

    capTabs();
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

  /**
   * 批量关闭时保留固定标签 —— 和浏览器习惯一致。
   *
   * 只有在「你正待在被关掉的标签上」时才需要跳走。
   * 首页 / 归档 / 关于我这些页面本来就不在任何标签里，
   * 在那儿关标签只该改栏，不该顺手把人带到别的页面去。
   */
  function keepOnly(keep: (tab: Tab, index: number) => boolean, fallbackKey: string): void {
    const wasOnTab = tabs.some((tab) => tab.key === currentKey);
    tabs = tabs.filter((tab, index) => tab.pinned || keep(tab, index));

    if (tabs.some((tab) => tab.key === activeKey)) {
      save();
      render();
      return;
    }

    // 不在标签上：清掉高亮就够，页面原地不动
    if (!wasOnTab) {
      activeKey = '';
      save();
      render();
      return;
    }

    // 当前页被关掉了：落到目标标签上，没有就回首页
    const target = tabs.find((tab) => tab.key === fallbackKey) ?? null;
    activeKey = target?.key ?? '';
    save();
    render();
    location.href = target?.key ?? HOME_KEY;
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

  /** 当前页才是「刷新」；MPA 换不掉后台页，所以别的标签只能切过去（文案照实写） */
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
  /** 打开菜单的那颗标签：Esc 收起时把焦点还回去 */
  let menuAnchor: HTMLElement | null = null;

  /** 收起；restoreFocus 只在「键盘关的」时为真，鼠标点走时焦点跟着点的那儿 */
  function hideMenu(restoreFocus = false): void {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (restoreFocus === true) menuAnchor?.focus({ preventScroll: true });
  }

  /** 可选项（跳过分隔线与禁用项），上下键就在这串里循环 */
  function menuItems(): HTMLButtonElement[] {
    return menu
      ? [...menu.querySelectorAll<HTMLButtonElement>('.tab-menu-item:not(:disabled)')]
      : [];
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
        line.setAttribute('role', 'separator');
        fragment.append(line);
        continue;
      }

      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tab-menu-item';
      button.textContent = entry.label ?? '';
      button.disabled = !!entry.disabled;
      /* 菜单用「一个 Tab 停靠点 + 方向键移动」的常规键盘模型，所以菜单项不进 Tab 序列 */
      button.tabIndex = -1;
      button.setAttribute('role', 'menuitem');
      button.addEventListener('click', () => {
        // 收起时把焦点交回标签：菜单一藏，焦点不能跟着掉进 body
        hideMenu(true);
        entry.run?.();
      });
      fragment.append(button);
    }

    menu.replaceChildren(fragment);
  }

  function openMenu(x: number, y: number, key: string, item: HTMLElement): void {
    const index = tabs.findIndex((tab) => tab.key === key);
    const tab = tabs[index];
    if (!tab) return;

    const hasLeft = tabs.slice(0, index).some((entry) => !entry.pinned);
    const hasRight = tabs.slice(index + 1).some((entry) => !entry.pinned);

    buildMenu([
      { label: key === currentKey ? '刷新' : '打开', run: () => refreshTab(key) },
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

    menuAnchor = item.querySelector<HTMLElement>('.tab-link');
    menuItems()[0]?.focus({ preventScroll: true });
  }

  /* 菜单焦点：上下循环、Home / End 跳两端、Esc 收起并还焦点、Tab 直接收 */
  menu?.addEventListener('keydown', (event) => {
    const items = menuItems();
    const at = items.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === 'Escape') {
      event.preventDefault();
      hideMenu(true);
      return;
    }

    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step !== 0 && items.length > 0) {
      event.preventDefault();
      items[(at + step + items.length) % items.length]?.focus();
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      (event.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
      return;
    }

    if (event.key === 'Tab') hideMenu();
  });

  // ── 拖动排序（只在同组内换位） ──────────────────────────
  /**
   * 轴感知的拖拽：横排沿 x、竖排沿 y，其余逻辑完全同一套。
   *
   * 手势判定始终是「主轴位移压过副轴」，所以横排里竖着划、竖排里横着划都不抢手势；
   * 竖排的纵向滑动仍归浏览器滚动（轨道是 `touch-action: pan-y`），
   * 鼠标没有滚动手势，纵向拖拽照常成立。
   */
  function bindDrag(axis: 'x' | 'y'): void {
    const along = axis === 'x';

    /** 指针在主轴上的位置 */
    const at = (event: PointerEvent) => (along ? event.clientX : event.clientY);
    /** 指针在副轴上的位置 */
    const aside = (event: PointerEvent) => (along ? event.clientY : event.clientX);
    /** 一个盒子的主轴起点 / 尺寸 / 布局偏移（不含量在跑的补间） */
    const lead = (rect: DOMRect) => (along ? rect.left : rect.top);
    const span = (element: HTMLElement) => (along ? element.offsetWidth : element.offsetHeight);
    const offset = (element: HTMLElement) => (along ? element.offsetLeft : element.offsetTop);
    const shift = (delta: number) =>
      along ? `translate3d(${delta}px, 0, 0)` : `translate3d(0, ${delta}px, 0)`;

    let drag: {
      item: HTMLElement;
      pointerId: number;
      startAlong: number;
      startAside: number;
      active: boolean;
      /** 同组兄弟标签，按下时取一次就够，避免每帧查 DOM */
      siblings: HTMLElement[];
      /** 指针相对标签主轴起点的偏移，拖动时保持抓取点跟手 */
      grab: number;
    } | null = null;

    // 一帧只量一次布局：pointermove 高频触发，直接在回调里量会疯狂强制重排
    let frame = 0;
    let pending = 0;

    const sameGroup = (element: Element, pinned: boolean) =>
      element.hasAttribute('data-pinned') === pinned;

    /**
     * FLIP：量旧位 → 改 DOM → 量新位 → 用位移差补间。
     * 位移取「视觉位 - 布局位」，拖动途中连续换位也能从当前画面接着滑，不会跳。
     */
    function reorder(items: HTMLElement[], skip: HTMLElement | null, apply: () => void): void {
      const before = items.map((element) => lead(element.getBoundingClientRect()));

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
        if (from === undefined) return;

        const delta = from - lead(element.getBoundingClientRect());
        if (Math.abs(delta) < 0.5) return;
        element.animate([{ transform: shift(delta) }, { transform: 'none' }], {
          duration: 180,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
        });
      });
    }

    function moveTo(position: number): void {
      if (!drag) return;
      const { item, grab, siblings } = drag;

      /* 用 offset* 而不是 getBoundingClientRect 算中线：
         后者含正在跑的补间位移，拿它算会在动画期间来回抖。
         指针减去轨道的 rect 得到的是「内容坐标」，竖排滚到一半也对得上 */
      const pointer = position - lead(strip.getBoundingClientRect());
      const center = span(item) / 2 + pointer - grab;

      const next = siblings.find((sibling) => center < offset(sibling) + span(sibling) / 2);
      if (next) {
        if (item.nextElementSibling !== next) {
          reorder(siblings, item, () => strip.insertBefore(item, next));
        }
      } else {
        // 落在同组最后一个之后：插到它后面，固定组的分隔线会被顺势推开
        const last = siblings[siblings.length - 1];
        if (last && last.nextElementSibling !== item) reorder(siblings, item, () => last.after(item));
      }

      // 换位后布局偏移变了，重算一次，标签才能始终贴着指针
      item.style.transform = shift(pointer - (offset(item) + grab));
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
        startAlong: at(event),
        startAside: aside(event),
        active: false,
        siblings: Array.from(strip.querySelectorAll<HTMLElement>('.tab-item')).filter(
          (element) => element !== item && sameGroup(element, pinned),
        ),
        grab: at(event) - lead(item.getBoundingClientRect()),
      };
    });

    window.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointerId) return;

      const delta = at(event) - drag.startAlong;
      const asideDelta = aside(event) - drag.startAside;

      if (!drag.active) {
        // 主轴没压过副轴就不动：横排把竖向手势留给页面滚动，竖排把横向手势让开
        if (Math.abs(delta) < 6 || Math.abs(delta) <= Math.abs(asideDelta)) return;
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
      pending = at(event);
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        moveTo(pending);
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

      const visual = lead(item.getBoundingClientRect());
      item.style.transform = '';
      if (active) {
        // 松手：让标签从指针位置滑回自己的槽位，别直接瞬移
        const delta = visual - lead(item.getBoundingClientRect());
        if (Math.abs(delta) > 0.5) {
          item.animate([{ transform: shift(delta) }, { transform: 'none' }], {
            duration: 170,
            easing: 'cubic-bezier(0.2, 0, 0, 1)',
          });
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
  /* <a> 默认可拖：长按会拉起原生拖拽，把 pointer 手势 cancel 掉。
     两种方向都不想要它，所以挂在这儿而不是 drag 里 */
  strip.addEventListener('dragstart', (event) => event.preventDefault());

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
    openMenu(event.clientX, event.clientY, item.dataset.key ?? '', item);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!menu || menu.hidden) return;
    if (event.target instanceof Node && menu.contains(event.target)) return;
    hideMenu();
  });
  window.addEventListener('blur', () => hideMenu());
  window.addEventListener('resize', () => hideMenu());

  /* 方向挂在 dock 上（nav 自己没有这个属性）：拖拽沿主轴走，两种方向都注册 */
  const dock = bar.closest<HTMLElement>('[data-tab-sticky]');
  bindDrag(dock?.dataset.orientation === 'vertical' ? 'y' : 'x');

  // ── 吸顶 ────────────────────────────────────────────────
  /* 外壳负责 sticky，这里只判断「确实吸住了」，好换成实色底 + 投影 */
  const sticky = dock && dock.dataset.tabSticky !== 'false' ? dock : null;
  let stickyFrame = 0;

  /**
   * top 现读现比，不缓存 —— `--navbar-offset` 会随导航收起归零，
   * 缓存一次就会在下滑收起后提前 72px 判成吸住（实色底、投影早亮一截）。
   * 反正每帧都在量 rect，多读一次 computedStyle 不会更贵。
   */
  function syncSticky(): void {
    if (!sticky) return;
    const top = Number.parseFloat(getComputedStyle(sticky).top) || 0;
    sticky.classList.toggle('is-stuck', sticky.getBoundingClientRect().top <= top + 0.5);
  }

  function scheduleSticky(): void {
    if (stickyFrame) return;
    stickyFrame = requestAnimationFrame(() => {
      stickyFrame = 0;
      syncSticky();
    });
  }

  if (sticky) {
    window.addEventListener('scroll', scheduleSticky, { passive: true });
    window.addEventListener('resize', scheduleSticky);
  }

  // ── 启动 ────────────────────────────────────────────────
  if (menu && menu.parentElement !== document.body) document.body.append(menu);

  read();
  capTabs();

  if (bar.hasAttribute('data-track')) {
    ensureTab(currentKey, pageTitle());
    activeKey = currentKey;
  } else {
    /* 非文章页（含首页）：栏还在，但不新增标签、也不点亮任何标签。
       首页不清的话，上次读到的那篇会跟着 home 按钮一起亮着 */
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

    /* 从别的页面点首页按钮回来：落到首页约 63% 的内容区 */
    const homeRatio = Number(sessionStorage.getItem(HOME_SCROLL_KEY));
    if (Number.isFinite(homeRatio) && homeRatio > 0) {
      sessionStorage.removeItem(HOME_SCROLL_KEY);
      if (currentKey === HOME_KEY) restoreHomeScroll(homeRatio);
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
