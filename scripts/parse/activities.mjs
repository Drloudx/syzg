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
  const roomRes = deps.room || readJson('room.json')
  const monRes = deps.mon || readJson('mon.json')
  const itemRes = deps.item || readJson('item.json')

  let chaptersParsed = deps.chapters || null
  if (!chaptersParsed) {
    const chPath = join(ROOT_DIR, 'public', 'data', 'parsed', 'chapters.json')
    if (existsSync(chPath)) chaptersParsed = JSON.parse(readFileSync(chPath, 'utf8'))
  }
  let gachaParsed = deps.gacha || null
  if (!gachaParsed) {
    const gachaPath = join(ROOT_DIR, 'public', 'data', 'parsed', 'gacha.json')
    if (existsSync(gachaPath)) gachaParsed = JSON.parse(readFileSync(gachaPath, 'utf8'))
  }

  const activityDatas = activityListRes?.datas || activityListRes || {}
  const battlePasses = battlePassRes?.datas || battlePassRes || {}
  const rewards = rewardRes?.datas || rewardRes || {}
  const consumes = consumeRes?.datas || consumeRes || {}
  const achievements = achievementRes?.achievement || achievementRes?.datas || achievementRes || {}
  const packCharges = packChargeRes?.datas || packChargeRes || {}
  const exchanges = exchangeRes?.itemExchange || exchangeRes?.datas || exchangeRes || {}
  const heroes = heroRes?.datas || heroRes || {}
  const battles = battleRes?.datas || battleRes || {}
  const rooms = roomRes?.datas || roomRes?.rooms || roomRes || {}
  const mons = monRes?.datas || monRes || {}
  const items = itemRes?.datas || itemRes || {}

  const stageById = new Map()
  for (const ch of chaptersParsed?.chapters || []) {
    for (const st of ch.stages || []) {
      stageById.set(st.id, {
        chapterId: ch.id,
        chapterName: ch.name || '',
        stageId: st.id,
        stageName: st.name || ''
      })
    }
  }
  const heroGachaPools = (gachaParsed?.pools || []).filter(p => String(p.id || '').startsWith('hero:'))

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
        detailText: `活动期间提供 ${orders.length} 笔指定物资提交订单，交付对应消耗材料即可获得订单奖励；累计完成 ${para.totalDay || 3} 日还可额外领取阶段总奖。`,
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
        detailText: `限购 1 次，支付 ${priceText} 后立即发放「购买即得奖励」，并解锁连续 7 日签到奖励档位。`,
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

      const fixedTeam = (battle.para?.fixedTeam || []).map(member => {
        const mHero = heroes[member.heroTypeId] || {}
        return {
          heroId: member.heroTypeId,
          name: mHero.name || member.heroTypeId,
          icon: mHero.icon ? `/images/HeadIconAtals/${mHero.icon}.webp` : '',
          rare: Number(mHero.rare) || 5,
          level: Number(member.heroLevel) || 40,
          star: Number(member.star) || 4,
          skillLevel: Number(member.skillLevel) || 1
        }
      })

      let roomName = ''
      let waves = []
      const firstRoomObj = Object.values(battle.layers?.[0]?.layerDatas?.[0]?.rooms || {})[0] || null
      if (firstRoomObj) {
        roomName = String(firstRoomObj.name || '').trim()
        const roomData = rooms[firstRoomObj.roomTypeId] || null
        const monRounds = roomData?.battleData?.monRounds || []
        waves = monRounds.map((rd, idx) => {
          const grouped = new Map()
          for (const m of rd.mons || []) {
            const monId = String(m.typeId || '').trim()
            if (!monId) continue
            const monObj = mons[monId] || {}
            const monName = monObj.name || monId
            const monIcon = monObj.icon ? `/images/HeadIconAtals/${monObj.icon}.webp` : ''
            if (!grouped.has(monName)) grouped.set(monName, { monId, name: monName, icon: monIcon, count: 0 })
            grouped.get(monName).count += 1
          }
          return {
            wave: idx + 1,
            enemies: [...grouped.values()]
          }
        }).filter(w => w.enemies.length > 0)
      }

      const gachaSuffix = String(para.gachaId || '').trim()
      const matchedPool = gachaSuffix
        ? heroGachaPools.find(p => String(p.id).endsWith(`:${gachaSuffix}`)) || null
        : null
      const gachaPool = matchedPool ? { poolId: matchedPool.id, poolName: matchedPool.name } : null

      const teamNames = fixedTeam.map(m => m.name).filter(Boolean)
      const battleLevel = Number(battle.battleLevel) || 40
      const detailParts = [
        `使用系统提供的固定阵容（${teamNames.join(' + ') || (hero.name || heroId)}）体验「${hero.name || heroId}」实战技能`,
        `挑战 Lv.${battleLevel} 试用关卡${roomName ? `「${roomName}」` : ''}${waves.length ? `（共 ${waves.length} 波敌军）` : ''}`,
        '首次通关即可领取首通奖励。'
      ]

      const trialLinks = [
        { label: `查看${hero.name || '角色'}图鉴详情`, path: '/heroes', query: { id: heroId } }
      ]
      if (gachaPool) {
        trialLinks.push({
          label: `前往「${gachaPool.poolName}」卡池`,
          path: '/gacha',
          query: { kind: 'hero', pool: gachaPool.poolId }
        })
      } else {
        trialLinks.push({ label: '前往模拟招募', path: '/gacha' })
      }

      activities.push({
        ...base,
        summary: `试用 ${hero.name || heroId} 并首通关卡「${battle.name || base.name}」`,
        detailText: detailParts.join('，'),
        icon: heroIcon || '/ui/class_icon_s_fs.webp',
        iconShape: heroIcon ? 'circle' : 'square',
        previewRewards: trialRewards,
        totalRewards: trialRewards,
        trialHero: {
          heroId,
          heroName: hero.name || heroId,
          heroRare: Number(hero.rare) || 5,
          battleId: String(para.battleId || ''),
          battleName: String(battle.name || ''),
          battleLevel,
          roomName,
          fixedTeam,
          waves,
          gachaPool
        },
        links: trialLinks
      })
      continue
    }

    if (id === 'battlePass') {
      const season = battlePasses.S0
      if (!season) continue
      const maxLevel = Number(season.maxLevel) || 78
      const upExp = Number(season.upExp) || 125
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

      const buyLevelItems = season.addLevelConsume ? toConsumeList(consumes, items, season.addLevelConsume) : []
      const buyLevelCost = buyLevelItems.length
        ? buyLevelItems.map(c => `${c.min} ${c.name}`).join(' + ')
        : ''

      const formatRmb = fen => `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`
      const passTicketIds = new Set(['item_68battlePass', 'item_98battlePass', 'item_30battlePassUp'])
      const tierDefs = [
        {
          id: '68battlePass',
          badge: '基础付费档',
          fallbackSummary: `解锁付费档全部 ${maxLevel} 级奖励`
        },
        {
          id: '98battlePass',
          badge: '含直升 20 级',
          fallbackSummary: '解锁付费档并立即提升 20 级，附赠限定小屋外观与招募资源'
        },
        {
          id: '30battlePassUp',
          badge: '已购 ¥68 补差',
          fallbackSummary: '已解锁 ¥68 档后可补差升级，立即提升 20 级并领取全部专家附赠好礼'
        }
      ]
      const tiers = tierDefs
        .map(def => {
          const pack = packCharges[def.id]
          if (!pack) return null
          const ticketItem = items[`item_${def.id}`] || {}
          const levelUp = Number(ticketItem.useActionPara?.battlePass?.levelUp) || 0
          const bonusRewards = pack.reward
            ? toRewardList(rewards, items, pack.reward).filter(r => !passTicketIds.has(r.typeId))
            : []
          return {
            id: def.id,
            name: String(pack.name || ticketItem.name || def.id).trim(),
            priceText: formatRmb(Number(pack.rmb) || 0),
            badge: levelUp > 0 && def.id === '98battlePass' ? `直升 ${levelUp} 级` : def.badge,
            levelUp,
            summary: def.fallbackSummary,
            bonusRewards
          }
        })
        .filter(Boolean)

      activities.push({
        ...base,
        summary: `当前期 S0 · 满级 ${maxLevel} 级（${upExp} 经验/级）· 付费 30 级得「${skinItem?.name || '学院的优等生'}」`,
        detailText: `完成日常活跃任务积累手册经验，每 ${upExp} 经验提升 1 级（满级 ${maxLevel} 级）${buyLevelCost ? `，也可消耗 ${buyLevelCost}/级快速提升` : ''}。免费档全员可领，解锁付费档可在 30 级获得贝尔卡限定皮肤「${skinItem?.name || '学院的优等生'}」及大量招募与养成资源。`,
        icon: skinItem?.img ? `/images/Common_ItemIcon/${skinItem.img}.webp` : '/images/Common_ItemIcon/skin036a.webp',
        previewRewards: pickPreviewRewards(totalRewards),
        battlePass: {
          seasonId: 'S0',
          maxLevel,
          upExp,
          buyLevelCost,
          tiers,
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
      const steps = (Array.isArray(para.achives) ? para.achives : []).map((entry, idx) => {
        const battleId = String(entry.passBattle || '')
        const strippedStageId = battleId.replace(/_[a-z]$/i, '')
        const stageInfo = stageById.get(strippedStageId) || null
        return {
          index: idx + 1,
          label: String(entry.text1 || `第 ${idx + 1} 关`),
          battleId,
          ...(stageInfo ? {
            chapterId: stageInfo.chapterId,
            stageId: stageInfo.stageId,
            stageName: stageInfo.stageName
          } : {}),
          rewards: toRewardList(rewards, items, entry.reward)
        }
      })
      const totalRewards = aggregateRewards(steps.map(s => s.rewards))
      activities.push({
        ...base,
        summary: `通关序章至第三章指定主线关卡（共 ${steps.length} 档）领取阶段奖励`,
        detailText: `推进主线剧情，首次通关序章至第三章共 ${steps.length} 个指定主线关卡即可领取对应氪金与养成奖励（点击关卡名称可直达关卡图鉴查看敌情与掉落）。`,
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
        detailText: '每日 12:00 ~ 23:59（下午茶）与 18:00 ~ 23:59（晚宴）两个时段，可各免费领取 1 次体力与养成补给，错过时段前随时可领。',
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
