import { fetchWithFallback } from './request.js'
import { createCachedLoader } from './resourceClient.js'
import { buildFullCategoryTree, getCategoryName, translateStatName } from './gameMappings.js'
import { resolveHomeItemUnlocks } from './furnitureData.js'
import { buildRuneEffect } from './runeData.js'
import { parseItemAcquisition, parseEquipmentPool, parseRewardGroups } from './acquisitionRules.js'
import { resolveEquipSummons, resolveEquipMechanicsNotes } from './equipSummonMechanics.js'

// 缓存数据，避免重复请求
let cachedItems = null
let cachedItemsFullLoaded = false
let cachedEquipsData = null
let cachedItemDetailsMap = null
let cachedCategoryTree = null
let lanDict = null
let cachedAvatars = null
let cachedRewards = null
let cachedEquipEnchants = null
let cachedSkillTriggers = null
let cachedEquipGroups = null
let cachedEquipSuits = null
let cachedItemAffixes = null
let cachedEquipGlobalConfig = null
let cachedEquipEnhanceConfig = null

const EQUIP_ENHANCE_ATTRS = new Set(['phyAtk', 'magicAtk', 'phyDef', 'magicDef', 'maxHp'])
const EQUIP_ENHANCE_ATTR_ORDER = new Map(['phyAtk', 'magicAtk', 'phyDef', 'magicDef', 'maxHp'].map((key, index) => [key, index]))
// 与源码 ExtentionMethod.GetAttrValueStr 对齐：装备面板与随机词条中带 % 号的属性键
const EQUIP_PERCENT_ATTRS = new Set([
  'atkSpeed',
  'crit',
  'critRes',
  'critDam',
  'cirtDam',
  'runSpeed',
  'repelRes',
  'phyAtkPen',
  'magicAtkPen',
  'rebDam',
  'vampire',
  'cureAdd',
  'skillCool'
])

/**
 * 物品列表默认排序：分类逐级升序，同分类内品质降序，再按 ID / 名称兜底。
 * 物品图鉴与装备图鉴必须复用，避免两个入口的装备顺序不一致。
 */
export function compareItemsByCategoryQuality(a, b) {
  for (let index = 0; index < 3; index++) {
    const categoryA = Number(a?.category?.[index] || 0)
    const categoryB = Number(b?.category?.[index] || 0)
    if (categoryA !== categoryB) return categoryA - categoryB
  }

  const qualityDiff = Number(b?.quality || 0) - Number(a?.quality || 0)
  if (qualityDiff) return qualityDiff

  const idDiff = String(a?.typeId || '').localeCompare(String(b?.typeId || ''))
  if (idDiff) return idDiff

  return String(a?.name || '').localeCompare(String(b?.name || ''), 'zh-Hans-CN')
}

export function roundToEven(value) {
  const lower = Math.floor(value)
  const fraction = value - lower
  if (Math.abs(fraction - 0.5) < 1e-9) {
    return lower % 2 === 0 ? lower : lower + 1
  }
  return Math.round(value)
}

/**
 * 解析锻造台真实打造方案。
 *
 * ## 两个数据源的分工（2026-11-10 修）
 *
 * - **`itemExchange`（装备兑换表）= 锻造台列表的真正来源**。凡 `category[0]==='装备兑换'`
 *   的条目（1.7.15 有 148 条）就是锻造台里能做的每一件装备。同名的 `_1` 后缀条目
 *   （如 `422001` 蓝 / `422001_1` 紫）是同一个装备的不同品质档位，`reward` 指向的
 *   规则里 `quality` 给出该档品质。
 * - `itemExchangeRandom` 只有 73 条，会漏掉 `item_422001`（鞣制甲皮风帽）这类
 *   只在 `itemExchange` 里登记的装备 —— 旧实现只读它，导致该装备没有锻造信息。
 *
 * ## 品质概率
 *
 * 游戏锻造的品质分布是全局的 `ruleTeam.equipMake`（蓝 25 / 紫 60 / 橙 15），
 * 不分装备；`itemExchange` 的每条只是「这个品质档能不能做」。
 */
export function buildSmithingData({ itemExchangeRandomRes = {}, itemExchangeRes = {}, exchangeTeamRes = {}, consumeRes = {}, rewardRes = {}, equipGroupRes = {}, itemRes = {} } = {}) {
  const randomRes = itemExchangeRandomRes || {}
  const ruleTeams = randomRes.ruleTeam || {}
  const consumeDatas = consumeRes?.datas || {}
  const rewards = rewardRes?.datas || {}
  const qualityGroups = equipGroupRes?.qualityGroups || {}
  const rawItems = itemRes?.datas || itemRes || {}
  const blacksmith = Array.isArray(exchangeTeamRes?.blacksmith) ? exchangeTeamRes.blacksmith : []
  const exchangeTable = itemExchangeRes?.itemExchange || itemExchangeRes || {}

  // 锻造台各品阶开放的 team（baodimap1..5）
  const teamLevels = new Map()
  blacksmith.forEach(team => (team.randomTeamList || []).forEach(id => {
    teamLevels.set(id, Number(team.equipLevel) || 0)
  }))

  // 锻造品质概率：取全局 equipMake（蓝 25 / 紫 60 / 橙 15）
  const makeRules = ruleTeams.equipMake || []
  const makeTotal = makeRules.reduce((sum, r) => sum + (Number(r.chance) || 0), 0)
  const makeChances = makeRules
    .map(r => ({ quality: Number(r.value), chance: makeTotal ? (Number(r.chance) || 0) / makeTotal : 0 }))
    .filter(e => e.chance > 0 && e.quality > 0)

  const result = new Map()

  const materialsOf = consumeId => (consumeDatas[consumeId]?.items || []).map(material => {
    const target = rawItems[material.typeId] || {}
    return {
      typeId: material.typeId,
      name: target.name || material.typeId,
      img: target.img ? `/images/Common_ItemIcon/${target.img}.webp` : '',
      quality: Number(target.quality) || 1,
      num: Number(material.num) || 0
    }
  }).filter(material => material.num > 0)

  /*
   * 遍历 itemExchange 的「装备兑换」条目。
   * 一条兑换可能产出多件装备（equipGroup 模式，如武器池），也可能只产出一件（equip 模式）。
   */
  for (const [exchangeId, entry] of Object.entries(exchangeTable)) {
    if (!entry || !Array.isArray(entry.category) || entry.category[0] !== '装备兑换') continue
    const equipLevel = Number(String(entry.id || exchangeId).replace(/_1$/, '').length) >= 0
      ? (teamLevels.get(String(entry.team).replace(/_1$/, '')) || 0)
      : 0
    if (!equipLevel) continue

    const materials = materialsOf(entry.consume)
    if (!materials.length) continue

    const reward = rewards[entry.reward]
    if (!reward) continue

    // 该兑换条目对应的具体品质档（蓝=3/紫=4/橙=5）
    // ① equip 模式：reward 规则直接带 quality
    // ② equipGroup 模式：reward 规则只给 qualityGroup，需回查 qualityGroups（如 quality_01 → [3]）
    const entryQuality = (() => {
      for (const group of (reward.items || [])) {
        for (const rule of (group.rules || [])) {
          if (rule.mode === 'equip' && rule.quality) return Number(rule.quality)
        }
      }
      for (const group of (reward.items || [])) {
        for (const rule of (group.rules || [])) {
          if (rule.mode === 'equipGroup' && rule.qualityGroup) {
            const qs = (qualityGroups[rule.qualityGroup] || [])
              .map(e => Number(e.quality)).filter(q => q > 0)
            if (qs.length) return Math.min(...qs)
          }
        }
      }
      return null
    })()

    const targets = new Set()
    for (const group of (reward.items || [])) {
      for (const rule of (group.rules || [])) {
        if (!rule || rule.actualProb === 0) continue
        if (rule.mode === 'equip' && rule.typeId) targets.add(rule.typeId)
        if (rule.mode === 'equipGroup' && rule.equipTypeGroup) {
          const members = equipGroupRes?.equipGroups?.[rule.equipTypeGroup]?.type || []
          for (const member of members) if (member.typeId) targets.add(member.typeId)
        }
      }
    }

    for (const typeId of targets) {
      const target = rawItems[typeId]
      if (!target?.equip) continue
      const existing = result.get(typeId) || []
      existing.push({
        exchangeId,
        facilityId: 'sysBlacksmith',
        facilityName: '锻造台',
        equipLevel,
        position: Number(target.equip.position) || 0,
        materials,
        entryQuality,
        qualityChances: makeChances.map(c => ({ ...c })),
        outputMode: 'equip'
      })
      result.set(typeId, existing)
    }
  }

  // 同一装备多条兑换（蓝/紫档）只保留一条配方，品质档合并
  const merged = {}
  for (const [typeId, recipes] of result) {
    const qualities = [...new Set(recipes.map(r => r.entryQuality).filter(q => q))].sort()
    const first = recipes[0]
    /*
     * 品质概率用全局 equipMake（蓝 25 / 紫 60 / 橙 15）。
     * 不能按「itemExchange 里有几条兑换」过滤 —— 那只是登记了蓝/紫两档兑换入口，
     * 锻造本身是按全局概率出品质的（游戏锻造台截图就是 25/60/15 三档）。
     */
    merged[typeId] = [{
      ...first,
      qualityChances: makeChances.map(c => ({ ...c })),
      obtainableQualities: qualities
    }]
  }

  return merged
}

