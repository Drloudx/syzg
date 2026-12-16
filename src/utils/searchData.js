/**
 * 搜索索引 + 物品来源 构建期纯函数：由全部原始表生成
 *   { searchIndex: search-index.json 内容, itemSources: item-sources.json 内容 }
 * 对应原 scripts/clean-data.js（等价迁移；不再生成无引用的 roles.json / equips.json）。
 * 不依赖网络与浏览器，Node 构建脚本（scripts/parse/*.mjs）共用。
 */
import { isBlacklisted, isHiddenHero, belongsToHiddenHero, isHiddenPet } from '../config/blacklist.js'
import {
  JOB_NAMES,
  ELEMENT_NAMES,
  TASK_TYPE_LABELS,
  getMapName,
  ITEM_CATEGORY_NAMES,
  resolveItemCategoryTags
} from './gameMappings.js'
import {
  buildExchangeData,
  buildOfficialExchangeIndex,
  getExchangeSourceMeta,
  isVisibleExchange,
  resolveExchangeDisplayName
} from './exchangeData.js'
import { isFurnitureCatalogEntry } from './furnitureData.js'
import { buildSupplementalItemSources } from './supplementalItemSources.js'
import { buildRemainingItemSources } from './remainingItemSources.js'

// 成就名防剧透屏蔽（与 clean-data 一致）
const BLACKLIST_ACHIEVEMENT_NAMES = ['章节宝箱', '通关']

// ---------- 任务搜索条目（与任务页同过滤：跳过 demo 与伙伴档案） ----------
function buildTaskSearchList(maps) {
  const taskJson = maps.taskJson || {}
  const list = []
  for (const t of Object.values(taskJson.datas || {})) {
    const cat = t.category || []
    const isDemo = cat.includes('demo') || cat.includes('demo支线') || String(t.typeId || '').startsWith('demo_')
    const isPartnerArchive = cat.length === 1 && cat[0] === '伙伴档案'
    if (isDemo || isPartnerArchive) continue
    /*
     * 已下架任务不进搜索 —— 与任务页 `HIDE_CLOSED_TASKS` 同口径。
     * 旧代码只用 `t.close` 给 quality 降档（第 43 行），没有跳过，
     * 导致 79 个下架任务里 76 个仍能被全局搜到。
     */
    if (t.close === true) continue
    // 隐藏角色的好感度事件不进搜索，与任务页同一判据（blacklist.js HIDDEN_HERO_IDS）
    if (belongsToHiddenHero({ id: t.typeId, heroTypeId: t.heroTypeId })) continue
    // 特殊章节（SP1 幽夜古堡 / SP2 黏滑溪谷）整章不进搜索，与任务页同口径
    if (['SP1', 'SP2'].includes(cat[1])) continue
    const typeLabel = TASK_TYPE_LABELS[t.taskType] || '任务'
    const subLabel = cat[1] || ''
    list.push({
      id: t.typeId,
      type: 'task',
      name: t.name || t.typeId,
      quality: 3,
      category: '任务',
      subTag: typeLabel,
      categoryTags: ['任务', typeLabel],
      keywords: `${t.name || ''} 任务 ${typeLabel} ${subLabel} ${t.des || ''} ${t.des2 || ''}`.toLowerCase()
    })
  }
  return list
}

// ---------- 事件/探索搜索条目 ----------
function buildEventSearchList(maps) {
  const eventMap = (maps.randomEventInfoJson && maps.randomEventInfoJson.datas) || maps.randomEventInfoJson || {}
  const areaData = (maps.randomEventAreaJson && maps.randomEventAreaJson.data) || {}
  const exploreData = (maps.exploreAreaJson && maps.exploreAreaJson.datas) || maps.exploreAreaJson || {}

  const evGroups = {}
  for (const groups of Object.values(areaData)) {
    for (const g of groups) {
      for (const ev of g.events || []) {
        if (!evGroups[ev.typeId]) evGroups[ev.typeId] = []
        if (!evGroups[ev.typeId].includes(g.group)) evGroups[ev.typeId].push(g.group)
      }
    }
  }
  const eventList = []
  for (const ev of Object.values(eventMap)) {
    if (!ev || !ev.typeId) continue
    const groups = evGroups[ev.typeId] || []
    const isRare = groups.includes('rare2')
    const label = isRare ? '稀有' : ((groups.includes('rare1') || groups.length) ? '普通' : '')
    eventList.push({
      id: ev.typeId,
      type: 'event',
      name: ev.name || ev.typeId,
      quality: isRare ? 3 : 1,
      category: '事件',
      subTag: label || '随机事件',
      categoryTags: ['事件', '随机事件', label],
      keywords: `${ev.name || ''} 事件 随机事件 ${label} ${ev.des || ''}`.toLowerCase()
    })
  }

  for (const [id, conf] of Object.entries(exploreData)) {
    if (!conf || !conf.name) continue
    const m = /^explore(\d+)_/.exec(id)
    const mapKey = m ? `c${m[1]}_map` : ''
    const mapName = getMapName(mapKey)
    eventList.push({
      id,
      type: 'explore',
      name: conf.name,
      quality: conf.quality || 1,
      category: '探索',
      subTag: mapName || '探索区域',
      categoryTags: ['事件', '探索区域', mapName],
      keywords: `${conf.name} 探索 事件 ${mapName} ${conf.eventDes || ''}`.toLowerCase()
    })
  }
  return eventList
}

// ---------- 兑换搜索条目 ----------
function buildExchangeSearchList(maps) {
  const categories = Array.isArray(maps.parsedExchangeJson)
    ? maps.parsedExchangeJson
    : buildExchangeData({
        exchangeRes: maps.itemExchangeJson,
        rewardRes: maps.rewardJson,
        consumeRes: maps.consumeJson,
        itemRes: maps.itemJson,
        equipGroupRes: maps.equipGroupJson,
        shopRes: maps.shopJson,
        generalRes: maps.generalJson,
        packDisplayRes: maps.packDisplayJson,
        packInfoRes: maps.packInfoJson,
        packChargeRes: maps.packChargeJson,
        activityListRes: maps.activityListJson,
        relicDungeonInfoRes: maps.relicDungeonInfoJson,
        conditionRes: maps.conditionJson,
        taskRes: maps.taskJson,
        skinRes: maps.skinJson,
        heroRes: maps.heroJson
      })

  const list = []
  for (const cat of categories || []) {
    // 符石合成已迁移至符石图鉴，兑换页已过滤 gem 分类，全局搜索同步跳过以免出现死链与原始 ID
    if (!cat || cat.key === 'gem') continue
    const visibleSubs = (cat.subs || []).filter(sub =>
      sub
      && !(cat.key === 'seed' && sub.key === 'all')
      && !isBlacklisted(sub.label)
      && !isBlacklisted(sub.key)
    )

    for (const sub of visibleSubs) {
      const seenSignatures = new Set()
      const candidates = []

      for (const ex of sub.list || []) {
        if (!ex || !ex.id) continue
        if (isBlacklisted({ id: ex.id, name: ex.name, desc: ex.des })) continue
        const hitReward = (ex.rewardItems || []).some(it => isBlacklisted({ id: it.typeId, name: it.name }))
        const hitConsume = (ex.consumeItems || []).some(it => isBlacklisted({ id: it.typeId, name: it.name }))
        if (hitReward || hitConsume) continue

        const name = resolveExchangeDisplayName(cat.key, ex)
        const rewardSig = (ex.rewardItems || []).map(it => `${it.typeId}:${it.num}`).join(',')
        const costSig = (ex.consumeItems || []).map(it => `${it.typeId}:${it.num}`).join(',')
        const sig = `${name}|${ex.limitText || ''}|${ex.priceText || ''}|${rewardSig}|${costSig}`
        if (seenSignatures.has(sig)) continue
        seenSignatures.add(sig)
        candidates.push({ ex, name })
      }

      const nameCount = new Map()
      for (const entry of candidates) {
        nameCount.set(entry.name, (nameCount.get(entry.name) || 0) + 1)
      }

      const hideSubTag = visibleSubs.length === 1 && (
        ['tower', 'pvp', 'huoyue', 'tuzi', 'pack'].includes(cat.key)
        || sub.label === cat.label
        || /^(?:s\d+|塔\d+|all)$/i.test(String(sub.label || ''))
      )

      for (const { ex, name } of candidates) {
        const hasDupName = (nameCount.get(name) || 0) > 1
        const tags = ['兑换']
        if (ex.skin?.heroName) {
          tags.push(sub.label || cat.label, ex.skin.heroName)
        } else {
          tags.push(cat.label)
          if (!hideSubTag && sub.label && sub.label !== cat.label) {
            tags.push(sub.label)
          }
        }
        if (hasDupName) {
          tags.push(ex.limitText || '不限购')
        }

        const rewardNames = (ex.rewardItems || []).map(it => it.name).filter(Boolean)
        const consumeNames = (ex.consumeItems || []).map(it => it.name).filter(Boolean)
        const quality = Number(ex.skin?.quality || ex.rewardItems?.[0]?.quality) || 3
        const keywordParts = [
          name,
          '兑换',
          cat.label,
          hideSubTag ? '' : sub.label,
          sub.moduleLabel || '',
          ex.skin?.heroName || '',
          ex.des || '',
          ex.limitText || '',
          ...rewardNames,
          ...consumeNames
        ].filter(Boolean)

        list.push({
          id: ex.id,
          type: 'exchange',
          name,
          quality,
          category: '兑换',
          subTag: hideSubTag ? cat.label : (sub.label || cat.label),
          categoryTags: [...new Set(tags.filter(Boolean))],
          exchangeCat: cat.key,
          exchangeSub: sub.key,
          ...(sub.module ? { exchangeMod: sub.module } : {}),
          keywords: [...new Set(keywordParts)].join(' ').toLowerCase()
        })
      }
    }
  }
  return list
}

