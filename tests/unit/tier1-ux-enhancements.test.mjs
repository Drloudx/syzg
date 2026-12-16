import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV_ROUTES, getGroupedNavRoutes, navNameOf } from '../../src/config/navRoutes.js'
import { ENABLE_GACHA_SIMULATOR } from '../../src/config/featureFlags.js'
import { buildGlobalPageEntries } from '../../src/composables/app/useGlobalSearch.js'
import { buildItemRelations } from '../../src/utils/relationData.js'
import {
  COMMENT_DRAFTS_KEY,
  MAX_COMMENT_DRAFT_PAGES,
  clearCommentDraft,
  readCommentDraft,
  writeCommentDraft
} from '../../src/utils/commentDrafts.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null },
    setItem(k, v) { map.set(k, String(v)) },
    removeItem(k) { map.delete(k) }
  }
}

test('导航分组覆盖全部路由并保持原有分组结构', () => {
  assert.equal(navNameOf('/damage'), '伤害计算')
  assert.equal(navNameOf('/monster-team'), '魔物出战')
  assert.equal(navNameOf('/pvp'), '挑战赛')
  assert.equal(navNameOf('/hidden'), '被隐藏的物品')
  assert.equal(navNameOf('/misc'), '其他')

  const groups = getGroupedNavRoutes()
  assert.deepEqual(
    groups.map(g => g.key),
    ['encyclopedia', 'tools', 'misc']
  )
  assert.deepEqual(
    groups.map(g => g.label),
    ['图鉴资料', '实用工具', '其他功能']
  )
  const encyclopediaGroup = groups.find(g => g.key === 'encyclopedia')
  const encyclopediaPaths = encyclopediaGroup.items.map(i => i.path)
  const actIdx = encyclopediaPaths.indexOf('/activities')
  assert.ok(actIdx >= 0)
  assert.equal(encyclopediaPaths[actIdx + 1], '/pvp')
  assert.equal(encyclopediaPaths[actIdx + 2], '/hidden')
  const toolsGroup = groups.find(g => g.key === 'tools')
  assert.deepEqual(
    toolsGroup.items.map(i => i.path),
    ENABLE_GACHA_SIMULATOR
      ? ['/gacha', '/gacha/analysis', '/damage', '/petseggs', '/monster-team']
      : ['/gacha/analysis', '/damage', '/petseggs', '/monster-team']
  )
  const groupedPaths = groups.flatMap(g => g.items.map(i => i.path))
  assert.equal(groupedPaths.length, NAV_ROUTES.length)
  assert.deepEqual(new Set(groupedPaths), new Set(NAV_ROUTES.map(r => r.path)))
})

test('search-index.json 包含新增 7 类实体、技能关键词与隐藏点位直达字段', () => {
  const index = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/search-index.json'), 'utf8'))
  assert.ok(Array.isArray(index) && index.length > 3000)

  const expectedTypes = ['relic', 'rune', 'tower', 'activity_dungeon', 'freight', 'daily', 'skin']
  for (const type of expectedTypes) {
    assert.ok(index.some(item => item.type === type), `search-index 应包含类型 ${type}`)
  }

  const hiddenEntry = index.find(item => item.type === 'hidden')
  assert.ok(hiddenEntry?.hiddenId, 'hidden 搜索条目应带 hiddenId 以便直达')
  assert.ok(hiddenEntry?.bigMapName, 'hidden 搜索条目应带 bigMapName 以便定位区域')

  const skinEntry = index.find(item => item.type === 'skin')
  assert.ok(skinEntry?.heroId, 'skin 搜索条目应带 heroId')

  const towerEntry = index.find(item => item.type === 'tower')
  assert.ok(Number(towerEntry?.layer) > 0, 'tower 搜索条目应带 layer 数值')

  const roleEntry = index.find(item => item.type === 'role' && item.id === 'hero_019')
  assert.ok(roleEntry?.keywords.includes('焚火冲击'), '角色搜索关键词应包含技能名')

  const petEntry = index.find(item => item.type === 'pet' && item.id === 'pet_007')
  assert.ok(petEntry?.keywords.includes('连戳技巧'), '魔物搜索关键词应包含特性/技能名')
})

