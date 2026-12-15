/**
 * 渲染：唯一往滚动轨道里塞节点的地方。
 *
 * 结构来自 `TgStyleList.astro` 里的 `<template data-comment-row>` —— 一份原型，
 * 结构与样式在同一个文件里，改版时不会出现「样式改了、JS 还在拼旧标签」。
 * 这里只做三件事：克隆、填字段、按条件开关（引用块 / 图集 / 待审核 / 失败）。
 *
 * 文本一律走 textContent：评论是外人写的，任何拼字符串的路子都是 XSS 的入口。
 */
import type { CommentPart } from './body';
import type { CommentRow } from './group';
import { initialOf } from './group';

const TEMPLATE = 'template[data-comment-row]';

const cloneRow = (): HTMLElement => {
  const template = document.querySelector<HTMLTemplateElement>(TEMPLATE);
  const fragment = template?.content.cloneNode(true) as DocumentFragment | undefined;
  const row = fragment?.firstElementChild as HTMLElement | undefined;
  if (!row) throw new Error('评论行模板缺失：TgStyleList 没有渲染');
  return row;
};

const fillContent = (box: HTMLElement, parts: CommentPart[]) => {
  box.replaceChildren();

  for (const part of parts) {
    if (part.kind === 'text') {
      box.append(document.createTextNode(part.text));
      continue;
    }

    const emoji = document.createElement('img');
    emoji.className = 'comment-emoji';
    emoji.src = part.src;
    emoji.alt = part.title;
    emoji.loading = 'lazy';
    emoji.decoding = 'async';
    box.append(emoji);
  }
};

const fillPhotos = (box: HTMLElement, images: string[]) => {
  box.replaceChildren();
  box.hidden = images.length === 0;
  if (images.length === 0) return;

  box.classList.add(`comment-photos--${Math.min(images.length, 4)}`);
  for (const src of images.slice(0, 4)) {
    const image = document.createElement('img');
    image.src = src;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    box.append(image);
  }
};

export function createRow({ comment, head, tail, shade }: CommentRow): HTMLElement {
  const row = cloneRow();

  row.dataset.commentId = comment.id;
  row.classList.add(comment.own ? 'comment-row--out' : 'comment-row--in');
  row.classList.toggle('is-head', head);
  row.classList.toggle('is-tail', tail);

  /* 头像：有图用图，没有就用昵称首字 + 那套渐变 */
  const avatar = row.querySelector<HTMLElement>('.comment-avatar');
  if (avatar) {
    avatar.classList.add(`comment-avatar--${shade}`);
    const image = avatar.querySelector<HTMLImageElement>('img');
    const initial = avatar.querySelector<HTMLElement>('[data-initial]');
    if (image && comment.avatar) {
      image.src = comment.avatar;
      image.hidden = false;
      if (initial) initial.hidden = true;
    } else if (initial) {
      initial.textContent = initialOf(comment.author.name);
      initial.hidden = false;
      if (image) image.hidden = true;
    }
  }

  /* 昵称：同组只在第一条出现，自己发的从不显示（聊天软件都这样） */
  const author = row.querySelector<HTMLElement>('.comment-author');
  if (author) {
    author.textContent = comment.author.name;
    author.classList.add(`comment-author--${shade}`);
    author.hidden = comment.own || !head;

    /* 站长：名字后面挂一个不抢眼的标记 */
    if (comment.author.isOwner && !author.hidden) {
      const badge = document.createElement('span');
      badge.className = 'comment-owner';
      badge.textContent = '站长';
      author.append(badge);
    }
  }

  const bubble = row.querySelector<HTMLElement>('.comment-bubble');

  const quote = row.querySelector<HTMLElement>('.comment-quote');
  if (quote) {
    quote.hidden = !comment.replyTo;
    if (comment.replyTo) {
      const name = quote.querySelector('.comment-quote-name');
      const text = quote.querySelector('.comment-quote-text');
      if (name) name.textContent = comment.replyTo.author;
      if (text) text.textContent = comment.replyTo.text;
    }
  }

  const content = row.querySelector<HTMLElement>('.comment-text');
  if (content) fillContent(content, comment.parts);

  const photos = row.querySelector<HTMLElement>('.comment-photos');
  if (photos) {
    fillPhotos(photos, comment.images);
    bubble?.classList.toggle('comment-bubble--photo', comment.images.length > 0);
  }

  const time = row.querySelector<HTMLElement>('.comment-time');
  if (time) time.textContent = comment.time;

  const status = row.querySelector<HTMLElement>('.comment-status');
  if (status) {
    const failed = comment.delivery === 'failed';
    const rejected = comment.status === 'rejected' || comment.status === 'spam';
    const pending = comment.delivery === 'pending' || comment.status === 'pending';
    const kind = failed || rejected ? 'error' : pending ? 'pending' : null;

    status.hidden = !kind;
    status.classList.toggle('comment-status--failed', kind === 'error');

    if (kind) {
      const icon = document.createElement('img');
      icon.src =
        kind === 'pending'
          ? '/images/comment/panel-time.svg'
          : '/images/comment/panel-comment-error.svg';
      icon.alt = kind === 'pending' ? '待审核' : failed ? '发送失败，点一下重发' : '评论未通过';
      icon.loading = 'lazy';
      icon.decoding = 'async';
      status.replaceChildren(icon);
    }

    if (failed) row.classList.add('is-failed');
  }

  return row;
}

/** 轨道上那块真的能滚的元素；root 是整块面板，滚动与状态都归它 */
export const scrollerOf = (root: HTMLElement): HTMLElement =>
  root.querySelector<HTMLElement>('[data-comment-list]') ?? root;

/** 一屏的滚动状态由轨道上的 data-state 驱动，CSS 决定显示哪一块 */
export type ViewState = 'idle' | 'loading' | 'ready' | 'empty' | 'error';

export function setViewState(root: HTMLElement, state: ViewState, message?: string): void {
  const scroller = scrollerOf(root);
  scroller.dataset.state = state;

  /* 错误态也用 EmptyState 渲染文案，消息落在它的说明里 */
  const slot = scroller.querySelector<HTMLElement>(
    '[data-state-block="error"] .empty-state-desc',
  );
  if (slot && message) slot.textContent = message;
}

export function paint(root: HTMLElement, rows: CommentRow[]): void {
  const list = root.querySelector<HTMLElement>('[data-comment-rows]');
  if (!list) return;

  list.replaceChildren(...rows.map(createRow));
  list.hidden = rows.length === 0;
  setViewState(root, rows.length === 0 ? 'empty' : 'ready');
}

export function appendRow(root: HTMLElement, row: CommentRow, isNew = true): HTMLElement {
  const list = root.querySelector<HTMLElement>('[data-comment-rows]');
  const element = createRow(row);
  if (isNew) element.classList.add('is-new');
  list?.append(element);
  if (list) list.hidden = false;
  setViewState(root, 'ready');
  return element;
}

/** 掏出一条评论在列表里对应的节点（重试、失败标记都要找它） */
export const rowOf = (root: HTMLElement, id: string) =>
  root.querySelector<HTMLElement>(`[data-comment-rows] [data-comment-id="${CSS.escape(id)}"]`);

export const scrollToLatest = (root: HTMLElement, smooth = false) => {
  const scroller = scrollerOf(root);
  scroller.scrollTo({ top: scroller.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
};
