import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV_ROUTES, getGroupedNavRoutes } from '../../src/config/navRoutes.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('活动汇总导航紧跟活动副本之后，图标与路由配置完整', () => {
  const groups = getGroupedNavRoutes()
  const encyclopedia = groups.find(g => g.key === 'encyclopedia')
  assert.ok(encyclopedia, '应存在图鉴资料分组')

  const paths = encyclopedia.items.map(i => i.path)
  const actDungeonsIdx = paths.indexOf('/activity-dungeons')
  const actIdx = paths.indexOf('/activities')
  assert.ok(actDungeonsIdx >= 0 && actIdx === actDungeonsIdx + 1, '活动汇总应紧跟在活动副本之后')

  const entry = NAV_ROUTES.find(r => r.path === '/activities')
  assert.ok(entry && entry.name === '活动汇总', 'NAV_ROUTES 应包含活动汇总')
  assert.ok(existsSync(join(repoRoot, 'public', entry.icon.replace(/^\//, ''))), `图标应存在: ${entry.icon}`)

  const routerFile = readFileSync(join(repoRoot, 'src/router/index.js'), 'utf8')
  assert.match(routerFile, /path:\s*'\/activities'/, 'router 应注册 /activities 路由')
})

test('activities.json 严格收录 12 个在期活动，剔除未开放/过期废案与每日活跃，且图片目录无多余残留', () => {
  const data = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/activities.json'), 'utf8'))
  assert.equal(data.activities.length, 12, '应严谨收录 12 个在期活动')

  const ids = new Set(data.activities.map(a => a.id))
  for (const forbidden of ['sp2', 'newHero2', 'emBattle', 'nightmareTrial', 'picShow', 'cdKey', 'daily', 'activityCheckIn', 'pvpRankWin']) {
    assert.ok(!ids.has(forbidden), `不得包含未开放/过期废案/每日活跃条目: ${forbidden}`)
  }

  for (const act of data.activities) {
    assert.ok(act.id && act.name && act.category && act.summary, `活动 ${act.id} 基础展示字段应齐全`)
    assert.equal(act.coverImage, `/images/activities/${act.id}.webp`, `活动 ${act.id} 封面路径应按 ID 统一命名`)
    assert.equal(act.bannerImage, `/images/activities/${act.id}.webp`, `活动 ${act.id} 详情图路径应按 ID 统一命名`)
    assert.ok(existsSync(join(repoRoot, 'public', act.coverImage.replace(/^\//, ''))), `活动图片应存在: ${act.coverImage}`)
  }

  const diskFiles = readdirSync(join(repoRoot, 'public/images/activities')).sort()
  const expectedFiles = data.activities.map(a => `${a.id}.webp`).sort()
  assert.deepEqual(diskFiles, expectedFiles, 'public/images/activities 目录应仅包含 12 张与活动 ID 一一对应的图片，无多余旧图')

  // 洛莉安的幽夜古堡：真实副本首通 + 夜之符兑换奖励（严禁灿金回忆拼图）
  const sp1 = data.activities.find(a => a.id === 'sp1')
  assert.ok(sp1, '应包含洛莉安的幽夜古堡')
  const sp1JsonText = JSON.stringify(sp1)
  assert.ok(!sp1JsonText.includes('item_20034') && !sp1JsonText.includes('灿金回忆拼图'), '幽夜古堡不得包含灿金回忆拼图')
  assert.ok(!sp1.previewRewards.some(r => r.typeId === 'item_20035') && !sp1.totalRewards.some(r => r.typeId === 'item_20035'), '幽夜古堡奖励不得混入入场券回廊挑战之证')
  const keReward = sp1.totalRewards.find(r => r.typeId === 'item_00002')
  assert.equal(keReward?.min, 2500, '幽夜古堡 20 层首通氪金应合计 2500')
  assert.ok(sp1.totalRewards.some(r => r.typeId === 'item_29201'), '幽夜古堡应产出夜之符')
  assert.ok(sp1.exchangeHighlights?.some(r => r.typeId === 'item_441006'), '幽夜古堡限时兑换应包含大罪姬的链锤')
  assert.ok(sp1.exchangeHighlights?.some(r => r.typeId === 'item_443005'), '幽夜古堡限时兑换应包含符刻石像鬼的面盔')

  // 通行证仅 S0（78级），含皮肤 skin036a、3 个付费档位与免费/付费汇总
  const bp = data.activities.find(a => a.id === 'battlePass')
  assert.ok(bp?.battlePass, '应包含荒野通行手册')
  assert.equal(bp.battlePass.seasonId, 'S0')
  assert.equal(bp.battlePass.maxLevel, 78)
  assert.equal(bp.battlePass.levels.length, 78)
  assert.equal(bp.battlePass.skin.itemId, 'skin036a')
  assert.equal(bp.battlePass.buyLevelCost, '100 氪金', '通行证购级消耗应为 100 氪金')
  assert.equal(bp.battlePass.tiers?.length, 3, '通行证应包含 68/98/30 三个付费档位')
  const tier98 = bp.battlePass.tiers.find(t => t.id === '98battlePass')
  assert.equal(tier98?.levelUp, 20, '98 档通行证应直升 20 级')
  assert.ok(tier98?.bonusRewards?.some(r => r.typeId === 'item_52101'), '98 档应附赠小屋外观：乡野情调')
  assert.ok(bp.battlePass.freeSummary.length > 0 && bp.battlePass.paySummary.length > 0, '通行证应汇总免费与付费总奖励')

  // 伙伴试用应包含固定阵容、敌方波次与精准卡池跳转
  const deliTrial = data.activities.find(a => a.id === 'newHero1')
  assert.equal(deliTrial?.trialHero?.fixedTeam?.length, 2, '德莉试用应包含德莉+菲娜双人固定阵容')
  assert.equal(deliTrial?.trialHero?.waves?.length, 3, '德莉试用应包含 3 波敌军')
  assert.ok(deliTrial.trialHero.waves.every(w => w.enemies.every(e => Boolean(e.icon))), '德莉试用波次怪物均应配有头像')
  assert.equal(deliTrial?.trialHero?.gachaPool?.poolId, 'hero:4ce:2', '德莉试用应关联公主招募卡池')
  const lorianTrial = data.activities.find(a => a.id === 'newHero3')
  assert.equal(lorianTrial?.trialHero?.fixedTeam?.length, 1, '洛莉安试用应包含单人固定阵容')
  assert.ok(lorianTrial.trialHero.waves.every(w => w.enemies.every(e => Boolean(e.icon))), '洛莉安试用波次怪物均应配有头像')
  assert.equal(lorianTrial?.trialHero?.gachaPool?.poolId, 'hero:4ce:5', '洛莉安试用应关联幽夜招募卡池')

  // 世界探险挑战应匹配 23 个主线关卡直达
  const explore = data.activities.find(a => a.id === 'battleRewardList')
  const linkedSteps = (explore?.steps || []).filter(s => s.chapterId && s.stageId)
  assert.equal(linkedSteps.length, 23, '世界探险挑战应有 23 个关卡可直达关卡图鉴')

  // 大额订单 7 笔消耗与奖励
  const largeOrder = data.activities.find(a => a.id === 'largeOrder')
  assert.equal(largeOrder?.orders?.length, 7, '菲尔的大额订单应包含 7 笔订单明细')
  assert.ok(largeOrder?.bonusMilestone?.rewards?.length > 0, '菲尔的大额订单应包含累计总奖')

  // 充值返利无 Unity 颜色标签残留
  const rebate = data.activities.find(a => a.id === 'rechargeRebate')
  assert.ok(rebate?.ruleSections?.length >= 5, '充值返利应拆分为分段规则')
  for (const sec of rebate.ruleSections) {
    for (const line of sec.lines) {
      assert.doesNotMatch(line, /\[[0-9a-fA-F]{6}\]|\[-\]/, '充值返利文案不得残留 Unity 色码标签')
    }
  }
})

test('search-index.json 包含活动汇总条目', () => {
  const index = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/search-index.json'), 'utf8'))
  const actEntries = index.filter(item => item.type === 'activity')
  assert.equal(actEntries.length, 12, 'search-index 应收录全部 12 个在期活动')
  assert.ok(actEntries.some(e => e.id === 'battlePass' && e.name === '荒野通行手册'))
})