test('物品关联数据包含角色赠礼偏好反查、按好感度降序且排除主角希尔', () => {
  const relations = buildItemRelations({
    items: [
      { typeId: 'item_gift_sample', name: '草莓甜点', quality: 3 }
    ],
    heroes: [
      {
        id: 'hero_001',
        name: '希尔',
        icon: 'at_001',
        rare: 3,
        itemFavor: [{ id: 'item_gift_sample', points: 300 }]
      },
      {
        id: 'hero_a',
        name: '角色A',
        icon: 'at_a',
        rare: 5,
        itemFavor: [{ id: 'item_gift_sample', points: 60 }]
      },
      {
        id: 'hero_b',
        name: '角色B',
        icon: 'at_b',
        rare: 3,
        itemFavor: [{ id: 'item_gift_sample', points: 120 }]
      }
    ]
  })
  const list = relations.item_gift_sample || []
  assert.equal(list.length, 2)
  assert.ok(!list.some(r => r.id === 'hero_001'), '主角希尔无法送礼，不应出现在赠礼反查中')
  assert.equal(list[0].relationType, 'hero_favor')
  assert.equal(list[0].id, 'hero_b')
  assert.equal(list[0].points, 120)
  assert.equal(list[1].id, 'hero_a')

  const parsedRelations = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/item-relations.json'), 'utf8'))
  const allFavor = Object.values(parsedRelations.relations || {}).flat().filter(r => r.relationType === 'hero_favor')
  assert.ok(!allFavor.some(r => r.id === 'hero_001'), '正式产物 item-relations.json 不得包含主角希尔的赠礼关联')

  const favorForMacaron = (parsedRelations.relations?.item_27003 || []).filter(r => r.relationType === 'hero_favor')
  assert.ok(favorForMacaron.length > 0, 'item_27003（秋日马卡龙）应反查出喜爱该礼物的伙伴')
  assert.equal(favorForMacaron[0].points, 60)
  for (let i = 1; i < favorForMacaron.length; i += 1) {
    assert.ok(favorForMacaron[i - 1].points >= favorForMacaron[i].points, '同物品伙伴好感偏好应按点数降序')
  }
})

test('commentDrafts 支持按 pageKey 读写、清空与上限裁剪', () => {
  const storage = createMemoryStorage()

  assert.equal(readCommentDraft('site:general', storage), null)

  writeCommentDraft('site:general', {
    body: '测试草稿 [e:tieba:tb_yiwen]',
    replyTo: { id: 42, nick: '学者', body: '上一条评论', extraField: 'ignored' }
  }, storage)

  const loaded = readCommentDraft('site:general', storage)
  assert.equal(loaded?.body, '测试草稿 [e:tieba:tb_yiwen]')
  assert.deepEqual(loaded?.replyTo, { id: 42, nick: '学者', body: '上一条评论' })

  // 正文与回复均为空时自动清理
  writeCommentDraft('site:general', { body: '   ', replyTo: null }, storage)
  assert.equal(readCommentDraft('site:general', storage), null)

  // 发送成功后清除
  writeCommentDraft('item:item_00001', { body: '待发内容' }, storage)
  clearCommentDraft('item:item_00001', storage)
  assert.equal(readCommentDraft('item:item_00001', storage), null)

  // 超出页数上限时保留最近写入的页面
  for (let i = 0; i < MAX_COMMENT_DRAFT_PAGES + 5; i += 1) {
    writeCommentDraft(`page:${i}`, { body: `draft-${i}` }, storage)
  }
  const rawStore = JSON.parse(storage.getItem(COMMENT_DRAFTS_KEY))
  assert.equal(Object.keys(rawStore).length, MAX_COMMENT_DRAFT_PAGES)
})

test('全局搜索页面入口覆盖全站导航路由及培育室槽位等别名词', () => {
  const pageEntries = buildGlobalPageEntries()
  const byPath = new Set(pageEntries.map(e => e.targetPath))
  for (const r of NAV_ROUTES) {
    assert.ok(byPath.has(r.path), `全局搜索页面入口缺少路由 ${r.path}`)
  }

  const slotCost = pageEntries.find(e => e.id === 'page-slot-cost')
  assert.ok(slotCost)
  assert.equal(slotCost.name, '培育室槽位扩建消耗')
  assert.equal(slotCost.targetPath, '/misc')
  assert.ok(slotCost.keywords.includes('培育室') && slotCost.keywords.includes('槽位消耗') === false ? slotCost.keywords.includes('槽位') && slotCost.keywords.includes('消耗') : true)

  const matchAll = q => {
    const parts = q.trim().toLowerCase().split(/\s+/)
    return pageEntries.filter(e => parts.every(p => e.keywords.includes(p)))
  }
  assert.ok(matchAll('培育室').some(e => e.targetPath === '/misc'))
  assert.ok(matchAll('槽位 消耗').some(e => e.targetPath === '/misc'))
  assert.ok(matchAll('dps').some(e => e.targetPath === '/damage'))
  assert.ok(matchAll('pvp').some(e => e.targetPath === '/pvp'))
})
