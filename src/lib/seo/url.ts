/** 站内 URL 拼接，统一出口，避免各处手写路径 */
export function absoluteUrl(path: string): string {
  const site = import.meta.env.SITE ?? 'http://localhost:4321';
  return new URL(path, site).toString();
}

export function postUrl(id: string): string {
  return `/posts/${id}`;
}