function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  const parts = []
  if (days) parts.push(`${days}天`)
  if (hours) parts.push(`${hours}小时`)
  if (minutes) parts.push(`${minutes}分钟`)
  if (secs || parts.length === 0) parts.push(`${secs}秒`)
  return parts.join('')
}

function getPrimaryHarvest(rewardId, rewards, rawItems) {
  const reward = rewards[rewardId]
  if (!reward) return null

  for (const group of reward.items || []) {
    if (Number(group.rate ?? 1) < 1) continue
    for (const rule of group.rules || []) {
      if (rule.mode !== 'item' || Number(rule.chance ?? 1) < 1 || !rule.typeId) continue
      const min = Number(rule.min) || 0
      const max = Number(rule.max) || min
      return {
        typeId: rule.typeId,
        name: rawItems[rule.typeId]?.name || rule.typeId,
        min,
        max
      }
    }
  }

  return null
}

const PLANT_STAGE_MAP = {
  // 药浆草种子
  item_15011: {
    stages: [
      { name: '萌芽期', img: '/images/plants/yaojiangcao_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/yaojiangcao_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/yaojiangcao_3.webp', ratio: 1.0 }
    ]
  },
  // 小麦种子
  item_15003: {
    stages: [
      { name: '萌芽期', img: '/images/plants/xiaomai_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/xiaomai_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/xiaomai_3.webp', ratio: 1.0 }
    ]
  },
  // 亚麻种子
  item_15017: {
    stages: [
      { name: '萌芽期', img: '/images/plants/yama_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/yama_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/yama_3.webp', ratio: 1.0 }
    ]
  },
  // 金铃草种子
  item_15002: {
    stages: [
      { name: '萌芽期', img: '/images/plants/goldenHerb_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/goldenHerb_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/goldenHerb_3.webp', ratio: 1.0 }
    ]
  },
  // 冰莲种子
  item_15021: {
    stages: [
      { name: '萌芽期', img: '/images/plants/binglian_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/binglian_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/binglian_3.webp', ratio: 1.0 }
    ]
  },
  // 绿榛菇孢子
  item_15009: {
    stages: [
      { name: '萌芽期', img: '/images/plants/lvzhengu_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/lvzhengu_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/lvzhengu_3.webp', ratio: 1.0 }
    ]
  },
  // 赤剑草种子
  item_15010: {
    stages: [
      { name: '萌芽期', img: '/images/plants/chijiancao_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/chijiancao_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/chijiancao_3.webp', ratio: 1.0 }
    ]
  },
  // 蓝露草种子
  item_15013: {
    stages: [
      { name: '萌芽期', img: '/images/plants/lanlucao_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/lanlucao_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/lanlucao_3.webp', ratio: 1.0 }
    ]
  },
  // 活血草种子
  item_15012: {
    stages: [
      { name: '萌芽期', img: '/images/plants/huoxuecao_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/huoxuecao_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/huoxuecao_3.webp', ratio: 1.0 }
    ]
  },
  // 浆果种子
  item_15014: {
    stages: [
      { name: '萌芽期', img: '/images/plants/jiangguo_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/jiangguo_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/jiangguo_3.webp', ratio: 1.0 }
    ]
  },
  // 野菜种子
  item_15015: {
    stages: [
      { name: '萌芽期', img: '/images/plants/yecai_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/yecai_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/yecai_3.webp', ratio: 1.0 }
    ]
  },
  // 地菇孢子
  item_15016: {
    stages: [
      { name: '萌芽期', img: '/images/plants/digu_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/digu_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/digu_3.webp', ratio: 1.0 }
    ]
  },
  // 水露果种子
  item_15018: {
    stages: [
      { name: '萌芽期', img: '/images/plants/shuiluguo_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/shuiluguo_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/shuiluguo_3.webp', ratio: 1.0 }
    ]
  },
  // 水纹花种子
  item_15019: {
    stages: [
      { name: '萌芽期', img: '/images/plants/shuiwenhua_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/shuiwenhua_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/shuiwenhua_3.webp', ratio: 1.0 }
    ]
  },
  // 松茸孢子
  item_15020: {
    stages: [
      { name: '萌芽期', img: '/images/plants/songrong_1.webp', ratio: 0.3 },
      { name: '生长期', img: '/images/plants/songrong_2.webp', ratio: 0.7 },
      { name: '成熟期', img: '/images/plants/songrong_3.webp', ratio: 1.0 }
    ]
  }
}

function buildGrowthStages(seedId, totalMinutes) {
  const config = PLANT_STAGE_MAP[seedId]
  if (!config) return []
  const mins = Math.max(0, Math.floor(Number(totalMinutes) || 0))
  const formatMin = m => {
    if (m >= 60) {
      const h = Math.floor(m / 60)
      const rest = m % 60
      return rest ? `${h}小时${rest}分` : `${h}小时`
    }
    return `${m}分钟`
  }

  const r1 = config.stages[0].ratio || 0.3
  const r2 = config.stages[1].ratio || 0.7

  const m1 = Math.round(mins * r1)
  const m2 = Math.round(mins * r2)

  return [
    {
      name: config.stages[0].name || '萌芽期',
      img: config.stages[0].img,
      timeText: `0 ~ ${formatMin(m1)}`
    },
    {
      name: config.stages[1].name || '生长期',
      img: config.stages[1].img,
      timeText: `${formatMin(m1)} ~ ${formatMin(m2)}`
    },
    {
      name: config.stages[2].name || '成熟期',
      img: config.stages[2].img,
      timeText: `${formatMin(mins)}成熟`
    }
  ]
}

/**
 * 构建期纯函数：由原始 JSON 响应对象生成物品/装备核心数据。
 * 不依赖网络与浏览器，Node 构建脚本（scripts/parse/*.mjs）与浏览器共用。
 */
