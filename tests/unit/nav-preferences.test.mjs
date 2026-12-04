import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_MENU_MODE,
  DEFAULT_TRIGGER_MODE,
  NAV_PREFS_CURRENT_VERSION,
  NAV_PREFS_VERSION_KEY,
  loadNavPreferences,
  saveNavPreferences
} from '../../src/utils/navPreferences.js'

function createMemoryStorage(initial = {}) {
  const store = new Map(Object.entries(initial))
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
    snapshot() {
      return Object.fromEntries(store.entries())
    }
  }
}

test('全新用户默认启用 bottom 导航并写入版本标记', () => {
  const storage = createMemoryStorage()
  const prefs = loadNavPreferences(storage)

  assert.deepEqual(prefs, {
    menuMode: DEFAULT_MENU_MODE,
    navTriggerMode: DEFAULT_TRIGGER_MODE,
    migrated: true
  })
  assert.equal(storage.getItem(NAV_PREFS_VERSION_KEY), NAV_PREFS_CURRENT_VERSION)
  assert.equal(storage.getItem('navTriggerMode'), 'bottom')
})

test('老用户存有 header 时一次性迁移为 bottom', () => {
  const storage = createMemoryStorage({
    navTriggerMode: 'header',
    menuMode: 'bottom'
  })
  const prefs = loadNavPreferences(storage)

  assert.deepEqual(prefs, {
    menuMode: 'bottom',
    navTriggerMode: 'bottom',
    migrated: true
  })
  assert.equal(storage.getItem('navTriggerMode'), 'bottom')
  assert.equal(storage.getItem(NAV_PREFS_VERSION_KEY), '2')
})

test('老用户存有 floating 与 side 时仅重置 navTriggerMode 为 bottom 并保留 menuMode', () => {
  const storage = createMemoryStorage({
    navTriggerMode: 'floating',
    menuMode: 'side'
  })
  const prefs = loadNavPreferences(storage)

  assert.deepEqual(prefs, {
    menuMode: 'side',
    navTriggerMode: 'bottom',
    migrated: true
  })
  assert.equal(storage.getItem('menuMode'), 'side')
  assert.equal(storage.getItem('navTriggerMode'), 'bottom')
  assert.equal(storage.getItem(NAV_PREFS_VERSION_KEY), '2')
})

test('已迁移用户在设置中切换回顶部或悬浮球后不再被覆盖', () => {
  const storage = createMemoryStorage({
    navTriggerMode: 'header',
    menuMode: 'bottom'
  })

  loadNavPreferences(storage)
  saveNavPreferences({ menuMode: 'top', navTriggerMode: 'floating' }, storage)

  const afterSave = loadNavPreferences(storage)
  assert.deepEqual(afterSave, {
    menuMode: 'top',
    navTriggerMode: 'floating',
    migrated: false
  })
  assert.equal(storage.getItem(NAV_PREFS_VERSION_KEY), '2')
})

test('非法或损坏的存储值回退默认 bottom', () => {
  const storage = createMemoryStorage({
    [NAV_PREFS_VERSION_KEY]: NAV_PREFS_CURRENT_VERSION,
    menuMode: 'unknown-drawer',
    navTriggerMode: 'legacy-unknown'
  })

  const prefs = loadNavPreferences(storage)
  assert.deepEqual(prefs, {
    menuMode: 'bottom',
    navTriggerMode: 'bottom',
    migrated: false
  })

  const saved = saveNavPreferences({ menuMode: 'bad', navTriggerMode: 'bad' }, storage)
  assert.deepEqual(saved, { menuMode: 'bottom', navTriggerMode: 'bottom' })
  assert.equal(storage.getItem('menuMode'), 'bottom')
  assert.equal(storage.getItem('navTriggerMode'), 'bottom')
})

test('storage 抛出异常时安全降级返回默认值', () => {
  const brokenStorage = {
    getItem() {
      throw new Error('SecurityError')
    },
    setItem() {
      throw new Error('QuotaExceededError')
    }
  }

  assert.deepEqual(loadNavPreferences(brokenStorage), {
    menuMode: 'bottom',
    navTriggerMode: 'bottom',
    migrated: false
  })
  assert.deepEqual(
    saveNavPreferences({ menuMode: 'side', navTriggerMode: 'header' }, brokenStorage),
    { menuMode: 'side', navTriggerMode: 'header' }
  )
})
