/**
 * 兑换数据构建期纯函数。
 * itemExchange 只定义兑换内容，正式可见范围必须再与商店、活动等入口配置求交集。
 */

import { getMapName, MAP_NAMES, BASE_REWARD_ICONS, BASE_REWARD_NAMES } from './gameMappings.js'
import { FUZZY_BLACKLIST, isBlacklisted } from '../config/blacklist.js'

const EXCLUDE_TEAMS = ['equipQualityUpgrade001', 'equipQualityUpgrade002', 'equipQualityUpgrade003', 'chouka']
// 保留在 itemExchange 配置中的历史委托板工资兑换，当前版本没有正式入口/服务器下发。
const INACTIVE_TEST_TEAMS = ['weituogongzi', 'weiTuoBanDay']
const LEGACY_TEST_TEAM = /^team\d*$/
const UNUSED_EXCHANGE_TEAMS = /^baodimap\d+(?:_1)?$/
const FORMAL_ENTRY_TEAMS = /^(?:market\d*|tuzi\w*|zhongzi|bke|ptjifen|payke|fuZhuang|shiPin|jiaJu|pack|dailySupply)$/
const APPEARANCE_SHOPS = new Set(['fuZhuang', 'shiPin', 'jiaJu'])
const PACK_SUB_KEYS = {
  礼包商城: 'packMall',
  特殊补给: 'specialSupply',
  家具礼包: 'furniturePack',
  饰品礼包: 'accessoryPack'
}
const EXISTING_PACK_IMAGES = new Set([
  'shop_goods_packPay_new1',
  'shop_goods_packPay_hero1',
  'shop_goods_packPay_pet1',
  'shop_goods_packPay_hero2',
  'shop_goods_packPay_mix1',
  'shop_goods_packPay_mix2',
  'shop_goods_pack_ti1',
  'shop_goods_pack_gift1',
  'shop_goods_pack_heroExp1',
  'shop_goods_pack_equipExp1',
  'shop_goods_pack_money1',
  'shop_goods_pack_jiaju01',
  'shop_goods_pack_jiaju03',
  'shop_goods_pack_jiaju04',
  'shop_goods_pack_jiaju05',
  'shop_goods_pack_jiaju06',
  'shop_goods_pack_jiaju07',
  'shop_goods_pack_jiaju08',
  'shop_goods_pack_jiaju09',
  'shop_goods_pack_jiaju10',
  'shop_goods_pack_shipin1',
  'shop_goods_pack_shipin2'
])

const EX_TO_DUNGEON = { ex01: 'sp1', ex02: 'sp2' }

const isRelicDungeonOpen = (dungeonId, activityList = {}) => {
  const activity = activityList[dungeonId]
  if (!activity) return true
  if (activity.condition === 'false') return false
  if (activity.startTime && activity.startTime === activity.endTime) return false
  const year = Number(String(activity.startTime || '').slice(0, 4))
  return !(Number.isFinite(year) && year >= 2900)
}

const resolveExchangeSubLabel = (subKey, relicInfo = {}) => {
  const dungeonId = EX_TO_DUNGEON[subKey]
  if (dungeonId) {
    const name = relicInfo[dungeonId]?.name
    if (name) return String(name)
  }
  return SUB_LABELS[subKey] || subKey
}

const SUB_LABELS = {
  dailySupply: '每日补给',
  fixed: '固定商品',
  random: '随机商品',
  all: '全部候选'
}