export function buildItemData(maps) {
  const {
    itemRes, settingRes, lanRes, avatarRes, rewardRes,
    enchantRes, triggerRes, equipGroupRes, equipSuitRes, itemAffixesRes, equipGlobalRes, homeLevelRes,
    heroRes, heroStarRes, skinRes = {}, plantRes = {}, petRes = {}, campResearchRes = {}, homeItemRes = {},
    itemExchangeRandomRes = {}, itemExchangeRes = {}, exchangeTeamRes = {}, consumeRes = {}, playerInitRes = {},
    equipQualityUpgradeRes = {}
  } = maps

  // 1. 解析字典 lan.json
  const lanDict = {}
  if (lanRes && lanRes.data) {
    lanRes.data.forEach(item => {
      lanDict[item.name] = item.desc_cn || item.desc_en || item.name
    })
  }

  // 1.5 缓存角色和奖励字典
  const avatars = avatarRes?.datas || []
  const rewards = rewardRes?.datas || {}
  const equipEnchants = enchantRes?.datas || {}
  const skillTriggers = triggerRes || {}
  const equipGroups = equipGroupRes?.equipGroups || {}
  const equipSuits = equipSuitRes || {}
  const itemAffixes = itemAffixesRes || {}
  const equipGlobalConfig = equipGlobalRes || {}
  const equipEnhanceConfig = buildEquipEnhanceConfig(equipGlobalConfig, homeLevelRes)
  const heroes = heroRes?.datas || heroRes || {}
  const heroStarLevels = heroStarRes?.heroStarLevel || {}
  const skins = skinRes?.datas || skinRes || {}
  const plants = plantRes?.plant || {}
  const seeds = plantRes?.seed || {}
  const pets = petRes?.datas || petRes || {}
  const campResearch = campResearchRes?.datas || campResearchRes || {}

  const poisonCaps = [...new Set(Object.values(heroes)
    .map(hero => Number(hero?.unitData?.poisonMax))
    .filter(value => value > 0))]
  const poisonCap = poisonCaps.length === 1 ? poisonCaps[0] : 100
  const potionResearch = campResearch.potionPoisonReduce
  const potionResearchLevel = potionResearch?.level?.find(level =>
    Number(level?.actionPara?.potionPoisonReduce) > 0
  )
  const potionPoisonReduction = Number(potionResearchLevel?.actionPara?.potionPoisonReduce) || 0

  const wateringReduceRate = Number(playerInitRes?.plantWateringReduce) || 0.1
  const wateringResearch = campResearch?.plantWateringReduceAdd
  const wateringResearchLevel = wateringResearch?.level?.find(level =>
    Number(level?.actionPara?.plantWateringReduceAdd) > 0
  )
  const wateringResearchAdd = Number(wateringResearchLevel?.actionPara?.plantWateringReduceAdd) || 0.05
  const wateringResearchRate = wateringReduceRate + wateringResearchAdd
  const wateringResearchName = wateringResearch ? `${wateringResearch.name} Lv.${wateringResearchLevel?.level || 1}` : '植物养护 Lv.1'

  // 2. 解析分类树 gameSetting.json -> typeSetting.item_type（完整补全中类/小类）
  const rawCategoryTree = settingRes?.data?.typeSetting?.item_type || []
  const categoryTree = buildFullCategoryTree(rawCategoryTree)

  // 3. 解析物品列表并处理碎片名称
  const rawItems = itemRes.datas || {}
  const items = Object.values(rawItems)
  const smithingData = buildSmithingData({ itemExchangeRandomRes, itemExchangeRes, exchangeTeamRes, consumeRes, rewardRes, equipGroupRes, itemRes })
  const originalNameFragmentIds = new Set(['item_59001', 'item_5900101', 'item_5900102', 'item_5900103'])

  items.forEach(item => {
    if (smithingData[item.typeId]) item.smithing = { facilityId: 'sysBlacksmith', facilityName: '锻造台', recipes: smithingData[item.typeId] }
    item.homeItemUnlocks = resolveHomeItemUnlocks(item, homeItemRes, maps.roomObjRes, maps.availableRoomObjFiles)
    const category = item.category || []
    if (Number(category[0]) === 2 && item.name && item.name.includes('宝箱')) {
      item.category = [2, 25]
    }
    /*
     * 装备部位归一化：category[1]=46 在官方表里混装了**两种穿戴槽位**，
     * 必须按 `equip.position` 拆开，否则「配饰」分类永远是空的。
     *
     * 游戏装备图鉴 `PicHandBookPanel.GetEquipItemConfByPosition` 是按 position 分组的：
     *   position 6 → necklaceConf → 显示「头饰」
     *   position 7 → ringConf     → 显示「配饰」
     * 而 item.json 里这 33 件全是 category[1]=46（23 件 pos6 + 10 件 pos7），
     * 直接按 category 筛的话 10 件配饰（戒指/腕饰/手环）会被并进头饰。
     *
     * 只做 46→47 的**单向拆分**：position 6 保留 46，position 7 改 47。
     * 其它部位（41~45）的数据里有零星错位（如 cat41 的 pos2），但那些位置
     * 与图鉴标签对不上且数量极少，改动会牵动别处筛选，这里不动。
     */
    if (Number(category[0]) === 4 && Number(category[1]) === 46 && Number(item.equip?.position) === 7) {
      item.category = [4, 47]
    }
    /*
     * 食材三级分类归一化：`[1,13]` 下凡是没有第三级的，一律归入 `135`。
     *
     * 官方 item.json 里 8 件食材只写了 `[1,13]`、缺三级：面粉/岩盐/果酱/腌菜/
     * 风干肉/墓地苔/荆刺花红/【未使用】干枯的树枝。不补的话它们在「食材」筛选里
     * 只能落进「全部」，且 135 这个三级分类永远是空的。
     * 135 的显示名同步改成「其他」（与官方 gameSetting.item_type 一致）。
     */
    if (Number(category[0]) === 1 && Number(category[1]) === 13 && category.length < 3) {
      item.category = [1, 13, 135]
    }
    if (Number(category[0]) === 3 && Number(category[1]) === 31) {
      const toxicity = Number(item.use2Info?.poison) || 0
      item.potionInfo = {
        toxicity,
        toxicityCap: poisonCap,
        remainingFromZero: Math.max(0, poisonCap - toxicity),
        researchName: potionResearch?.name || '',
        researchReduction: potionPoisonReduction,
        toxicityWithResearch: Math.trunc(toxicity * Math.max(0, 1 - potionPoisonReduction))
      }
    }

    const seedTypeId = seeds[item.typeId]?.[0]?.type
    const plant = seedTypeId ? plants[seedTypeId] : null
    if (plant) {
      const harvest = getPrimaryHarvest(plant.reward, rewards, rawItems)
      const researchName = campResearch[plant.research?.id]?.name || ''
      const researchHarvests = (plant.research?.levelReward || [])
        .map(level => ({
          level: Number(level.level) || 0,
          ...getPrimaryHarvest(level.reward, rewards, rawItems)
        }))
        .filter(level => level.typeId && (
          !harvest || level.typeId !== harvest.typeId || level.min !== harvest.min || level.max !== harvest.max
        ))

      const growthStages = buildGrowthStages(item.typeId, Number(plant.time) || 0)

      const totalGrowSeconds = (Number(plant.time) || 0) * 60
      const wateringReduceSec = Math.round(totalGrowSeconds * wateringReduceRate)
      const wateringResearchReduceSec = Math.round(totalGrowSeconds * wateringResearchRate)

      item.seedInfo = {
        growMinutes: Number(plant.time) || 0,
        formattedGrowTime: formatDuration(totalGrowSeconds),
        wateringReduceSeconds: wateringReduceSec,
        formattedWateringReduce: wateringReduceSec > 0 ? `${formatDuration(wateringReduceSec)} (${Math.round(wateringReduceRate * 100)}%)` : '',
        wateringResearchName,
        wateringResearchReduceSeconds: wateringResearchReduceSec,
        formattedWateringResearch: wateringResearchReduceSec > 0 ? `${formatDuration(wateringResearchReduceSec)} (${Math.round(wateringResearchRate * 100)}%)` : '',
        harvest,
        growthStages,
        researchName,
        researchHarvests
      }
    }

    if (Number(category[0]) === 6 && pets[item.typeId]) {
      const pet = pets[item.typeId]
      const elementNames = { 1: '水', 2: '火', 3: '风', 4: '地' }
      const petElement = Number(pet.element) || 0
      item.petEggInfo = {
        petId: pet.typeId || '',
        petName: pet.name || item.name,
        monImg: pet.monImg || '',
        starDisplay: (Number(pet.star) || 1) + 2,
        element: petElement,
        elementName: elementNames[petElement] || '',
        hasVariant: Array.isArray(pet.variants) && pet.variants.length > 0,
        eggTime: Number(pet.eggTime) || 0,
        formattedEggTime: formatDuration(pet.eggTime),
        sellPrice: Number(pet.sellPrice) || 0,
        feedExp: Number(pet.exp) || 0
      }
    }

    if (item.useActionPara && item.useActionPara.heros && item.useActionPara.heros.length > 0) {
      const heroId = item.useActionPara.heros[0].heroTypeId
      const avatar = avatars?.find(a => a.typeId === heroId || a.heroTypeId === heroId)
      const isHeroFragment = !!item.name?.includes('碎片')
      if (avatar && !isHeroFragment) {
        item.heroUnlock = {
          heroTypeId: heroId,
          heroName: avatar.name,
          heroIcon: avatar.img
        }
      }
      if (avatar && isHeroFragment && !originalNameFragmentIds.has(item.typeId)) {
        item.name = `${avatar.name}碎片`
        item.desc = item.name
      }
      const hero = heroes[heroId]
      const stageCosts = hero ? heroStarLevels[String(hero.rare)] || [] : []
      if (isHeroFragment && stageCosts.length) {
        const stages = stageCosts.map((costs, index) => ({
          stage: index + 1,
          costs: costs.map(Number),
          total: costs.reduce((sum, cost) => sum + Number(cost || 0), 0)
        }))
        item.heroStarUsage = {
          heroTypeId: heroId,
          heroName: avatar?.name || hero.name || heroId,
          rarity: Number(hero.rare || 0),
          stages,
          total: stages.reduce((sum, stage) => sum + stage.total, 0)
        }
      }
    }

    const skinTypeId = item.useActionPara?.unlockHeroSkin?.skinTypeId
    const skin = skinTypeId ? skins[skinTypeId] : null
    if (skin?.show && skin.heroTypeId && skin.name && skin.img) {
      const avatar = avatars?.find(entry => entry.typeId === skin.heroTypeId || entry.heroTypeId === skin.heroTypeId)
      item.skinUnlock = {
        skinTypeId,
        skinName: skin.name,
        heroTypeId: skin.heroTypeId,
        heroName: avatar?.name || heroes[skin.heroTypeId]?.name || skin.heroTypeId,
        icon: skin.icon || '',
        img: skin.img,
        modelImage: maps.skinModelImages?.[skinTypeId] || '',
        quality: Number(skin.quality) || 0,
        attributes: Object.entries(skin.attrAdd || {}).map(([key, value]) => ({
          key,
          baseValue: Number(value?.baseValue) || 0,
          percent: Number(value?.percent) || 0
        })).filter(attribute => attribute.baseValue || attribute.percent)
      }
    }
  })

  // Resolve after item names/icons have been enriched, once at build time.
  const acquisitionContext = {
    items: rawItems, rewards, consumes: consumeRes, equipGroups: equipGroupRes,
    getItemImageUrl: item => getItemImageUrl(item, avatars)
  }
  for (const item of items) {
    const acquisition = parseItemAcquisition(item, acquisitionContext)
    if (acquisition) item.acquisition = acquisition
  }

  /*
   * 装备可获得品质：掉落/探索/副本来源能出的品质档，供详情页「品质属性」开关使用。
   * 与锻造配方里能产出的品质合并（锻造的蓝/紫/橙也算「可获得」）。
   */
  const obtainableQualities = buildEquipObtainableQualities({ rewardRes, equipGroupRes, itemRes })
  for (const item of items) {
    const fromDrop = obtainableQualities[item.typeId] || []
    const fromSmith = (item.smithing?.recipes || [])
      .flatMap(r => (r.obtainableQualities || []).length
        ? r.obtainableQualities
        : (r.qualityChances || []).map(c => Number(c.quality)))
      .filter(q => q > 0)
    const merged = [...new Set([...fromDrop, ...fromSmith, Number(item.quality) || 1])]
      .filter(q => q >= 1 && q <= 6)
      .sort((a, b) => a - b)
    if (merged.length > 1) item.obtainableQualities = merged
  }

  /*
   * 神器进阶链：`equipQualityUpgrade` 每条给出 { consume, reward }，
   * reward 里的 equip rule 就是下一阶段装备。把它双向挂到物品上，
   * 详情页据此渲染「可进阶为」和「由…进阶而来」。
   */
  const equipUpgrades = buildEquipUpgrades({
    equipQualityUpgradeRes,
    rewardRes,
    consumeRes
  })
  for (const item of items) {
    const up = equipUpgrades[item.typeId]
    if (!up) continue
    if (up.to) item.upgradeTo = up.to
    if (up.from) item.upgradeFrom = up.from
  }

  return {
    items,
    categoryTree,
    lanDict,
    avatars,
    rewards,
    equipEnchants,
    skillTriggers,
    equipGroups,
    equipSuits,
    itemAffixes,
    equipGlobalConfig,
    equipEnhanceConfig
  }
}

