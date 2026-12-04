/**
 * 判断评论输入框按下 Enter 时是否应当立即发送。
 *
 * - 输入法组词中（`isComposing` 或 `keyCode === 229`）：绝不发送，避免选词误发。
 * - 触屏/窄屏软键盘（`isCoarsePointer === true`）：手机端没有物理 Shift+Enter，
 *   右下角回车键默认应负责换行，提交统一点击右侧发送/发布按钮（若外接键盘按 Ctrl/Cmd+Enter 仍可发送）。
 * - 桌面端：按用户选定的 `sendMode`（默认 Enter 发送 / Shift+Enter 换行；可选 Ctrl+Enter 发送）。
 */
export function shouldSendOnEnter({
  sendMode = 'enter',
  isCoarsePointer = false,
  shiftKey = false,
  ctrlKey = false,
  metaKey = false,
  isComposing = false,
  keyCode = 0
} = {}) {
  if (isComposing || keyCode === 229) return false
  const withModifier = Boolean(ctrlKey || metaKey)
  if (isCoarsePointer) return withModifier
  return sendMode === 'ctrlEnter' ? withModifier : withModifier || !shiftKey
}

/**
 * 检测当前是否处于触屏/移动端软键盘交互环境。
 */
export function isTouchComposerViewport(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return false
  const coarse = Boolean(win.matchMedia?.('(pointer: coarse)')?.matches)
  const narrow = typeof win.innerWidth === 'number' && win.innerWidth <= 767
  return coarse || narrow
}
