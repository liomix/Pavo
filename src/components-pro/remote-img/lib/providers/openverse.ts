import type { ImageCandidate, ImageProvider } from '../types';


/** Openverse：聚合 Flickr / Wikimedia / StockSnap 等 CC 图源，免 key */
const ENDPOINT = 'https://api.openverse.org/v1/images/';

interface OpenverseResult {
  url: string;
  title?: string;
  width?: number;
  height?: number;
  license?: string;
  license_url?: string;
  creator?: string;
  foreign_landing_url?: string;
  tags?: { name?: string }[];
}

export const openverse: ImageProvider = {
  name: 'openverse',
  async search(query, signal) {
    /* 宽高 / 比例在聚合层统一筛，这里不提前卡死，冷门词才有更大命中池 */
    const params = new URLSearchParams({
      q: query,
      page_size: '20',
      license_type: 'commercial',
      mature: 'false',
    });

    const response = await fetch(`${ENDPOINT}?${params}`, {
      signal,
      headers: { Accept: 'application/json', 'User-Agent': 'PavoBlog/1.0 (cover search)' },
    });
    if (!response.ok) throw new Error(`openverse HTTP ${response.status}`);

    const data = (await response.json()) as { results?: OpenverseResult[] };
    return (data.results ?? []).map(
      (item): ImageCandidate => ({
        url: item.url,
        title: item.title ?? '',
        tags: (item.tags ?? []).map((tag) => tag.name ?? '').filter(Boolean),
        width: item.width ?? 0,
        height: item.height ?? 0,
        license: item.license ?? 'unknown',
        licenseUrl: item.license_url,
        creator: item.creator,
        landingUrl: item.foreign_landing_url,
        provider: 'openverse',
      }),
    );
  },
};
