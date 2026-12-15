import type { Post } from '@/lib/posts';
import type { CoverConfig } from '@/config/cover';
import { imageQueries } from './keywords';

/** 还没拿到外链图（或搜不到）时展示的默认封面 */
export const FALLBACK_COVER = '/images/post-cover/default.png';

export interface RemoteCoverHint {
  slug: string;
  /** 运行时聚合搜索用的关键词组（按优先级排好） */
  queries: string[];
}

export interface CoverResolution {
  /** 立即渲染的封面地址；undefined = 不要封面（首页渲染纯文字卡片） */
  src?: string;
  /** 有值时页面加载完后由客户端脚本搜索外链图并替换 src */
  remote?: RemoteCoverHint;
}

/**
 * 封面只做同步决策，不在构建 / SSR 阶段发网络请求：
 *   none   → 不要封面（首页渲染纯文字卡片）
 *   custom → 直接用 src
 *   remote → 先给默认封面，同时带上关键词线索交给运行时替换
 */
export function resolvePostCover(post: Post): CoverResolution {
  const cover: CoverConfig = post.data.cover;

  switch (cover.mode) {
    case 'none':
      return {};
    case 'custom':
      return { src: cover.src };
    case 'remote': {
      const customQuery = cover.query?.trim();
      const queries = customQuery
        ? [...new Set([customQuery, ...imageQueries(post)])]
        : imageQueries(post);

      return {
        src: FALLBACK_COVER,
        remote: { slug: post.id, queries },
      };
    }
  }
}
