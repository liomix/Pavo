/**
 * 线程缓存：一个页面只有一条抽屉，但每条动态是一个线程，来回切要能秒开。
 *
 * 分两摞：
 *   items    服务端已批准的评论，旧的在前（聊天顺序），游标指向更早的一页；
 *   outgoing 自己刚发、还在等审核的那几条 —— 服务端不会把它们放进列表，
 *            所以只能留在本地，否则「我明明发了」会变成一条都没有。
 *
 * 存在内存里就够了：刷新页面等于重新问服务端，而待审核本来就不该被读到。
 */
import type { Comment } from './types';
import type { CommentView } from './group';

export type ThreadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ThreadState {
  /** 已批准，旧 → 新 */
  items: Comment[];
  /** 本地待确认 / 已提交待审核，永远排在最后 */
  outgoing: CommentView[];
  /** 更早一页的游标；null 表示到底了 */
  cursor: string | null;
  status: ThreadStatus;
  message?: string;
}

const threads = new Map<string, ThreadState>();

const blank = (): ThreadState => ({ items: [], outgoing: [], cursor: null, status: 'idle' });

export const readThread = (subject: string): ThreadState => threads.get(subject) ?? blank();

export const patchThread = (subject: string, patch: Partial<ThreadState>): ThreadState => {
  const next = { ...readThread(subject), ...patch };
  threads.set(subject, next);
  return next;
};

/** 发送成功后：把乐观条目从 outgoing 里摘掉（正式的那条由下一次列表刷新带回来） */
export const dropOutgoing = (subject: string, id: string) =>
  patchThread(subject, { outgoing: readThread(subject).outgoing.filter((item) => item.id !== id) });
