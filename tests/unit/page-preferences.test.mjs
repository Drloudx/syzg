import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_HOLO_MODE,
  DEFAULT_PORTRAIT_EFFECT_MODE,
  HOLO_MODE_OPTIONS,
  HOLO_MODE_STORAGE_KEY,
  PORTRAIT_EFFECT_OPTIONS,
  PORTRAIT_EFFECT_STORAGE_KEY,
  applyHoloModeToDocument,
  applyPortraitEffectModeToDocument,
  loadPagePreferences,
  normalizeHoloMode,
  normalizePortraitEffectMode,
  readPortraitEffectEnabled,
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
  assert.equal(DEFAULT_PORTRAIT_EFFECT_MODE, 'on')
  assert.deepEqual(PORTRAIT_EFFECT_OPTIONS.map(o => o.value), ['on', 'off'])
})

test('loadPagePreferences / savePagePreferences 读写与非法值回退正常', () => {
  const storage = createMemoryStorage()
  assert.deepEqual(loadPagePreferences(storage), {
    holoMode: 'depth',
    portraitEffectMode: 'on'
  })

  savePagePreferences({ holoMode: 'flat' }, storage)
  assert.equal(storage.getItem(HOLO_MODE_STORAGE_KEY), 'flat')
  assert.deepEqual(loadPagePreferences(storage), {
    holoMode: 'flat',
    portraitEffectMode: 'on'
  })

  savePagePreferences({ portraitEffectMode: 'off' }, storage)
  assert.equal(storage.getItem(PORTRAIT_EFFECT_STORAGE_KEY), 'off')
  assert.deepEqual(loadPagePreferences(storage), {
    holoMode: 'flat',
    portraitEffectMode: 'off'
  })

  savePagePreferences({ holoMode: 'off' }, storage)
  assert.deepEqual(loadPagePreferences(storage), {
    holoMode: 'off',
    portraitEffectMode: 'off'
  })

  const corrupted = createMemoryStorage({
    [HOLO_MODE_STORAGE_KEY]: 'invalid-value',
    [PORTRAIT_EFFECT_STORAGE_KEY]: 'bad'
  })
  assert.deepEqual(loadPagePreferences(corrupted), {
    holoMode: 'depth',
    portraitEffectMode: 'on'
  })
  assert.equal(normalizeHoloMode(null), 'depth')
  assert.equal(normalizePortraitEffectMode(undefined), 'on')
})

test('applyHoloModeToDocument 与 applyPortraitEffectModeToDocument 正确写入 html dataset', () => {
  const fakeDoc = { documentElement: { dataset: {} } }
  assert.equal(applyHoloModeToDocument('flat', fakeDoc), 'flat')
  assert.equal(fakeDoc.documentElement.dataset.holoMode, 'flat')
  assert.equal(applyHoloModeToDocument('unknown', fakeDoc), 'depth')
  assert.equal(fakeDoc.documentElement.dataset.holoMode, 'depth')

  assert.equal(applyPortraitEffectModeToDocument('off', fakeDoc), 'off')
  assert.equal(fakeDoc.documentElement.dataset.portraitEffect, 'off')
  assert.equal(readPortraitEffectEnabled(fakeDoc), false)

  assert.equal(applyPortraitEffectModeToDocument('on', fakeDoc), 'on')
  assert.equal(fakeDoc.documentElement.dataset.portraitEffect, 'on')
  assert.equal(readPortraitEffectEnabled(fakeDoc), true)
})
