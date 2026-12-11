/**
 * 后端地址：前后端分开部署，浏览器直接跨域调。
 *
 * 只有一个旋钮 —— 构建时用 PUBLIC_API_BASE 覆盖，本地开发默认连本机
 * Pavo-Server（`mise run dev`，:8080）。末尾斜杠去掉，拼路径时不再关心。
 *
 * 注意：这个常量会被打进客户端脚本，所以只放公开信息，不要放密钥。
 */
const raw = import.meta.env.PUBLIC_API_BASE ?? 'http://localhost:8080';

export const apiBase = raw.replace(/\/+$/, '');
