import { siteConfig } from '@/config/site';
import { absoluteUrl } from './url';

export interface MetaInput {
  title?: string;
  description?: string;
  path?: string;
}

export interface Meta {
  title: string;
  description: string;
  canonical: string;
}

/** head 里那几个标签的归一化计算，布局只管输出 */
export function buildMeta({ title, description, path = '/' }: MetaInput): Meta {
  return {
    title: title ? `${title} · ${siteConfig.title}` : siteConfig.title,
    description: description || siteConfig.description,
    canonical: absoluteUrl(path),
  };
}