// ---------- 场景宝箱（隐藏）搜索条目 ----------
function buildHiddenSearchList(hiddenList = []) {
  return hiddenList.map(h => {
    const label = h.sourceLabel || '场景宝箱'
    const extraKeywords = label === '魔物蛋' ? '魔物蛋巢 魔物蛋' : label
    return {
      id: `${h.roomId || ''}:${h.collectName || ''}`,
      hiddenId: h.id || h.roomId || '',
      bigMapName: h.bigMapName || '',
      type: 'hidden',
      name: h.collectName || h.roomName || '',
      quality: 3,
      category: '隐藏',
      subTag: h.areaName || h.bigMapName || '',
      categoryTags: ['隐藏', label, h.areaName, h.bigMapName],
      keywords: `${h.collectName || ''} ${h.roomName || ''} ${h.areaName || ''} ${h.bigMapName || ''} ${extraKeywords} 隐藏`.toLowerCase()
    }
  })
}

// ---------- 家具搜索条目 ----------
function buildFurnitureSearchList(maps) {
  const furnitureMap = maps.homeItemJson?.furniture || maps.homeItemJson?.datas || maps.homeItemJson || {}
  const categoryNames = new Map()
  for (const main of maps.gameSettingJson?.data?.typeSetting?.homeItem_type || []) {
    categoryNames.set(String(main.type), main.name)
    for (const sub of main.info || []) categoryNames.set(String(sub.type), sub.name)
  }

  return Object.values(furnitureMap)
    .filter(isFurnitureCatalogEntry)
    .filter(furniture => !isBlacklisted({ id: furniture.typeId, name: furniture.name, desc: furniture.desc }))
    .filter(furniture => !(Array.isArray(furniture.category) && furniture.category.some(tag => /^sp2$/i.test(String(tag).trim()))))
    .map(furniture => {
      const categoryIds = (furniture.objType || []).map(String)
      const mainName = categoryNames.get(categoryIds[0]) || categoryIds[0] || '家具'
      const subName = categoryNames.get(categoryIds[1]) || categoryIds[1] || ''
      const skinText = (furniture.skin || [])
        .flatMap(skin => [skin.name, skin.desc])
        .filter(Boolean)
        .join(' ')
      const sourceText = (furniture.category || []).join(' ')
      return {
        id: furniture.typeId,
        type: 'furniture',
        name: furniture.name || furniture.typeId,
        quality: Number(furniture.quality) || 1,
        category: mainName,
        subTag: subName,
        categoryTags: ['家具', mainName, subName].filter(Boolean),
        keywords: `${furniture.name || ''} 家具 家具图鉴 ${mainName} ${subName} ${sourceText} ${furniture.desc || ''} ${skinText}`.toLowerCase()
      }
    })
}

function buildCampResearchSearchList(maps) {
  const researchTeams = { collect: '采集研究', make: '生产研究', adv: '冒险研究' }
  const rawResearch = maps.campResearchJson?.datas || maps.campResearchJson || {}
  const rawItems = maps.itemJson?.datas || maps.itemJson || {}
  const consumes = maps.consumeJson || {}
  const list = []

  for (const [id, entry] of Object.entries(rawResearch)) {
    if (!entry || !entry.name) continue
    const teamName = researchTeams[entry.team] || '属性研究'
    const levelEffects = (entry.level || []).map(l => l.addDes || '').filter(Boolean).join(' ')
    const materialNames = (entry.level || []).flatMap(l => {
      const c = consumes[l.consume]
      return (c?.items || []).map(it => rawItems[it.typeId]?.name || '')
    }).filter(Boolean)
    const uniqueMaterials = [...new Set(materialNames)].join(' ')

    list.push({
      id,
      type: 'research',
      name: entry.name,
      quality: 4,
      category: '属性研究',
      categoryTags: ['设施功能', '属性研究', teamName],
      subTag: teamName,
      keywords: `${entry.name} ${entry.des || ''} ${teamName} 设施 营地 属性研究 ${levelEffects} ${uniqueMaterials}`.toLowerCase()
    })
  }

  return list
}

function buildCampBuildingSearchList(maps) {
  const homes = maps.homeLevelJson?.home || maps.homeLevelJson?.datas || {}
  const list = []
  for (const [id, entry] of Object.entries(homes)) {
    if (!entry || !entry.name) continue
    list.push({
      id,
      type: 'camp_building',
      name: entry.name,
      quality: 4,
      category: '营地升级',
      categoryTags: ['设施功能', '营地升级'],
      subTag: '建筑升级',
      keywords: `${entry.name} 建筑 营地升级 设施 功能 ${entry.des || ''}`.toLowerCase()
    })
  }
  return list
}

function buildPartnerMailSearchList(maps) {
  const heroMails = maps.heroMailJson?.datas || maps.heroMailJson || {}
  const heroes = maps.heroJson?.datas || maps.heroJson || {}
  const rawItems = maps.itemJson?.datas || maps.itemJson || {}
  const rawRewards = maps.rewardJson?.datas || maps.rewardJson || {}
  const list = []

  for (const [id, m] of Object.entries(heroMails)) {
    if (!m || !m.title) continue
    // 隐藏角色的邮件不进全局搜索，见 blacklist.js HIDDEN_HERO_IDS
    if (isHiddenHero(m.heroTypeId)) continue
    const hero = heroes[m.heroTypeId] || {}
    const heroName = hero.name || ''
    if (!heroName) continue

    let rewardItemNames = []
    if (m.reward && rawRewards[m.reward]) {
      const rew = rawRewards[m.reward]
      for (const group of rew.items || []) {
        for (const rule of group.rules || []) {
          const it = rawItems[rule.typeId]
          if (it?.name) rewardItemNames.push(it.name)
        }
      }
    }
    const rewardKeywords = [...new Set(rewardItemNames)].join(' ')

    list.push({
      id: m.typeId || id,
      type: 'partner_mail',
      name: m.title,
      quality: Number(hero.rare) || 4,
      category: '伙伴邮件',
      categoryTags: ['伙伴邮件', heroName],
      subTag: `${heroName}的来信`,
      heroId: m.heroTypeId,
      keywords: `${m.title} ${heroName} ${hero.name2 || ''} 伙伴邮件 来信 信件 邮件 ${rewardKeywords}`.toLowerCase()
    })
  }

  return list
}

