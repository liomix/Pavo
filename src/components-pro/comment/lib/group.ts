/**
 * 分组：谁和谁是「连着说的」，决定昵称与头像露在哪一条上。
 *
 * 这部分是纯计算 —— 服务端渲染、客户端追加、乐观更新都走同一份，
 * 否则同一条评论在「刚发出去」和「刷新之后」会长得不一样。
 */

import type { CommentPart } from './body';

export interface CommentView {
  id: string;
  author: { name: string; website: string; isOwner: boolean };
  /** 头像地址；后端不返回，留给以后「自己发的用自己的头像」这类扩展 */
  avatar?: string;
  /** 气泡里的片段与附图，由 `body.ts` 解析好再进来 */
  parts: CommentPart[];
  images: string[];
  /** 已格式化好的时间 */
  time: string;
  /** 自己发的：靠右、绿气泡 */
  own: boolean;
  parentId: string | null;
  /** 引用回复时被引用的那一条 */
  replyTo?: { author: string; text: string };
  /** 服务端还没确认 / 确认失败，只有自己看得到 */
  delivery?: 'pending' | 'failed';
  /** 服务端审核状态；只有要显示非通过状态时才需要 */
  status?: string;
}

export interface CommentRow {
  comment: CommentView;
  /** 同一个人连发的第一条：露昵称 */
  head: boolean;
  /** 同一个人连发的最后一条：露头像 */
  tail: boolean;
  /** 用第几套配色（头像渐变与昵称颜色一一对应） */
  shade: number;
}

const hashOf = (value: string) => {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash = Math.imul(hash ^ value.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
};

/** 同一个名字永远同一种配色；只有 4 套，跟 CSS 里的 comment-avatar--0..3 对齐 */
export const shadeOf = (name: string) => hashOf(name) % 4;

export const initialOf = (name: string) => (Array.from(name.trim())[0] ?? '?').toUpperCase();

export function groupComments(comments: CommentView[]): CommentRow[] {
  const sameAs = (self: CommentView, other: CommentView | undefined) =>
    other !== undefined && other.author.name === self.author.name && other.own === self.own;

  return comments.map((comment, index) => ({
    comment,
    head: !sameAs(comment, comments[index - 1]),
    tail: !sameAs(comment, comments[index + 1]),
    shade: shadeOf(comment.author.name),
  }));
}
