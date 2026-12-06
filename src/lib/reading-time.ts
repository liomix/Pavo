/** 中文字符按字计，拉丁按词计；代码块与 HTML 标签先剔掉，避免把语法符号算进字数 */
export interface ReadingStats {
  words: number;
  minutes: number;
}

const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g;
const LATIN_WORD = /[a-z0-9]+(?:['’-][a-z0-9]+)*/gi;

export function readingStats(body = ''): ReadingStats {
  const text = body.replace(/```[\s\S]*?```/g, ' ').replace(/<[^>]+>/g, ' ');
  const words = (text.match(CJK)?.length ?? 0) + (text.match(LATIN_WORD)?.length ?? 0);

  /* 中文阅读速度按 300 字/分钟估，比英文的 200 词/分钟略快 */
  return { words, minutes: Math.max(1, Math.round(words / 300)) };
}
