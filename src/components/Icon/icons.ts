/** 全站图标清单：唯一来源。
 *  <Icon name> 的类型由这里推导，写错名字在类型检查阶段就报错。
 *  新增图标：这里加一条原名，重启 dev 生效。
 *
 *  三套来源分工：
 *  - 界面图标走 Lucide（线性、统一描边），写原名即可，代码见 https://lucide.dev/icons
 *  - Font Awesome 走官方包，写下面的 key。用在两处：品牌 logo（Lucide 没有），
 *    以及只有 FA 才有对应造型的图标（如 address-card、gear）。
 *  - 自备 SVG 放 src/assets/icons/，文件名即图标名（deepseek）。这类「只能自己找图」的品牌标
 *    不要放 public —— 只有进构建才能内联、跟 currentColor 与尺寸走。
 *
 *  导航栏整体改用 FA（logo、一级二级菜单、右侧按钮），所以那里的名字都落在 faIcons 里。
 *  FA 必须按图标深层引入（一个图标一个文件），产物里才只带上用到的这几个。
 */
import { faDiscord } from '@fortawesome/free-brands-svg-icons/faDiscord';
import { faFacebook } from '@fortawesome/free-brands-svg-icons/faFacebook';
import { faGithub } from '@fortawesome/free-brands-svg-icons/faGithub';
import { faInstagram } from '@fortawesome/free-brands-svg-icons/faInstagram';
import { faQq } from '@fortawesome/free-brands-svg-icons/faQq';
import { faTiktok } from '@fortawesome/free-brands-svg-icons/faTiktok';
import { faWeixin } from '@fortawesome/free-brands-svg-icons/faWeixin';
import { faXTwitter } from '@fortawesome/free-brands-svg-icons/faXTwitter';
import { faAddressCard } from '@fortawesome/free-regular-svg-icons/faAddressCard';
import { faAngleRight } from '@fortawesome/free-solid-svg-icons/faAngleRight';
import { faArrowRotateLeft } from '@fortawesome/free-solid-svg-icons/faArrowRotateLeft';
import { faArrowUpRightFromSquare } from '@fortawesome/free-solid-svg-icons/faArrowUpRightFromSquare';
import { faBars } from '@fortawesome/free-solid-svg-icons/faBars';
import { faBookOpen } from '@fortawesome/free-solid-svg-icons/faBookOpen';
import { faBoxArchive } from '@fortawesome/free-solid-svg-icons/faBoxArchive';
import { faChevronDown } from '@fortawesome/free-solid-svg-icons/faChevronDown';
import { faCommentDots } from '@fortawesome/free-solid-svg-icons/faCommentDots';
import { faComments } from '@fortawesome/free-solid-svg-icons/faComments';
import { faCopy } from '@fortawesome/free-solid-svg-icons/faCopy';
import { faEnvelope } from '@fortawesome/free-solid-svg-icons/faEnvelope';
import { faFileLines } from '@fortawesome/free-solid-svg-icons/faFileLines';
import { faFill } from '@fortawesome/free-solid-svg-icons/faFill';
import { faFolderOpen } from '@fortawesome/free-solid-svg-icons/faFolderOpen';
import { faGear } from '@fortawesome/free-solid-svg-icons/faGear';
import { faImage } from '@fortawesome/free-solid-svg-icons/faImage';
import { faLayerGroup } from '@fortawesome/free-solid-svg-icons/faLayerGroup';
import { faLink } from '@fortawesome/free-solid-svg-icons/faLink';
import { faLocationDot } from '@fortawesome/free-solid-svg-icons/faLocationDot';
import { faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons/faMagnifyingGlass';
import { faMusic } from '@fortawesome/free-solid-svg-icons/faMusic';
import { faPalette } from '@fortawesome/free-solid-svg-icons/faPalette';
import { faTableCells } from '@fortawesome/free-solid-svg-icons/faTableCells';
import { faTags } from '@fortawesome/free-solid-svg-icons/faTags';
import { faThumbtack } from '@fortawesome/free-solid-svg-icons/faThumbtack';
import { faUser } from '@fortawesome/free-solid-svg-icons/faUser';
import { faUserGroup } from '@fortawesome/free-solid-svg-icons/faUserGroup';
import { faXmark } from '@fortawesome/free-solid-svg-icons/faXmark';

export const iconNames = [
  'activity',
  'arrow-up',
  'arrow-up-right',
  'chart-column',
  'check',
  'chevron-down',
  'chevron-right',
  'clock',
  'ellipsis',
  'eye',
  'file-text',
  'folder-open',
  'house',
  'link',
  'list',
  'list-music',
  'megaphone',
  'mouse-pointer',
  'pause',
  'play',
  'repeat',
  'repeat-1',
  'shuffle',
  'skip-back',
  'skip-forward',
  'share',
  'snowflake',
  'sparkles',
  'volume-2',
  'volume-x',
  'x',
] as const;

/** src/assets/icons/ 下的自备 SVG：文件名即图标名，astro-icon 按目录整体扫入
 *  （immersive_* 两个是参考站的 Material Symbols 原图，Apache-2.0，自己托管不引整包） */
export const customIcons = [
  'site-deepseek',
  'site-calendar-edit',
  'post-immersive-enter',
  'post-immersive-exit',
] as const;

/** Font Awesome 图标：key 即 <Icon name> 可用的名字 */
export const faIcons = {
  'address-card': faAddressCard,
  'angle-right': faAngleRight,
  'arrow-rotate-left': faArrowRotateLeft,
  'arrow-up-right-from-square': faArrowUpRightFromSquare,
  bars: faBars,
  'book-open': faBookOpen,
  'box-archive': faBoxArchive,
  'chevron-down': faChevronDown,
  'comment-dots': faCommentDots,
  comments: faComments,
  copy: faCopy,
  discord: faDiscord,
  envelope: faEnvelope,
  facebook: faFacebook,
  'file-lines': faFileLines,
  fill: faFill,
  'folder-open': faFolderOpen,
  gear: faGear,
  github: faGithub,
  image: faImage,
  instagram: faInstagram,
  'layer-group': faLayerGroup,
  link: faLink,
  'location-dot': faLocationDot,
  'magnifying-glass': faMagnifyingGlass,
  music: faMusic,
  palette: faPalette,
  qq: faQq,
  'table-cells': faTableCells,
  tags: faTags,
  thumbtack: faThumbtack,
  tiktok: faTiktok,
  'user-group': faUserGroup,
  user: faUser,
  wechat: faWeixin,
  xmark: faXmark,
  'x-twitter': faXTwitter,
} as const;

export type IconName = (typeof iconNames)[number];
export type FaIconName = keyof typeof faIcons;
export type CustomIconName = (typeof customIcons)[number];
