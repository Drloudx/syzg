import test from 'node:test'
import assert from 'node:assert/strict'
import { buildHeroSpineActions, describeSpineAnimation } from '../../src/utils/heroSpineAnimations.js'

test('describeSpineAnimation 正确映射常见动作、元素变体与专属动作', () => {
  assert.deepEqual(describeSpineAnimation('idle_front'), {
    anim: 'idle_front',
    label: '正面待机',
    group: 'basic',
    loop: true
  })
  assert.deepEqual(describeSpineAnimation('digging'), {
    anim: 'digging',
    label: '挖矿',
    group: 'camp',
    loop: true
  })
  assert.equal(describeSpineAnimation('attack2_front_fire').label, '普攻 2（正/火）')
  assert.equal(describeSpineAnimation('skill2_3b').label, '技能 2 - 3B')
  assert.equal(describeSpineAnimation('spec_dance_2').label, '专属：舞蹈 2')
  assert.equal(describeSpineAnimation('spec_dance_2').loop, true)
  assert.equal(describeSpineAnimation('idle_front_blink').loop, false)
  assert.equal(describeSpineAnimation('idle_front_blink').pauseMs, 1400)
})

test('buildHeroSpineActions 稳定生成 5 个高频快捷项并完整保留全部动作分组', () => {
  const anims = [
    'idle_front', 'idle_back', 'walk_front', 'run_front',
    'attack1_front', 'attack2_front', 'skill1', 'skill2',
    'hurt_front', 'win', 'win_idle', 'die',
    'collect', 'digging', 'logging', 'spec_dance'
  ]
  const catalog = buildHeroSpineActions(anims)
  assert.equal(catalog.totalCount, anims.length)
  assert.deepEqual(catalog.quick.map(x => x.label), ['待机', '行走', '攻击', '技能', '胜利'])
  const groupedCount = catalog.groups.reduce((sum, g) => sum + g.items.length, 0)
  assert.equal(groupedCount, anims.length)
  const winItem = catalog.groups.find(g => g.key === 'combat')?.items.find(i => i.anim === 'win')
  assert.equal(winItem?.returnTo, 'win_idle')
})