const CATEGORY_ORDER = [
  { key: 'shop', label: '商城', teams: /^(?:bke|ptjifen|payke|fuZhuang|shiPin|jiaJu|pack)$/ },
  { key: 'pack', label: '每日补给', teams: /^dailySupply$/ },
  { key: 'huoyue', label: '活跃兑换', teams: /^huoyue$/ },
  // 「爬塔」是玩家俗称；游戏内该玩法正式名为「神匠之塔」（tower.json 的 name、
  // exchangeTeam.json 的 tower1 → name 均为「神匠之塔」），故用正式名。
  { key: 'tower', label: '神匠之塔兑换', teams: /^tower1$/ },
  { key: 'pvp', label: '挑战赛兑换', teams: /^pvp001$/ },
  { key: 'ex', label: '活动副本兑换', teams: /^ex0[12]$/ },
  { key: 'entrust', label: '委托兑换', teams: /^(?:weituo|weiTuo)/ },
  { key: 'market', label: '杂物商人', teams: /^market/ },
  { key: 'tuzi', label: '地牢商人', teams: /^tuzi/ },
  { key: 'seed', label: '种子购买', teams: /^zhongzi$/ },
  { key: 'gem', label: '符石合成', teams: /^Gem$/ },
  /*
   * 🔴 2026-11-11 补：equip_sp01 → sp 神器兑换（兑换 444 段装备，随 sp1 秘境开放），归入 shop。
   * 为让 `isVisibleExchange` 放行，仍需在 CATEGORY_ORDER 里登记。
   * 另：team='无' 的直充兑换（keIcon / speedIcon）不在任何商店上架，不展示。
   */
  { key: 'shop', label: '秘境神器兑换', teams: /^equip_sp\d+$/ }
]

const MARKET_SHOPS = [
  { shopId: 'c1_map_bishao', key: 'c1', label: '秋日荒野' },
  { shopId: 'c2_map_shop', key: 'c2', label: '索利德山地' },
  { shopId: 'c3_map_shop', key: 'c3', label: '魔爪湖畔' },
  { shopId: 'c4_map_shop', key: 'c4_c5', label: '黑森林/霜烬平原' }
]

const RABBIT_SHOPS = ['c1_map_tuzi', 'c2_map_tuzi']

const MAP_SUB_ORDER = Object.values(MAP_NAMES)
const SUB_ORDER = [...MAP_SUB_ORDER, 'all', 'fixed', 'random', '白', '绿', '蓝', '紫', '每日', '每日补给']
const RABBIT_RARITY_ORDER = { 紫: 0, 蓝: 1, 绿: 2, 白: 3 }

const getCategory = (exchange) => {
  const team = exchange?.team || '无'
  return CATEGORY_ORDER.find(category => category.teams.test(team)) || { key: 'other', label: '兑换' }
}

const isMarketShopHidden = (definition) => {
  if (definition.key !== 'c4_c5') return isBlacklisted(definition.label)
  const normalizedLabel = definition.label.trim().toLowerCase()
  return FUZZY_BLACKLIST.some(rule => String(rule || '').trim().toLowerCase() === normalizedLabel)
}

const getShopItems = (shop) => (shop?.shopList || []).flatMap(pool => [
  ...(pool.exchangeIds || []),
  ...(pool.skins || []).map(skin => skin.exchangeId)
])

const addOfficialLocation = (index, id, location) => {
  if (!id) return
  if (!index[id]) index[id] = { locations: [] }
  if (!index[id].locations.some(existing => existing.category === location.category && existing.sub === location.sub)) {
    index[id].locations.push(location)
  }
}