// ---------- 副本图鉴搜索条目 ----------
function buildDungeonSearchList(dungeonsJson) {
  const dungeons = dungeonsJson?.dungeons || []
  const list = []
  for (const d of dungeons) {
    if (!d || !d.name) continue
    if (isBlacklisted({ id: d.id, name: d.name, label: d.mapName })) continue

    const allBattles = [...(d.battles || []), ...(d.storyBattles || [])]
    const battleNames = allBattles.map(b => b.name).join(' ')
    list.push({
      id: d.id,
      type: 'dungeon',
      name: d.name,
      quality: 4,
      category: '副本',
      subTag: d.mapName || '副本',
      categoryTags: ['副本', d.mapName || ''],
      dungeonId: d.id,
      chapter: d.chapter,
      keywords: `${d.name} 副本 ${d.mapName || ''} ${d.des || ''} ${battleNames}`.toLowerCase()
    })

    for (const b of allBattles) {
      if (!b || !b.name) continue
      list.push({
        id: b.id,
        type: 'dungeon',
        name: `${d.name} · ${b.name}`,
        quality: b.level >= 10 ? 4 : 3,
        category: '副本',
        subTag: b.level ? `Lv.${b.level}` : d.name,
        categoryTags: ['副本', d.name],
        dungeonId: d.id,
        battleId: b.id,
        chapter: d.chapter,
        keywords: `${b.name} ${d.name} 副本 ${d.mapName || ''} ${b.level ? 'lv' + b.level : ''}`.toLowerCase()
      })
    }
  }
  return list
}

// ---------- 关卡图鉴搜索条目 ----------
function buildChapterSearchList(chaptersJson) {
  const chapters = chaptersJson?.chapters || []
  const list = []
  for (const ch of chapters) {
    if (!ch || !ch.areaName) continue
    if (isBlacklisted({ id: ch.id, name: ch.areaName, label: ch.name })) continue

    list.push({
      id: ch.id,
      type: 'chapter',
      name: `${ch.name} · ${ch.areaName}`,
      quality: 4,
      category: '关卡',
      subTag: ch.areaName,
      categoryTags: ['关卡', ch.name],
      chapterId: ch.id,
      keywords: `${ch.name} ${ch.areaName} 章节 关卡 关卡图鉴`.toLowerCase()
    })

    for (const stage of (ch.stages || [])) {
      if (!stage || !stage.name) continue
      if (isBlacklisted({ id: stage.id, name: stage.name, desc: stage.des })) continue
      const displayName = stage.shortName ? `${stage.shortName} ${stage.name}` : stage.name
      list.push({
        id: stage.id,
        type: 'chapter',
        name: displayName,
        quality: 3,
        category: '关卡',
        subTag: ch.areaName,
        categoryTags: ['关卡', ch.areaName],
        chapterId: ch.id,
        stageId: stage.id,
        keywords: `${stage.shortName || ''} ${stage.name} 关卡 ${ch.name} ${ch.areaName} ${stage.des || ''}`.toLowerCase()
      })
    }
  }
  return list
}

// ---------- 词条百科搜索条目 ----------
function buildGlossarySearchList(glossaryJson) {
  const entries = glossaryJson?.entries || glossaryJson?.buffs || []
  const sections = glossaryJson?.sections || [
    { id: 'status', name: '异常与状态' },
    { id: 'stats', name: '战斗属性' },
    { id: 'mechanics', name: '核心机制' },
    { id: 'jobs', name: '职业被动' }
  ]
  const sectionMap = {}
  for (const s of sections) sectionMap[s.id] = s.name

  const list = []
  for (const e of entries) {
    if (!e || !e.name) continue
    const secName = sectionMap[e.group] || '词条'
    const categoryName = e.category || secName
    const quality = e.group === 'mechanics' ? 5 : (e.group === 'stats' ? 4 : 3)
    const s = e.sources || {}
    const sourceNames = [
      ...(s.heroes || []).map(x => x.name),
      ...(s.pets || []).map(x => x.name),
      ...(s.suits || []).map(x => x.name),
      ...(s.dungeons || []).map(x => x.name),
      ...(s.relics || []).map(x => x.name),
      ...(s.jobs || []).map(x => x.name),
      ...(s.runes || []).map(x => x.name),
      ...(s.affixes || []).map(x => x.name),
      ...(s.roomBuffs || []).map(x => x.name),
      ...(s.items || []).map(x => x.name)
    ].filter(Boolean).slice(0, 8).join(' ')
    const tagsText = Array.isArray(e.tags) ? e.tags.slice(0, 6).join(' ') : ''
    list.push({
      id: e.id || e.name,
      type: 'glossary',
      name: e.name,
      quality,
      category: '词条',
      subTag: categoryName,
      categoryTags: ['词条', secName, categoryName],
      glossaryGroup: e.group || 'all',
      keywords: `${e.name} buff 词条 百科 ${secName} ${categoryName} ${tagsText} ${sourceNames} ${e.summary || ''}`.toLowerCase()
    })
  }
  return list
}

function stripBracesText(value) {
  return String(value ?? '').replace(/\{([^}]*)\}/g, '$1').replace(/\s+/g, ' ').trim()
}

function buildSkinSearchList(heroesJson) {
  const heroList = heroesJson?.heroes || (Array.isArray(heroesJson) ? heroesJson : [])
  const list = []
  for (const h of heroList) {
    if (!h || isHiddenHero(h.id) || isBlacklisted(h)) continue
    for (const skin of h.skins || []) {
      const skinId = skin?.id || skin?.typeId
      if (!skinId || skinId === 'default' || !skin?.name) continue
      const attrText = (skin.attributes || []).map(a => a.key).filter(Boolean).join(' ')
      list.push({
        id: skinId,
        heroId: h.id,
        type: 'skin',
        name: skin.name,
        quality: Number(skin.quality) || Number(h.rare) || 4,
        category: '皮肤',
        subTag: h.name || '',
        categoryTags: ['皮肤', h.name].filter(Boolean),
        keywords: `${skin.name} ${h.name || ''} 皮肤 时装 ${skin.from || ''} ${attrText}`.toLowerCase()
      })
    }
  }
  return list
}

function buildRelicSearchList(relicsJson) {
  const relics = relicsJson?.relics || []
  return relics
    .filter(r => r && r.id && r.name && !isBlacklisted({ id: r.id, name: r.name, desc: r.tip }))
    .map(r => {
      const typeLabel = r.type === 'core' ? '核心遗器' : '基础遗器'
      const levelText = (r.levels || []).map(lv => stripBracesText(lv.text)).filter(Boolean).slice(0, 2).join(' ')
      const resonanceText = (r.resonances || []).map(res => stripBracesText(res.text)).filter(Boolean).join(' ')
      return {
        id: r.id,
        type: 'relic',
        name: r.name,
        quality: r.type === 'core' ? 5 : 3,
        category: '遗器',
        subTag: typeLabel,
        categoryTags: ['遗器', r.type === 'core' ? '核心' : '基础', r.categoryName || r.attributeName].filter(Boolean),
        keywords: `${r.name} 遗器 ${typeLabel} ${r.categoryName || ''} ${r.attributeName || ''} ${stripBracesText(r.tip)} ${levelText} ${resonanceText}`.toLowerCase()
      }
    })
}

