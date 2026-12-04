/**
 * 评论输入本地草稿工具：按 `pageKey`（`site:general` / `item:xxx` 等）把未发送的正文与引用对象
 * 保存在 `localStorage` 中，刷新、切页或发送失败后可恢复，发送成功后清除。
 */

export const COMMENT_DRAFTS_KEY = 'myrzg:comment-drafts:v1'
export const MAX_COMMENT_DRAFT_PAGES = 20

function resolveStorage(explicit) {
  if (explicit) return explicit
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function sanitizeReplyTo(replyTo) {
  if (!replyTo || !replyTo.id) return null
  return {
    id: replyTo.id,
    nick: String(replyTo.nick || ''),
    body: String(replyTo.body || '')
  }
}

function readStore(storage) {
  if (!storage) return {}
  try {
    const raw = storage.getItem(COMMENT_DRAFTS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

function writeStore(storage, store) {
  if (!storage) return false
  try {
    const entries = Object.entries(store)
    if (entries.length === 0) {
      storage.removeItem(COMMENT_DRAFTS_KEY)
      return true
    }
    if (entries.length > MAX_COMMENT_DRAFT_PAGES) {
      entries.sort((a, b) => (Number(b[1]?.updatedAt) || 0) - (Number(a[1]?.updatedAt) || 0))
      store = Object.fromEntries(entries.slice(0, MAX_COMMENT_DRAFT_PAGES))
    }
    storage.setItem(COMMENT_DRAFTS_KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}

/**
 * 读取指定页面的草稿。无草稿或存储不可用时返回 null。
 * @param {string} pageKey
 * @param {Storage} [storage]
 */
export function readCommentDraft(pageKey, storage) {
  const key = String(pageKey || '').trim()
  if (!key) return null
  const store = readStore(resolveStorage(storage))
  const entry = store[key]
  if (!entry || typeof entry !== 'object') return null
  const body = typeof entry.body === 'string' ? entry.body : ''
  const replyTo = sanitizeReplyTo(entry.replyTo)
  if (!body.trim() && !replyTo) return null
  return {
    body,
    replyTo,
    updatedAt: Number(entry.updatedAt) || 0
  }
}

/**
 * 写入指定页面的草稿；正文与回复目标都为空时自动删除该页记录。
 * @param {string} pageKey
 * @param {{ body?: string, replyTo?: object | null }} draft
 * @param {Storage} [storage]
 */
export function writeCommentDraft(pageKey, draft = {}, storage) {
  const key = String(pageKey || '').trim()
  const targetStorage = resolveStorage(storage)
  if (!key || !targetStorage) return false

  const body = typeof draft.body === 'string' ? draft.body : ''
  const replyTo = sanitizeReplyTo(draft.replyTo)
  const store = readStore(targetStorage)

  if (!body.trim() && !replyTo) {
    if (!(key in store)) return true
    delete store[key]
    return writeStore(targetStorage, store)
  }

  store[key] = {
    body,
    replyTo,
    updatedAt: Date.now()
  }
  return writeStore(targetStorage, store)
}

/**
 * 清除指定页面的草稿（发送成功或用户主动放弃草稿后调用）。
 * @param {string} pageKey
 * @param {Storage} [storage]
 */
export function clearCommentDraft(pageKey, storage) {
  const key = String(pageKey || '').trim()
  const targetStorage = resolveStorage(storage)
  if (!key || !targetStorage) return false
  const store = readStore(targetStorage)
  if (!(key in store)) return true
  delete store[key]
  return writeStore(targetStorage, store)
}
