import type { ImageCandidate, ImageProvider } from '../types';


/** Wikimedia Commons：免 key，偶尔限流，失败由聚合层吞掉 */
const ENDPOINT = 'https://commons.wikimedia.org/w/api.php';

interface CommonsPage {
  title?: string;
  imageinfo?: {
    url?: string;
    thumburl?: string;
    width?: number;
    height?: number;
    descriptionurl?: string;
    extmetadata?: Record<string, { value?: string }>;
  }[];
}

const stripHtml = (value = '') => value.replace(/<[^>]+>/g, '').trim();

export const wikimedia: ImageProvider = {
  name: 'wikimedia',
  async search(query, signal) {
    const params = new URLSearchParams({
      action: 'query',
      generator: 'search',
      gsrsearch: `filetype:bitmap ${query}`,
      gsrnamespace: '6',
      gsrlimit: '10',
      prop: 'imageinfo',
      iiprop: 'url|size|extmetadata',
      iiurlwidth: '1600',
      format: 'json',
      origin: '*',
    });

    const response = await fetch(`${ENDPOINT}?${params}`, {
      signal,
      headers: { Accept: 'application/json', 'User-Agent': 'PavoBlog/1.0 (cover search)' },
    });
    if (!response.ok) throw new Error(`wikimedia HTTP ${response.status}`);

    const data = (await response.json()) as { query?: { pages?: Record<string, CommonsPage> } };
    const pages = Object.values(data.query?.pages ?? {});

    return pages.flatMap((page): ImageCandidate[] => {
      const info = page.imageinfo?.[0];
      const url = info?.thumburl ?? info?.url;
      if (!info || !url) return [];

      const meta = info.extmetadata ?? {};
      const license = stripHtml(meta.LicenseShortName?.value ?? 'unknown') || 'unknown';

      return [
        {
          url,
          title: page.title?.replace(/^File:/, '') ?? '',
          width: info.width ?? 0,
          height: info.height ?? 0,
          license,
          licenseUrl: meta.LicenseUrl?.value,
          creator: stripHtml(meta.Artist?.value ?? '') || undefined,
          landingUrl: info.descriptionurl,
          provider: 'wikimedia',
        },
      ];
    });
  },
};
