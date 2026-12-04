import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeIncomingComments } from '../../src/utils/commentMerge.js'

test('无新消息但登录后 mine 由 false 变为 true 时同步更新并返回 changed=true', () => {
  const existing = [
    { id: 10, nick: 'A', avatar: 'a1', body: 'hi', mine: false },
    { id: 11, nick: 'B', avatar: 'b1', body: 'yo', mine: false }
  ]
  const incoming = [
    { id: 11, nick: 'B', avatar: 'b1', body: 'yo', mine: true },
    { id: 10, nick: 'A', avatar: 'a1', body: 'hi', mine: false }
  ]

  const res = mergeIncomingComments(existing, incoming, { reverse: true })
  assert.equal(res.changed, true)
  assert.equal(res.addedCount, 0)
  assert.equal(res.updatedCount, 1)
  assert.equal(res.comments[0].mine, false)
  assert.equal(res.comments[1].mine, true)
})

test('已有消息的 nick、avatar、replyTo 变化时同步更新', () => {
  const existing = [
    { id: 1, nick: '旧名', avatar: 'old', body: 'hello', mine: true, replyTo: { id: 0, nick: 'P', body: 'prev' } }
  ]
  const incoming = [
    { id: 1, nick: '新名', avatar: 'new', body: 'hello', mine: true, replyTo: null }
  ]

  const res = mergeIncomingComments(existing, incoming, { reverse: true })
  assert.equal(res.changed, true)
  assert.equal(res.updatedCount, 1)
  assert.equal(res.comments[0].nick, '新名')
  assert.equal(res.comments[0].avatar, 'new')
  assert.equal(res.comments[0].replyTo, null)
})

test('无新增且属性一致时保持原数组引用不变', () => {
  const existing = [
    { id: 1, nick: 'A', avatar: 'a1', body: 'hi', mine: true, replyTo: null }
  ]
  const incoming = [
    { id: 1, nick: 'A', avatar: 'a1', body: 'hi', mine: true, replyTo: null }
  ]

  const res = mergeIncomingComments(existing, incoming, { reverse: true })
  assert.equal(res.changed, false)
  assert.equal(res.addedCount, 0)
  assert.equal(res.updatedCount, 0)
  assert.equal(res.comments, existing)
})

test('既有更新又有新增时，聊天模式(reverse=true)按时间正序追加在末尾，普通模式插在开头', () => {
  const existing = [
    { id: 1, nick: 'A', avatar: '', body: '1', mine: false },
    { id: 2, nick: 'B', avatar: '', body: '2', mine: false }
  ]
  const incoming = [
    { id: 4, nick: 'D', avatar: '', body: '4', mine: false },
    { id: 3, nick: 'C', avatar: '', body: '3', mine: true },
    { id: 2, nick: 'B', avatar: '', body: '2', mine: true },
    { id: 1, nick: 'A', avatar: '', body: '1', mine: false }
  ]

  const chatRes = mergeIncomingComments(existing, incoming, { reverse: true })
  assert.equal(chatRes.addedCount, 2)
  assert.equal(chatRes.updatedCount, 1)
  assert.deepEqual(chatRes.comments.map((c) => c.id), [1, 2, 3, 4])
  assert.equal(chatRes.comments[1].mine, true)
  assert.equal(chatRes.comments[2].mine, true)

  const listRes = mergeIncomingComments([...existing].reverse(), incoming, { reverse: false })
  assert.deepEqual(listRes.comments.map((c) => c.id), [4, 3, 2, 1])
  assert.equal(listRes.comments[2].mine, true)
})
