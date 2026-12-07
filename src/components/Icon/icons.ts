/** 全站图标清单：唯一来源。
 *  astro.config 的 include 只把这里登记的图标载入构建（离线、构建期内联），
 *  <Icon name> 的类型也由它推导，写错名字在类型检查阶段就报错。
 *  新增图标：这里加一条原名，重启 dev 生效。
 *
 *  两套来源分工：
 *  - 界面图标走 Lucide（线性、统一描边），写原名即可，代码见 https://lucide.dev/icons
 *  - Font Awesome 走官方包，写下面的 key。用在两处：品牌 logo（Lucide 没有），
 *    以及只有 FA 才有对应造型的图标（如 address-card）。
 */
import { faDiscord } from '@fortawesome/free-brands-svg-icons/faDiscord';
import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faAddressCard } from '@fortawesome/free-regular-svg-icons/faAddressCard';
import { faEnvelope } from '@fortawesome/free-solid-svg-icons/faEnvelope';

export const iconNames = [
  'activity',
  'arrow-up-right',
  'book-open',
  'calendar',
  'chevron-down',
  'chevron-right',
  'clock',
  'eye',
  'house',
  'megaphone',
  'music',
  'snowflake',
  'sparkles',
  'user',
  'x',
] as const;

/** Font Awesome 图标：按需深层引入单个文件，打包只带进用到的这几个 */
export const faIcons = {
  'address-card': faAddressCard,
  discord: faDiscord,
  envelope: faEnvelope,
  github: faGithub,
  instagram: faInstagram,
  tiktok: faTiktok,
} as const;

export type IconName = (typeof iconNames)[number];
export type FaIconName = keyof typeof faIcons;