/**
 * 装备的「可获得品质」集合。
 *
 * 一件低阶装备在图鉴里自身 quality 往往是最低档（如白 1），但游戏里通过掉落 /
 * 探索 / 副本等来源其实能掉出更高品质 —— 各来源用 reward 规则的 `qualityGroup`
 * 指定品质范围（qualityGroups 表：quality_0 → [4]，quality_explore02 → [3,4] …）。
 *
 * 旧实现里 `availableQualities` 只看物品自身 quality，导致这类装备的「品质属性」
 * 只剩最低一档可选。这里汇总所有活跃 reward 里、装备所属 equipGroup 的品质档。
 */
export function buildEquipObtainableQualities({ rewardRes = {}, equipGroupRes = {}, itemRes = {} } = {}) {
  const rewards = rewardRes?.datas || rewardRes || {}
  const groups = equipGroupRes?.equipGroups || {}
  const qualityGroups = equipGroupRes?.qualityGroups || {}
  const rawItems = itemRes?.datas || itemRes || {}

  const isInactive = r => (Array.isArray(r?.category) ? r.category : [])
    .some(c => /暂不使用|测试|废弃|弃用/.test(String(c)))

  const out = {}
  for (const reward of Object.values(rewards)) {
    if (isInactive(reward)) continue
    for (const group of (reward.items || [])) {
      for (const rule of (group.rules || [])) {
        if (!rule || rule.mode !== 'equipGroup' || !rule.equipTypeGroup) continue
        const grp = groups[rule.equipTypeGroup]
        if (!grp) continue
        const qualities = (qualityGroups[rule.qualityGroup] || [])
          .map(e => Number(e.quality)).filter(q => q > 0)
        if (!qualities.length) continue
        for (const member of (grp.type || [])) {
          const typeId = member.typeId
          if (!typeId || !rawItems[typeId]?.equip) continue
          ;(out[typeId] ||= new Set())
          qualities.forEach(q => out[typeId].add(q))
        }
      }
    }
  }

  return Object.fromEntries(Object.entries(out).map(([id, s]) => [id, [...s].sort((a, b) => a - b)]))
}

/**
 * 构建神器进阶链。
 *
 * 数据来源：`equipQualityUpgrade.json`
 *   { equipId, consume, reward, des, condition }
 * 其中 `consume` 指向 consume 表（材料 + 银币），`reward` 指向 reward 表，
 * reward 里的 `mode: 'equip'` 规则给出下一阶段装备（typeId / quality / equipLevel / prefix）。
 *
 * 返回：
 *   { [typeId]: {
 *       to:   { typeId, quality, equipLevel, prefix, consumes[], money, condition },
 *       from: { typeId, quality } | null
 *     } }
 *
 * 一条 upgradeConf 会在两个物品上各留一份：
 *   · 起始装备（equipId）→ `to`
 *   · 产出装备（reward 里的 typeId）→ `from`（反查来源）
 */
export function buildEquipUpgrades({ equipQualityUpgradeRes = {}, rewardRes = {}, consumeRes = {} } = {}) {
  const table = equipQualityUpgradeRes?.equipQualityUpgrade || equipQualityUpgradeRes || {}
  const rewardData = rewardRes?.datas || rewardRes || {}
  const consumeData = consumeRes?.datas || consumeRes || {}
  const result = {}

  for (const [equipId, conf] of Object.entries(table)) {
    if (!conf || !conf.reward) continue
    const reward = rewardData[conf.reward]
    if (!reward) continue

    // 找出 reward 里产出的装备规则
    let output = null
    for (const group of (reward.items || [])) {
      for (const rule of (group.rules || [])) {
        if (rule && rule.mode === 'equip' && rule.typeId) {
          output = rule
          break
        }
      }
      if (output) break
    }
    if (!output) continue

    // 消耗清单
    const consumeConf = consumeData[conf.consume] || {}
    const consumes = (consumeConf.items || [])
      .filter(x => x && x.typeId && Number(x.num) > 0)
      .map(x => ({ typeId: x.typeId, num: Number(x.num) }))
    const money = Number(consumeConf.money) || 0

    const step = {
      typeId: output.typeId,
      quality: Number(output.quality) || null,
      equipLevel: Number(output.equipLevel) || null,
      prefix: output.prefix || '',
      consumes,
      money,
      condition: conf.condition || '',
      desc: conf.des || ''
    }

    // 起始装备 → to
    if (!result[equipId]) result[equipId] = { to: null, from: null }
    result[equipId].to = step

    // 产出装备 → from（只有一条来源就先记下，多条会覆盖，当前数据是一对一链）
    if (!result[output.typeId]) result[output.typeId] = { to: null, from: null }
    result[output.typeId].from = {
      typeId: equipId,
      quality: null, // 起始装备品质由调用方从 items 里补，避免此处再依赖 items
      consumes,
      money
    }
  }

  return result
}

