import type { Subject } from './types';

/** 把各业务对象的 id 收成后端认的 `kind:id` 锚点；组件侧不再手拼字符串字面量 */
export const postSubject = (slug: string): Subject => `post:${slug}`;

export const dynamicSubject = (id: string): Subject => `dynamic:${id}`;

/** DOM dataset 里取出的是普通 string；类型断言集中在这一处 */
export const subjectOf = (value: string | undefined): Subject => (value ?? '') as Subject;
