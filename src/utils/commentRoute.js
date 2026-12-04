/**
 * 评论归属键（`pageKey`）→ 站内路由映射，以及跨页跳入图鉴详情时的短时效定位态。
 *
 * 为什么不把 `?c=<id>` 直接塞进图鉴详情页的 URL：
 *   9 个图鉴页各自的 `router.replace({ query })`（筛选项同步、关弹窗清参数）会在详情数据就绪前后
 *   重写 query，且各页分享链接本身不该携带评论定位一次性参数。
 *   因此「站内讨论区」继续走 `?c=<id>`（DiscussionsView 已专门处理），
 *   而「图鉴详情页」在跳页前写入内存待定位状态，由目标详情弹窗里的 CommentsPanel 跳过懒加载、
 *   加载完毕后同步消费并滚到对应评论高亮。
 */

export const PAGE_NAMES = {
  item: '物品',
  hero: '角色',
  pet: '宠物',
  monster: '魔物',
  furniture: '家具',
  task: '任务',
  event: '活动',
  explore: '探索',
  battle: '副本',
  stage: '关卡'
}

export const PAGE_LIST_ROUTES = {
  'site:general': '/discussions',
  item: '/items',
  hero: '/heroes',
  pet: '/pets',
  monster: '/monsters',
  furniture: '/furniture',
  task: '/tasks',
  event: '/events',
  explore: '/events?tab=explore',
  battle: '/dungeons',
  stage: '/chapters'
}

const DETAIL_ROUTE_BUILDERS = {
  item: (id) => `/items?itemId=${id}`,
  hero: (id) => `/heroes?id=${id}`,
  pet: (id) => `/pets?id=${id}`,
  monster: (id) => `/monsters?id=${id}`,
  furniture: (id) => `/furniture?id=${id}`,
  task: (id) => `/tasks?task=${id}`,
  event: (id) => `/events?event=${id}`,
  explore: (id) => `/events?tab=explore&explore=${id}`,
  battle: (id) => `/dungeons?battle=${id}`,
  stage: (id) => `/chapters?stage=${id}`
}

/**
 * 根据 `pageKey` 与可选 `commentId` 解析可跳转的站内路由。
 * 映射不到已知前缀时返回空串，调用方据此隐藏「去看看」入口。
 *
 * @param {string} pageKey
 * @param {number|string|null} [commentId=null]
 * @returns {string}
 */
export function routeForPage(pageKey, commentId = null) {
  const key = String(pageKey || '').trim()
  if (!key) return ''
  if (key === 'site:general') {
    const numId = Number.parseInt(commentId, 10)
    if (Number.isFinite(numId) && numId > 0) {
      return `/discussions?c=${encodeURIComponent(numId)}`
    }
    if (typeof commentId === 'string' && commentId.trim()) {
      return `/discussions?c=${encodeURIComponent(commentId.trim())}`
    }
    return '/discussions'
  }

  const colonIdx = key.indexOf(':')
  const prefix = colonIdx >= 0 ? key.slice(0, colonIdx) : key
  const entityId = colonIdx >= 0 ? key.slice(colonIdx + 1).trim() : ''

  if (entityId && DETAIL_ROUTE_BUILDERS[prefix]) {
    return DETAIL_ROUTE_BUILDERS[prefix](encodeURIComponent(entityId))
  }
  return PAGE_LIST_ROUTES[prefix] || ''
}

/**
 * `pageKey` 的中文页面名兜底（服务端未存 `pageLabel` 时使用）。
 *
 * @param {string} pageKey
 * @returns {string}
 */
export function pageNameOf(pageKey) {
  const key = String(pageKey || '').trim()
  if (key === 'site:general') return '站内讨论区'
  const prefix = key.includes(':') ? key.slice(0, key.indexOf(':')) : key
  return PAGE_NAMES[prefix] || key || '评论'
}

export const DEFAULT_LOCATE_TTL_MS = 15000

let pendingLocate = null

function pruneIfExpired(now = Date.now()) {
  if (pendingLocate && now > pendingLocate.expiresAt) {
    pendingLocate = null
  }
}

/**
 * 记录一次跨页面评论定位意图。
 */
export function setPendingCommentLocate(pageKey, commentId, ttlMs = DEFAULT_LOCATE_TTL_MS, now = Date.now()) {
  const key = String(pageKey || '').trim()
  const id = Number.parseInt(commentId, 10)
  if (!key || !Number.isFinite(id) || id <= 0) {
    pendingLocate = null
    return
  }
  const ttl = Number.isFinite(ttlMs) && ttlMs > 0 ? ttlMs : DEFAULT_LOCATE_TTL_MS
  pendingLocate = {
    pageKey: key,
    commentId: id,
    expiresAt: now + ttl
  }
}

/**
 * 判断指定 `pageKey` 当前是否有未过期的待定位请求（不消费）。
 */
export function hasPendingCommentLocate(pageKey, now = Date.now()) {
  pruneIfExpired(now)
  const key = String(pageKey || '').trim()
  return Boolean(pendingLocate && key && pendingLocate.pageKey === key)
}

/**
 * 若存在匹配且未过期的待定位请求则消费并返回目标评论 ID；否则返回 0。
 */
export function consumePendingCommentLocate(pageKey, now = Date.now()) {
  pruneIfExpired(now)
  const key = String(pageKey || '').trim()
  if (!pendingLocate || !key || pendingLocate.pageKey !== key) return 0
  const id = pendingLocate.commentId
  pendingLocate = null
  return id
}

export function clearPendingCommentLocate() {
  pendingLocate = null
}