/** 从正式入口配置建立兑换白名单。孤立配置不会进入索引。 */
export function buildOfficialExchangeIndex(maps = {}) {
  const shops = maps.shopRes?.datas || {}
  const general = maps.generalRes || {}
  const packDisplay = maps.packDisplayRes || {}
  const activities = maps.activityListRes?.datas || {}
  const relicInfo = maps.relicDungeonInfoRes?.datas || maps.relicDungeonInfoRes || {}
  const index = {}
  Object.defineProperty(index, '__meta', {
    value: { relicInfo, activityList: activities },
    enumerable: false
  })

  for (const definition of MARKET_SHOPS) {
    if (isMarketShopHidden(definition)) continue
    for (const id of getShopItems(shops[definition.shopId])) {
      addOfficialLocation(index, id, {
        category: 'market', categoryLabel: '杂物商人',
        sub: definition.key, subLabel: definition.label
      })
    }
  }

  for (const shopId of general.zhongziShop || []) {
    const shop = shops[shopId]
    let randomPoolNumber = 0
    for (const pool of shop?.shopList || []) {
      const isRandom = pool.type === 'random'
      if (isRandom) randomPoolNumber += 1
      for (const id of pool.exchangeIds || []) {
        addOfficialLocation(index, id, {
          category: 'seed', categoryLabel: '种子购买',
          sub: isRandom ? 'random' : 'fixed',
          subLabel: isRandom ? '随机商品' : '固定商品',
          poolNumber: isRandom ? randomPoolNumber : 0,
          pickCount: pool.num, candidateCount: pool.exchangeIds.length
        })
      }
    }
  }

  for (const shopId of RABBIT_SHOPS) {
    const shop = shops[shopId]
    for (const pool of shop?.shopList || []) {
      for (const id of pool.exchangeIds || []) {
        addOfficialLocation(index, id, {
          category: 'tuzi', categoryLabel: '地牢商人',
          sub: 'all', subLabel: '全部候选',
          pickCount: pool.num, candidateCount: pool.exchangeIds.length
        })
      }
    }
  }

  // 商城（礼包 / 外观 / 兑换）以 packDisplay 的可见入口为准。
  // packDisplay.json 顶层是 { '1': [...], '2': [...], ... }，必须 flat 一层才是 display 列表
  const packInfo = maps.packInfoRes?.datas || maps.packInfoRes || {}
  for (const [groupIndex, display] of Object.values(packDisplay).flat().entries()) {
    if (!display || display.hide) continue
    if (display.packType === 1 && Array.isArray(display.content)) {
      const subKey = PACK_SUB_KEYS[display.name] || `pack_${groupIndex}`
      for (const contentId of display.content) {
        const info = packInfo[contentId]
        if (info?.hide === true) continue
        addOfficialLocation(index, info?.itemExchangeId || contentId, {
          category: 'shop',
          categoryLabel: '商城',
          sub: subKey,
          subLabel: display.name || subKey
        })
      }
      continue
    }
    if (!display.shopTypeId || ![2, 5].includes(display.packType)) continue
    for (const id of getShopItems(shops[display.shopTypeId])) {
      addOfficialLocation(index, id, {
        category: 'shop',
        categoryLabel: '商城',
        sub: display.shopTypeId,
        subLabel: display.name || shops[display.shopTypeId]?.name || display.shopTypeId
      })
    }
  }

  const dailyEntries = activities.dailySupply?.para?.achives || []
  const dailyShopIds = new Set(getShopItems(shops.dailySupply))
  for (const entry of dailyEntries) {
    if (!dailyShopIds.has(entry.itemExchangeId)) continue
    addOfficialLocation(index, entry.itemExchangeId, {
      category: 'pack', categoryLabel: '每日补给',
      sub: 'dailySupply', subLabel: '每日补给',
      startTime: entry.startTime || '', endTime: entry.endTime || ''
    })
  }
  return index
}

/** 搜索来源和兑换页共用同一套可见性，防止隐藏配置从物品详情重新出现。 */
export function isVisibleExchange(exchange, officialIndex = {}) {
  const team = exchange?.team || '无'
  const hasFormalIndex = Boolean(officialIndex[exchange?.id]?.locations?.length)
  if (EXCLUDE_TEAMS.includes(team)
    || INACTIVE_TEST_TEAMS.includes(team)
    || LEGACY_TEST_TEAM.test(team)
    || UNUSED_EXCHANGE_TEAMS.test(team)
    || (!hasFormalIndex && !CATEGORY_ORDER.some(category => category.teams.test(team)))
    || isBlacklisted(exchange)) return false

  const exDungeonId = EX_TO_DUNGEON[team]
  if (exDungeonId && !isRelicDungeonOpen(exDungeonId, officialIndex?.__meta?.activityList)) return false

  if (!FORMAL_ENTRY_TEAMS.test(team)) return true
  const category = getCategory(exchange)
  return Boolean(officialIndex[exchange?.id]?.locations?.some(location => location.category === category.key))
}