function buildRuneSearchList(runesJson) {
  const runes = runesJson?.runes || []
  return runes
    .filter(r => r && r.id && r.name && !isBlacklisted({ id: r.id, name: r.name, desc: r.desc }))
    .map(r => {
      const eff = r.effect || {}
      const positions = Array.isArray(eff.positionLabels) ? eff.positionLabels : []
      return {
        id: r.id,
        type: 'rune',
        name: r.name,
        quality: Number(r.quality) || 1,
        category: '符石',
        subTag: eff.skillName || '符石',
        categoryTags: ['符石', eff.skillName, ...positions.slice(0, 2)].filter(Boolean),
        keywords: `${r.name} 符石 附魔 ${eff.skillName || ''} ${positions.join(' ')} ${stripBracesText(eff.description)}`.toLowerCase()
      }
    })
}

function buildTowerSearchList(towerJson) {
  const layers = towerJson?.layers || []
  return layers
    .filter(l => l && l.layer)
    .map(l => {
      const elements = (l.elements || []).map(e => e.name).filter(Boolean)
      const monsterNames = [...new Set(
        (l.rounds || []).flat().map(m => m?.name).filter(Boolean)
      )]
      const bossLabel = l.isBoss ? '首领层' : '普通层'
      return {
        id: `layer-${l.layer}`,
        layer: l.layer,
        type: 'tower',
        name: `神匠之塔 ${l.name || `第 ${l.layer} 层`}`,
        quality: l.isBoss ? 5 : 3,
        category: '神匠之塔',
        subTag: bossLabel,
        categoryTags: ['神匠之塔', l.isBoss ? '首领' : '常规', ...elements.slice(0, 2)].filter(Boolean),
        keywords: `神匠之塔 爬塔 第${l.layer}层 ${l.layer}层 ${l.name || ''} ${bossLabel} ${elements.join(' ')} ${monsterNames.join(' ')} ${l.des || ''} ${l.bossRule || ''}`.toLowerCase()
      }
    })
}

function buildActivityDungeonSearchList(activityDungeonsJson) {
  const dungeons = activityDungeonsJson?.dungeons || []
  const list = []
  for (const d of dungeons) {
    if (!d || !d.id || isBlacklisted({ id: d.id, name: d.name })) continue
    const title = d.name || d.activityName || d.id
    list.push({
      id: d.id,
      dungeonId: d.id,
      type: 'activity_dungeon',
      name: title,
      quality: 5,
      category: '活动副本',
      subTag: d.activityName || '活动副本',
      categoryTags: ['活动副本', d.activityName].filter(Boolean),
      keywords: `${title} ${d.activityName || ''} 活动副本 秘境 ${d.pointItem?.name || ''}`.toLowerCase()
    })
    for (const ev of d.events || []) {
      if (!ev || !ev.id || !ev.title) continue
      list.push({
        id: `${d.id}:${ev.id}`,
        dungeonId: d.id,
        eventId: ev.id,
        type: 'activity_dungeon',
        name: ev.title,
        quality: 4,
        category: '活动副本',
        subTag: `${title} · 事件`,
        categoryTags: ['活动副本', title, '随机事件'],
        keywords: `${ev.title} ${title} ${d.activityName || ''} 活动副本 随机事件`.toLowerCase()
      })
    }
  }
  return list
}

function buildFreightSearchList(freightJson) {
  const list = []
  for (const o of freightJson?.orders || []) {
    if (!o || !o.name) continue
    const reqItems = (o.items || []).map(it => it.name).filter(Boolean).join(' ')
    list.push({
      id: `order:${o.orderTypeId || o.name}`,
      type: 'freight',
      name: o.name,
      quality: Number(o.orderValue) >= 3 ? 4 : 3,
      category: '货运站',
      subTag: '货运订单',
      categoryTags: ['货运站', '订单'],
      freightTab: 'orders',
      keywords: `${o.name} 货运站 货运 订单 ${o.tip || ''} ${o.charaText || ''} ${reqItems}`.toLowerCase()
    })
  }
  for (const g of freightJson?.goods || []) {
    if (!g || !g.name) continue
    list.push({
      id: `good:${g.typeId || g.name}`,
      type: 'freight',
      name: g.name,
      quality: Number(g.quality) || 2,
      category: '货运站',
      subTag: '贸易货品',
      categoryTags: ['货运站', '市场'],
      freightTab: 'market',
      keywords: `${g.name} 货运站 货运 市场 贸易 货品 ${g.tip || ''}`.toLowerCase()
    })
  }
  return list
}

function buildDailySearchList(dailyJson) {
  const plans = dailyJson?.plans || []
  return plans
    .filter(p => p && p.typeId && p.name && !isBlacklisted({ id: p.typeId, name: p.name }))
    .map(p => {
      const stageNames = (p.stages || []).map(s => s.name).filter(Boolean).join(' ')
      return {
        id: p.typeId,
        type: 'daily',
        name: p.name,
        quality: p.special ? 4 : 3,
        category: '日常计划',
        subTag: p.special ? '限时计划' : '常驻计划',
        categoryTags: ['日常计划', p.special ? '限时' : '常驻'],
        keywords: `${p.name} 日常计划 日常 计划书 ${p.des || ''} ${stageNames}`.toLowerCase()
      }
    })
}

function buildDiarySearchList(adventureDiaryJson) {
  if (!adventureDiaryJson) return []
  // 词条/序章支线正文中偶现远期地名（如「大书院」提及霜烬平原），从搜索关键词摘录中剔除以免误触发全局黑名单隐藏词条本身
  const cleanSnippet = text => String(text || '').replace(/黑森林|霜烬平原/g, '').trim()
  const list = []
  for (const ch of adventureDiaryJson.mainChapters || []) {
    const body = cleanSnippet((ch.parts || []).map(p => p.text).join(' ').slice(0, 120))
    list.push({
      id: ch.id,
      type: 'diary',
      name: ch.title,
      quality: 4,
      category: '冒险日记',
      subTag: '主线章节',
      categoryTags: ['冒险日记', '主线'],
      diaryTab: 'main',
      diaryId: ch.id,
      keywords: `${ch.title} 冒险日记 主线 ${body}`.toLowerCase()
    })
  }
  for (const sub of adventureDiaryJson.subStories || []) {
    list.push({
      id: sub.id,
      type: 'diary',
      name: sub.title,
      quality: 3,
      category: '冒险日记',
      subTag: '支线章节',
      categoryTags: ['冒险日记', '支线'],
      diaryTab: 'sub',
      diaryId: sub.id,
      keywords: `${sub.title} 冒险日记 支线 ${sub.chapterLabel || ''} ${cleanSnippet(sub.excerpt)}`.toLowerCase()
    })
  }
  for (const w of adventureDiaryJson.words || []) {
    list.push({
      id: w.id,
      type: 'diary',
      name: w.title,
      quality: 2,
      category: '冒险日记',
      subTag: '词条',
      categoryTags: ['冒险日记', '词条'],
      diaryTab: 'word',
      diaryId: w.id,
      keywords: `${w.title} 冒险日记 世界观 词条 ${cleanSnippet(String(w.text || '').slice(0, 100))}`.toLowerCase()
    })
  }
  for (const b of adventureDiaryJson.books || []) {
    list.push({
      id: b.id,
      type: 'diary',
      name: b.title,
      quality: 4,
      category: '冒险日记',
      subTag: '书籍',
      categoryTags: ['冒险日记', '书籍'],
      diaryTab: 'book',
      diaryId: b.id,
      keywords: `${b.title} 冒险日记 书籍 典籍 ${b.excerpt || ''}`.toLowerCase()
    })
  }
  for (const cg of adventureDiaryJson.cgs || []) {
    list.push({
      id: cg.id,
      type: 'diary',
      name: cg.title,
      quality: 5,
      category: '冒险日记',
      subTag: '剧情CG',
      categoryTags: ['冒险日记', 'CG'],
      diaryTab: 'cg',
      diaryId: cg.id,
      keywords: `${cg.title} 冒险日记 cg 剧情插画`.toLowerCase()
    })
  }
  for (const board of adventureDiaryJson.tipBoards || []) {
    for (const tip of board.tips || []) {
      list.push({
        id: tip.id,
        type: 'diary',
        name: tip.title,
        quality: 2,
        category: '冒险日记',
        subTag: '告示板',
        categoryTags: ['冒险日记', board.name],
        diaryTab: 'board',
        diaryId: tip.id,
        keywords: `${tip.title} 冒险日记 告示板 ${board.name} ${tip.sign || ''} ${tip.taskName || ''}`.toLowerCase()
      })
    }
  }
  return list
}

