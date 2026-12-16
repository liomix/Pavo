import fs from 'node:fs/promises';
import path from 'node:path';
import type { BooksData } from './types';

/**
 * 图书快照读写（构建期与手动更新命令共用）。
 *
 * 锚在项目根（process.cwd()）：构建产物里 import.meta.url 指向 dist 内的 chunk，
 * 按它算相对路径会写到仓库外。写盘走临时文件 + rename，原子替换避免读到半个 JSON。
 */
export const SNAPSHOT_DIR = path.resolve(process.cwd(), 'src/content/books');
export const SNAPSHOT_FILE = path.join(SNAPSHOT_DIR, 'books.json');

export async function readSnapshot(): Promise<BooksData | null> {
  try {
    const parsed = JSON.parse(await fs.readFile(SNAPSHOT_FILE, 'utf-8')) as Partial<BooksData>;
    if (!Array.isArray(parsed.books)) return null;
    return {
      books: parsed.books,
      stats: parsed.stats ?? null,
      calendar: parsed.calendar ?? null,
    };
  } catch {
    return null;
  }
}

/** 写入成功返回 true；失败打日志并返回 false（调用方决定是否退出） */
export async function writeSnapshot(data: BooksData): Promise<boolean> {
  const tempFile = `${SNAPSHOT_FILE}.${process.pid}.${Date.now()}.tmp`;
  try {
    await fs.mkdir(SNAPSHOT_DIR, { recursive: true });
    await fs.writeFile(tempFile, JSON.stringify(data));
    await fs.rename(tempFile, SNAPSHOT_FILE);
    return true;
  } catch (error) {
    await fs.rm(tempFile, { force: true }).catch(() => undefined);
    console.warn('[books] 写入本地图书数据失败', error);
    return false;
  }
}