export function getExchangeSourceMeta(exchange, officialIndex = {}) {
  const category = getCategory(exchange)
  const indexedLocations = officialIndex[exchange?.id]?.locations || []
  const formalLocation = (FORMAL_ENTRY_TEAMS.test(exchange?.team || '无') || category.key === 'other')
    ? (indexedLocations.find(location => location.category === category.key) || indexedLocations[0] || null)
    : null
  if (formalLocation) return formalLocation

  let subKey = exchange?.category?.[1] || exchange?.team || '无'
  if (/^[cC]\d+$/.test(subKey)) subKey = getMapName(subKey)
  return {
    category: category.key, categoryLabel: category.label,
    sub: subKey, subLabel: resolveExchangeSubLabel(subKey, officialIndex?.__meta?.relicInfo)
  }
}

export function compareExchangeSources(a, b) {
  const categoryRank = source => {
    const index = CATEGORY_ORDER.findIndex(category => category.key === source?.category)
    return index >= 0 ? index : CATEGORY_ORDER.length
  }
  const categoryDiff = categoryRank(a) - categoryRank(b)
  if (categoryDiff) return categoryDiff
  const subDiff = getSubSortKey(a?.sub) - getSubSortKey(b?.sub)
  if (subDiff) return subDiff
  return String(a?.name || '').localeCompare(String(b?.name || ''), 'zh-CN')
    || String(a?.id || '').localeCompare(String(b?.id || ''))
}

const getSubSortKey = (key) => {
  const index = SUB_ORDER.indexOf(key)
  return index >= 0 ? index : 100
}

export function resolveExchangeDisplayName(categoryKey, exchange) {
  if (exchange?.skin?.name) return String(exchange.skin.name).trim()
  if (categoryKey === 'shop' && !exchange?.skin && exchange?.name?.trim()) return exchange.name.trim()
  if (exchange?.displayName) return String(exchange.displayName).trim()
  const firstReward = exchange?.rewardItems?.[0]
  return firstReward?.name || exchange?.name?.trim() || exchange?.des || exchange?.id || '兑换物品'
}

