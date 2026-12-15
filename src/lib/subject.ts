/**
 * 后端统一的 subject 锚点：`kind:id`。
 *
 * 评论、点赞都挂在某个对象上（文章 / 动态 / 留言 / 评论），DTO 与接口只认这一种写法；
 * 组件侧通过这里的构造函数拼，不手写字符串字面量。
 */
export type SubjectKind = 'post' | 'dynamic' | 'guestbook' | 'comment';

export type Subject = `${SubjectKind}:${string}`;

/** 把各业务对象的 id 收成后端认的 `kind:id` 锚点 */
export const postSubject = (slug: string): Subject => `post:${slug}`;

export const dynamicSubject = (id: string): Subject => `dynamic:${id}`;

/** DOM dataset 里取出的是普通 string；类型断言集中在这一处 */
export const subjectOf = (value: string | undefined): Subject => (value ?? '') as Subject;
