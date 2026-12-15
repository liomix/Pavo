/**
 * 评论表情包配置：一份 JSON = 一个系列 = 表情面板底部的一个菜单项。
 *
 * 素材在 `public/images/emoji/<系列>/`，元数据是同级目录下的 `<顺序>-<系列>.json`。
 * 这里的 glob 会自动收集全部 JSON，并严格按文件名开头的数字前缀（1-、2-……）
 * 从小到大排序，菜单栏就按这个顺序从左到右排；没有前缀的排在最后按文件名兜底。
 * 加新系列只需把图片和 JSON 丢进目录，不用改组件或这份配置；
 * 删了某张图也会自动从列表里消失 —— 以真实存在的文件为准，JSON 里残留的条目不会
 * 变成加载失败的占位。
 */
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
export interface EmojiItem {
  src: string;
  /** 写进评论正文的短码，带扩展名（如 `douyin/dy-1.png` / `huoying/hy-1.webp`） */
  shortcode: string;
  title: string;
}

export interface EmojiPack {
  id: string;
  label: string;
  /** 菜单图标：取 JSON 排第一的那张表情 */
  cover: string;
  items: EmojiItem[];
}

interface EmojiSource {
  category: string;
  data: { id: string; title?: string; 'file-name': string }[];
}

const EMOJI_BASE = '/images/emoji/';

/* eager：元数据本来就要在首屏渲染出菜单栏，表情图片本身仍按需加载 */
const sources = import.meta.glob<EmojiSource>('../../../../public/images/emoji/*.json', {
  eager: true,
  import: 'default',
});

const orderOf = (path: string) => {
  const file = path.split('/').pop() ?? path;
  const match = file.match(/^(\d+)-/);
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY;
};

const fileNameOf = (path: string) => path.split('/').pop() ?? path;

const EMOJI_ROOT = resolve(process.cwd(), 'public/images/emoji');

/** 目录里真实存在的文件；读不到就当空包处理，别让一张删掉的图拖垮整页构建 */
const filesIn = (category: string): Set<string> => {
  try {
    return new Set(readdirSync(resolve(EMOJI_ROOT, category)));
  } catch {
    return new Set();
  }
};

function packOf(source: EmojiSource): EmojiPack {
  const base = `${EMOJI_BASE}${source.category}/`;
  const files = filesIn(source.category);
  /* JSON 可能还留着已删除表情的条目 —— 只保留磁盘上真的有的文件 */
  const items = source.data.filter((item) => files.has(item['file-name'])).map((item) => ({
    src: base + item['file-name'],
    shortcode: `${source.category}/${item['file-name']}`,
    title: item.title?.trim() || item['file-name'],
  }));

  return {
    id: source.category,
    label: source.category,
    cover: items[0]?.src ?? '',
    items,
  };
}

/** 每次渲染时按磁盘现状组装：dev 下删了图刷新页面就会同步，不会被模块缓存住 */
export function getEmojiPacks(): EmojiPack[] {
  return Object.entries(sources)
    .sort(([a], [b]) => orderOf(a) - orderOf(b) || fileNameOf(a).localeCompare(fileNameOf(b)))
    .map(([, source]) => packOf(source));
}
