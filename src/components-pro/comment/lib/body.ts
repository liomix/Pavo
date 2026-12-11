/**
 * 把后端存的 Markdown 源翻成气泡里的东西。
 *
 * 后端只存源，不存 HTML（见 openapi 的 CreateCommentRequest）：表情是
 * `:huoying/hy-1:` 短码、图片是 `![](url)`。这么存的好处是素材换目录了
 * 老评论也不会烂 —— 短码由读的人现解析。
 *
 * 这里刻意不做完整 Markdown：评论里九成是纯文本 + 表情 + 图，
 * 真上解析器反而要处理一堆「为什么我的星号没变粗」。
 */

/** 气泡里按出现顺序排的一小段：文本或一张表情 */
export type CommentPart = { kind: 'text'; text: string } | { kind: 'emoji'; src: string; title: string };

export interface CommentContent {
  parts: CommentPart[];
  /** 附图，最多 4 张（气泡里的网格就是为 1/2/3/4 张设计的） */
  images: string[];
}

/** 只放行站内路径与 http(s)：`javascript:` 之类的一律丢 */
const safeUrl = (url: string): string | null => {
  const value = url.trim();
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  if (/^https?:\/\//i.test(value)) return value;
  return null;
};

/** `huoying/hy-1` → `/images/emoji/huoying/hy-1.webp`；素材目录就是这个约定 */
const emojiSrc = (category: string, name: string) => {
  const file = /\.[a-z0-9]+$/i.test(name) ? name : `${name}.webp`;
  return `/images/emoji/${category}/${file}`;
};

const IMAGE_PATTERN = /!\[[^\]]*\]\(([^)\s]+)\)/g;
const EMOJI_PATTERN = /:([\w-]+)\/([\w.-]+):/g;

export function parseBody(source: string): CommentContent {
  const images: string[] = [];

  /* 先把图片摘出来 —— 它在气泡里是独立的网格，不参与文字排版 */
  const withoutImages = source.replace(IMAGE_PATTERN, (_match, url: string) => {
    const src = safeUrl(url);
    if (src && images.length < 4) images.push(src);
    return ' ';
  });

  const parts: CommentPart[] = [];
  let cursor = 0;

  for (const match of withoutImages.matchAll(EMOJI_PATTERN)) {
    const index = match.index ?? 0;
    if (index > cursor) parts.push({ kind: 'text', text: withoutImages.slice(cursor, index) });

    parts.push({ kind: 'emoji', src: emojiSrc(match[1], match[2]), title: match[2] });
    cursor = index + match[0].length;
  }

  if (cursor < withoutImages.length) parts.push({ kind: 'text', text: withoutImages.slice(cursor) });

  /* 图片摘走后可能留下空段落，合并掉；纯空白也留着，它是换行 */
  const merged = parts.reduce<CommentPart[]>((list, part) => {
    const previous = list.at(-1);
    if (part.kind === 'text' && previous?.kind === 'text') {
      previous.text += part.text;
    } else {
      list.push(part);
    }
    return list;
  }, []);

  return { parts: merged.filter((part) => part.kind === 'emoji' || part.text !== ''), images };
}

/** 提交前反向：把气泡里的东西写回短码，后端只收源 */
export const emojiShortcode = (category: string, name: string) => `:${category}/${name}:`;
