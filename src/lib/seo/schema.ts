import { siteConfig } from '@/config/site';
import { absoluteUrl } from './url';

/** JSON-LD：先只给 WebSite，BlogPosting / BreadcrumbList 后面按需加 */
export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.title,
    description: siteConfig.description,
    url: absoluteUrl('/'),
  };
}
