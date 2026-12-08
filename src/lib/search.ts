/** 搜索的纯逻辑：索引形状 + 打分 + 摘要。DOM 与动画在 components-pro/search/search.ts。 */

export interface SearchEntry {
  url: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  /** YYYY-MM-DD */
  date: string;
  /** 正文纯文本（已截断），用于全文命中与结果摘要 */
  content: string;
}

export interface SearchHit {
  entry: SearchEntry;
  score: number;
  /** 摘要：命中在描述里就用描述，否则切正文命中处前后一小段 */
  snippet: string;
}

/** 同一个词落在不同字段的权重：标题 > 标签 > 分类 > 描述 > 正文 */
const WEIGHT = { title: 10, tag: 6, category: 4, description: 3, content: 1 };

/** 空格分词，统一小写；中文不分词，靠子串匹配 */
export const tokenize = (query: string): string[] =>
  query.toLowerCase().split(/\s+/).filter(Boolean);

/**
 * 检索：每个词都必须出现（AND），权重取该词命中的最高档。
 * 中文短词用 OR 会把整个库都捞出来，AND 更接近「我记得有这几个字」。
 */
export function searchIndex(entries: SearchEntry[], tokens: string[], limit = 8): SearchHit[] {
  if (tokens.length === 0) return [];

  const hits: SearchHit[] = [];

  for (const entry of entries) {
    const title = entry.title.toLowerCase();
    const tags = entry.tags.join(' ').toLowerCase();
    const category = entry.category.toLowerCase();
    const description = entry.description.toLowerCase();
    const content = entry.content.toLowerCase();

    let score = 0;
    let matchedEveryToken = true;

    for (const token of tokens) {
      if (title.includes(token)) score += WEIGHT.title;
      else if (tags.includes(token)) score += WEIGHT.tag;
      else if (category.includes(token)) score += WEIGHT.category;
      else if (description.includes(token)) score += WEIGHT.description;
      else if (content.includes(token)) score += WEIGHT.content;
      else {
        matchedEveryToken = false;
        break;
      }
    }

    if (!matchedEveryToken) continue;

    // 标题以首个关键词开头：符合「我记得标题就是这么开头的」直觉
    if (title.startsWith(tokens[0]!)) score += 4;

    hits.push({ entry, score, snippet: makeSnippet(entry, tokens) });
  }

  return hits
    .sort((a, b) => b.score - a.score || b.entry.date.localeCompare(a.entry.date))
    .slice(0, limit);
}

function makeSnippet(entry: SearchEntry, tokens: string[]): string {
  const description = entry.description.trim();
  if (description && tokens.some((token) => description.toLowerCase().includes(token))) {
    return description;
  }

  const content = entry.content;
  const lower = content.toLowerCase();
  const found = tokens
    .map((token) => lower.indexOf(token))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b)[0];

  if (found === undefined) return description;

  const start = Math.max(0, found - 36);
  const end = Math.min(content.length, found + 64);
  return `${start > 0 ? '…' : ''}${content.slice(start, end).trim()}${end < content.length ? '…' : ''}`;
}