const ITEM_DETAIL_KEYS = [
  'acquisition',
  'smithing',
  'homeItemUnlocks',
  'facilityCrafting',
  'useActionPara',
  'useActionPara2',
  'seedInfo',
  'petEggInfo',
  'potionInfo',
  'heroStarUsage',
  'origin',
  'use2Info',
  'getTip',
  'skinUnlock'
]

function stripItemDetailFields(item) {
  if (!item || typeof item !== 'object') return item
  const out = {}
  for (const [k, v] of Object.entries(item)) {
    if (!ITEM_DETAIL_KEYS.includes(k)) out[k] = v
  }
  // 物品图鉴筛选「家具图纸」需判定 catalogVisible，无独立卷轴图时还需回退 icon。
  if (Array.isArray(item.homeItemUnlocks) && item.homeItemUnlocks.some(u => u?.catalogVisible)) {
    const first = item.homeItemUnlocks.find(u => u?.catalogVisible)
    out.homeItemUnlocks = [{
      catalogVisible: true,
      ...(first?.icon ? { icon: first.icon } : {})
    }]
  }
  // 角色碎片头像渲染（getItemImageUrl）在瘦身列表里仍需读取 useActionPara.heros[0].heroTypeId。
  if (item.name?.includes('碎片') && Array.isArray(item.useActionPara?.heros) && item.useActionPara.heros.length > 0) {
    out.useActionPara = {
      heros: [{ heroTypeId: item.useActionPara.heros[0].heroTypeId }]
    }
  }
  return out
}

function pickItemDetailFields(item) {
  if (!item || typeof item !== 'object') return null
  const detail = {}
  let hasAny = false
  for (const k of ITEM_DETAIL_KEYS) {
    if (item[k] !== undefined) {
      detail[k] = item[k]
      hasAny = true
    }
  }
  return hasAny ? detail : null
}

function pickSkillTriggerSubset(data, { includeEnchants = false } = {}) {
  const all = data?.skillTriggers || {}
  const used = new Set()
  const prefixPool = data?.equipGlobalConfig?.prefixPool || {}

  for (const groups of Object.values(data?.itemAffixes || {})) {
    if (!Array.isArray(groups)) continue
    for (const g of groups) {
      for (const prefixId of (g?.prefixes || [])) {
        const triggerId = prefixPool[prefixId]?.skillTriggerId || prefixId
        if (triggerId) used.add(triggerId)
      }
    }
  }

  for (const suit of Object.values(data?.equipSuits || {})) {
    if (suit?.suitSkill1) used.add(suit.suitSkill1)
    if (suit?.suitSkill2) used.add(suit.suitSkill2)
    if (suit?.suitSkill3) used.add(suit.suitSkill3)
  }

  if (includeEnchants) {
    const enchants = data?.equipEnchants?.datas || data?.equipEnchants || {}
    for (const enchant of Object.values(enchants)) {
      if (enchant?.skillTriggerId) used.add(enchant.skillTriggerId)
    }
  }

  const subset = {}
  for (const key of used) {
    if (all[key]) subset[key] = all[key]
  }
  return subset
}

/**
 * 将全量 `items.json` 拆分为 4 份轻量化按需产物：
 *   - `metaData`（~2 KB）：仅含 categoryTree（遗器图鉴等分类路径解析用）
 *   - `equipsData`（~260 KB）：装备图鉴首屏所需的装备列表与词条/套装配置
 *   - `listData`（~480 KB）：物品图鉴与材料索引所需的精简全物品列表（剥离 rewards 与弹窗大字段）
 *   - `extraData`（~1.7 MB）：rewards 奖励表与各物品弹窗详情大字段，打开详情弹窗时再懒加载
 */
export function splitItemDataBundle(data) {
  const items = Array.isArray(data?.items) ? data.items : []
  const slimItems = items.map(stripItemDetailFields)
  const equipItems = slimItems.filter(item =>
    (item?.equip && Object.keys(item.equip).length > 0) || String(item?.category?.[0] || '') === '4'
  )

  const detailsById = {}
  for (const item of items) {
    if (!item?.typeId) continue
    const detail = pickItemDetailFields(item)
    if (detail) detailsById[item.typeId] = detail
  }

  const sharedEquipConfig = {
    categoryTree: data.categoryTree || [],
    lanDict: data.lanDict || {},
    equipEnchants: data.equipEnchants || {},
    equipGroups: data.equipGroups || {},
    equipSuits: data.equipSuits || {},
    itemAffixes: data.itemAffixes || {},
    equipGlobalConfig: data.equipGlobalConfig || null,
    equipEnhanceConfig: data.equipEnhanceConfig || null
  }

  return {
    metaData: { categoryTree: data.categoryTree || [] },
    equipsData: {
      ...sharedEquipConfig,
      items: equipItems,
      skillTriggers: pickSkillTriggerSubset(data, { includeEnchants: false })
    },
    listData: {
      ...sharedEquipConfig,
      items: slimItems,
      avatars: data.avatars || [],
      skillTriggers: pickSkillTriggerSubset(data, { includeEnchants: true })
    },
    extraData: {
      rewards: data.rewards || {},
      detailsById
    }
  }
}

function mergeDetailsIntoItems(items, detailsById) {
  if (!Array.isArray(items) || !detailsById) return items
  return items.map(item => {
    const detail = item?.typeId ? detailsById[item.typeId] : null
    return detail ? { ...item, ...detail } : item
  })
}

function setSharedItemConfigs(data) {
  if (data.categoryTree) cachedCategoryTree = data.categoryTree
  if (data.lanDict) lanDict = data.lanDict
  if (data.avatars) cachedAvatars = data.avatars
  if (data.rewards) cachedRewards = data.rewards
  if (data.equipEnchants) cachedEquipEnchants = data.equipEnchants
  if (data.skillTriggers) cachedSkillTriggers = { ...(cachedSkillTriggers || {}), ...data.skillTriggers }
  if (data.equipGroups) cachedEquipGroups = data.equipGroups
  if (data.equipSuits) cachedEquipSuits = data.equipSuits
  if (data.itemAffixes) cachedItemAffixes = data.itemAffixes
  if (data.equipGlobalConfig) cachedEquipGlobalConfig = data.equipGlobalConfig
  if (data.equipEnhanceConfig || data.equipGlobalConfig) {
    cachedEquipEnhanceConfig = data.equipEnhanceConfig || buildEquipEnhanceConfig(data.equipGlobalConfig)
  }
}

function setItemCache(data, { isFullList = true } = {}) {
  setSharedItemConfigs(data)
  if (Array.isArray(data.items)) {
    const merged = mergeDetailsIntoItems(data.items, cachedItemDetailsMap)
    if (isFullList) {
      cachedItems = merged
      cachedItemsFullLoaded = true
    } else if (!cachedItemsFullLoaded) {
      cachedItems = merged
    }
  }
}

/**
 * 仅加载物品分类树（~2 KB），供遗器图鉴等无需物品表的页面使用。
 */
export const fetchItemMetaData = createCachedLoader(async () => {
  if (cachedCategoryTree) return { categoryTree: cachedCategoryTree }
  const parsed = await fetchWithFallback('data/parsed/items-meta.json')
  cachedCategoryTree = parsed.categoryTree || []
  return parsed
})

