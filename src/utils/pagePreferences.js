export const HOLO_MODE_STORAGE_KEY = 'syzg_holo_card_mode'
export const VALID_HOLO_MODES = ['depth', 'flat', 'off']
export const DEFAULT_HOLO_MODE = 'depth'

export const PORTRAIT_EFFECT_STORAGE_KEY = 'syzg_portrait_effect_mode'
export const VALID_PORTRAIT_EFFECT_MODES = ['on', 'off']
export const DEFAULT_PORTRAIT_EFFECT_MODE = 'on'
export const PORTRAIT_EFFECT_CHANGE_EVENT = 'syzg:portrait-effect-change'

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

export const PORTRAIT_EFFECT_OPTIONS = [
  {
    value: 'on',
    label: '氛围光尘',
    isDefault: true,
    tip: '立绘保持原画静态锐利，背景增加柔和的属性呼吸底光与缓慢飘升光尘'
  },
  {
    value: 'off',
    label: '关闭',
    isDefault: false,
    tip: '关闭立绘展板背景的呼吸底光与飘尘动画'
  }
]

export function normalizeHoloMode(value) {
  return VALID_HOLO_MODES.includes(value) ? value : DEFAULT_HOLO_MODE
}

export function normalizePortraitEffectMode(value) {
  return VALID_PORTRAIT_EFFECT_MODES.includes(value) ? value : DEFAULT_PORTRAIT_EFFECT_MODE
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
    return {
      holoMode: DEFAULT_HOLO_MODE,
      portraitEffectMode: DEFAULT_PORTRAIT_EFFECT_MODE
    }
  }
  try {
    return {
      holoMode: normalizeHoloMode(storage.getItem(HOLO_MODE_STORAGE_KEY)),
      portraitEffectMode: normalizePortraitEffectMode(storage.getItem(PORTRAIT_EFFECT_STORAGE_KEY))
    }
  } catch {
    return {
      holoMode: DEFAULT_HOLO_MODE,
      portraitEffectMode: DEFAULT_PORTRAIT_EFFECT_MODE
    }
  }
}

export function savePagePreferences(prefs = {}, storage = getDefaultStorage()) {
  const hasHolo = Object.prototype.hasOwnProperty.call(prefs, 'holoMode')
  const hasPortrait = Object.prototype.hasOwnProperty.call(prefs, 'portraitEffectMode')
  const current = loadPagePreferences(storage)
  const nextHoloMode = hasHolo ? normalizeHoloMode(prefs.holoMode) : current.holoMode
  const nextPortraitMode = hasPortrait
    ? normalizePortraitEffectMode(prefs.portraitEffectMode)
    : current.portraitEffectMode

  if (storage && typeof storage.setItem === 'function') {
    try {
      if (hasHolo) storage.setItem(HOLO_MODE_STORAGE_KEY, nextHoloMode)
      if (hasPortrait) storage.setItem(PORTRAIT_EFFECT_STORAGE_KEY, nextPortraitMode)
    } catch {
      // 忽略无痕模式或存储受限时的异常
    }
  }
  return {
    holoMode: nextHoloMode,
    portraitEffectMode: nextPortraitMode
  }
}

export function applyHoloModeToDocument(mode, doc = typeof document !== 'undefined' ? document : null) {
  const normalized = normalizeHoloMode(mode)
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.holoMode = normalized
  }
  return normalized
}

export function applyPortraitEffectModeToDocument(mode, doc = typeof document !== 'undefined' ? document : null) {
  const normalized = normalizePortraitEffectMode(mode)
  if (doc?.documentElement?.dataset) {
    doc.documentElement.dataset.portraitEffect = normalized
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    window.dispatchEvent(new CustomEvent(PORTRAIT_EFFECT_CHANGE_EVENT, { detail: normalized }))
  }
  return normalized
}

export function readPortraitEffectEnabled(doc = typeof document !== 'undefined' ? document : null) {
  const raw = doc?.documentElement?.dataset?.portraitEffect
  if (raw) return normalizePortraitEffectMode(raw) !== 'off'
  return loadPagePreferences().portraitEffectMode !== 'off'
}
