import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resolveExchangeDisplayName } from '../../src/utils/exchangeData.js'

const repoRoot = resolve(import.meta.dirname, '..', '..')

test('resolveExchangeDisplayName 按兑换页口径映射真实展示名', () => {
  assert.equal(
    resolveExchangeDisplayName('tower', {
      id: 'ex_tower1_2',
      name: '塔兑换_魔物券',
      rewardItems: [{ typeId: 'item_21001', name: '特别招待券', quality: 5 }]
    }),
    '特别招待券'
  )
  assert.equal(
    resolveExchangeDisplayName('shop', {
      id: 'bke008',
      name: '银币×2000',
      rewardItems: [{ typeId: 'item_00001', name: '银币', num: 2000, quality: 5 }]
    }),
    '银币×2000'
  )
  assert.equal(
    resolveExchangeDisplayName('shop', {
      id: 'fuZhuang007',
      name: '彩虹芭菲公主',
      skin: { name: '彩虹芭菲公主', heroName: '德莉', quality: 5 }
    }),
    '彩虹芭菲公主'
  )
  assert.equal(
    resolveExchangeDisplayName('pack', {
      id: 'dailySupply01',
      name: '下午茶',
      displayName: '下午茶',
      rewardItems: [{ typeId: 'item_30001', name: '蜂蜜面包', quality: 5 }]
    }),
    '下午茶'
  )
})

test('search-index.json 兑换条目均使用映射后名称且不含已移除的 gem 分类', () => {
  const index = JSON.parse(readFileSync(resolve(repoRoot, 'public/data/parsed/search-index.json'), 'utf8'))
  const exchanges = index.filter(item => item.type === 'exchange')
  assert.ok(exchanges.length >= 300, `兑换条目数应 >= 300，当前: ${exchanges.length}`)

  assert.equal(exchanges.filter(item => item.exchangeCat === 'gem').length, 0, '不应保留已迁移至符石图鉴的 gem 兑换条目')

  const badNames = exchanges.filter(item =>
    /^[a-z0-9_]+$/i.test(item.name)
    || /塔兑换_|a\*2|兔子通用|pvpExchange|每日\d票|紫礼物\d|蓝礼[ABC]/i.test(item.name)
  )
  assert.deepEqual(badNames.map(x => `${x.id}:${x.name}`), [], '不应出现未映射的策划内部名或原始 ID')

  const towerTicket = exchanges.find(item => item.id === 'ex_tower1_2')
  assert.ok(towerTicket, '应保留神匠之塔兑换 ex_tower1_2')
  assert.equal(towerTicket.name, '特别招待券')
  assert.equal(towerTicket.quality, 5)
  assert.ok(!towerTicket.categoryTags.includes('塔1'), '单子类内部代号 塔1 不应暴露在标签中')
})
