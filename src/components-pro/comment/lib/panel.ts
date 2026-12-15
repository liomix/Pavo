/**
 * 评论面板的控制器：把「打开哪条线程、拉数据、画出来、发出去」串起来。
 *
 * 只做编排，细节都在别处：网络在 `api.ts`、结构在 `render.ts`、
 * 文案在 `body.ts`/`time.ts`、身份在 `identity.ts`、缓存在 `threads.ts`。
 *
 * 组件之间不互相 import，只派事件：
 *   收：comment:open（subject）、comment:submit、comment:identity-change、comment:identity-cancelled
 *   发：comment:need-identity、comment:created、comment:failed
 */
import { commentService, messageOf } from './api';
import { parseBody } from './body';
import { groupComments, type CommentView } from './group';
import { readIdentity } from './identity';
import { isMine, rememberMine } from './own';
import { paint, scrollToLatest, scrollerOf, setViewState } from './render';
import { dropOutgoing, patchThread, readThread } from './threads';
import { formatCommentTime } from './time';
import type { Comment, CommentDraft, Subject } from './types';

/** 首屏一页；后端上限 100，这里按「一屏够看」取 */
const PAGE_SIZE = 30;
/** 离顶部这么近就认为「要更早的」 */
const LOAD_MORE_THRESHOLD = 48;

interface PendingSubmit {
  /** 抓在手里：发送是异步的，中途可能切了线程 */
  subject: Subject;
  body: string;
  parentId: string | null;
  idempotencyKey: string;
  localId: string;
}

const toView = (comment: Comment, thread: Comment[]): CommentView => {
  const { parts, images } = parseBody(comment.body);
  const parent = comment.parentId ? thread.find((item) => item.id === comment.parentId) : undefined;

  return {
    id: comment.id,
    author: comment.author,
    parts,
    images,
    time: formatCommentTime(comment.createdAt),
    own: isMine(comment.subject, comment.id),
    parentId: comment.parentId,
    status: comment.status,
    ...(parent
      ? {
          replyTo: {
            author: parent.author.name,
            text: parseBody(parent.body)
              .parts.map((part) => (part.kind === 'text' ? part.text : `[${part.title}]`))
              .join('')
              .slice(0, 60),
          },
        }
      : {}),
  };
};

