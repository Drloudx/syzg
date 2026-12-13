import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COMMENT_DRAFTS_KEY,
  MAX_COMMENT_DRAFT_PAGES,
  clearCommentDraft,
  readCommentDraft,
  writeCommentDraft
} from '../../src/utils/commentDrafts.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  }
}

test('writeCommentDraft / readCommentDraft 按 pageKey 隔离保存与读取', () => {
  const storage = createMemoryStorage()
  assert.equal(writeCommentDraft('site:general', { body: '讨论区未发草稿' }, storage), true)
  assert.equal(
    writeCommentDraft('item:item_10001', {
      body: '物品页草稿',
      replyTo: { id: 42, nick: '阿贝尔', body: '原评论' }
    }, storage),
    true
  )

  const siteDraft = readCommentDraft('site:general', storage)
  assert.equal(siteDraft?.body, '讨论区未发草稿')
  assert.equal(siteDraft?.replyTo, null)

  const itemDraft = readCommentDraft('item:item_10001', storage)
  assert.equal(itemDraft?.body, '物品页草稿')
  assert.deepEqual(itemDraft?.replyTo, { id: 42, nick: '阿贝尔', body: '原评论' })
})

test('清空草稿或写入空白内容时移除该页记录，全部清空后移除 storage 键', () => {
  const storage = createMemoryStorage()
  writeCommentDraft('site:general', { body: '临时输入' }, storage)
  assert.ok(storage.getItem(COMMENT_DRAFTS_KEY))

  writeCommentDraft('site:general', { body: '   ', replyTo: null }, storage)
  assert.equal(readCommentDraft('site:general', storage), null)
  assert.equal(storage.getItem(COMMENT_DRAFTS_KEY), null)

  writeCommentDraft('site:general', { body: '待清除' }, storage)
  clearCommentDraft('site:general', storage)
  assert.equal(readCommentDraft('site:general', storage), null)
})

test('超过 MAX_COMMENT_DRAFT_PAGES 时仅保留最近更新的草稿', () => {
  const storage = createMemoryStorage()
  for (let i = 0; i < MAX_COMMENT_DRAFT_PAGES + 5; i++) {
    writeCommentDraft(`item:item_${i}`, { body: `draft-${i}` }, storage)
  }
  const raw = JSON.parse(storage.getItem(COMMENT_DRAFTS_KEY))
  assert.equal(Object.keys(raw).length, MAX_COMMENT_DRAFT_PAGES)
})

test('localStorage 内容损坏时安全回落为空而不抛错', () => {
  const storage = createMemoryStorage()
  storage.setItem(COMMENT_DRAFTS_KEY, '{invalid-json')
  assert.equal(readCommentDraft('site:general', storage), null)
})