/**
 * 仅加载装备图鉴所需轻量数据（`data/parsed/equips.json`，约 260 KB 原文）。
 */
export const fetchEquipListData = createCachedLoader(async () => {
  if (cachedEquipsData) return cachedEquipsData
  const parsed = await fetchWithFallback('data/parsed/equips.json')
  setItemCache(parsed, { isFullList: false })
  cachedEquipsData = {
    ...parsed,
    items: mergeDetailsIntoItems(parsed.items, cachedItemDetailsMap)
  }
  return cachedEquipsData
})

/**
 * 加载精简全量物品列表（`data/parsed/items-list.json`，不含 rewards 与详情大字段）。
 */
export const fetchItemListData = createCachedLoader(async () => {
  if (cachedItemsFullLoaded && cachedItems && cachedCategoryTree) {
    return {
      items: cachedItems,
      categoryTree: cachedCategoryTree,
      lanDict,
      avatars: cachedAvatars,
      rewards: cachedRewards,
      equipEnchants: cachedEquipEnchants,
      skillTriggers: cachedSkillTriggers,
      equipGroups: cachedEquipGroups,
      equipSuits: cachedEquipSuits,
      itemAffixes: cachedItemAffixes,
      equipGlobalConfig: cachedEquipGlobalConfig,
      equipEnhanceConfig: cachedEquipEnhanceConfig
    }
  }
  const parsed = await fetchWithFallback('data/parsed/items-list.json')
  setItemCache(parsed, { isFullList: true })
  return { ...parsed, items: cachedItems }
})

/**
 * 按需加载物品详情大字段与 rewards 奖励总表（`data/parsed/items-extra.json`）。
 */
export const fetchItemExtraData = createCachedLoader(async () => {
  if (cachedItemDetailsMap && cachedRewards) {
    return { rewards: cachedRewards, detailsById: cachedItemDetailsMap }
  }
  const parsed = await fetchWithFallback('data/parsed/items-extra.json')
  cachedRewards = parsed.rewards || {}
  cachedItemDetailsMap = parsed.detailsById || {}
  if (cachedItems) cachedItems = mergeDetailsIntoItems(cachedItems, cachedItemDetailsMap)
  if (cachedEquipsData?.items) {
    cachedEquipsData = {
      ...cachedEquipsData,
      items: mergeDetailsIntoItems(cachedEquipsData.items, cachedItemDetailsMap)
    }
  }
  return parsed
})

/**
 * 获取已缓存的合并物品详情（优先回填 items-extra 的重字段）。
 */
export function getCachedItemDetail(typeId) {
  if (!typeId) return null
  const base = getCachedItem(typeId)
  const detail = cachedItemDetailsMap?.[typeId]
  if (base && detail) return { ...base, ...detail }
  return base || null
}

/**
 * 统一加载构建期预解析的核心数据（全量兜底契约，供单测或兼容调用）。
 */
export const fetchItemData = createCachedLoader(async () => {
  if (cachedItemsFullLoaded && cachedItems && cachedCategoryTree && cachedRewards) {
    return {
      items: cachedItems,
      categoryTree: cachedCategoryTree,
      lanDict,
      avatars: cachedAvatars,
      rewards: cachedRewards,
      equipEnchants: cachedEquipEnchants,
      skillTriggers: cachedSkillTriggers,
      equipGroups: cachedEquipGroups,
      equipSuits: cachedEquipSuits,
      itemAffixes: cachedItemAffixes,
      equipGlobalConfig: cachedEquipGlobalConfig,
      equipEnhanceConfig: cachedEquipEnhanceConfig
    }
  }

  const parsed = await fetchWithFallback('data/parsed/items.json')
  setItemCache(parsed, { isFullList: true })
  return parsed
})

/**
 * 将职业索引数组转换为中文名数组。
 * @param {number[]} jobIndices
 * @returns {string[]}
 */
export function translateJobArray(jobIndices) {
  if (!jobIndices || jobIndices.length === 0) return []
  const jobString = lanDict?.['hero_job']
  if (!jobString) return jobIndices 
  
  const jobs = jobString.split(',')
  return jobIndices.map(idx => jobs[idx] || idx)
}

/**
 * 翻译战斗属性Key
 * @param {string} attrKey 
 */
export function translateAttr(attrKey) {
  const normalizedKey = attrKey === 'cirtDam' ? 'critDam' : attrKey
  return lanDict?.[normalizedKey] || translateStatName(attrKey)
}

/**
 * 解析分类描述名称
 * @param {number[]} categoryArray [1, 13, 134]
 * @param {object[]} categoryTree 
 */
export function translateCategory(categoryArray, categoryTree) {
  if (!categoryArray || !categoryArray.length) return ''
  let currentTree = categoryTree || []
  const names = []
  
  for (let i = 0; i < categoryArray.length; i++) {
    const targetType = String(categoryArray[i])
    const found = currentTree ? currentTree.find(node => String(node.type) === targetType) : null
    if (found) {
      names.push(found.name)
      currentTree = found.info
    } else {
      const fallbackName = getCategoryName(targetType)
      if (fallbackName && fallbackName !== targetType) {
        names.push(fallbackName)
      }
      currentTree = null
    }
  }
  return names.join(' > ')
}

/**
 * 解析使用效果 (解锁皮肤/角色)
 * @param {object} item 
 */
export function parseItemUnlocks(item) {
  if (!item || !item.useActionPara) return null

  // 家具制作图/皮肤图按 useActionPara.homeItems.typeId 的配置关系展示。
  if (item.useAction === 'unlockHomeItem' || item.useAction === 'unlockHomeItemSkin') {
    const unlocks = item.homeItemUnlocks?.length
      ? item.homeItemUnlocks
      : (item.useActionPara.homeItems || []).map(entry => ({
          typeId: entry.typeId,
          name: entry.typeId,
          skinNames: entry.skin || []
        }))
    if (!unlocks.length) return null

    if (item.useAction === 'unlockHomeItemSkin') {
      return `解锁家具外观：${unlocks.map(unlock => {
        const skinNames = unlock.skinNames?.length ? `（${unlock.skinNames.join('、')}）` : ''
        return `${unlock.name || unlock.typeId}${skinNames}`
      }).join('、')}`
    }
    return `解锁家具制作：${unlocks.map(unlock => {
      const skinNames = unlock.skinNames?.length ? `（同时解锁外观：${unlock.skinNames.join('、')}）` : ''
      return `${unlock.name || unlock.typeId}${skinNames}`
    }).join('、')}`
  }

  // 1. 角色碎片 heros
  if (item.useActionPara.heros && item.useActionPara.heros.length > 0) {
    const heroId = item.useActionPara.heros[0].heroTypeId
    const avatar = cachedAvatars?.find(a => a.typeId === heroId || a.heroTypeId === heroId)
    const name = item.heroStarUsage?.heroName || item.heroUnlock?.heroName || avatar?.name || heroId
    if (item.name?.includes('碎片')) return `用于${name}升星`
    return `解锁角色：${name}`
  }

  // 2. 解锁皮肤 unlockHeroSkin
  if (item.useActionPara.unlockHeroSkin && item.useActionPara.unlockHeroSkin.skinTypeId) {
    if (item.skinUnlock?.skinName) {
      return `解锁皮肤：${item.skinUnlock.skinName}`
    }
    const skinId = item.useActionPara.unlockHeroSkin.skinTypeId
    // Try to find the skin item in item.json (cachedItems)
    const skinItem = cachedItems?.find(i => i.typeId === skinId)
    if (skinItem && skinItem.name) {
      return `解锁皮肤：${skinItem.name}`
    } else {
      // Fallback: 如果匹配不上就显示为角色名 skinSuffix
      const heroIdMatch = skinId.match(/^(hero_\d+)_skin/)
      if (heroIdMatch) {
        const hId = heroIdMatch[1] // hero_002
        const avatar = cachedAvatars?.find(a => a.typeId === hId || a.heroTypeId === hId)
        const roleName = avatar ? avatar.name : hId
        const skinSuffix = skinId.split('_').pop() // skin01
        return `解锁皮肤：${roleName} ${skinSuffix}`
      }
      return `解锁皮肤：${skinId}`
    }
  }

  return null
}

