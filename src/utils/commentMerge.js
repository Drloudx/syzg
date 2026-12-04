function replyToChanged(a, b) {
  if (!a && !b) return false
  if (!a || !b) return true
  return (
    a.id !== b.id ||
    (a.nick || '') !== (b.nick || '') ||
    (a.body || '') !== (b.body || '')
  )
}

/**
 * 合并服务端最新一页评论与本地已加载列表：
 * - 新增条目按顺序（聊天 `reverse: true` 正序追到末尾，默认倒序插到开头）；
 * - 对已存在的条目同步 `mine` / `nick` / `avatar` / `body` / `userId` / `replyTo`，
 *   避免登录后点击「刷新」因没有新 ID 而丢弃服务端最新归属标记。
 */
export function mergeIncomingComments(existing, incoming, { reverse = false } = {}) {
  const current = Array.isArray(existing) ? existing : []
  if (!Array.isArray(incoming) || !incoming.length) {
    return {
      comments: current,
      addedCount: 0,
      updatedCount: 0,
      changed: false
    }
  }

  const incomingMap = new Map()
  for (const item of incoming) {
    if (item?.id != null) incomingMap.set(item.id, item)
  }
  const existingIds = new Set(current.map((c) => c?.id).filter((id) => id != null))

  let updatedCount = 0
  const updatedExisting = current.map((item) => {
    const latest = item?.id != null ? incomingMap.get(item.id) : null
    if (!latest) return item

    const nextMine = Boolean(latest.mine)
    const nextNick = latest.nick ?? item.nick
    const nextAvatar = latest.avatar ?? item.avatar
    const nextBody = latest.body ?? item.body
    const nextUserId = latest.userId ?? item.userId
    const nextReplyTo = latest.replyTo === undefined ? item.replyTo : latest.replyTo

    const dirty =
      Boolean(item.mine) !== nextMine ||
      (item.nick ?? '') !== (nextNick ?? '') ||
      (item.avatar ?? '') !== (nextAvatar ?? '') ||
      (item.body ?? '') !== (nextBody ?? '') ||
      (item.userId ?? '') !== (nextUserId ?? '') ||
      replyToChanged(item.replyTo, nextReplyTo)

    if (!dirty) return item

    updatedCount += 1
    return {
      ...item,
      mine: nextMine,
      nick: nextNick,
      avatar: nextAvatar,
      body: nextBody,
      userId: nextUserId,
      replyTo: nextReplyTo
    }
  })

  const fresh = incoming.filter((c) => c?.id != null && !existingIds.has(c.id))
  if (fresh.length === 0 && updatedCount === 0) {
    return {
      comments: current,
      addedCount: 0,
      updatedCount: 0,
      changed: false
    }
  }

  const nextComments = reverse
    ? [...updatedExisting, ...[...fresh].reverse()]
    : [...fresh, ...updatedExisting]

  return {
    comments: nextComments,
    addedCount: fresh.length,
    updatedCount,
    changed: true
  }
}