function buildActivitiesSearchList(activitiesJson) {
  const cleanSnippet = text => String(text || '').replace(/测试|黑森林|霜烬平原/g, '').trim()
  const list = []
  for (const act of activitiesJson?.activities || []) {
    if (!act?.id || !act?.name) continue
    const rewardNames = cleanSnippet([
      ...(act.previewRewards || []).map(r => r.name),
      ...(act.totalRewards || []).map(r => r.name)
    ].filter(Boolean).join(' '))
    const summaryText = cleanSnippet(act.summary)
    list.push({
      id: act.id,
      type: 'activity',
      name: act.name,
      quality: act.category === 'pass' || act.category === 'limited' ? 5 : 4,
      category: '活动汇总',
      subTag: act.categoryLabel || '活动',
      categoryTags: ['活动汇总', act.categoryLabel || '活动'],
      keywords: `${act.name} 活动汇总 活动 ${act.categoryLabel || ''} ${summaryText} ${rewardNames}`.toLowerCase()
    })
  }
  return list
}

export function buildSearchData(maps) {
  const officialExchangeIndex = buildOfficialExchangeIndex({
    shopRes: maps.shopJson,
    generalRes: maps.generalJson,
    packDisplayRes: maps.packDisplayJson,
    activityListRes: maps.activityListJson,
    relicDungeonInfoRes: maps.relicDungeonInfoJson
  })
  const {
    heroJson, itemJson, monJson, fileMonJson, petJson, achievementJson, rewardJson,
    menuJson, buffJson, gameSettingJson,
    randomEventInfoJson, randomEventAreaJson, exploreAreaJson, itemExchangeJson,
    heroesJson, petsJson, relicsJson, runesJson, parsedTowerJson, activityDungeonsJson, freightJson, dailyJson, adventureDiaryJson, activitiesJson,
    pvpSources = {}, hiddenSources = {}, hiddenList = [], dungeonSources = {}
  } = maps

  const parsedHeroMap = new Map(
    (heroesJson?.heroes || (Array.isArray(heroesJson) ? heroesJson : []))
      .filter(h => h && h.id)
      .map(h => [h.id, h])
  )
  const parsedPetMap = new Map(
    (petsJson?.pets || (Array.isArray(petsJson) ? petsJson : []))
      .filter(p => p && p.id)
      .map(p => [p.id, p])
  )

  // ---------- 1. Roles ----------
  const heroDatas = heroJson?.datas || {}
  const rawRoles = Object.values(heroDatas)
    .filter(h => h.hide !== true && !isHiddenHero(h.typeId))
    .map(h => {
      const parsed = parsedHeroMap.get(h.typeId)
      const skillNames = parsed
        ? [
            ...(parsed.skills || []).map(s => s.name),
            ...(parsed.starSkills || []).map(s => s.name),
            ...(parsed.talentSkills || []).map(s => s.name),
            ...(parsed.skins || []).map(s => s.name)
          ].filter(Boolean).join(' ')
        : ''
      return {
        id: rId(h),
        type: 'role',
        name: h.name,
        quality: h.rare || 3,
        class: JOB_NAMES[h.job] || '未知职业',
        element: ELEMENT_NAMES[h.element] || '无',
        desc: h.name2 || h.des || '',
        skillName: skillNames || h.normalAttack || ''
      }
    })

  function rId(h) {
    return h.typeId
  }

  // ---------- 2. 角色碎片映射 ----------
  const roleNameById = {}
  for (const [id, h] of Object.entries(heroDatas)) {
    if (h && h.name) roleNameById[h.typeId || id] = h.name
  }
  const HERO_FRAGMENT_SPECIALS = {
    item_59002_1: '米托拉', item_59005: '茜塔', item_59015: '芭杜尔'
  }
  const getFragmentHeroName = (item) => {
    const name = item.name || ''
    if (HERO_FRAGMENT_SPECIALS[item.typeId]) return HERO_FRAGMENT_SPECIALS[item.typeId]
    const m = /^(\d{3})碎片/.exec(name)
    if (m) return roleNameById[`hero_${m[1]}`] || ''
    return ''
  }

  // ---------- 3. Pets and Pet Eggs ----------
  const rawPetData = petJson || {}
  const petList = []
  Object.values(rawPetData.datas || {}).forEach(p => {
    const petId = p.monId || p.typeId
    // 手工隐藏魔物（blacklist.js HIDDEN_PET_IDS）不进搜索
    if (isHiddenPet(petId)) return
    const star = p.star || 1
    const starDisplay = star + 2
    const parsedPet = parsedPetMap.get(petId)
    const petSkillNames = (parsedPet?.skills || []).map(s => s.name).filter(Boolean).join(' ')
    const petTraitText = parsedPet?.trait?.name
      ? `${parsedPet.trait.name} ${stripBracesText(parsedPet.trait.maxText)}`
      : ''
    petList.push({
      id: petId,
      type: 'pet',
      name: p.name,
      quality: p.star >= 3 ? 5 : (p.star === 2 ? 4 : 3),
      category: '魔物',
      categoryTags: ['魔物'],
      subTag: `${starDisplay}星`,
      keywords: `${p.name} 魔物 魔物图鉴 ${petSkillNames} ${petTraitText} ${p.des || ''}`.toLowerCase()
    })
    petList.push({
      id: petId,
      type: 'pet_egg',
      name: `${p.name}的蛋`,
      quality: p.star >= 3 ? 5 : (p.star === 2 ? 4 : 3),
      category: '魔物蛋',
      categoryTags: ['魔物蛋'],
      subTag: `${Math.round(p.eggTime / 60)}分钟`,
      keywords: `${p.name}的蛋 魔物蛋 蛋孵化 培育室 魔物收益 ${p.des || ''}`.toLowerCase()
    })
  })

  // ---------- 4. Achievements ----------
  const rawAchData = achievementJson || {}
  const rawRewardData = rewardJson || {}
  const rawItemData = itemJson || {}
  const categoryMap = { adv: '冒险', exp: '探索', live: '生活', hide: '隐藏' }
  const achList = Object.values(rawAchData.achievement || {})
    .filter(a => {
      if (!a || a.alwaysHide || !a.name) return false
      if (BLACKLIST_ACHIEVEMENT_NAMES.some(kw => a.name.includes(kw))) return false
      return !isBlacklisted({ id: a.typeId, name: a.name })
    })
    .map(a => {
      const rObj = (rawRewardData.datas && rawRewardData.datas[a.reward]) || {}
      const rewardItemNames = []
      if (rObj.items && Array.isArray(rObj.items)) {
        rObj.items.forEach(it => {
          if (it.rules && Array.isArray(it.rules)) {
            it.rules.forEach(rule => {
              if (rule.typeId && rawItemData.datas && rawItemData.datas[rule.typeId]) {
                rewardItemNames.push(rawItemData.datas[rule.typeId].name)
              }
            })
          }
        })
      }
      const catLabel = categoryMap[a.category] || '成就'
      const subLabel = a.subTag || (a.hide && catLabel !== '隐藏' ? '隐藏' : '')
      const categoryTags = subLabel && subLabel !== catLabel ? [catLabel, subLabel] : [catLabel]
      return {
        id: a.typeId,
        type: 'achievement',
        name: a.name,
        quality: 3,
        category: catLabel,
        categoryTags,
        subTag: subLabel || catLabel,
        keywords: `${a.name} 成就 ${catLabel} ${subLabel} ${rewardItemNames.join(' ')} ${a.des || ''}`.toLowerCase()
      }
    })

  // ---------- 5. Recipes ----------
  const rawMenuData = menuJson || {}
  const rawBuffData = buffJson || {}
  const rawGameSetting = gameSettingJson || {}
  const categoryCodeMap = { ...ITEM_CATEGORY_NAMES }
  const parseCategoryTypes = (arr) => {
    if (!arr || !Array.isArray(arr)) return
    arr.forEach(i => {
      if (i.type !== undefined && i.name) {
        categoryCodeMap[String(i.type)] = i.name
      }
      if (i.info) parseCategoryTypes(i.info)
    })
  }
  if (rawGameSetting.data && rawGameSetting.data.typeSetting && rawGameSetting.data.typeSetting.item_type) {
    parseCategoryTypes(rawGameSetting.data.typeSetting.item_type)
  }
  const recipeList = Object.values(rawMenuData.datas || {}).map(m => {
    const itemEntry = (rawItemData.datas && rawItemData.datas[m.typeId]) || {}
    const name = itemEntry.name || m.name || m.typeId
    const rawCats = itemEntry.category || []
    const subCategoryTags = rawCats
      .map(c => categoryCodeMap[String(c)] || String(c))
      .filter(t => t !== '消耗' && t !== '料理' && !/^\d+$/.test(t))
    const buffId = itemEntry.useActionPara2 ? itemEntry.useActionPara2.buff : null
    const bObj = buffId ? rawBuffData[buffId] : null
    const buffDes = bObj && bObj.buffDes ? bObj.buffDes.replace(/\{([^}]+)\}/g, '$1') : ''
    const starLabel = `${m.level || 1}星`
    return {
      id: m.typeId,
      type: 'recipe',
      name,
      quality: m.level >= 3 ? 5 : (m.level === 2 ? 4 : 3),
      category: '料理',
      categoryTags: ['料理', starLabel, ...subCategoryTags],
      subTag: starLabel,
      keywords: `${name} 食谱 配方 料理 ${starLabel} ${subCategoryTags.join(' ')} ${buffDes}`.toLowerCase()
    }
  })

  // ---------- 6. Monsters（搜索索引） ----------
  let monList = []
  const parsedMon = monJson?.datas || {}
  const parsedFileMon = fileMonJson || {}
  const fileMonArr = parsedFileMon.monFile || parsedFileMon
  monList = fileMonArr.filter(m => !m.hide).map(m => {
    const baseMon = parsedMon[m.monTypeId] || {}
    const monName = m.name || baseMon.name || baseMon.monDes || m.monTypeId
    return {
      id: m.monTypeId,
      type: 'monster',
      name: monName,
      quality: baseMon.monRank || 3,
      category: '怪物',
      subTag: m.label || baseMon.label || '',
      categoryTags: ['怪物', m.label || baseMon.label || ''],
      keywords: `${monName} 怪物 ${m.label || baseMon.label || ''} ${m.text || ''}`.toLowerCase()
    }
  })

  // ---------- 7. Items（搜索索引） ----------
  const rawItems = Object.values(rawItemData.datas || {})

  const searchIndex = [
    ...rawRoles.map(r => ({
      id: r.id,
      type: 'role',
      name: r.name,
      quality: r.quality,
      category: r.class,
      subTag: r.element,
      keywords: `${r.name} ${r.class} ${r.element} ${r.desc} ${r.skillName}`.toLowerCase()
    })),
    ...rawItems.filter(i => (!i.typeId || !i.typeId.startsWith('show_')) && !isBlacklisted(i)
      // 隐藏魔物的蛋（category[0] === 6）不进搜索，见 blacklist.js HIDDEN_PET_IDS
      && !(Number((Array.isArray(i.category) ? i.category : [i.category])[0]) === 6 && isHiddenPet(String(i.typeId || '')))
    ).flatMap(i => {
      const categoryTags = resolveItemCategoryTags(i.category)
      const isEquip = i.category && String(i.category[0]) === '4'
      const fragHero = getFragmentHeroName(i)
      /*
       * 隐藏角色的碎片道具不进搜索：碎片是「角色 id + 碎片」派生出来的，
       * 角色本身已隐藏，碎片再留着就是点进去查无此人的断链。
       * 用 roleNameById 反查碎片所属角色 id 再判 isHiddenHero。
       */
      if (fragHero) {
        const fragHeroId = Object.keys(roleNameById).find(id => roleNameById[id] === fragHero)
        if (fragHeroId && isHiddenHero(fragHeroId)) return []
      }
      const fragSuffix = (i.name || '').match(/x\d+$/)?.[0] || ''
      const fragDisplayName = fragHero ? (i.name.includes(fragHero) ? i.name : `${fragHero}碎片${fragSuffix}`) : i.name
      const fragKeywords = fragHero ? ` ${fragDisplayName} ${fragHero}碎片` : ''

      if (isEquip) {
        const slotName = categoryCodeMap[String(i.category[1])] || '装备'
        const rankText = i.equip && i.equip.equipLevel ? `${i.equip.equipLevel}阶` : '1阶'
        return [
          {
            id: i.typeId,
            type: 'item',
            name: i.name,
            quality: i.quality || 1,
            category: '物品',
            subTag: '',
            categoryTags: ['装备', slotName],
            keywords: `${i.name} 物品 装备 ${slotName} ${i.desc || ''}`.toLowerCase()
          },
          {
            id: i.typeId,
            type: 'equip',
            name: i.name,
            quality: i.quality || 1,
            category: '装备',
            subTag: `${slotName} · ${rankText}`,
            categoryTags: [slotName, rankText],
            keywords: `${i.name} 装备 ${slotName} ${rankText} ${i.desc || ''}`.toLowerCase()
          }
        ]
      }
      return [{
        id: i.typeId,
        type: 'item',
        name: fragDisplayName,
        quality: i.quality || 1,
        category: '物品',
        subTag: categoryTags[1] || categoryTags[0] || '',
        categoryTags,
        keywords: `${i.name}${fragKeywords} 物品 ${i.desc || ''} ${categoryTags.join(' ')}`.toLowerCase()
      }]
    }),
    ...petList,
    ...achList,
    ...recipeList,
    ...monList,
    ...buildTaskSearchList(maps),
    ...buildEventSearchList(maps),
    ...buildExchangeSearchList(maps),
    ...buildHiddenSearchList(hiddenList),
    ...buildFurnitureSearchList(maps),
    ...buildCampResearchSearchList(maps),
    ...buildCampBuildingSearchList(maps),
    ...buildPartnerMailSearchList(maps),
    ...buildDungeonSearchList(maps.dungeonsJson),
    ...buildChapterSearchList(maps.chaptersJson),
    ...buildGlossarySearchList(maps.glossaryJson),
    ...buildSkinSearchList(heroesJson),
    ...buildRelicSearchList(relicsJson),
    ...buildRuneSearchList(runesJson),
    ...buildTowerSearchList(parsedTowerJson || (maps.towerJson?.layers ? maps.towerJson : null)),
    ...buildActivityDungeonSearchList(activityDungeonsJson),
    ...buildFreightSearchList(freightJson),
    ...buildDailySearchList(dailyJson),
    ...buildDiarySearchList(adventureDiaryJson),
    ...buildActivitiesSearchList(activitiesJson)
  ]

  // ---------- 8. Item Sources ----------
  const itemSources = {}
  const ensureSourceList = (id) => {
    if (!itemSources[id]) itemSources[id] = []
    return itemSources[id]
  }
  const getItemsFromReward = (rewardId) => {
    if (!rewardId) return []
    const reward = rawRewardData.datas?.[rewardId]
    if (!reward || !reward.items) return []
    const drops = []
    reward.items.forEach(group => {
      if (group.rules) {
        group.rules.forEach(rule => {
          const typeId = String(rule.typeId || '')
          // 奖励不只包含 item_*：皮肤、宠物蛋等也会作为物品进入 item.json。
          // 以物品表实际存在为准，避免兑换来源漏掉 skin005a 这类正式道具。
          if (typeId && rawItemData.datas?.[typeId]) drops.push({ id: typeId })
        })
      }
    })
    return drops
  }

  monList.forEach(m => {
    const baseMon = parsedMon[m.id] || {}
    const drops = getItemsFromReward(baseMon.reward)
    drops.forEach(drop => {
      const list = ensureSourceList(drop.id)
      if (!list.find(x => x.type === 'monster' && x.id === m.id)) {
        list.push({ type: 'monster', id: m.id, name: m.name, des: '怪物掉落' })
      }
    })
  })

  Object.values(rawAchData.achievement || {}).forEach(a => {
    if (BLACKLIST_ACHIEVEMENT_NAMES.some(kw => a?.name?.includes(kw))) return
    const drops = getItemsFromReward(a.reward)
    drops.forEach(drop => {
      const list = ensureSourceList(drop.id)
      if (!list.find(x => x.type === 'achievement' && x.id === a.typeId)) {
        list.push({ type: 'achievement', id: a.typeId, name: a.name, des: '成就奖励' })
      }
    })
  })

  const taskJson = maps.taskJson || {}
  const parsedTasks = Object.values(taskJson.datas || {})
  parsedTasks.forEach(t => {
    const cat = t.category || []
    const isDemo = cat.includes('demo') || cat.includes('demo支线') || String(t.typeId || '').startsWith('demo_')
    const isPartnerArchive = cat.length === 1 && cat[0] === '伙伴档案'
    if (isDemo || isPartnerArchive) return

    const dropIds = new Set()
    getItemsFromReward(t.reward).forEach(d => dropIds.add(d.id))
    ;(t.steps || []).forEach(s => {
      getItemsFromReward(s.stepReward).forEach(d => dropIds.add(d.id))
    })
    dropIds.forEach(dropId => {
      const list = ensureSourceList(dropId)
      if (!list.find(x => x.type === 'task' && x.id === t.typeId)) {
        list.push({ type: 'task', id: t.typeId, name: t.name, des: '任务奖励' })
      }
    })
  })

  Object.values(rawMenuData.datas || {}).forEach(r => {
    if (r.itemTypeId && String(r.itemTypeId).startsWith('item_')) {
      const list = ensureSourceList(r.itemTypeId)
      if (!list.find(x => x.type === 'recipe' && x.id === r.typeId)) {
        list.push({ type: 'recipe', id: r.typeId, name: r.name || r.itemTypeId, des: '配方制作' })
      }
    }
  })

  // 兑换奖励来源：与兑换页共用可见性、一级分类和地图子分类规则。
  const rawExchangeData = maps.itemExchangeJson?.itemExchange || {}
  // 🔴 神器（team=equip_spN）的 itemExchange 与 equipQualityUpgrade 是**同一份数据**
  // （同 consume 同 reward）。这类条目的「获取途径」由 remainingItemSources 的
  // 「神器进阶」负责（含品质/上一阶），这里不再重复记一条「兑换」。
  Object.values(rawExchangeData).forEach(exchange => {
    if (/^equip_sp\d+$/.test(String(exchange?.team || ''))) return
    if (!isVisibleExchange(exchange, officialExchangeIndex)) return
    const meta = getExchangeSourceMeta(exchange, officialExchangeIndex)
    const drops = getItemsFromReward(exchange.reward)
    drops.forEach(drop => {
      const list = ensureSourceList(drop.id)
      const itemName = rawItemData.datas?.[drop.id]?.name || drop.id
      if (!list.find(x => x.type === 'exchange' && x.id === exchange.id)) {
        list.push({
          type: 'exchange',
          id: exchange.id,
          name: `${meta.categoryLabel} · ${meta.subLabel}`,
          des: `兑换${itemName}`,
          category: meta.category,
          sub: meta.sub
        })
      }
    })
  })

  Object.keys(pvpSources).forEach(itemId => {
    const list = ensureSourceList(itemId)
    ;(pvpSources[itemId] || []).forEach(src => {
      if (!list.find(x => x.type === src.type && x.id === src.id)) {
        list.push(src)
      }
    })
  })

  Object.keys(hiddenSources).forEach(itemId => {
    const list = ensureSourceList(itemId)
    ;(hiddenSources[itemId] || []).forEach(src => {
      if (!list.find(x => x.type === src.type && x.id === src.id)) {
        list.push(src)
      }
    })
  })

  Object.keys(dungeonSources).forEach(itemId => {
    const list = ensureSourceList(itemId)
    ;(dungeonSources[itemId] || []).forEach(src => {
      if (!list.find(x => x.type === src.type && x.id === src.id && x.des === src.des)) {
        list.push(src)
      }
    })
  })

  for (const [itemId, sources] of Object.entries(buildSupplementalItemSources(maps))) {
    const shopIds = new Set(sources.filter(source => source.type === 'shop').map(source => source.id))
    if (shopIds.size > 0) {
      itemSources[itemId] = ensureSourceList(itemId).filter(source =>
        !(source.type === 'exchange' && source.category === 'shop' && shopIds.has(source.id)))
    }
    ensureSourceList(itemId).push(...sources)
  }

  for (const [itemId, sources] of Object.entries(maps.runeSources || {})) {
    const synthesisIds = new Set(sources.filter(source => source.type === 'runeSynthesis').map(source => source.id))
    itemSources[itemId] = ensureSourceList(itemId).filter(source =>
      !(source.type === 'exchange' && source.category === 'gem' && synthesisIds.has(source.id)))
    itemSources[itemId].push(...sources)
  }

  for (const [itemId, sources] of Object.entries(buildRemainingItemSources(maps, itemSources))) {
    ensureSourceList(itemId).push(...sources)
  }

  // ---------- 9. 黑名单过滤 ----------
  const filteredSearchIndex = searchIndex.filter(item => !isBlacklisted(item))

  // 来源同样要过黑名单：兑换等来源的名字里直接带地区名（如「委托兑换 · 黑森林」），
  // 不过滤就会从物品详情的「来源」把已隐藏地区重新列出来。
  // 副本来源的名字不含地区名，另有按副本 mapName 的判断（见 dungeonData.js）。
  const filteredItemSources = {}
  for (const [itemId, sources] of Object.entries(itemSources)) {
    const kept = sources.filter(source => !isBlacklisted({ id: source.id, name: source.name, desc: source.des, tip: source.type }))
    if (kept.length) filteredItemSources[itemId] = kept
  }

  // 银币（item_00001）与营地经验值（item_00004）均遍布全游戏系统，全量展开会膨胀数百条且噪音极高；
  // 统一收口为基于实际配置命中的大类汇总（type: 'summary'），前端直接平铺展示大类途径，不展开细目。
  const isOpenActiveTask = t => {
    if (t.close) return false
    const cat = t.category || []
    const isDemo = cat.includes('demo') || cat.includes('demo支线') || String(t.typeId || '').startsWith('demo_')
    const isPartnerArchive = cat.length === 1 && cat[0] === '伙伴档案'
    return !isDemo && !isPartnerArchive
  }

  if (rawItemData.datas?.item_00001) {
    const existingMoneyTypes = new Set((filteredItemSources.item_00001 || []).map(src => src.type))
    const rewardGrantsMoney = rid => {
      const r = rawRewardData.datas?.[rid]
      if (!r) return false
      if (Number(r.money) > 0) return true
      return (r.items || []).some(g => (g.rules || []).some(rule => rule.mode === 'randomMoney' || rule.typeId === 'item_00001'))
    }
    const hasTaskMoney = parsedTasks.some(t =>
      isOpenActiveTask(t) && (rewardGrantsMoney(t.reward) || (t.steps || []).some(s => rewardGrantsMoney(s.stepReward)))
    )

    const silverSummary = []
    if (hasTaskMoney || existingMoneyTypes.has('task')) {
      silverSummary.push({ type: 'summary', id: 'silver_task', name: '任务奖励', des: '主线、支线与委托任务结算获得', route: '/tasks' })
    }
    if (existingMoneyTypes.has('stage')) {
      silverSummary.push({ type: 'summary', id: 'silver_stage', name: '关卡掉落', des: '主线各章战斗关卡结算获得', route: '/chapters' })
    }
    if (existingMoneyTypes.has('dungeon')) {
      silverSummary.push({ type: 'summary', id: 'silver_dungeon', name: '副本掉落', des: '区域副本通关结算获得', route: '/dungeons' })
    }
    if (existingMoneyTypes.has('dailyPlan')) {
      silverSummary.push({ type: 'summary', id: 'silver_daily', name: '日常计划', des: '战斗训练、元素石采集等日常关卡结算' })
    }
    silverSummary.push({ type: 'summary', id: 'silver_freight', name: '货运站订单', des: '完成营地货运站订单与每日目标获得', route: '/freight' })
    if (existingMoneyTypes.has('container')) {
      silverSummary.push({ type: 'summary', id: 'silver_container', name: '钱袋与礼包', des: '使用钱袋、开启宝箱与补给礼包获得' })
    }
    if (existingMoneyTypes.has('activity') || existingMoneyTypes.has('signIn') || existingMoneyTypes.has('pack')) {
      silverSummary.push({ type: 'summary', id: 'silver_activity', name: '活动与签到', des: '签到、每日活跃、通行手册与礼包等活动奖励', route: '/activities' })
    }
    if (existingMoneyTypes.has('relicClear') || existingMoneyTypes.has('relicEvent') || existingMoneyTypes.has('relicFirst') || existingMoneyTypes.has('relicExplore')) {
      silverSummary.push({ type: 'summary', id: 'silver_relic', name: '秘境与事件', des: '亚空回廊·特异次元通关结算与秘境事件获得', route: '/activity-dungeons' })
    }
    silverSummary.push({ type: 'summary', id: 'silver_sell', name: '出售道具', des: '在背包或商店出售多余材料、装备与物品获得' })
    if (silverSummary.length) {
      filteredItemSources.item_00001 = silverSummary
    }
  }

  if (rawItemData.datas?.item_00004) {
    const existingExpTypes = new Set((filteredItemSources.item_00004 || []).map(src => src.type))
    const hasTaskCampExp = parsedTasks.some(t => {
      if (!isOpenActiveTask(t)) return false
      if (Number(rawRewardData.datas?.[t.reward]?.exp) > 0) return true
      return (t.steps || []).some(s => Number(rawRewardData.datas?.[s.stepReward]?.exp) > 0)
    })

    const campExpSummary = []
    if (hasTaskCampExp || existingExpTypes.has('task')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_task', name: '任务奖励', des: '主线与支线任务结算获得', route: '/tasks' })
    }
    if (existingExpTypes.has('stage')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_stage', name: '关卡掉落', des: '主线各章战斗关卡结算获得', route: '/chapters' })
    }
    if (existingExpTypes.has('dungeon')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_dungeon', name: '副本掉落', des: '区域副本通关结算获得', route: '/dungeons' })
    }
    if (existingExpTypes.has('dailyPlan')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_daily', name: '日常计划', des: '战斗训练、元素石采集等日常关卡结算' })
    }
    if (existingExpTypes.has('collect')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_collect', name: '区域采集', des: '大地图与副本内资源点采集获得' })
    }
    if (existingExpTypes.has('monster')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_monster', name: '怪物掉落', des: '击败魔物与首领结算获得', route: '/monsters' })
    }
    if (existingExpTypes.has('relicClear') || existingExpTypes.has('relicFirst') || existingExpTypes.has('relicExplore')) {
      campExpSummary.push({ type: 'summary', id: 'camp_exp_relic', name: '秘境通关', des: '亚空回廊·特异次元通关结算获得', route: '/activity-dungeons' })
    }
    if (campExpSummary.length) {
      filteredItemSources.item_00004 = campExpSummary
    }
  }

  // 通用育成消耗品（经验手记与铸晶石）同样遍布全系统 8~13 类 / 70~93 条，
  // 统一按实际命中的来源类型收口为大类汇总（type: 'summary'），减轻 JSON 体积并提升阅读体验。
  const BROAD_CONSUMABLE_IDS = ['item_20016', 'item_20017', 'item_19207', 'item_19208']
  for (const broadId of BROAD_CONSUMABLE_IDS) {
    if (!rawItemData.datas?.[broadId] || !filteredItemSources[broadId]?.length) continue
    const types = new Set(filteredItemSources[broadId].map(src => src.type))
    const summary = []
    if (types.has('task')) {
      summary.push({ type: 'summary', id: `${broadId}_task`, name: '任务奖励', des: '主线、支线与委托任务结算获得', route: '/tasks' })
    }
    if (types.has('achievement')) {
      summary.push({ type: 'summary', id: `${broadId}_achievement`, name: '成就奖励', des: '达成冒险成就里程碑领取', route: '/achievement' })
    }
    if (types.has('stage')) {
      summary.push({ type: 'summary', id: `${broadId}_stage`, name: '关卡掉落', des: '主线各章战斗关卡结算获得', route: '/chapters' })
    }
    if (types.has('dungeon')) {
      summary.push({ type: 'summary', id: `${broadId}_dungeon`, name: '副本掉落', des: '区域副本通关结算获得', route: '/dungeons' })
    }
    if (types.has('dailyPlan')) {
      summary.push({ type: 'summary', id: `${broadId}_daily`, name: '日常计划', des: '战斗训练、元素石采集等日常关卡结算' })
    }
    if (types.has('explore') || types.has('event')) {
      summary.push({ type: 'summary', id: `${broadId}_explore`, name: '探索与事件', des: '大地图探索点与随机事件获得', route: '/events' })
    }
    if (types.has('hidden')) {
      summary.push({ type: 'summary', id: `${broadId}_hidden`, name: '场景宝箱', des: '大地图隐藏宝箱拾取获得', route: '/hidden' })
    }
    if (types.has('exchange')) {
      summary.push({ type: 'summary', id: `${broadId}_exchange`, name: '商店兑换', des: '各类兑换商店消耗货币兑换获得', route: '/exchange' })
    }
    if (types.has('container')) {
      summary.push({ type: 'summary', id: `${broadId}_container`, name: '宝箱与礼包', des: '开启各类宝箱与补给礼包获得' })
    }
    if (types.has('activity') || types.has('signIn') || types.has('pack') || types.has('shop')) {
      summary.push({ type: 'summary', id: `${broadId}_activity`, name: '活动与商城', des: '活动奖励、通行手册与礼包等获得', route: '/activities' })
    }
    if (types.has('relicClear') || types.has('relicFirst') || types.has('relicExplore') || types.has('relicEvent')) {
      summary.push({ type: 'summary', id: `${broadId}_relic`, name: '秘境与事件', des: '亚空回廊·特异次元通关与秘境事件获得', route: '/activity-dungeons' })
    }
    if (types.has('guide')) {
      summary.push({ type: 'summary', id: `${broadId}_guide`, name: '新手引导', des: '序章新手引导战斗奖励' })
    }
    if (summary.length) {
      filteredItemSources[broadId] = summary
    }
  }

  return { searchIndex: filteredSearchIndex, itemSources: filteredItemSources }
}