export function buildExchangeData(maps) {
  const { exchangeRes, rewardRes, consumeRes, itemRes, equipGroupRes } = maps
  const rawExchange = exchangeRes?.itemExchange || {}
  const rawReward = rewardRes?.datas || {}
  const rawConsume = consumeRes?.datas || {}
  const rawItem = itemRes?.datas || {}
  const equipGroups = equipGroupRes?.equipGroups || {}
  const shops = maps.shopRes?.datas || {}
  const officialIndex = buildOfficialExchangeIndex(maps)

  const extractMoney = (data) => {
    const out = []
    if (!data) return out
    for (const [field, iconId] of Object.entries(BASE_REWARD_ICONS)) {
      const value = data[field]
      if (value > 0) out.push({ rules: [{ mode: 'item', typeId: iconId, num: value }] })
    }
    return out
  }
  const normalizeItems = data => data ? extractMoney(data).concat(data.items || []) : []

  const pushItem = (out, typeId, num) => {
    if (!typeId) return
    const item = rawItem[typeId] || {}
    out.push({
      typeId, num,
      name: BASE_REWARD_NAMES[typeId] || item.name || typeId,
      icon: `/Common_ItemIcon/${item.img || typeId}.webp`,
      quality: item.quality || 1
    })
  }

  const resolveItemRules = (groups) => {
    const out = []
    for (const group of groups || []) {
      if (group && typeof group === 'object' && group.typeId && !group.rules && !group.mode) {
        pushItem(out, group.typeId, group.num || 1)
        continue
      }
      if (group?.rate === 0) continue
      for (const rule of group?.rules || []) {
        if (!rule) continue
        if (rule.mode === 'item') {
          pushItem(out, rule.typeId, rule.num || rule.min || 1)
        } else if (rule.mode === 'randomMoney') {
          pushItem(out, 'item_00001', parseInt(rule.min) || 1)
        } else if (rule.mode === 'randomKe') {
          pushItem(out, 'item_00002', parseInt(rule.min) || 1)
        } else if (rule.mode === 'equip' || rule.mode === 'equipGroup') {
          const groupConfig = equipGroups[rule.equipTypeGroup]
          const targetId = rule.typeId || groupConfig?.showItemTypeId || groupConfig?.type?.[0]?.typeId || ''
          if (targetId) pushItem(out, targetId, 1)
        } else if (rule.typeId) {
          pushItem(out, rule.typeId, rule.num || rule.min || 1)
        }
      }
    }
    return out
  }

  const limitTypeNames = { day: '每日', week: '每周', month: '每月', global: '总限' }
  const getLimitText = (limit = {}) => {
    const label = limit.exchangeType && limitTypeNames[limit.exchangeType]
    return label ? `${label}${limit.num ? ` ${limit.num} 次` : ''}` : (limit.num ? `${limit.num} 次` : '')
  }

  const resolveSeedUnlock = (exchange) => {
    if (!exchange?.showCondition) return ''
    const condition = maps.conditionRes?.gameConditions?.[exchange.showCondition]
    const taskId = condition?.rules?.find(rule => rule.type === 'passTask')?.para?.typeId
    const taskName = maps.taskRes?.datas?.[taskId]?.name
    return taskName ? `完成《${taskName}》后解锁` : ''
  }

  const makeItem = (id, overrides = {}) => {
    const exchange = rawExchange[id]
    if (!exchange || !isVisibleExchange(exchange, officialIndex)) return null
    const consumeId = exchange.consume || ''
    return {
      id: exchange.id, name: exchange.name || '', des: exchange.des || '',
      sort: exchange.sort || 0, team: exchange.team || '无',
      limitText: getLimitText(exchange.limitCondition || {}),
      consumeItems: resolveItemRules(normalizeItems(rawConsume[consumeId] || {})),
      rewardItems: resolveItemRules(normalizeItems(rawReward[exchange.reward] || {})),
      consumeId,
      ...overrides
    }
  }

  const buildMarketSubs = () => MARKET_SHOPS.filter(definition => !isMarketShopHidden(definition)).map(definition => ({
    key: definition.key,
    label: definition.label,
    list: getShopItems(shops[definition.shopId]).map(id => makeItem(id)).filter(Boolean)
  })).filter(sub => sub.list.length)

  const buildSeedSubs = () => {
    const entries = []
    let randomPoolNumber = 0
    for (const shopId of maps.generalRes?.zhongziShop || []) {
      for (const pool of shops[shopId]?.shopList || []) {
        const isRandom = pool.type === 'random'
        if (isRandom) randomPoolNumber += 1
        for (const id of pool.exchangeIds || []) {
          const parts = [isRandom ? `随机池 ${randomPoolNumber} · ${pool.exchangeIds.length} 选 ${pool.num}` : '固定商品']
          const unlockText = resolveSeedUnlock(rawExchange[id])
          if (unlockText) parts.push(unlockText)
          const item = makeItem(id, { poolType: isRandom ? 'random' : 'fixed', metaText: parts.join(' · ') })
          if (item) entries.push(item)
        }
      }
    }
    const fixed = entries.filter(item => item.poolType === 'fixed')
    const random = entries.filter(item => item.poolType === 'random')
    return [
      { key: 'all', label: '全部候选', list: entries },
      { key: 'fixed', label: '固定商品', list: fixed },
      { key: 'random', label: '随机商品', list: random }
    ].filter(sub => sub.list.length)
  }

  const buildRabbitSubs = () => {
    const list = []
    for (const pool of shops.c2_map_tuzi?.shopList || []) {
      for (const id of pool.exchangeIds || []) {
        const exchange = rawExchange[id]
        const rarity = exchange?.category?.[1] || ''
        const item = makeItem(id, {
          rarity,
          metaText: `${rarity}色池 ${pool.exchangeIds.length} 选 ${pool.num} · 每次可买 ${exchange?.randomShopLimitNum || 0} 个`
        })
        if (item) list.push(item)
      }
    }
    const sorted = list.sort((a, b) => (RABBIT_RARITY_ORDER[a.rarity] ?? 99) - (RABBIT_RARITY_ORDER[b.rarity] ?? 99))
    const greenCount = sorted.filter(item => item.rarity === '绿').length
    return sorted.length ? [{
      key: 'all',
      label: '全部候选',
      summary: `紫色 5 选 2、蓝色 10 选 3、绿色 ${greenCount} 选 4、白色 3 选 1；每次共出现 10 项。`,
      list: sorted
    }] : []
  }

  // PackHeroSkinTempUI: shop.skins → skin.heroTypeId → hero.Name;
  // 商店封面优先使用官方 172×256 皮肤卡（skin.skinCard），缺失时再回退到 shop.skins.img 或详情立绘。
  const skinPresentation = (entry) => {
    const skin = maps.skinRes?.datas?.[entry.heroSkin]
    const hero = maps.heroRes?.datas?.[skin?.heroTypeId]
    if (!skin || !hero) return null
    const cardImage = skin.skinCard ? `/images/chara/skincard/${skin.skinCard}.webp` : ''
    const fallbackImage = entry.img
      ? `/images/PackPane/${entry.img}.webp`
      : (skin.img ? `/images/chara/l/${skin.img}.webp` : '')
    return {
      id: entry.heroSkin,
      heroId: skin.heroTypeId,
      heroName: hero.name,
      name: skin.name,
      quality: skin.quality,
      image: cardImage || fallbackImage
    }
  }

  const buildPackModuleSubs = () => {
    const packInfo = maps.packInfoRes?.datas || maps.packInfoRes || {}
    const packCharge = maps.packChargeRes?.datas || maps.packChargeRes || {}
    return Object.values(maps.packDisplayRes || {}).flat()
      .filter(display => display && !display.hide && display.packType === 1 && Array.isArray(display.content))
      .map((display, index) => {
        const subKey = PACK_SUB_KEYS[display.name] || `pack_${index}`
        const list = []
        for (const contentId of display.content) {
          const info = packInfo[contentId]
          if (info?.hide === true) continue
          const packImage = info?.icon && EXISTING_PACK_IMAGES.has(info.icon)
            ? `/images/PackPane/${info.icon}.webp`
            : ''
          if (info?.itemExchangeId) {
            const item = makeItem(info.itemExchangeId, {
              id: contentId,
              name: info.name || rawExchange[info.itemExchangeId]?.name || contentId,
              packImage
            })
            if (item) list.push(item)
            continue
          }
          const chargeId = info?.packChargeId || (packCharge[contentId] ? contentId : '')
          const charge = chargeId ? packCharge[chargeId] : null
          if (!charge || !charge.reward) continue
          const fen = Number(charge.rmb)
          const priceText = Number.isFinite(fen) && fen > 0
            ? `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`
            : ''
          list.push({
            id: contentId,
            name: info?.name || charge.tip || contentId,
            des: info?.tip || charge.tip || '',
            sort: 0,
            team: 'pack',
            limitText: getLimitText(charge.limitCondition || {}),
            consumeItems: [],
            priceText,
            rewardItems: resolveItemRules(normalizeItems(rawReward[charge.reward] || {})),
            consumeId: '',
            packImage
          })
        }
        return { key: subKey, label: display.name || subKey, module: 'pack', moduleLabel: '礼包', list }
      })
      .filter(sub => sub.list.length)
  }

  const buildShopSubs = () => {
    const displays = Object.values(maps.packDisplayRes || {}).flat()
      .filter(display => display && !display.hide && display.shopTypeId && [2, 5].includes(display.packType))
      .map(display => {
        const isAppearance = display.packType === 5 || APPEARANCE_SHOPS.has(display.shopTypeId)
        return {
          key: display.shopTypeId,
          label: display.name || shops[display.shopTypeId]?.name || display.shopTypeId,
          module: isAppearance ? 'appearance' : 'exchange',
          moduleLabel: isAppearance ? '外观' : '兑换',
          list: (shops[display.shopTypeId]?.shopList || []).flatMap(pool => [
            ...(pool.exchangeIds || []).map(id => makeItem(id)),
            ...(pool.skins || []).map(entry => makeItem(entry.exchangeId, { skin: skinPresentation(entry) }))
          ]).filter(Boolean)
        }
      })
      .filter(sub => sub.list.length)
    return [
      ...buildPackModuleSubs(),
      ...displays.filter(sub => sub.module === 'appearance'),
      ...displays.filter(sub => sub.module === 'exchange')
    ]
  }

  const buildDailySubs = () => {
    const activity = maps.activityListRes?.datas?.dailySupply
    const shopIds = new Set(getShopItems(shops.dailySupply))
    const trimTime = value => String(value || '').replace(/:\d{2}$/, '')
    const list = (activity?.para?.achives || [])
      .filter(entry => shopIds.has(entry.itemExchangeId))
      .map(entry => makeItem(entry.itemExchangeId, {
        displayName: entry.name || '',
        metaText: `开放 ${trimTime(entry.startTime)}-${trimTime(entry.endTime)}`
      })).filter(Boolean)
    return list.length ? [{ key: 'dailySupply', label: '每日补给', list }] : []
  }

  const buildGenericSubs = (categoryKey) => {
    const subs = {}
    // 秘境兑换（ex01/ex02）：子类用**秘境真实名称**（relicDungeonInfo.sp1/sp2 的 name），
    // 且未开放的秘境**不列出**（sp2 活动时间是 2900+ 占位值 → 未定档）。
    const relicInfo = maps.relicDungeonInfoRes?.datas || maps.relicDungeonInfoRes || {}
    const activityList = maps.activityListRes?.datas || maps.activityListRes || {}
    for (const exchange of Object.values(rawExchange)) {
      if (!isVisibleExchange(exchange, officialIndex) || getCategory(exchange).key !== categoryKey) continue
      const team = exchange.team || ''
      const dungeonId = EX_TO_DUNGEON[team]
      if (dungeonId && !isRelicDungeonOpen(dungeonId, activityList)) continue
      let subKey = exchange.category?.[1] || exchange.team || '无'
      if (/^[cC]\d+$/.test(subKey)) subKey = getMapName(subKey)
      if (!subs[subKey]) subs[subKey] = []
      const item = makeItem(exchange.id)
      if (item) subs[subKey].push(item)
    }
    return Object.entries(subs)
      .map(([key, list]) => ({
        key, label: resolveExchangeSubLabel(key, relicInfo),
        list: list.sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id))
      }))
      .sort((a, b) => getSubSortKey(a.key) - getSubSortKey(b.key) || a.key.localeCompare(b.key, 'zh-CN'))
  }

  const builders = {
    market: buildMarketSubs,
    seed: buildSeedSubs,
    tuzi: buildRabbitSubs,
    shop: buildShopSubs,
    pack: buildDailySubs
  }

  // 同 key 的分类会合并（本次新增多个 key='shop' 的条目），按 key 去重并合并 subs。
  // 🔴 有专用构建器的 key **只**用它，不能再叠 `buildGenericSubs`：
  //    否则 shiPin/jiaJu 这类由 shop.json 定义、同时又能被 getCategory 归到 shop 的商店
  //    会被「专用构建器 + 通用构建器」各产出一次 → 商品翻倍（2026-11-11 实测 12→24、25→50）。
  //    每个 key 只跑一次构建器；多个同 key 的 CATEGORY_ORDER 条目用 Set 去重。
  const merged = new Map()
  const builtKeys = new Set()
  for (const category of CATEGORY_ORDER) {
    if (builtKeys.has(category.key)) continue
    builtKeys.add(category.key)
    const subs = (builders[category.key] || (key => buildGenericSubs(key)))(category.key)
    if (!subs.length) continue
    if (!merged.has(category.key)) {
      merged.set(category.key, {
        key: category.key,
        label: category.label,
        summary: category.key === 'seed'
          ? '固定商品 4 项；随机商品分为两个候选池，每池 5 选 2，每次共随机出现 4 项。'
          : '',
        subs: []
      })
    }
    const bucket = merged.get(category.key)
    for (const sub of subs) {
      const existing = bucket.subs.find(s => s.key === sub.key)
      if (existing) existing.list.push(...sub.list)
      else bucket.subs.push(sub)
    }
  }
  return [...merged.values()]
}
