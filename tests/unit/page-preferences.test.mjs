import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_HOLO_MODE,
  HOLO_MODE_OPTIONS,
  HOLO_MODE_STORAGE_KEY,
  applyHoloModeToDocument,
  loadPagePreferences,
  normalizeHoloMode,
  savePagePreferences
} from '../../src/utils/pagePreferences.js'

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial))
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)) }
  }
}

test('默认光栅卡模式为立体景深（depth）且选项文案不暴露内部方案代号', () => {
  assert.equal(DEFAULT_HOLO_MODE, 'depth')
  assert.deepEqual(HOLO_MODE_OPTIONS.map(o => o.value), ['depth', 'flat', 'off'])
  for (const opt of HOLO_MODE_OPTIONS) {
    assert.ok(!/[AB方案]/.test(opt.label), `选项名称不应出现方案代号: ${opt.label}`)
  }
})

test('loadPagePreferences / savePagePreferences 读写与非法值回退正常', () => {
  const storage = createMemoryStorage()
  assert.deepEqual(loadPagePreferences(storage), { holoMode: 'depth' })

  savePagePreferences({ holoMode: 'flat' }, storage)
  assert.equal(storage.getItem(HOLO_MODE_STORAGE_KEY), 'flat')
  assert.deepEqual(loadPagePreferences(storage), { holoMode: 'flat' })

  savePagePreferences({ holoMode: 'off' }, storage)
  assert.deepEqual(loadPagePreferences(storage), { holoMode: 'off' })

  const corrupted = createMemoryStorage({ [HOLO_MODE_STORAGE_KEY]: 'invalid-value' })
  assert.deepEqual(loadPagePreferences(corrupted), { holoMode: 'depth' })
  assert.equal(normalizeHoloMode(null), 'depth')
})

test('applyHoloModeToDocument 正确写入 html data-holo-mode', () => {
  const fakeDoc = { documentElement: { dataset: {} } }
  assert.equal(applyHoloModeToDocument('flat', fakeDoc), 'flat')
  assert.equal(fakeDoc.documentElement.dataset.holoMode, 'flat')
  assert.equal(applyHoloModeToDocument('unknown', fakeDoc), 'depth')
  assert.equal(fakeDoc.documentElement.dataset.holoMode, 'depth')
})
