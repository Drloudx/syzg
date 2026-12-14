import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PORTRAIT_AURA_PRESETS,
  createAuraParticles,
  getPortraitAuraPreset,
  normalizeAuraElement
} from '../../src/utils/portraitAuraConfig.js'

test('normalizeAuraElement 正确归一化中英文与数字属性枚举并回退 default', () => {
  assert.equal(normalizeAuraElement('water'), 'water')
  assert.equal(normalizeAuraElement('水'), 'water')
  assert.equal(normalizeAuraElement(1), 'water')
  assert.equal(normalizeAuraElement('FIRE'), 'fire')
  assert.equal(normalizeAuraElement('火'), 'fire')
  assert.equal(normalizeAuraElement(2), 'fire')
  assert.equal(normalizeAuraElement('风'), 'wind')
  assert.equal(normalizeAuraElement('earth'), 'ground')
  assert.equal(normalizeAuraElement('地'), 'ground')
  assert.equal(normalizeAuraElement('unknown'), 'default')
  assert.equal(normalizeAuraElement(null), 'default')

  for (const key of ['water', 'fire', 'wind', 'ground', 'default']) {
    const preset = getPortraitAuraPreset(key)
    assert.equal(preset, PORTRAIT_AURA_PRESETS[key])
    assert.ok(preset.count >= 8)
  }
})

test('createAuraParticles 生成确定性且范围合法的背景光尘种子', () => {
  const preset = getPortraitAuraPreset('water')
  const a = createAuraParticles(preset)
  const b = createAuraParticles(preset)
  assert.equal(a.length, preset.count)
  assert.deepEqual(a, b)
  for (const p of a) {
    assert.ok(p.xNorm >= 0.05 && p.xNorm <= 0.95)
    assert.ok(p.yNorm >= 0 && p.yNorm <= 1)
    assert.ok(p.size >= preset.minSize && p.size <= preset.maxSize)
  }
})
