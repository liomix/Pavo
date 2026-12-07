/** 全站图标清单：唯一来源。
 *  astro.config 的 include 只把这里登记的图标载入构建（离线、构建期内联），
 *  <Icon name> 的类型也由它推导，写错名字在类型检查阶段就报错。
 *  新增图标：这里加一条原名，重启 dev 生效。
 *
 *  两套来源分工：
 *  - 界面图标走 Lucide（线性、统一描边），写原名即可，代码见 https://lucide.dev/icons
 *  - Font Awesome 走官方包，写下面的 key。用在两处：品牌 logo（Lucide 没有），
 *    以及只有 FA 才有对应造型的图标（如 address-card）。
 *
 *  导航栏整体改用 FA（logo、一级二级菜单、右侧按钮），所以那里的名字都落在 faIcons 里。
 *  FA 必须按图标深层引入（一个图标一个文件），产物里才只带上用到的这几个。
 */
import { faDiscord } from '@fortawesome/free-brands-svg-icons/faDiscord';
import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faAddressCard } from '@fortawesome/free-regular-svg-icons/faAddressCard';
import { faAngleRight } from '@fortawesome/free-solid-svg-icons/faAngleRight';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons/faArrowUpRightFromSquare';
import { faBars } from '@fortawesome/free-solid-svg-icons/faBars';
import { faBookOpen } from '@fortawesome/free-solid-svg-icons/faBookOpen';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faEnvelope } from '@fortawesome/free-solid-svg-icons/faEnvelope';
import { faFeather } from '@fortawesome/free-solid-svg-icons/faFeather';
import { faFileLines } from '@fortawesome/free-solid-svg-icons/faFileLines';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faLink } from '@fortawesome/free-solid-svg-icons/faLink';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import { faMoon } from '@fortawesome/free-solid-svg-icons/faMoon';
import { faMusic } from '@fortawesome/free-solid-svg-icons/faMusic';
import { faNewspaper } from '@fortawesome/free-solid-svg-icons/faNewspaper';
import { faTags } from '@fortawesome/free-solid-svg-icons/faTags';
import { faUser } from '@fortawesome/free-solid-svg-icons/faUser';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';

export const iconNames = [
  'activity',
  'arrow-up-right',
  'calendar',
  'chevron-right',
  'clock',
  'eye',
  'house',
  'megaphone',
  'snowflake',
  'sparkles',
  'x',
] as const;

/** Font Awesome 图标：key 即 <Icon name> 可用的名字 */
export const faIcons = {
  'address-card': faAddressCard,
  'angle-right': faAngleRight,
  'arrow-up-right-from-square': faArrowUpRightFromSquare,
  bars: faBars,
  'book-open': faBookOpen,
  'chevron-down': faChevronDown,
  discord: faDiscord,
  envelope: faEnvelope,
  feather: faFeather,
  'file-lines': faFileLines,
  'folder-open': faFolderOpen,
  github: faGithub,
  instagram: faInstagram,
  link: faLink,
  'magnifying-glass': faMagnifyingGlass,
  moon: faMoon,
  music: faMusic,
  newspaper: faNewspaper,
  tags: faTags,
  tiktok: faTiktok,
  user: faUser,
  xmark: faXmark,
} as const;

export type IconName = (typeof iconNames)[number];
export type FaIconName = keyof typeof faIcons;
