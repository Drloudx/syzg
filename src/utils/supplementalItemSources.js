import { isBlacklisted } from '../config/blacklist.js'
import { ENABLE_SP2_DUNGEON_CONTENT } from '../config/featureFlags.js'
import { buildOfficialExchangeIndex, getExchangeSourceMeta, isVisibleExchange } from './exchangeData.js'
import { getMapName } from './gameMappings.js'
import { parseRewardGroups, getObtainableRewardRules } from './acquisitionRules.js'

const formatLayerRanges = values => {
  const sorted = [...new Set(values)].sort((a, b) => a - b)
  const parts = []
  for (let i = 0; i < sorted.length; i++) {
    const first = sorted[i]
    while (sorted[i + 1] === sorted[i] + 1) i++
    parts.push(first === sorted[i] ? `${first}` : `${first}～${sorted[i]}`)
  }
  return parts.join('、')
}

const table = value => value?.datas || value || {}
/** 文案字段可能是字符串，也可能是 {text: '...'} / 多语言键值结构，统一取可读文本。 */
const text = value => {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (typeof value === 'object') return String(value.text ?? value.name ?? value.des ?? '')
  return ''
}
const internal = value => /测试|废稿|[（(]废弃[）)]|弃用|停用|暂不使用|未使用|备份|待修改|(?:^|[_\s])(?:test|demo|bak|beifen)(?:[_\s\d]|$)/i.test(String(value || ''))
const usable = (entry, id = '') => entry && entry.hide !== true && !internal(id) &&
  !internal([entry.name, entry.des, entry.desc, ...(entry.category || [])].join(' '))

export { internal as isInternalSource, usable as isUsableSourceEntry }

// 这里只反查实际物品身份，不展开装备随机池，也不计算另一套奖励概率。
export function getSourceRewardItemIds(reward, items) {
  if (!reward || internal([reward.tip, ...(reward.category || [])].join(' '))) return []
  return [...new Set(getObtainableRewardRules(parseRewardGroups(reward, { items }))
    .map(rule => rule.typeId).filter(id => items[id]))]
}

