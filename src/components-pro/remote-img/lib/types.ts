/** 图片聚合搜索的公共类型：每个图源只负责把结果映射成同一种候选图 */
export interface ImageCandidate {
  /** 可直接下载的原图地址 */
  url: string;
  title: string;
  /** 图源给的关键词 / 标签，用于相关度过滤 */
  tags?: string[];
  width: number;
  height: number;
  /** 协议短名：cc0 / by / by-sa / … */
  license: string;
  licenseUrl?: string;
  creator?: string;
  landingUrl?: string;
  /** 来源名（openverse / wikimedia） */
  provider: string;
}

export interface ImageProvider {
  name: string;
  search(query: string, signal: AbortSignal): Promise<ImageCandidate[]>;
}
