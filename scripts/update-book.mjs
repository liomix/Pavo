import { booksConfig } from '../src/config/books.ts';
import { fetchWxReadBooks } from '../src/features/nav-bar/book/lib/books-api.ts';
import {
  SNAPSHOT_FILE,
  writeSnapshot,
} from '../src/features/nav-bar/book/lib/books-snapshot.ts';

/**
 * 手动更新图书快照：不管现有 books.json 在不在，都重新向微信读书抓一次并原子替换。
 * 构建期 loadBooksData 有快照就不请求接口，所以日常更新走这条命令
 * （需要环境变量 WXREAD_API_KEY；Node 26 直接跑 .ts，无需额外依赖）。
 */
console.log('[books] 正在拉取微信读书数据…');

const data = await fetchWxReadBooks(booksConfig);
if (!data) {
  console.error('[books] 更新失败：没拿到书架数据（检查 WXREAD_API_KEY / 网络 / 网关），旧快照保持不变');
  process.exit(1);
}

const saved = await writeSnapshot(data);
if (!saved) process.exit(1);

console.log(`[books] 已更新 ${data.books.length} 本书 → ${SNAPSHOT_FILE}`);
