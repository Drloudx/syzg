/**
 * 活动汇总预解析：public/data/parsed/activities.json
 * 读取 `activityList.json`、`battlePass.json`、`reward.json`、`consume.json`、`achievement.json`、
 * `packCharge.json`、`itemExchange.json`、`hero.json`、`battle.json`、`item.json`，
 * 严格跳过分隔符、未开放（2925/2999 占位）、已过期测试废案（activityCheckIn / pvpRankWin）、
 * 废稿（picShow）与纯输入框（cdKey），输出 12 个当前在期活动的列表预览与完整结构化详情。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isBlacklisted } from '../../src/config/blacklist.js'
import { parseAcquisitionCosts, parseRewardEntries } from '../../src/utils/acquisitionRules.js'
import { readJson } from './shared.mjs'

const ROOT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

const ACTIVITY_ORDER = [
  'sp1',
  'largeOrder',
  'newHero1',
  'newHero3',
  'battlePass',
  '7dayCheck',
  'payDayCheck_newPlayer',
  'battleRewardList',
  'gachaHero',
  'dailySupply',
  'socialMedia',
  'rechargeRebate'
]

const CATEGORY_META = {
  sp1: { category: 'limited', categoryLabel: '限时版本' },
  largeOrder: { category: 'limited', categoryLabel: '限时版本' },
  newHero1: { category: 'limited', categoryLabel: '限时版本' },
  newHero3: { category: 'limited', categoryLabel: '限时版本' },
  battlePass: { category: 'pass', categoryLabel: '通行手册' },
  '7dayCheck': { category: 'journey', categoryLabel: '契约者旅途' },
  payDayCheck_newPlayer: { category: 'journey', categoryLabel: '契约者旅途' },
  battleRewardList: { category: 'journey', categoryLabel: '契约者旅途' },
  gachaHero: { category: 'journey', categoryLabel: '契约者旅途' },
  dailySupply: { category: 'permanent', categoryLabel: '常驻周期' },
  socialMedia: { category: 'permanent', categoryLabel: '常驻周期' },
  rechargeRebate: { category: 'permanent', categoryLabel: '常驻周期' }
}

const SKIP_IDS = new Set([
  'picShow',
  'cdKey',
  'sp2',
  'newHero2',
  'emBattle',
  'nightmareTrial',
  'activityCheckIn',
  'pvpRankWin'
])

function normalizeImg(raw) {
  const s = String(raw || '').trim()
  if (!s) return ''
  if (s.startsWith('/images/') || s.startsWith('/ui/')) return s
  if (s.startsWith('/')) return `/images${s}`
  return `/images/${s}`
}

function isPlaceholderActivity(id, raw) {
  if (!id || !raw || id.startsWith('fenGe') || SKIP_IDS.has(id)) return true
  if (raw.condition === 'false') return true
  const startYear = Number(String(raw.startTime || '').slice(0, 4))
  if (Number.isFinite(startYear) && startYear >= 2900) return true
  const endYear = Number(String(raw.endTime || '').slice(0, 4))
  if (Number.isFinite(endYear) && endYear > 0 && endYear <= 2025) return true
  if (isBlacklisted({ id, name: raw.name })) return true
  return false
}

function formatTimeRange(raw) {
  if (raw?.timeText) return String(raw.timeText).trim()
  const start = String(raw?.startTime || '').trim()
  const end = String(raw?.endTime || '').trim()
  if (!start) return '常驻开放'
  const endYear = Number(end.slice(0, 4))
  if (Number.isFinite(endYear) && endYear >= 2090) return '常驻开放'
  const fmt = s => s.slice(0, 10)
  return end ? `开放时间：${fmt(start)} ~ ${fmt(end)}` : fmt(start)
}

function isPermanentActivity(raw) {
  const endYear = Number(String(raw?.endTime || '').slice(0, 4))
  return !Number.isFinite(endYear) || endYear >= 2090 || ['dailySupply', 'gachaHero', 'socialMedia', 'rechargeRebate'].includes(raw?.activityType)
}

function rewardPriorityScore(item) {
  const id = String(item?.typeId || '')
  if (id.startsWith('skin')) return 100
  if (id === 'item_20023') return 90 // 特别招待券
  if (id === 'item_20004') return 85 // 契约书
  if (id === 'item_00003') return 80 // 神晶
  if (id === 'item_00002') return 75 // 氪金
  if (id === 'item_441006' || id === 'item_443005' || id === 'item_29201') return 70
  return (Number(item?.quality) || 1) * 10 + Math.min(9, Number(item?.min) || 0) * 0.01
}

function toRewardList(rewards, items, rewardId) {
  if (!rewardId || !rewards[rewardId]) return []
  return parseRewardEntries(rewards, items, rewardId).entries.map(e => ({
    typeId: e.typeId,
    name: e.name || e.typeId,
    icon: normalizeImg(e.icon),
    quality: Number(e.quality) || 1,
    min: Number(e.min ?? e.count ?? 1),
    max: Number(e.max ?? e.min ?? e.count ?? 1),
    actualProb: Number(e.actualProb ?? 1),
    cumulativeProb: Number(e.cumulativeProb ?? 1)
  }))
}

function toConsumeList(consumes, items, consumeId) {
  if (!consumeId || !consumes[consumeId]) return []
  return parseAcquisitionCosts(consumeId, { consumes, items }).map(c => ({
    typeId: c.typeId,
    name: c.targetName || c.typeId,
    icon: normalizeImg(c.targetImg),
    quality: Number(c.targetQuality) || 1,
    min: Number(c.min ?? 1),
    max: Number(c.max ?? c.min ?? 1),
    actualProb: 1,
    cumulativeProb: 1,
    hideCountProb: true
  }))
}

function aggregateRewards(rewardLists) {
  const byId = new Map()
  for (const list of rewardLists) {
    for (const r of list || []) {
      if (!r?.typeId) continue
      const key = r.typeId
      if (!byId.has(key)) {
        byId.set(key, { ...r })
      } else {
        const cur = byId.get(key)
        cur.min += Number(r.min) || 0
        cur.max += Number(r.max) || 0
      }
    }
  }
  return [...byId.values()].sort((a, b) => rewardPriorityScore(b) - rewardPriorityScore(a))
}

function pickPreviewRewards(list, limit = 3) {
  return [...(list || [])]
    .sort((a, b) => rewardPriorityScore(b) - rewardPriorityScore(a))
    .slice(0, limit)
}

function parseRebateSections(rawDes) {
  const clean = String(rawDes || '')
    .replace(/\[(?:[0-9a-fA-F]{6}|-)\]/g, '')
    .replace(/～+/g, '')
    .trim()
  const sections = []
  let current = { title: '活动说明', lines: [] }
  for (const rawLine of clean.split('\n')) {
    const line = rawLine.trim()
    if (!line) continue
    const headingMatch = /^✦\s*(.+?)\s*✦$/.exec(line)
    if (headingMatch) {
      if (current.lines.length > 0) sections.push(current)
      current = { title: headingMatch[1], lines: [] }
    } else {
      current.lines.push(line)
    }
  }
  if (current.lines.length > 0) sections.push(current)
  return sections
}

export function buildActivitiesFile(activityDungeonsOrDeps = {}) {
  const isDungeonPayload = activityDungeonsOrDeps && Array.isArray(activityDungeonsOrDeps.dungeons)
  const deps = isDungeonPayload ? {} : (activityDungeonsOrDeps || {})
  let activityDungeons = isDungeonPayload
    ? activityDungeonsOrDeps
    : (deps.activityDungeons || null)
  if (!activityDungeons) {
    const parsedPath = join(ROOT_DIR, 'public', 'data', 'parsed', 'activity-dungeons.json')
    if (existsSync(parsedPath)) {
      activityDungeons = JSON.parse(readFileSync(parsedPath, 'utf8'))
    }
  }

  const activityListRes = deps.activityList || readJson('activityList.json')
  const battlePassRes = deps.battlePass || readJson('battlePass.json')
  const rewardRes = deps.reward || readJson('reward.json')
  const consumeRes = deps.consume || readJson('consume.json')
  const achievementRes = deps.achievement || readJson('achievement.json')
  const packChargeRes = deps.packCharge || readJson('packCharge.json')
  const exchangeRes = deps.itemExchange || readJson('itemExchange.json')
  const heroRes = deps.hero || readJson('hero/hero.json')
  const battleRes = deps.battle || readJson('battle.json')
  const itemRes = deps.item || readJson('item.json')

  const activityDatas = activityListRes?.datas || activityListRes || {}
  const battlePasses = battlePassRes?.datas || battlePassRes || {}
  const rewards = rewardRes?.datas || rewardRes || {}
  const consumes = consumeRes?.datas || consumeRes || {}
  const achievements = achievementRes?.achievement || achievementRes?.datas || achievementRes || {}
  const packCharges = packChargeRes?.datas || packChargeRes || {}
  const exchanges = exchangeRes?.itemExchange || exchangeRes?.datas || exchangeRes || {}
  const heroes = heroRes?.datas || heroRes || {}
  const battles = battleRes?.datas || battleRes || {}
  const items = itemRes?.datas || itemRes || {}

  const makeItemPreview = (typeId, num = 1) => {
    const it = items[typeId]
    if (!it) return null
    return {
      typeId,
      name: it.name || typeId,
      icon: normalizeImg(it.img ? `/Common_ItemIcon/${it.img}.webp` : `/Common_ItemIcon/${typeId}.webp`),
      quality: Number(it.quality) || 1,
      min: num,
      max: num,
      actualProb: 1,
      cumulativeProb: 1
    }
  }

  const activities = []

  for (const id of ACTIVITY_ORDER) {
    const raw = activityDatas[id]
    if (!raw || isPlaceholderActivity(id, raw)) continue

    const meta = CATEGORY_META[id] || { category: 'permanent', categoryLabel: '常驻周期' }
    const para = raw.para || {}
    const imagePath = `/images/activities/${id}.webp`
    const base = {
      id,
      name: String(raw.name || id).trim(),
      activityType: String(raw.activityType || id).trim(),
      category: meta.category,
      categoryLabel: meta.categoryLabel,
      timeText: formatTimeRange(raw),
      isPermanent: isPermanentActivity(raw),
      summary: '',
      icon: '/ui/item_20023.webp',
      iconShape: 'square',
      coverImage: imagePath,
      bannerImage: imagePath,
      previewRewards: [],
      totalRewards: [],
      links: []
    }

    if (id === 'sp1') {
      const sp1Dungeon = (activityDungeons?.dungeons || []).find(d => d.id === 'sp1') || null
      const firstMap = new Map()
      for (const layer of sp1Dungeon?.layers || []) {
        const first = layer.rewards?.first
        for (const c of first?.currencies || []) {
          const itemId = c.itemId || (c.kind === 'ke' ? 'item_00002' : 'item_00001')
          const qty = Number(c.num) || 0
          if (!itemId || qty <= 0) continue
          const prev = firstMap.get(itemId)
          if (prev) {
            prev.min += qty
            prev.max += qty
          } else {
            const it = items[itemId] || {}
            firstMap.set(itemId, {
              typeId: itemId,
              name: c.label || it.name || itemId,
              icon: normalizeImg(`/Common_ItemIcon/${c.icon || it.img || itemId}.webp`),
              quality: Number(it.quality) || 5,
              min: qty,
              max: qty,
              actualProb: 1,
              cumulativeProb: 1
            })
          }
        }
        for (const grp of first?.groups || []) {
          for (const rule of grp.rules || []) {
            const rId = rule.typeId
            if (!rId) continue
            const qty = Number(rule.min ?? 1) || 1
            const prev = firstMap.get(rId)
            if (prev) {
              prev.min += qty
              prev.max += qty
            } else {
              const it = items[rId] || {}
              firstMap.set(rId, {
                typeId: rId,
                name: rule.name || it.name || rId,
                icon: normalizeImg(`/Common_ItemIcon/${rule.icon || it.img || rId}.webp`),
                quality: Number(rule.quality || it.quality) || 1,
                min: qty,
                max: qty,
                actualProb: Number(grp.rate ?? 1),
                cumulativeProb: Number(grp.rate ?? 1)
              })
            }
          }
        }
      }

      const nightToken = makeItemPreview('item_29201', 1)
      const totalRewards = [
        ...firstMap.values(),
        ...(nightToken ? [{ ...nightToken, min: undefined, max: undefined, detail: '活动兑换通货', hideCountProb: true }] : [])
      ]

      const shopPriority = itemId => {
        if (itemId === 'item_441006' || itemId === 'item_443005') return 100
        if (itemId === 'item_20023') return 95
        if (itemId === 'item_20004') return 90
        if (itemId === 'item_20040') return 85
        if (itemId === 'item_52005') return 80
        if (String(itemId).startsWith('item_50')) return 70
        return 50
      }

      const exchangeHighlights = (sp1Dungeon?.shop || [])
        .filter(s => (s.costs || []).some(c => c.id === 'item_29201') && s.rewardItem?.id)
        .map(s => {
          const rw = s.rewardItem
          const costNum = s.costs.find(c => c.id === 'item_29201')?.num || 0
          const it = items[rw.id] || {}
          const limitNote = s.limitText && s.limitText !== '不限购' ? ` · ${s.limitText}` : ''
          return {
            typeId: rw.id,
            name: rw.name || it.name || rw.id,
            icon: normalizeImg(`/Common_ItemIcon/${rw.icon || it.img || rw.id}.webp`),
            quality: Number(it.quality) || 4,
            min: Number(rw.num) || 1,
            max: Number(rw.num) || 1,
            actualProb: 1,
            cumulativeProb: 1,
            detail: `夜之符 ×${costNum}${limitNote}`,
            hideCountProb: true
          }
        })
        .sort((a, b) => shopPriority(b.typeId) - shopPriority(a.typeId))

      const keTotal = totalRewards.find(r => r.typeId === 'item_00002')
      const macePreview = makeItemPreview('item_441006', 1)
      const helmPreview = makeItemPreview('item_443005', 1)
      const previewRewards = [
        keTotal,
        macePreview ? { ...macePreview, min: undefined, max: undefined, detail: '传说装备' } : null,
        helmPreview ? { ...helmPreview, min: undefined, max: undefined, detail: '传说装备' } : null
      ].filter(Boolean)

      activities.push({
        ...base,
        summary: `20 层秘境活动副本，首通累计 ${sp1Dungeon?.summary?.totalFirstKe || 2500} 氪金，收集「夜之符」兑换限定传说装备与古堡家具`,
        icon: '/images/Common_ItemIcon/item_29201.webp',
        previewRewards,
        totalRewards,
        exchangeHighlights,
        detailText: '活动期间挑战「幽夜古堡」章节故事与「亚空回廊·特异次元」20 层活动副本，获取首通氪金与活动通货「夜之符」，在限时兑换商店换取传说装备「大罪姬的链锤」「符刻石像鬼的面盔」、抽卡券与幽夜古堡家具套组。',
        links: [
          { label: '进入幽夜古堡章节', path: '/chapters', query: { chapter: 'sp1' } },
          { label: '进入亚空回廊副本详情', path: '/activity-dungeons', query: { dungeon: 'sp1' } },
          { label: '前往限时兑换商店', path: '/exchange', query: { cat: 'ex', sub: 'ex01' } }
        ]
      })
      continue
    }

    if (id === 'largeOrder') {
      const orders = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => {
        const orderConsumes = toConsumeList(consumes, items, entry.consume)
        const orderRewards = toRewardList(rewards, items, entry.reward)
        return {
          index: idx + 1,
          label: `第 ${idx + 1} 笔订单`,
          consumes: orderConsumes,
          rewards: orderRewards
        }
      })
      const bonusRewards = para.totalReward ? toRewardList(rewards, items, para.totalReward) : []
      const totalRewards = aggregateRewards([...orders.map(o => o.rewards), bonusRewards])
      activities.push({
        ...base,
        summary: `共 ${orders.length} 笔提交订单 · 累计完成 ${para.totalDay || 3} 日领额外总奖`,
        icon: totalRewards[0]?.icon || '/images/Common_ItemIcon/item_20004.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        orders,
        bonusMilestone: {
          daysRequired: Number(para.totalDay) || 3,
          rewards: bonusRewards
        }
      })
      continue
    }

    if (id === '7dayCheck') {
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => ({
        index: idx + 1,
        label: `第 ${idx + 1} 天`,
        rewards: toRewardList(rewards, items, entry.reward)
      }))
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: `累计登录 ${steps.length} 天即可领取全部签到奖励`,
        icon: pickPreviewRewards(totalRewards, 1)[0]?.icon || '/images/Common_ItemIcon/item_20004.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        steps
      })
      continue
    }

    if (id === 'payDayCheck_newPlayer') {
      const pack = packCharges[para.packChargeId] || {}
      const fen = Number(pack.rmb) || 600
      const priceText = `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`
      const instantRewards = pack.reward ? toRewardList(rewards, items, pack.reward) : []
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((rewardId, idx) => ({
        index: idx + 1,
        label: `第 ${idx + 1} 天`,
        rewards: toRewardList(rewards, items, rewardId)
      }))
      const totalRewards = aggregateRewards([instantRewards, ...steps.map(s => s.rewards)])
      activities.push({
        ...base,
        summary: `购买 ${priceText} 立即解锁，连续 7 日累计领取大量招募与养成资源`,
        icon: pickPreviewRewards(totalRewards, 1)[0]?.icon || '/images/Common_ItemIcon/item_20004.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        purchaseInfo: {
          priceText,
          instantRewards
        },
        steps
      })
      continue
    }

    if (id === 'newHero1' || id === 'newHero3') {
      const heroId = String(para.heroTypeId || '').trim()
      const hero = heroes[heroId] || {}
      const battle = battles[para.battleId] || {}
      const trialRewards = battle.firstReward ? toRewardList(rewards, items, battle.firstReward) : []
      const heroIcon = hero.icon ? `/images/HeadIconAtals/${hero.icon}.webp` : ''
      activities.push({
        ...base,
        summary: `试用 ${hero.name || heroId} 并首通关卡「${battle.name || base.name}」`,
        icon: heroIcon || '/ui/class_icon_s_fs.webp',
        iconShape: heroIcon ? 'circle' : 'square',
        previewRewards: trialRewards,
        totalRewards: trialRewards,
        trialHero: {
          heroId,
          heroName: hero.name || heroId,
          heroRare: Number(hero.rare) || 5,
          battleId: String(para.battleId || ''),
          battleName: String(battle.name || '')
        },
        links: [
          { label: `查看${hero.name || '角色'}图鉴详情`, path: '/heroes', query: { id: heroId } },
          { label: '前往模拟招募', path: '/gacha' }
        ]
      })
      continue
    }

    if (id === 'battlePass') {
      const season = battlePasses.S0
      if (!season) continue
      const maxLevel = Number(season.maxLevel) || 78
      const highValueSet = new Set((season.highValueLevel || []).map(Number))
      const levels = []
      const freeLists = []
      const payLists = []
      for (let lv = 1; lv <= maxLevel; lv += 1) {
        const free = toRewardList(rewards, items, season.freeRewards?.[String(lv)])
        const pay = toRewardList(rewards, items, season.payRewards?.[String(lv)])
        freeLists.push(free)
        payLists.push(pay)
        levels.push({
          level: lv,
          isHighValue: highValueSet.has(lv),
          freeRewards: free,
          payRewards: pay
        })
      }
      const freeSummary = aggregateRewards(freeLists)
      const paySummary = aggregateRewards(payLists)
      const skinItem = items[season.display] || null
      const totalRewards = aggregateRewards([freeSummary, paySummary])

      activities.push({
        ...base,
        summary: `当前期 S0 · 满级 ${maxLevel} 级（${Number(season.upExp) || 125} 经验/级）· 付费 30 级得「${skinItem?.name || '学院的优等生'}」`,
        icon: skinItem?.img ? `/images/Common_ItemIcon/${skinItem.img}.webp` : '/images/Common_ItemIcon/skin036a.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        battlePass: {
          seasonId: 'S0',
          maxLevel,
          upExp: Number(season.upExp) || 125,
          skin: {
            skinId: 'hero_036_skin01',
            itemId: season.display || 'skin036a',
            name: skinItem?.name || '学院的优等生',
            heroName: '贝尔卡',
            unlockLevel: 30
          },
          freeSummary,
          paySummary,
          levels
        },
        links: [
          { label: `查看「${skinItem?.name || '学院的优等生'}」皮肤详情`, path: '/skins', query: { skin: 'hero_036_skin01' } }
        ]
      })
      continue
    }

    if (id === 'battleRewardList') {
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => ({
        index: idx + 1,
        label: String(entry.text1 || `第 ${idx + 1} 关`),
        battleId: String(entry.passBattle || ''),
        rewards: toRewardList(rewards, items, entry.reward)
      }))
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: `通关序章至第三章指定主线关卡（共 ${steps.length} 档）领取阶段奖励`,
        icon: pickPreviewRewards(totalRewards, 1)[0]?.icon || '/images/Common_ItemIcon/item_00002.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        steps,
        links: [
          { label: '查看关卡图鉴', path: '/chapters' }
        ]
      })
      continue
    }

    if (id === 'gachaHero') {
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => ({
        index: idx + 1,
        label: `累计招募 ${entry.num} 次`,
        rewards: toRewardList(rewards, items, entry.reward)
      }))
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: `累计招募达到 ${steps.map(s => s.label.replace('累计招募 ', '')).join(' / ')} 可领取招募道具返还`,
        icon: '/ui/item_20004.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        steps,
        links: [
          { label: '前往模拟招募', path: '/gacha' }
        ]
      })
      continue
    }

    if (id === 'dailySupply') {
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => {
        const ex = exchanges[entry.itemExchangeId] || {}
        const start = String(entry.startTime || '').slice(0, 5)
        const end = String(entry.endTime || '').slice(0, 5)
        return {
          index: idx + 1,
          label: `${entry.name || `补给 ${idx + 1}`}（${start} ~ ${end}）`,
          rewards: ex.reward ? toRewardList(rewards, items, ex.reward) : []
        }
      })
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: '每日 12:00 下午茶 / 18:00 晚宴两个时段免费领取体力与养成补给',
        icon: pickPreviewRewards(totalRewards, 1)[0]?.icon || '/images/Common_ItemIcon/item_00005.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        steps
      })
      continue
    }

    if (id === 'socialMedia') {
      const entries = Array.isArray(para.achievements) ? para.achievements : []
      const steps = entries.map((entry, idx) => {
        const ach = achievements[entry.achievement] || {}
        const platformName = String(ach.name || entry.achievement).replace('社媒奖励', '').trim()
        return {
          index: idx + 1,
          label: `关注 ${platformName}`,
          url: String(entry.url || '').trim(),
          rewards: ach.reward ? toRewardList(rewards, items, ach.reward) : []
        }
      })
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: `关注 Bilibili / TapTap / 微信 / 小红书 / 抖音 / QQ 共 ${steps.length} 个官方渠道领关注礼`,
        icon: pickPreviewRewards(totalRewards, 1)[0]?.icon || '/images/Common_ItemIcon/item_00002.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        totalRewards,
        steps
      })
      continue
    }

    if (id === 'rechargeRebate') {
      const ruleSections = parseRebateSections(para.des)
      const crystalPreview = makeItemPreview('item_00003', 1)
      activities.push({
        ...base,
        summary: '「荒野测试」付费充值梯度返还神晶、驿站补给凭证与通行手册规则说明',
        icon: '/images/Common_ItemIcon/item_00003.webp',
        previewRewards: crystalPreview ? [{ ...crystalPreview, min: undefined, max: undefined, detail: '最高 200% 返还' }] : [],
        ruleSections
      })
    }
  }

  const categoryOrder = { limited: 0, pass: 1, journey: 2, permanent: 3 }
  activities.sort((a, b) => (categoryOrder[a.category] ?? 9) - (categoryOrder[b.category] ?? 9))

  return {
    file: 'parsed/activities.json',
    data: {
      schemaVersion: 1,
      activities
    }
  }
}
