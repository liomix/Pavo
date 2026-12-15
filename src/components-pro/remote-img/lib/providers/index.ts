import { openverse } from './openverse';
import { wikimedia } from './wikimedia';

/** 图源注册表：接新图源 = 加一个 provider 文件 + 在这里登记 */
export const providers = [openverse, wikimedia];