export function buildSupplementalItemSources(maps) {
  const items = table(maps.itemJson)
  const rewards = table(maps.rewardJson)
  const sources = {}
  const seen = new Map()
  const rewardIds = new Map()
  /** 装备判据：`category` 含 `4`（与 `isEquipTierHidden` 同一口径，不看品质）。 */
  const isEquipment = item => (item?.category || item?.categories || []).map(String).includes('4')
  const addReward = (rewardId, source) => {
    if (!rewardIds.has(rewardId)) rewardIds.set(rewardId, getSourceRewardItemIds(rewards[rewardId], items))
    for (const itemId of rewardIds.get(rewardId)) {
      if (!usable(items[itemId], itemId) || isBlacklisted(items[itemId])) continue
      // `equipmentOnly` 的来源只写给装备（如关卡首通：对材料是噪音，对装备是核心信息）
      if (source.equipmentOnly && !isEquipment(items[itemId])) continue
      const { equipmentOnly, ...clean } = source
      const key = JSON.stringify(clean)
      if (!seen.has(itemId)) seen.set(itemId, new Set())
      if (seen.get(itemId).has(key)) continue
      seen.get(itemId).add(key)
      ;(sources[itemId] ||= []).push(clean)
    }
  }

  const eventLocations = new Map()
  for (const [mapId, groups] of Object.entries(maps.randomEventAreaJson?.data || {})) {
    for (const group of groups) for (const event of group.events || []) {
      if (Number(event.chance ?? 1) <= 0) continue
      if (!eventLocations.has(event.typeId)) eventLocations.set(event.typeId, new Set())
      eventLocations.get(event.typeId).add(getMapName(mapId))
    }
  }
  for (const [id, event] of Object.entries(table(maps.randomEventInfoJson))) {
    if (!usable(event, id) || !eventLocations.has(id)) continue
    addReward(event.reward, { type: 'event', id, name: event.name, des: `随机事件奖励 · ${[...eventLocations.get(id)].join('、')}` })
  }
  for (const [id, explore] of Object.entries(table(maps.exploreAreaJson))) {
    if (!usable(explore, id) || !explore.name || !/^explore\d+_/.test(id)) continue
    const mapName = getMapName(`c${/^explore(\d+)_/.exec(id)[1]}`)
    addReward(explore.reward, { type: 'explore', id, name: explore.name, des: `探索奖励 · ${mapName}` })
  }

  const research = table(maps.campResearchJson)
  const addCollectRewards = (conf, source) => {
    addReward(conf.reward, source)
    const researchId = conf.research?.id
    const study = research[researchId]
    if (!usable(study, researchId)) return
    for (const upgrade of conf.research?.levelReward || []) {
      if (!(study.level || []).some(level => level.level === upgrade.level)) continue
      // 同一种物品的基础来源已足够；只有研究额外产出的物品才添加条件来源。
      const baseIds = new Set(getSourceRewardItemIds(rewards[conf.reward], items))
      const extraReward = rewards[upgrade.reward]
      const extraIds = getSourceRewardItemIds(extraReward, items).filter(id => !baseIds.has(id))
      if (!extraIds.length) continue
      const conditional = { ...source, research: researchId, researchLevel: upgrade.level,
        des: `${source.des} · 需${study.name} ${upgrade.level}级` }
      for (const itemId of extraIds) {
        if (usable(items[itemId], itemId) && !isBlacklisted(items[itemId]) &&
          !(sources[itemId] || []).some(existing => JSON.stringify(existing) === JSON.stringify(conditional))) {
          (sources[itemId] ||= []).push(conditional)
        }
      }
    }
  }

  const collectTypes = table(maps.roomCollectTypeJson)
  const collects = table(maps.roomCollectJson)
  const monsters = table(maps.monJson)
  for (const entry of maps.fileMonJson?.monFile || []) {
    const id = entry.monTypeId
    const monster = monsters[id]
    if (!usable(entry, id) || !usable(monster, id)) continue
    addReward(entry.reward, { type: 'monster', id, name: entry.name || monster.name || monster.monDes,
      des: '怪物图鉴战利品' })
  }
  // fileGather 是游戏正式采集图鉴入口，gatherTypeId 指向 roomCollect 而非直接指向类型。
  for (const entry of maps.fileGatherJson?.gatherFile || []) {
    const id = entry.gatherTypeId
    const collect = collects[id]
    const conf = collectTypes[collect?.collectTypeId]
    if (!usable(entry, id) || !usable(conf, collect?.collectTypeId)) continue
    addCollectRewards(conf, { type: 'collect', id, name: conf.name,
      des: `采集 · ${(entry.place || []).join('、') || '野外'}` })
  }

  // 正式地图房间的额外采集点（不遍历孤立/测试房间）。
  const rooms = table(maps.roomJson)
  const areas = table(maps.areaJson)
  for (const [id, room] of Object.entries(table(maps.levelRoomJson))) {
    const area = areas[room.areaId]
    if (!/^c\d+_area/.test(room.areaId || '') || !usable(room, id) || !usable(area, room.areaId)) continue
    const physicalRoom = rooms[room.roomTypeId]
    const collectIds = new Set((physicalRoom?.battleData?.spObj || []).map(obj => obj.caijiTypeId).filter(Boolean))
    for (const collectId of collectIds) {
      const conf = collectTypes[collects[collectId]?.collectTypeId]
      if (!usable(conf, collectId) || !(Number(conf.collectType) >= 1 && Number(conf.collectType) <= 3)) continue
      addCollectRewards(conf, { type: 'collect', id: `${id}:${collectId}`, name: conf.name,
        des: `采集 · ${[...new Set([getMapName(room.areaId.split('_')[0]), area.name, room.name].filter(Boolean))].join(' · ')}` })
    }
  }

  const plants = maps.plantJson?.plant || {}
  for (const [seedId, pool] of Object.entries(maps.plantJson?.seed || {})) {
    const seed = items[seedId]
    if (!usable(seed, seedId)) continue
    for (const candidate of pool) {
      const plant = plants[candidate.type]
      if (Number(candidate.chance ?? 1) <= 0 || !usable(plant, candidate.type)) continue
      addCollectRewards(plant, { type: 'plant', id: candidate.type, seedId, name: plant.name,
        des: `营地种植 · ${seed.name}` })
    }
  }

  for (const [building, conf] of Object.entries(table(maps.homeLevelJson))) {
    if (!usable(conf, building)) continue
    for (const [levelKey, level] of Object.entries(conf.level || {})) {
      const fromLevel = Number(levelKey)
      // 升级消费/奖励属于升级前档位；末档没有下一等级，不能作为可领取升级奖励。
      if (!conf.level[fromLevel + 1]) continue
      addReward(level.reward, { type: 'camp', id: `${building}:${fromLevel}`, building,
        level: fromLevel, targetLevel: fromLevel + 1, name: conf.name,
        des: `${fromLevel} → ${fromLevel + 1} 级升级奖励` })
    }
  }

  // 章节表的 hide 是解锁前地图显示状态，不代表测试/废弃关卡。
  const battles = table(maps.battleJson)

  /*
   * 只认**地图上真实挂载**的关卡。
   *
   * `levelStage` 表里存着所有关卡（含官方已从地图上撤下的），但玩家只能打到
   * 地图节点上的关卡。1.7.15 把 c0_2「追索（原0-2）」、c0_5「回忆」从 c0_map
   * 撤掉后，它们就成了不可达关卡——再把它们的 reward 当「关卡掉落」写进物品来源，
   * 等于告诉用户一个点不开的出处（跳转会落空）。
   * 判据用 area.map.levelStage 的挂载关系，与 `chapters.json` 实际渲染的关卡一致。
   */
  const mountedStageIds = new Set()
  for (const area of Object.values(table(maps.areaJson))) {
    if (!area || !area.map) continue
    for (const node of (area.map.levelStage || [])) mountedStageIds.add(node.typeId)
  }
  const stageOnMap = stage => mountedStageIds.size === 0 || mountedStageIds.has(stage.typeId)

  for (const stage of Object.values(table(maps.levelStageJson))) {
    if (!stage.name || internal(stage.name) || !/^c\d+_/.test(stage.typeId || '')) continue
    if (!stageOnMap(stage)) continue
    /*
     * 关卡掉落的归并口径：**同一关卡三个难度合成一条**，名字只写 `x-x 关卡名`。
     *
     * 🔴 不带难度、不带房间：三难度的 `battle1/2/3` 是同一关卡的简单/普通/困难，
     * 逐个列出会让一件常见素材堆出十几条几乎相同的来源（副本掉落就是这么膨胀的）。
     * `id` 用 `stageId`（如 `c0_2`），跳转时按关卡定位，与 `/chapters?stage=` 契约一致。
     *
     * 取「首次出现的那场战斗」的 reward 作代表：三难度的普通掉落表是同一套配置，
     * `addReward` 内部按 rewardId 缓存物品集合、并按 source 去重，不会重复堆叠。
     *
     * ⚠️ `firstReward`（首通）**只对装备保留**：它对材料意义不大（首通是一次性、
     * 且「氪金」这类通用货币会在每个关卡各列一条，实测 152 条），
     * 但装备的"首次通关送什么"是图鉴的核心信息（如新手引导的「角布林的矛」）。
     */
    const firstUsable = [1, 2, 3]
      .map(difficulty => ({ difficulty, id: stage[`battle${difficulty}`] }))
      .find(({ id }) => usable(battles[id], id))
    if (firstUsable) {
      const battle = battles[firstUsable.id]
      const stageName = `${stage.shortName} ${stage.name}`
      addReward(battle.reward, {
        type: 'stage',
        id: stage.typeId,
        name: stageName,
        des: '关卡掉落'
      })
      addReward(battle.firstReward, {
        type: 'stage',
        id: stage.typeId,
        name: stageName,
        des: '关卡首通奖励',
        equipmentOnly: true
      })
    }
  }
  for (const field of ['initBattleId', 'initBattleId2']) {
    const id = maps.playerInitJson?.[field]
    const battle = battles[id]
    if (!usable(battle, id)) continue
    addReward(battle.reward, { type: 'guide', id, name: battle.name, des: '新手引导战斗奖励' })
    addReward(battle.firstReward, { type: 'guide', id, name: battle.name, des: '新手引导首次通关奖励' })
  }

  // 活动入口本身是来源证据；不从 reward 表名称猜测活动，也不扫描展示/预览奖励。
  for (const [id, activity] of Object.entries(table(maps.activityListJson))) {
    if (!usable(activity, id) || activity.condition === 'false') continue
    if (activity.startTime && activity.startTime === activity.endTime) continue
    const kind = activity.activityType
    if (!['7dayCheck', '3dayCheck', 'activityCheckIn', 'battleRewardList', 'gachaHero'].includes(kind)) continue
    const isSignIn = ['7dayCheck', '3dayCheck', 'activityCheckIn'].includes(kind)
    for (const [index, entry] of (activity.para?.achives || []).entries()) {
      const des = isSignIn ? `第 ${index + 1} 天签到奖励`
        : kind === 'gachaHero' ? `累计招募 ${entry.num} 次奖励` : `${entry.text1 || '通关挑战'}奖励`
      addReward(entry.reward, { type: isSignIn ? 'signIn' : 'activity', id: `${id}:${index + 1}`, name: activity.name, des })
    }
  }
  for (const [id, entry] of Object.entries(maps.activityDailyJson?.activityReward || {})) {
    addReward(entry.reward, { type: 'activity', id: `daily:rank:${id}`, name: '每日活跃', des: `活跃度达到 ${entry.activityRank}` })
  }

  /*
   * 通行证（荒野通行手册）奖励。
   *
   * `activityList.battlePass` 只有 `activityType/name/startTime/endTime`，**没有 para 奖励列表**；
   * 实际奖励分散在 reward 表里 category = ['活动','通行证','免费'|'付费'] 的条目
   * （freeRewards001~019 / payRewards001~030 共 38 条）。
   *
   * 早期通行证未开放（商业化未上线），这些来源被整体跳过；现在已开放，
   * 按活动本身的 `startTime/endTime` 判断是否生效（当前 2025-12-01 ~ 2027-12-12）。
   */
  const battlePass = table(maps.activityListJson).battlePass
  const passActive = battlePass && battlePass.condition !== 'false' &&
    battlePass.startTime && battlePass.startTime !== battlePass.endTime
  if (passActive) {
    for (const [rid, reward] of Object.entries(rewards)) {
      const cats = Array.isArray(reward?.category) ? reward.category : []
      if (!cats.includes('通行证')) continue
      /*
       * 只认「免费档 / 付费档」——`68battlePassPreview` / `30battlePassUpPreview`
       * 的 category 只有 ['活动','通行证']，是**奖励预览**（展示用），
       * 不是真实获取途径。本文件的既定原则：不扫描展示/预览奖励。
       */
      const hasTier = cats.includes('免费') || cats.includes('付费')
      if (!hasTier) continue
      const tier = cats.includes('付费') ? '付费' : '免费'
      addReward(rid, {
        type: 'activity',
        id: `battlePass:${rid}`,
        name: battlePass.name || '通行证',
        des: `通行证奖励 · ${tier}档`
      })
    }
  }
  for (const [id, entry] of Object.entries(maps.activityDailyJson?.tasks || {})) {
    addReward(entry.reward, { type: 'activity', id: `daily:task:${id}`, name: '每日活跃', des: entry.taskDesc })
  }

  /*
   * 商城售卖（`itemExchange` 表里 `category` 含「商城」的条目）。
   *
   * 必须与游戏内正式商城上架配置对齐：
   *   1) `team === 'pack'`（特殊补给 / 家具礼包 / 饰品礼包）必须位于 `packDisplay` 未隐藏栏位的
   *      `content` 中且 `packInfo.hide !== true`（如已从 `packDisplay` 移除的 `pack_jiaju02` 不收录）；
   *   2) 其余商城兑换按 `buildOfficialExchangeIndex` + `isVisibleExchange` 校验真实上架入口。
   */
  const exchangeMap = maps.itemExchangeJson?.itemExchange || {}
  const packCharge = maps.packChargeJson?.datas || maps.packChargeJson || {}
  const packInfo = maps.packInfoJson?.datas || maps.packInfoJson || {}
  const hasPackDisplay = Boolean(maps.packDisplayJson)
  const visiblePackIds = new Set(
    Object.values(maps.packDisplayJson || {}).flat()
      .filter(display => display && !display.hide && Array.isArray(display.content))
      .flatMap(display => display.content)
  )
  const hasShopIndex = Boolean(maps.shopJson || maps.packDisplayJson)
  const officialShopIndex = hasShopIndex
    ? buildOfficialExchangeIndex({
      shopRes: maps.shopJson,
      generalRes: maps.generalJson,
      packDisplayRes: maps.packDisplayJson,
      activityListRes: maps.activityListJson,
      relicDungeonInfoRes: maps.relicDungeonInfoJson
    })
    : {}
  for (const entry of Object.values(exchangeMap)) {
    const cats = Array.isArray(entry?.category) ? entry.category : []
    if (!cats.includes('商城')) continue
    if (!entry?.reward || isBlacklisted(entry)) continue
    const isPack = entry.team === 'pack'
    if (isPack) {
      if (packInfo[entry.id]?.hide === true) continue
      if (hasPackDisplay && !visiblePackIds.has(entry.id)) continue
    } else if (hasShopIndex && !isVisibleExchange(entry, officialShopIndex)) {
      continue
    }
    const meta = hasShopIndex ? getExchangeSourceMeta(entry, officialShopIndex) : null
    const catLabel = cats.filter(c => c !== '商城').join(' · ')
    const packName = isPack ? (text(packInfo[entry.id]?.name) || text(entry.name)) : ''
    const detail = [catLabel, packName && packName !== catLabel ? packName : ''].filter(Boolean).join(' · ')
    const sourceEntry = {
      type: 'shop',
      id: entry.id,
      name: meta?.subLabel ? `${meta.categoryLabel} · ${meta.subLabel}` : (catLabel || '商城'),
      des: `商城购买${detail ? ` · ${detail}` : ''}`
    }
    if (meta?.category) sourceEntry.category = meta.category
    if (meta?.sub) sourceEntry.sub = meta.sub
    addReward(entry.reward, sourceEntry)
  }

  /*
   * 商城付费礼包 / 月卡（`packCharge.json`）。
   *
   * 2026-11-11 补：此前**没有任何代码读 packCharge**，导致只在礼包里出售的物品
   * （如 skin002a「一曰侍者」）「获取途径」为空。
   * 链路：packCharge.<id> → reward.<id> → items；packInfo 提供展示名。
   */
  for (const [id, charge] of Object.entries(packCharge)) {
    if (!charge || typeof charge !== 'object' || !charge.reward) continue
    const info = packInfo[id] || {}
    if (info.hide === true) continue
    const name = text(info.name) || text(charge.tip) || id
    // `rmb` 单位是**分**：600 = ¥6、3000 = ¥30。不能直接拼 ¥600。
    const fen = Number(charge.rmb)
    const price = Number.isFinite(fen) && fen > 0
      ? `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`
      : ''
    addReward(charge.reward, {
      type: 'pack',
      id,
      name,
      des: `商城礼包 · ${name}${price ? ` · ${price}` : ''}`
    })
  }

  /*
   * 秘境探索层奖励（`relicDungeonInfo.<id>.layers[].exploreReward`）。
   *
   * 2026-11-11 补：这是「亚空回廊 / 瓦希什塔」每层走完给的探索奖励池，此前
   * 从未被解析，导致池里的先机宝箱（item_20029/20030/20031）及其开出的装备
   * 全部无来源。链路：relicDungeonInfo → exploreReward → reward.items → 物品。
   * 未开放秘境用 activityList 判（与 relics.mjs 的 isDungeonOpen 同口径）。
   */
  const relicInfo = maps.relicDungeonInfoJson?.datas || maps.relicDungeonInfoJson || {}
  const activityList = maps.activityListJson?.datas || maps.activityListJson || {}
  const isRelicOpen = (dungeonId) => {
    const activity = activityList[dungeonId]
    if (!activity) return true
    if (activity.condition === 'false') return false
    if (activity.startTime && activity.startTime === activity.endTime) return false
    const year = Number(String(activity.startTime || '').slice(0, 4))
    return !(Number.isFinite(year) && year >= 2900)
  }
  for (const [dungeonId, dungeon] of Object.entries(relicInfo)) {
    if (!dungeon || typeof dungeon !== 'object') continue
    if (!isRelicOpen(dungeonId)) continue
    const dungeonName = text(dungeon.name) || dungeonId
    const layers = Array.isArray(dungeon.layers) ? dungeon.layers : []
    /*
     * 每层三个奖励字段（都在 `layers[]` 内，不在顶层）：
     *   · firstReward  —— 该层首次通关（固定）；4 阶起始神器就在第 1 层这里
     *   · reward       —— 该层通关结算
     *   · exploreReward —— 该层探索奖励（先机宝箱等）
     * 2026-11-11 补：此前只解析了 exploreReward，漏掉 firstReward/reward，
     * 导致 4 阶起始神器（item_444001/444005）无来源。
     */
    const byField = { firstReward: new Map(), reward: new Map(), exploreReward: new Map() }
    for (const layer of layers) {
      if (!(Number(layer?.layer) > 0)) continue
      for (const field of Object.keys(byField)) {
        const rid = layer?.[field]
        if (!rid) continue
        if (!byField[field].has(rid)) byField[field].set(rid, new Set())
        byField[field].get(rid).add(Number(layer.layer))
      }
    }
    const FIELD_META = {
      firstReward: { type: 'relicFirst', label: '首次通关奖励' },
      reward: { type: 'relicClear', label: '通关结算奖励' },
      exploreReward: { type: 'relicExplore', label: '探索奖励' }
    }
    for (const [field, map] of Object.entries(byField)) {
      const meta = FIELD_META[field]
      for (const [rid, layerSet] of map) {
        const layerNums = [...layerSet].sort((a, b) => a - b)
        addReward(rid, {
          type: meta.type,
          id: `${dungeonId}:${field}:${rid}`,
          name: dungeonName,
          des: `${dungeonName} · 第 ${formatLayerRanges(layerNums)} 层 · ${meta.label}`
        })
      }
    }
  }

  /*
   * 秘境事件奖励（`relicDungeonEvents.<id>.eventRewards`）。
   *
   * 2026-11-11 补：秘境内随机事件（如「模糊神像」「诡异祭坛」）的选择分支会给
   * node 级 reward（如 sp1_strange_altar_node_6 → 含 sp1_yiwu_core 核心遗器）。
   * 此前从未被解析，导致这些遗器「获取途径」为空。
   * 链路：relicDungeonEvents.<event>.eventRewards{<nodeId>: 权重} → reward.<nodeId>。
   * 未开放秘境事件随 isRelicOpen / ENABLE_SP2_DUNGEON_CONTENT 一并过滤，避免指向空态。
   */
  const relicEvents = maps.relicDungeonEventsJson?.datas || maps.relicDungeonEventsJson || {}
  for (const [eventId, event] of Object.entries(relicEvents)) {
    if (!event || typeof event !== 'object') continue
    const prefixMatch = /^([a-z]+\d+)_/i.exec(eventId)
    const dungeonPrefix = prefixMatch ? prefixMatch[1].toLowerCase() : ''
    if (!ENABLE_SP2_DUNGEON_CONTENT && dungeonPrefix === 'sp2') continue
    if (dungeonPrefix && !isRelicOpen(dungeonPrefix)) continue
    const eventTitle = text(event.title) || eventId
    const nodeIds = Object.keys(event.eventRewards || {})
    for (const nodeId of nodeIds) {
      addReward(nodeId, {
        type: 'relicEvent',
        id: `${eventId}:${nodeId}`,
        name: eventTitle,
        des: `秘境事件 · ${eventTitle}`
      })
    }
  }

  return sources
}
