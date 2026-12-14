export const HOLO_MODE_STORAGE_KEY = 'syzg_holo_card_mode'
export const VALID_HOLO_MODES = ['depth', 'flat', 'off']
export const DEFAULT_HOLO_MODE = 'depth'

export const HOLO_MODE_OPTIONS = [
  {
    value: 'depth',
    label: '立体景深',
    isDefault: true,
    tip: '立绘随倾角微浮，景深层次与虹彩光栅更突出'
  },
  {
    value: 'flat',
    label: '锐利整卡',
    isDefault: false,
    tip: '整卡 1:1 联动倾斜，立绘不缩放更清晰锐利'
  },
  {
    value: 'off',
    label: '关闭',
    isDefault: false,
    tip: '仅保留轻微悬停浮起，关闭 3D 倾斜、光栅扫光与邻卡压暗'
  }
]

export function normalizeHoloMode(value) {
  return VALID_HOLO_MODES.includes(value) ? value : DEFAULT_HOLO_MODE
}

function getDefaultStorage() {
  try {
    return typeof globalThis !== 'undefined' ? globalThis.localStorage : null
  } catch {
    return null
  }
}

export function loadPagePreferences(storage = getDefaultStorage()) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { holoMode: DEFAULT_HOLO_MODE }
  }
  try {
    return {
      holoMode: normalizeHoloMode(storage.getItem(HOLO_MODE_STORAGE_KEY))
    }
  } catch {
    return { holoMode: DEFAULT_HOLO_MODE }
  }
}

export function savePagePreferences({ holoMode } = {}, storage = getDefaultStorage()) {
  const nextHoloMode = normalizeHoloMode(holoMode)
  if (!storage || typeof storage.setItem !== 'function') {
    return { holoMode: nextHoloMode }
  }
  try {
    storage.setItem(HOLO_MODE_STORAGE_KEY, nextHoloMode)
  } catch {
    // 忽略无痕模式或存储受限时的异常
  }
  return { holoMode: nextHoloMode }
}

export function applyHoloModeToDocument(mode, doc = typeof document !== 'undefined' ? document : null) {
  const normalized = normalizeHoloMode(mode)
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.holoMode = normalized
  }
  return normalized
}