const BLUEPRINTS_WITHOUT_ITEM_ICON = new Set(['item_50066', 'item_50071', 'item_50072', 'item_50076'])

/**
 * 智能获取物品图标
 */
export function getItemImageUrl(item, avatars = cachedAvatars) {
  if (!item) return ''

  // 家具图纸优先使用 Common_ItemIcon 官方卷轴图；未进图集的少数图纸回退目标家具/外观图。
  if (item.useAction === 'unlockHomeItem' || item.useAction === 'unlockHomeItemSkin') {
    const imgName = String(item.img || '')
    const useBuildFallback = !imgName || item.blueprintUseBuildIcon || BLUEPRINTS_WITHOUT_ITEM_ICON.has(imgName)
    if (!useBuildFallback) {
      return `/images/Common_ItemIcon/${imgName}.webp`
    }
    const icon = item.homeItemUnlocks?.[0]?.icon || ''
    return icon ? `/images/BuildItem/${icon}.webp` : '/ui/visibility-off.svg'
  }
  
  // 只有碎片使用角色头像；指名契约书保留 item.json 配置的契约书图标。
  if (item.name?.includes('碎片') && item.useActionPara?.heros?.length > 0) {
    const heroId = item.useActionPara.heros[0].heroTypeId
    const avatar = avatars?.find(a => a.typeId === heroId || a.heroTypeId === heroId)
    if (avatar && avatar.img) {
      // e.g. at001_0 -> chara001_0
      const imgName = avatar.img.replace(/^at/, 'chara')
      return `/images/HeroInfoPanel_Atlas/${imgName}_p.webp`
    }
  }

  // 默认物品图标
  return item.img ? `/images/Common_ItemIcon/${item.img}.webp` : ''
}

/**
 * 解析物品使用效果（主要针对 getReward 和消耗效果）
 * 返回结构化的掉落/获取信息数组
 */
export function getItemAcquisition(item) {
  return item?.acquisition || parseItemAcquisition(item, {
    items: cachedItems, rewards: cachedRewards, equipGroups: cachedEquipGroups, getItemImageUrl
  })
}

export function parseItemRewards(item) {
  const groups = getItemAcquisition(item)?.groups
  return groups?.length ? groups : null
}

/**
 * 根据 ID 查找缓存的物品
 */
export function getCachedItem(typeId) {
  return cachedItems?.find(i => i.typeId === typeId) || null
}

/**
 * 判断是否为游戏装备图鉴中的正式装备。
 * PicHandBookPanel 使用 category=4、hide=false、equipLevel>0，并不会展示
 * equipGroup 的 show_* 展示占位项；网页的装备入口统一复用这条规则。
 */
export function isVisibleEquipItem(item) {
  if (!item || !Array.isArray(item.category) || String(item.category[0]) !== '4') return false
  if (String(item.typeId || '').startsWith('show_')) return false
  if (item.hide === true) return false
  return !!item.equip && Number(item.equip.equipLevel) > 0
}

/** 装备全局配置（品质/品阶属性系数等），由预解析或原始表提供。 */
export function getEquipGlobalConfig() {
  return cachedEquipGlobalConfig || {}
}

/**
 * 从锻造台实际开放等级与装备全局配置的交集中，取得当前版本可用的强化参数。
 * homeLevel 未提供时仅排除 990+ 测试档，供旧预解析产物降级使用。
 */
export function buildEquipEnhanceConfig(equipGlobalConfig = {}, homeLevelRes = null) {
  const smithyCfg = equipGlobalConfig?.smithyCfg || {}
  const configuredLevels = Object.keys(smithyCfg)
    .map(Number)
    .filter(level => Number.isInteger(level) && level > 0 && level < 100)

  const activeLevels = Object.keys(homeLevelRes?.datas?.blacksmith?.level || {})
    .map(Number)
    .filter(level => configuredLevels.includes(level))
  const usableLevels = activeLevels.length ? activeLevels : configuredLevels
  const blacksmithLevel = usableLevels.length ? Math.max(...usableLevels) : 0
  const config = smithyCfg[String(blacksmithLevel)] || {}

  return {
    blacksmithLevel,
    maxLevel: Math.max(0, Number(config.levelMax) || 0),
    attUp: Math.max(0, Number(config.attUp) || 0)
  }
}

export function getEquipEnhanceConfig() {
  return cachedEquipEnhanceConfig || buildEquipEnhanceConfig(cachedEquipGlobalConfig)
}

/**
 * 按游戏装备生成与强化公式，计算指定品质、强化等级下的属性区间。
 * 强化只作用于五项 EquipBaseProperty，最终展示与游戏一致取整。
 */
export function calculateEquipAttributeRange(item, quality, enhanceLevel = 0) {
  const rawData = item?.equip?.unitData
  if (!rawData) return null

  const equipLevel = Number(item.equip.equipLevel) || 1
  const selectedQuality = Number(quality) || 1
  const config = getEquipGlobalConfig()
  const qualityAddition = config.qualityAddition || {}
  const levelAddition = config.equipLevelAddition || {}
  const levelMult = Number(levelAddition[String(equipLevel)]?.per ?? 1)
  const qualData = qualityAddition[String(selectedQuality)] || qualityAddition['1'] || { permin: 1, permax: 1 }
  const enhanceConfig = getEquipEnhanceConfig()
  const safeEnhanceLevel = Math.min(
    Math.max(0, Number(enhanceLevel) || 0),
    enhanceConfig.maxLevel || 0
  )
  const enhanceMult = 1 + safeEnhanceLevel * enhanceConfig.attUp

  return Object.fromEntries(Object.entries(rawData).map(([key, rawValue]) => {
    const value = Number(rawValue) || 0
    if (!EQUIP_ENHANCE_ATTRS.has(key)) {
      return [key, { min: value, max: value, grows: false }]
    }

    const min = roundToEven(value * levelMult * Number(qualData.permin ?? 1) * enhanceMult)
    const max = roundToEven(value * levelMult * Number(qualData.permax ?? 1) * enhanceMult)
    return [key, { min, max, grows: true }]
  }))
}

/** 过滤无效的 0 属性，并把强化可成长属性排在其他属性之前。 */
export function buildEquipAttributeItems(attributeRange = {}) {
  return Object.entries(attributeRange)
    .map(([key, value], sourceIndex) => ({ key, ...value, sourceIndex }))
    .filter(attribute => Number(attribute.min) !== 0 || Number(attribute.max) !== 0)
    .sort((a, b) => {
      if (a.grows !== b.grows) return a.grows ? -1 : 1
      if (a.grows && b.grows) {
        return (EQUIP_ENHANCE_ATTR_ORDER.get(a.key) ?? 99) - (EQUIP_ENHANCE_ATTR_ORDER.get(b.key) ?? 99)
      }
      return a.sourceIndex - b.sourceIndex
    })
    .map(({ sourceIndex, ...attribute }) => attribute)
}

/** 判断属性键在装备面板与随机词条中是否带 `%` 单位后缀 */
export function isEquipPercentAttr(attrKey) {
  return EQUIP_PERCENT_ATTRS.has(String(attrKey || ''))
}

/** 格式化装备数值或区间，自动按游戏 GetAttrValueStr 规则补 `%` */
export function formatEquipAttrValue(attrKey, min, max = min, { withPlus = false } = {}) {
  const unit = isEquipPercentAttr(attrKey) ? '%' : ''
  const prefix = withPlus ? '+' : ''
  const lo = Number(min) || 0
  const hi = Number(max) || 0
  if (lo === hi) return `${prefix}${lo}${unit}`
  return `${prefix}${lo}${unit}~${hi}${unit}`
}

/** 获取装备在指定品质下生成的随机词条数量（尊重 noRandomAbility） */
export function getEquipRandomAttrCount(item, quality, config = getEquipGlobalConfig()) {
  if (!item?.equip || item.equip.noRandomAbility) return 0
  const qKey = String(Number(quality) || 1)
  return Math.max(0, Number(config?.gachaNumControl?.[qKey] ?? 0))
}