export function mountCommentPanel(root: HTMLElement): () => void {
  let currentSubject: Subject | null = null;

  /* 面板根节点不滚：真正滚动、真正挂状态的是里面那条轨道 */
  const scroller = scrollerOf(root);

  /* 待发的那条在等身份：填完身份回来接着发 */
  let awaitingIdentity: PendingSubmit | null = null;
  /* 失败重试要复用同一个幂等键，否则会变成两条 */
  const pending = new Map<string, PendingSubmit>();

  const isCurrent = (subject: Subject) => subject === currentSubject;

  const render = () => {
    const state = readThread(currentSubject ?? '');
    const views = [
      ...state.items.map((comment) => toView(comment, state.items)),
      ...state.outgoing,
    ];

    if (views.length > 0) {
      paint(root, groupComments(views));
      return;
    }

    /* idle 是「还没开口问过」，不显示任何文案 —— 否则打开抽屉会先闪一下「还没有评论」 */
    if (state.status === 'loading') setViewState(root, 'loading');
    else if (state.status === 'error') setViewState(root, 'error', state.message);
    else if (state.status === 'ready') setViewState(root, 'empty');
    else setViewState(root, 'idle');
  };

  /* ---------------- 读 ---------------- */

  const load = async (subject: Subject) => {
    patchThread(subject, { status: 'loading', message: undefined });
    if (isCurrent(subject)) render();

    try {
      const page = await commentService.list(subject, { limit: PAGE_SIZE });
      /* 服务端是「新的在前」，聊天要「旧的在上」，翻过来一次存好 */
      patchThread(subject, { items: [...page.items].reverse(), cursor: page.nextCursor, status: 'ready' });
    } catch (error) {
      patchThread(subject, { status: 'error', message: messageOf(error, '评论没加载出来') });
    }

    if (isCurrent(subject)) {
      render();
      scrollToLatest(root);
    }
  };

  const loadMore = async () => {
    const subject = currentSubject;
    if (!subject) return;
    const state = readThread(subject);
    if (!state.cursor || state.status === 'loading') return;

    patchThread(subject, { status: 'loading' });

    try {
      const page = await commentService.list(subject, { cursor: state.cursor, limit: PAGE_SIZE });
      const earlier = [...page.items].reverse();

      /* 插到顶部会把内容往下推；先把高度差补进 scrollTop，视线才不会跳 */
      const before = scroller.scrollHeight;
      patchThread(subject, { items: [...earlier, ...readThread(subject).items], cursor: page.nextCursor, status: 'ready' });

      if (!isCurrent(subject)) return;
      render();
      scroller.scrollTop += scroller.scrollHeight - before;
    } catch (error) {
      patchThread(subject, { status: 'error', message: messageOf(error, '更早的评论没加载出来') });
      if (isCurrent(subject)) render();
    }
  };

  /* ---------------- 写 ---------------- */

  const send = async (task: PendingSubmit) => {
    const { subject, localId } = task;

    const identity = readIdentity();
    if (!identity) {
      awaitingIdentity = task;
      document.dispatchEvent(new CustomEvent('comment:need-identity'));
      return;
    }

    /* 重试：把状态打回待确认，让人看得出「又在发了」 */
    patchThread(subject, {
      outgoing: readThread(subject).outgoing.map((item) =>
        item.id === localId ? { ...item, delivery: 'pending' } : item,
      ),
    });
    if (isCurrent(subject)) render();

    const draft: CommentDraft = {
      body: task.body,
      parentId: task.parentId,
      idempotencyKey: task.idempotencyKey,
    };

    try {
      const created = await commentService.create(subject, draft, identity);
      rememberMine(subject, created.id, created.deleteToken);
      pending.delete(localId);

      if (created.status === 'approved') {
        /* 自动审核开着：直接并进正式列表，badge 都不用挂 */
        dropOutgoing(subject, localId);
        patchThread(subject, { items: [...readThread(subject).items, created] });
      } else {
        /* 默认路径：后端待审核，公开列表不会返回它 —— 只能留在本地并标明 */
        patchThread(subject, {
          outgoing: readThread(subject).outgoing.map((item) =>
            item.id === localId
              ? { ...item, id: created.id, delivery: 'pending', time: formatCommentTime(created.createdAt) }
              : item,
          ),
        });
      }

      if (isCurrent(subject)) {
        render();
        scrollToLatest(root, true);
      }

      document.dispatchEvent(
        new CustomEvent('comment:created', { detail: { subject, id: created.id } }),
      );
    } catch (error) {
      patchThread(subject, {
        outgoing: readThread(subject).outgoing.map((item) =>
          item.id === localId ? { ...item, delivery: 'failed' } : item,
        ),
      });

      if (isCurrent(subject)) render();
      document.dispatchEvent(
        new CustomEvent('comment:failed', { detail: { subject, message: messageOf(error) } }),
      );
    }
  };

  /** 底栏把输入框里的东西交过来；父级回复暂不暴露 */
  const submit = (body: string, parentId: string | null = null) => {
    const text = body.trim();
    if (!text || !currentSubject) return;

    const identity = readIdentity();
    const view: CommentView = {
      id: `local-${crypto.randomUUID()}`,
      author: { name: identity?.name ?? '我', website: '', isOwner: true },
      ...parseBody(text),
      time: formatCommentTime(new Date().toISOString()),
      own: true,
      parentId,
      delivery: 'pending',
    };

    const task: PendingSubmit = {
      subject: currentSubject,
      body: text,
      parentId,
      idempotencyKey: crypto.randomUUID(),
      localId: view.id,
    };

    pending.set(task.localId, task);
    patchThread(task.subject, { outgoing: [...readThread(task.subject).outgoing, view] });
    render();
    scrollToLatest(root, true);

    void send(task);
  };

  /* ---------------- 事件 ---------------- */

  const onOpen = (event: Event) => {
    const subject = (event as CustomEvent<{ subject?: Subject }>).detail?.subject;
    if (!subject) return;

    currentSubject = subject;
    root.dataset.subject = subject;

    /* 有缓存就先画出来，再后台刷新：切来切去不该看到空态闪一下 */
    render();
    if (readThread(subject).items.length > 0) scrollToLatest(root);

    void load(subject);
  };

  const onSubmit = (event: Event) => {
    const detail = (event as CustomEvent<{ body: string; parentId?: string | null }>).detail;
    if (detail) submit(detail.body, detail.parentId ?? null);
  };

  const onIdentityChange = () => {
    if (!awaitingIdentity) return;

    const task = awaitingIdentity;
    awaitingIdentity = null;
    void send(task);
  };

  const onIdentityCancelled = () => {
    const task = awaitingIdentity;
    awaitingIdentity = null;
    if (!task) return;

    /* 身份没填就没发出去：那条气泡留着但标成失败，点一下能捡回来 */
    patchThread(task.subject, {
      outgoing: readThread(task.subject).outgoing.map((item) =>
        item.id === task.localId ? { ...item, delivery: 'failed' } : item,
      ),
    });
    if (isCurrent(task.subject)) render();
  };

  /* 点失败的那条：原样重发（幂等键不变，服务端不会记成两条） */
  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    const row = target?.closest<HTMLElement>('[data-comment-id].is-failed');
    const id = row?.dataset.commentId;
    if (!id) return;

    const task = pending.get(id);
    if (task) void send(task);
  };

  const onScroll = () => {
    if (scroller.scrollTop <= LOAD_MORE_THRESHOLD) void loadMore();
  };

  root.addEventListener('click', onClick);
  scroller.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('comment:open', onOpen);
  document.addEventListener('comment:submit', onSubmit);
  document.addEventListener('comment:identity-change', onIdentityChange);
  document.addEventListener('comment:identity-cancelled', onIdentityCancelled);

  return () => {
    root.removeEventListener('click', onClick);
    scroller.removeEventListener('scroll', onScroll);
    document.removeEventListener('comment:open', onOpen);
    document.removeEventListener('comment:submit', onSubmit);
    document.removeEventListener('comment:identity-change', onIdentityChange);
    document.removeEventListener('comment:identity-cancelled', onIdentityCancelled);
  };
}
