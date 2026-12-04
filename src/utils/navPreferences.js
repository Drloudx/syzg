export const NAV_PREFS_VERSION_KEY = 'navPrefsVersion'
export const NAV_PREFS_CURRENT_VERSION = '2'
export const VALID_MENU_MODES = ['side', 'bottom', 'top']
export const VALID_TRIGGER_MODES = ['bottom', 'header', 'floating']
export const DEFAULT_MENU_MODE = 'bottom'
export const DEFAULT_TRIGGER_MODE = 'bottom'

function normalizeMenuMode(value) {
  return VALID_MENU_MODES.includes(value) ? value : DEFAULT_MENU_MODE
}

function normalizeTriggerMode(value) {
  return VALID_TRIGGER_MODES.includes(value) ? value : DEFAULT_TRIGGER_MODE
}

function getDefaultStorage() {
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null
  } catch {
    return null
  }
}

/**
 * 读取导航栏偏好，并对 v2 以前的旧版配置做一次性迁移：
 * 首次加载新版时将 `navTriggerMode` 统一迁到 `'bottom'`（底部快捷栏）并写入版本标记，
 * 避免老用户因本地残留 `'header'` / `'floating'` 而无法看到新版底部导航；
 * 迁移完成后完全尊重用户在「切换菜单模式」中做出的新选择。
 */
export function loadNavPreferences(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return {
      menuMode: DEFAULT_MENU_MODE,
      navTriggerMode: DEFAULT_TRIGGER_MODE,
      migrated: false
    }
  }

  try {
    const menuMode = normalizeMenuMode(storage.getItem('menuMode'))
    const version = storage.getItem(NAV_PREFS_VERSION_KEY)

    if (version !== NAV_PREFS_CURRENT_VERSION) {
      if (typeof storage.setItem === 'function') {
        storage.setItem('navTriggerMode', DEFAULT_TRIGGER_MODE)
        storage.setItem(NAV_PREFS_VERSION_KEY, NAV_PREFS_CURRENT_VERSION)
      }
      return {
        menuMode,
        navTriggerMode: DEFAULT_TRIGGER_MODE,
        migrated: true
      }
    }

    const navTriggerMode = normalizeTriggerMode(storage.getItem('navTriggerMode'))
    return {
      menuMode,
      navTriggerMode,
      migrated: false
    }
  } catch {
    return {
      menuMode: DEFAULT_MENU_MODE,
      navTriggerMode: DEFAULT_TRIGGER_MODE,
      migrated: false
    }
  }
}

/**
 * 保存用户在「切换菜单模式」中选择的导航偏好，并同步写入当前偏好版本号。
 */
export function saveNavPreferences({ menuMode, navTriggerMode } = {}, storage = getDefaultStorage()) {
  const nextMenuMode = normalizeMenuMode(menuMode)
  const nextTriggerMode = normalizeTriggerMode(navTriggerMode)

  if (!storage || typeof storage.setItem !== 'function') {
    return { menuMode: nextMenuMode, navTriggerMode: nextTriggerMode }
  }

  try {
    storage.setItem('menuMode', nextMenuMode)
    storage.setItem('navTriggerMode', nextTriggerMode)
    storage.setItem(NAV_PREFS_VERSION_KEY, NAV_PREFS_CURRENT_VERSION)
  } catch {
    // 忽略无痕模式或存储受限时的异常
  }

  return { menuMode: nextMenuMode, navTriggerMode: nextTriggerMode }
}