/** 获取装备品质对随机词条 roll 区间的限制系数（白/绿 0.6、蓝 0.7、紫 0.9、橙/红 1.0） */
export function getEquipQualityRandomCoefficient(quality, config = getEquipGlobalConfig()) {
  const qKey = String(Number(quality) || 5)
  const coeff = Number(config?.equipQualityRandomCoefficient?.[qKey] ?? 1)
  return Number.isFinite(coeff) ? Math.min(1, Math.max(0, coeff)) : 1
}

/** 获取全局随机词条支持的全部等级（通常为 1 ~ 10） */
export function getEquipRandomAttrLevels(config = getEquipGlobalConfig()) {
  const firstPool = Object.values(config?.attrAddPool || {})[0] || {}
  const levels = Object.keys(firstPool)
    .map(Number)
    .filter(n => Number.isInteger(n) && n > 0)
    .sort((a, b) => a - b)
  return levels.length ? levels : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
}

/** 随机词条的 5 档词条品质（对应源码 ExtentionMethod.GetEquipRandomAttrQuality，最高为橙色 5 档） */
export const EQUIP_RANDOM_ATTR_QUALITIES = [
  { quality: 1, label: '白', minRatio: 0, maxRatio: 0.2 },
  { quality: 2, label: '绿', minRatio: 0.2, maxRatio: 0.4 },
  { quality: 3, label: '蓝', minRatio: 0.4, maxRatio: 0.6 },
  { quality: 4, label: '紫', minRatio: 0.6, maxRatio: 0.8 },
  { quality: 5, label: '橙', minRatio: 0.8, maxRatio: 1 }
]

/**
 * 按游戏 ExtentionMethod.GetEquipRandomAttrValue / GetEquipRandomAttrQuality 公式，
 * 计算指定词条等级与词条品质档位（1~5 白~橙）下，全局 14 项随机词条的数值区间。
 */
export function buildEquipRandomAttrPool(attrLevel = 1, attrQuality = 5, config = getEquipGlobalConfig()) {
  const pool = config?.equipAttrPool || {}
  const addPool = config?.attrAddPool || {}
  const levels = getEquipRandomAttrLevels(config)
  const minLvl = levels[0] || 1
  const maxLvl = levels[levels.length - 1] || 10
  const safeLevel = Math.min(maxLvl, Math.max(minLvl, Number(attrLevel) || minLvl))
  const tier = EQUIP_RANDOM_ATTR_QUALITIES.find(q => q.quality === Number(attrQuality))
    || EQUIP_RANDOM_ATTR_QUALITIES[EQUIP_RANDOM_ATTR_QUALITIES.length - 1]

  return Object.entries(pool).map(([key, entry]) => {
    const base = Number(entry?.base) || 0
    const maxFactor = Number(entry?.max) || 0
    const levelMult = Number(addPool[entry?.levelAddPool]?.[String(safeLevel)] ?? 1)
    const min = roundToEven(base * (1 + maxFactor * tier.minRatio) * levelMult)
    const max = roundToEven(base * (1 + maxFactor * tier.maxRatio) * levelMult)
    const orangeMin = roundToEven(base * (1 + maxFactor * 0.8) * levelMult)
    // 译名强制走官方 lan.json（translateAttr），不使用 equipAttrPool 里的内部开发别名
    return {
      key,
      label: translateAttr(key),
      min,
      max,
      orangeMin,
      isPercent: isEquipPercentAttr(key),
      rangeText: formatEquipAttrValue(key, min, max),
      orangeText: formatEquipAttrValue(key, orangeMin, orangeMin)
    }
  })
}

/**
 * 获取缓存的物品字典（typeId -> item），供共用食材组装等场景使用
 */
export function getCachedItemDict() {
  if (!cachedItems) return {}
  return Object.fromEntries(cachedItems.map(i => [i.typeId, i]))
}

/**
 * 解析符石效果 (类别包含 7)
 */
export function parseRuneEffect(item) {
  return buildRuneEffect(item, cachedEquipEnchants, cachedSkillTriggers)
}

/**
 * 解析装备组包含的装备
 */
export function parseEquipGroup(item) {
  if (!item || !item.category || item.category.length !== 1 || (item.category[0] !== 4 && item.category[0] !== '4')) return null;

  if (!cachedEquipGroups) return null;

  const match = Object.entries(cachedEquipGroups).find(([, group]) => group.showItemTypeId === item.typeId)
  if (!match) return null
  return parseEquipmentPool({ equipTypeGroup: match[0] }, {
    items: cachedItems, equipGroups: cachedEquipGroups, getItemImageUrl
  })
}

/**
 * 解析装备套装效果
 */
export function parseEquipSuit(item) {
  if (!item || !item.equip || !item.equip.suitTypeId || !cachedEquipSuits) return null;

  const suitData = cachedEquipSuits[item.equip.suitTypeId];
  if (!suitData) return null;

  const suitItems = (suitData.equipTypeId || []).map(typeId => {
    const targetItem = getCachedItem(typeId);
    if (targetItem) {
      return {
        typeId,
        targetName: targetItem.name,
        targetImg: getItemImageUrl(targetItem),
        targetQuality: targetItem.quality || 1
      };
    }
    return {
      typeId,
      targetName: typeId,
      targetImg: '',
      targetQuality: 1
    };
  });

  const suitEffects = (suitData.suitData || []).map(effect => {
    let des = effect.suitDes || '';
    const formattedDes = des.replace(/\{([^}]+)\}/g, "<span class='suit-val' style='color: #3b82f6;'>$1</span>");
    return {
      num: effect.suitNum,
      desHtml: formattedDes
    };
  });

  return {
    suitName: suitData.suitName || '未知套装',
    suitItems,
    suitEffects
  };
}

/**
 * 解析装备词条
 *
 * 词缀 key 形如 `equip_sp0201_2`，不是 `skillTrigger.json` 的 id ——
 * 它是 `equipGlobalConfig.prefixPool` 的键，值给出 `{ skillTriggerId, level, name }`。
 * 真正的描述在 `skillTrigger[skillTriggerId].levelData[level].des`。
 *
 * 旧实现直接把 `equip_sp0201_2` 当 skillTrigger id 查，永远查不到，
 * 于是所有 5 星装备的「可携带效果」都渲染不出来。
 */
export function parseItemAffixes(item) {
  if (!item || !cachedItemAffixes) return null;

  const affixGroups = cachedItemAffixes[item.typeId];
  if (!affixGroups || !Array.isArray(affixGroups)) return null;

  const prefixPool = cachedEquipGlobalConfig?.prefixPool || {};
  const resultGroups = [];
  const seenPrefixes = new Set();

  for (const group of affixGroups) {
    if (!group.prefixes || !Array.isArray(group.prefixes)) continue;

    const parsedPrefixes = group.prefixes.filter(prefixId => {
      if (seenPrefixes.has(prefixId)) return false;
      seenPrefixes.add(prefixId);
      return true;
    }).map(prefixId => {
      // ① 优先按 prefixPool 解析：key → { skillTriggerId, level }
      const poolEntry = prefixPool[prefixId];
      const triggerId = poolEntry?.skillTriggerId || prefixId;
      const levelKey = poolEntry?.level ? String(poolEntry.level) : null;

      const skillData = cachedSkillTriggers?.[triggerId];
      if (!skillData || !skillData.levelData) return null;

      // ② 有 level 就用对应档，否则退回 1 档
      const levelData = (levelKey && skillData.levelData[levelKey]) || skillData.levelData['1'];
      if (!levelData || !levelData.des) return null;

      const formattedDes = levelData.des.replace(/\{([^}]+)\}/g, "<span class='affix-val' style='color: #3b82f6;'>$1</span>");
      const summons = resolveEquipSummons(triggerId, poolEntry?.level || 1);
      const notes = resolveEquipMechanicsNotes(triggerId, poolEntry?.level || 1);

      return {
        id: prefixId,
        skillName: poolEntry?.name || levelData.skillName || '',
        desHtml: formattedDes,
        summons: summons || null,
        notes: notes || null
      };
    }).filter(Boolean);

    if (parsedPrefixes.length > 0) {
      resultGroups.push({
        groupId: group.groupId,
        prefixes: parsedPrefixes
      });
    }
  }

  return resultGroups.length > 0 ? resultGroups : null;
}
