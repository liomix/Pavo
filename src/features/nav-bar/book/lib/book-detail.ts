import type { ShelfBook } from './types';

/**
 * 图书详情弹窗的行为层（唯一一份）：
 * 书架脚本把一本 ShelfBook 传进来，这里负责填字段、开合 dialog、量单行滚动文字。
 *
 * dialog 本体在 BookDetail.astro：原生 <dialog>，遮罩 / Esc / 焦点陷阱都交给浏览器；
 * 滚动锁照全站约定给 ::backdrop 与滚动区各自 contain，不碰 html/body 的 overflow。
 */

const DIALOG_SELECTOR = '[data-book-detail]';

let wired = false;
let dialog: HTMLDialogElement | null = null;
let marqueeLines: HTMLElement[] = [];
let measureFrame = 0;

/** 单行文本超宽时循环滚动：轨道里两份同样文字，滚过「一份宽」正好接上 */
function measureLine(line: HTMLElement): void {
  const content = line.querySelector<HTMLElement>('.marquee-track > span');
  if (!content) return;

  const gap = Number.parseFloat(getComputedStyle(content).paddingRight) || 0;
  const textWidth = content.offsetWidth - gap;
  const over = textWidth > line.clientWidth + 1;

  line.classList.toggle('is-scrolling', over);
  if (!over) return;

  line.style.setProperty('--marquee-shift', `-${content.offsetWidth}px`);
  line.style.setProperty(
    '--marquee-dur',
    `${Math.max(6, content.offsetWidth / 26).toFixed(1)}s`,
  );
}

function scheduleMeasure(): void {
  cancelAnimationFrame(measureFrame);
  measureFrame = requestAnimationFrame(() => {
    measureFrame = 0;
    for (const line of marqueeLines) measureLine(line);
  });
}

export function initBookDetail(): void {
  if (wired) return;
  dialog = document.querySelector<HTMLDialogElement>(DIALOG_SELECTOR);
  if (!dialog) return;
  wired = true;

  marqueeLines = [...dialog.querySelectorAll<HTMLElement>('[data-marquee]')];

  dialog.querySelector('[data-detail-close]')?.addEventListener('click', () => dialog?.close());
  // 点遮罩关闭：点内容区时 target 是子元素，不会误触
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog?.close();
  });

  // 字体、图片加载完宽度会变，再量一次；组件隐藏/显示（dialog 开合）也重新量
  const observer = new ResizeObserver(scheduleMeasure);
  for (const line of marqueeLines) observer.observe(line);
  if (document.fonts) void document.fonts.ready.then(scheduleMeasure);
}

function setMarqueeText(line: HTMLElement | null, text: string): void {
  if (!line) return;
  for (const span of line.querySelectorAll('.marquee-track > span')) {
    span.textContent = text;
  }
}

export function openBookDetail(book: ShelfBook): void {
  initBookDetail();
  if (!dialog) return;

  const pick = <T extends HTMLElement>(selector: string) =>
    dialog!.querySelector<T>(selector);

  setMarqueeText(pick('[data-marquee="title"]'), book.title);

  const authorField = pick('[data-detail-author]');
  if (authorField) {
    authorField.hidden = !book.author;
    setMarqueeText(pick('[data-marquee="author"]'), book.author);
  }

  const wordsField = pick('[data-detail-words]');
  if (wordsField) {
    wordsField.hidden = !book.wordsText;
    const value = pick('[data-detail-words-value]');
    if (value) value.textContent = book.wordsText;
  }

  const scoreField = pick('[data-detail-score]');
  if (scoreField) {
    scoreField.hidden = !book.scoreText;
    const label = pick('[data-detail-score-label]');
    if (label) label.textContent = book.ratingLabel || '评分';
    const value = pick('[data-detail-score-value]');
    if (value) value.textContent = book.scoreText;
  }

  const intro = pick('[data-detail-intro]');
  if (intro) {
    intro.hidden = !book.intro;
    intro.textContent = book.intro;
  }

  const blur = pick('[data-detail-blur]');
  if (blur) {
    blur.style.backgroundImage = book.cover ? `url(${JSON.stringify(book.cover)})` : 'none';
  }

  const cover = pick<HTMLImageElement>('[data-detail-cover]');
  const coverBlank = pick('[data-detail-cover-blank]');
  if (cover && coverBlank) {
    if (book.cover) {
      cover.src = book.cover;
      cover.alt = book.title;
      cover.hidden = false;
      coverBlank.hidden = true;
    } else {
      cover.removeAttribute('src');
      cover.hidden = true;
      coverBlank.hidden = false;
    }
  }

  if (!dialog.open) dialog.showModal();
  scheduleMeasure();
}
