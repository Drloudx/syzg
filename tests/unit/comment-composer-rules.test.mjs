import test from 'node:test'
import assert from 'node:assert/strict'
import { isTouchComposerViewport, shouldSendOnEnter } from '../../src/utils/commentComposerRules.js'
import { openAccountModal, registerAccountModal } from '../../src/utils/accountModal.js'

test('桌面端 enter 模式按 Enter 发送、Shift+Enter 换行', () => {
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: false, shiftKey: false }), true)
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: false, shiftKey: true }), false)
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: false, ctrlKey: true }), true)
})

test('桌面端 ctrlEnter 模式按 Ctrl/Cmd+Enter 发送、普通 Enter 换行', () => {
  assert.equal(shouldSendOnEnter({ sendMode: 'ctrlEnter', isCoarsePointer: false, shiftKey: false }), false)
  assert.equal(shouldSendOnEnter({ sendMode: 'ctrlEnter', isCoarsePointer: false, ctrlKey: true }), true)
  assert.equal(shouldSendOnEnter({ sendMode: 'ctrlEnter', isCoarsePointer: false, metaKey: true }), true)
})

test('触屏软键盘下普通 Enter 默认换行不误发，外接键盘 Ctrl+Enter 仍可发送', () => {
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: true, shiftKey: false }), false)
  assert.equal(shouldSendOnEnter({ sendMode: 'ctrlEnter', isCoarsePointer: true, shiftKey: false }), false)
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: true, ctrlKey: true }), true)
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: true, metaKey: true }), true)
})

test('输入法组词中绝不触发发送', () => {
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: false, isComposing: true }), false)
  assert.equal(shouldSendOnEnter({ sendMode: 'enter', isCoarsePointer: false, keyCode: 229 }), false)
})

test('isTouchComposerViewport 正确识别粗指针或窄屏', () => {
  assert.equal(isTouchComposerViewport(null), false)
  assert.equal(
    isTouchComposerViewport({ innerWidth: 1280, matchMedia: () => ({ matches: false }) }),
    false
  )
  assert.equal(
    isTouchComposerViewport({ innerWidth: 1024, matchMedia: () => ({ matches: true }) }),
    true
  )
  assert.equal(
    isTouchComposerViewport({ innerWidth: 390, matchMedia: () => ({ matches: false }) }),
    true
  )
})

test('openAccountModal 支持无参调用与透传 closeOnAuth 选项', () => {
  const calls = []
  registerAccountModal((opts) => calls.push(opts))

  openAccountModal()
  openAccountModal({ closeOnAuth: true, onAuthSuccess: 'cb' })

  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], {})
  assert.deepEqual(calls[1], { closeOnAuth: true, onAuthSuccess: 'cb' })

  registerAccountModal(null)
})
