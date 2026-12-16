/**
 * 词条百科构建模块（构建期纯函数）：生成 `parsed/glossary.json`。
 *
 * 百科结构（四大核心板块）：
 * 1. 异常与状态（status）：持续伤害、控制、削弱、增益护盾、重伤与怪物异变（自动聚合施加来源与时长/频率）。
 * 2. 战斗属性（stats）：攻防基础属性、硬性上限（攻速 +300%、冷却 50%、穿透 100%）与元素抗性规则。
 * 3. 核心机制（mechanics）：技能体系、索敌打断、护盾治疗、持续伤害与濒死阵亡规则。
 * 4. 职业被动（jobs）：近卫、守护、秘术、射手、突袭、支援六大职业的专属被动机制与对应角色。
 */
import {
  STATUS_RULES,
  matchCanonicalStatus,
  resolveBuffIcon,
  isEliteBuff,
  resolveEliteEntryName,
  isCookBuff,
  isInternalBuffName,
  isPlainObject
} from './buffParser.js'
import { buildBuffSourceIndex } from './buffSourceIndex.js'
import { buildSkillLevelIndex } from './skillLevelIndex.js'
import {
  STATUS_ENCYCLOPEDIA,
  STATS_ENCYCLOPEDIA,
  MECHANICS_ENCYCLOPEDIA,
  ELITE_ENCYCLOPEDIA,
  JOB_PASSIVES_META
} from '../config/glossaryEncyclopedia.js'
import { isBlacklisted } from '../config/blacklist.js'
import { ENABLE_NIGHTMARE_TRIAL, ENABLE_SP2_DUNGEON_CONTENT } from '../config/featureFlags.js'
import { JOB_NAMES, JOB_SLUGS } from './gameMappings.js'

const isNightmareTrialBuff = buff => {
  if (!buff || typeof buff !== 'object') return false
  const id = String(buff.buffID || '').trim()
  const name = String(buff.buffName || '').trim()
  const tags = Array.isArray(buff.buffTags) ? buff.buffTags : []
  return /^nt_/i.test(id) || name.includes('噩梦试炼') || tags.some(t => String(t).includes('噩梦试炼'))
}

const isUnreleasedSp2Buff = buff => {
  if (!buff || typeof buff !== 'object') return false
  const id = String(buff.buffID || '').trim()
  return id === 'sp1_enemyBuff_slime' || /^sp2_/i.test(id)
}

export const GLOSSARY_SECTIONS = [
  { id: 'status', name: '异常与状态', desc: '持续伤害、控制、削弱、增益护盾、重伤与怪物异变等战斗状态。' },
  { id: 'stats', name: '战斗属性', desc: '角色攻防基础属性、硬性上限与元素抗性规则。' },
  { id: 'mechanics', name: '核心机制', desc: '技能体系、索敌打断、护盾治疗与濒死阵亡等战斗规则。' },
  { id: 'jobs', name: '职业被动', desc: '近卫、守护、秘术、射手、突袭、支援六大职业的专属被动机制。' }
]

const countBy = values => {
  const counts = new Map()
  for (const value of values) counts.set(value, (counts.get(value) || 0) + 1)
  return counts
}
const toSorted = counts => [...counts.entries()]
  .map(([value, count]) => ({ value, count }))
  .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'zh-Hans-CN'))

/**
 * 某个分组内的「分类」与「标签」分布。
 */
export function facetCountsForGroup(entries, groupId) {
  const scoped = (entries || []).filter(entry => !groupId || groupId === 'all' || entry.group === groupId)
  const categories = toSorted(countBy(scoped.map(entry => entry.category).filter(Boolean)))
    .map(({ value, count }) => ({ category: value, count }))
  const tags = toSorted(countBy(scoped.flatMap(entry => [...new Set(entry.tags || [])])))
    .map(({ value, count }) => ({ tag: value, count }))
  return { categories, tags }
}

/**
 * 提取持续时间文本说明
 */
function extractDurationText(buffs) {
  const nums = buffs.map(b => Number(b.buffTime || 0)).filter(t => t > 0)
  if (!nums.length) return '即时 / 永久生效'
  const hasPermanent = nums.some(t => t >= 9999)
  const regular = nums.filter(t => t < 9999)
  if (!regular.length) return '永久生效'
  const min = Math.min(...regular)
  const max = Math.max(...regular)
  const base = min === max ? `${min} 秒` : `${min} ~ ${max} 秒`
  return hasPermanent ? `${base}（部分技能为永久被动）` : base
}

/**
 * 提取结算频率说明
 */
function extractIntervalText(buffs) {
  const intervals = buffs.map(b => b.para?.spTime || b.para?.interval).filter(Boolean).map(Number).filter(n => n > 0)
  if (!intervals.length) return ''
  const min = Math.min(...intervals)
  const max = Math.max(...intervals)
  return min === max ? `每 ${min} 秒结算一次` : `每 ${min} ~ ${max} 秒结算一次`
}

/**
 * 提取伤害类型与元素
 */
function extractDamageTypeText(buffs) {
  const elements = new Set()
  const types = new Set()
  for (const b of buffs) {
    const el = b.para?.damage?.elementType
    if (el && el !== 'none') elements.add(el)
    const dt = b.para?.damage?.damageType || b.para?.damage?.muAddType
    if (dt === 'magicAtk') types.add('魔法伤害')
    else if (dt === 'phyAtk') types.add('物理伤害')
  }
  const elNames = { fire: '火属性', water: '水属性', wind: '风属性', earth: '地属性' }
  const elStr = [...elements].map(e => elNames[e] || e).join('/')
  const typeStr = [...types].join('/')
  if (!elStr && !typeStr) return ''
  return [elStr, typeStr].filter(Boolean).join(' ')
}

const emptySources = () => ({
  heroes: [], monsters: [], pets: [], items: [],
  suits: [], runes: [], affixes: [], dungeons: [], relics: [], jobs: [], roomBuffs: []
})

const stripBraces = text => String(text || '')
  .replace(/\{([^{}]+)\}/g, '$1')
  .replace(/<([^<>]+)>/g, '$1')
  .replace(/\s+/g, ' ')
  .trim()

/**
 * 聚合施加来源列表
 */
function aggregateSources(buffs, sourceIndex) {
  const heroesMap = new Map()
  const monstersMap = new Map()
  const petsMap = new Map()
  const itemsMap = new Map()
  const suitsMap = new Map()
  const runesMap = new Map()
  const affixesMap = new Map()
  const dungeonsMap = new Map()
  const relicsMap = new Map()
  const jobsMap = new Map()
  const roomBuffsMap = new Map()

  const upsert = (map, key, entry) => {
    if (!map.has(key)) map.set(key, entry)
    else if (entry.skillName && !map.get(key).skillName) map.get(key).skillName = entry.skillName
  }

  for (const buff of buffs) {
    const owners = sourceIndex.get(buff.buffID) || []
    for (const o of owners) {
      if (!o.name || isBlacklisted(o)) continue
      if (o.kind === '角色') {
        upsert(heroesMap, o.name, { id: o.id, name: o.name, icon: o.icon, skillName: o.skillName || '' })
      } else if (o.kind === '怪物') {
        upsert(monstersMap, o.name, { id: o.id, name: o.name, icon: o.icon, skillName: o.skillName || '', place: o.place || [] })
      } else if (o.kind === '魔物') {
        upsert(petsMap, o.name, { id: o.id, name: o.name, icon: o.icon, skillName: o.skillName || '' })
      } else if (o.kind === '物品') {
        upsert(itemsMap, o.name, { id: o.id, name: o.name, icon: o.icon, isEquip: Boolean(o.isEquip) })
      } else if (o.kind === '套装') {
        upsert(suitsMap, `${o.id || o.name}::${o.skillName || ''}`, {
          id: o.id, name: o.name, equipId: o.equipId || '', icon: o.icon || '', skillName: o.skillName || ''
        })
      } else if (o.kind === '符石') {
        upsert(runesMap, o.name, { id: o.id, name: o.name, icon: o.icon || '' })
      } else if (o.kind === '词缀') {
        upsert(affixesMap, o.name, { id: o.id, name: o.name, skillName: o.skillName || '' })
      } else if (o.kind === '秘境') {
        upsert(dungeonsMap, `${o.id}::${o.eventId || o.skillName || ''}`, {
          id: o.id, name: o.name, eventId: o.eventId || '', skillName: o.skillName || ''
        })
      } else if (o.kind === '遗器') {
        upsert(relicsMap, o.name, { id: o.id, name: o.name, icon: o.icon || '' })
      } else if (o.kind === '职业') {
        upsert(jobsMap, `${o.id}::${o.name}`, { id: o.id, name: o.name, skillName: o.skillName || '' })
      } else if (o.kind === '副本') {
        upsert(roomBuffsMap, o.name, { id: o.id, name: o.name, skillName: o.skillName || '' })
      }
    }
  }

  const sortByTitle = list => list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
  return {
    heroes: sortByTitle([...heroesMap.values()]),
    monsters: sortByTitle([...monstersMap.values()]),
    pets: sortByTitle([...petsMap.values()]),
    items: sortByTitle([...itemsMap.values()]),
    suits: sortByTitle([...suitsMap.values()]),
    runes: sortByTitle([...runesMap.values()]),
    affixes: sortByTitle([...affixesMap.values()]),
    dungeons: sortByTitle([...dungeonsMap.values()]),
    relics: sortByTitle([...relicsMap.values()]),
    jobs: sortByTitle([...jobsMap.values()]),
    roomBuffs: sortByTitle([...roomBuffsMap.values()])
  }
}

/**
 * 构建「职业被动」板块：严格依据 `general.json` 的 `jobPaBuffConfDes` 收录六大职业全部 9 条官方被动，
 * 并自动关联各职业当前图鉴中可见的全部角色。
 */
function buildJobPassiveEntries({ generalJson, buffData, heroJson, visibleHeroIds }) {
  const jobConf = generalJson?.jobPaBuffConfDes
  if (!isPlainObject(jobConf)) return []

  // 按职业收集图鉴可见角色
  const heroesByJob = new Map()
  const heroDatas = heroJson?.datas || heroJson || {}
  for (const [key, hero] of Object.entries(heroDatas)) {
    if (!isPlainObject(hero) || !hero.name) continue
    const id = String(hero.typeId || key || '').trim()
    if (!id) continue
    if (visibleHeroIds && !visibleHeroIds.has(id)) continue
    if (!visibleHeroIds && hero.hide) continue
    if (isBlacklisted({ id, name: hero.name })) continue
    const jobId = String(hero.job || '')
    if (!JOB_NAMES[jobId]) continue
    if (!heroesByJob.has(jobId)) heroesByJob.set(jobId, [])
    heroesByJob.get(jobId).push({ id, name: hero.name, icon: hero.icon || '', skillName: '' })
  }
  for (const list of heroesByJob.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'))
  }

  const entries = []
  const jobOrder = ['1', '2', '3', '4', '5', '6']
  for (const jobId of jobOrder) {
    const items = jobConf[jobId]
    if (!Array.isArray(items) || !items.length) continue
    const jobName = JOB_NAMES[jobId] || `职业${jobId}`
    const jobSlug = JOB_SLUGS[jobId] || 'zs'
    const icon = `/images/HeroBagPanel/class_icon_s_${jobSlug}.webp`
    const jobHeroes = (heroesByJob.get(jobId) || []).map(h => ({ ...h }))

    for (const item of items) {
      if (!isPlainObject(item)) continue
      const buffId = String(item.buff || '').trim()
      const buff = buffId ? buffData[buffId] : null
      const name = String(buff?.buffName || item.name || '').trim()
      if (!name) continue
      const summary = stripBraces(buff?.buffDes || item.des)
      if (!summary) continue
      const meta = JOB_PASSIVES_META[buffId] || JOB_PASSIVES_META[name] || {}
      const rules = [
        { label: '所属职业', value: `${jobName}职业专属被动` },
        ...(meta.rules || [])
      ]
      const sources = emptySources()
      sources.heroes = jobHeroes.map(h => ({ ...h, skillName: name }))

      entries.push({
        id: buffId ? `job_${buffId}` : `job_${jobId}_${name}`,
        name,
        group: 'jobs',
        category: jobName,
        icon,
        tags: [...new Set(meta.tags || [])],
        summary,
        rules,
        sources,
        buffCount: buff ? 1 : 0
      })
    }
  }
  return entries
}

export function buildGlossaryData({
  buffJson, heroJson, petJson, monJson, skillJson, skillTriggerJson, itemJson, heroSkillUpgradeJson, fileMonJson, monstersJson,
  equipSuitJson, equipEnchantJson, equipGlobalConfigJson,
  relicDungeonInfoJson, relicDungeonEventsJson, activityListJson, relicInfoJson,
  generalJson, battleBuffCardJson,
  // 三张图鉴的可见 id（见 `scripts/parse/glossary.mjs`）。传了就只保留图鉴里点得开的来源。
  visibleHeroIds, visiblePetIds, visibleMonsterIds
} = {}) {
  const buffData = buffJson || {}
  const sourceIndex = buildBuffSourceIndex({
    buffJson: buffData, heroJson, petJson, monJson, skillJson, skillTriggerJson, itemJson, fileMonJson, monstersJson,
    equipSuitJson, equipEnchantJson, equipGlobalConfigJson,
    relicDungeonInfoJson, relicDungeonEventsJson, activityListJson, relicInfoJson,
    generalJson, battleBuffCardJson,
    visibleHeroIds, visiblePetIds, visibleMonsterIds
  })
  const levelIndex = buildSkillLevelIndex({ skillJson, buffJson: buffData, heroSkillUpgradeJson })

  // 1. 按 STATUS_RULES 自动聚合匹配的 buff
  const statusBuckets = new Map()
  for (const rule of STATUS_RULES) {
    statusBuckets.set(rule.id, [])
  }

  const eliteByName = new Map()

  for (const buff of Object.values(buffData)) {
    if (!isPlainObject(buff) || buff.show === false) continue
    const id = String(buff.buffID || '').trim()
    const name = String(buff.buffName || '').trim()
    if (!name || isCookBuff(buff) || isInternalBuffName(name)) continue
    if (/^zhuxian/i.test(id)) continue
    if (!ENABLE_NIGHTMARE_TRIAL && isNightmareTrialBuff(buff)) continue
    if (!ENABLE_SP2_DUNGEON_CONTENT && isUnreleasedSp2Buff(buff)) continue

    // 精英怪与秘境异变
    if (isEliteBuff(buff)) {
      const entryName = resolveEliteEntryName(buff)
      if (!eliteByName.has(entryName)) eliteByName.set(entryName, [])
      eliteByName.get(entryName).push(buff)
      continue
    }

    const hit = matchCanonicalStatus(buff)
    if (hit && statusBuckets.has(hit.id)) {
      statusBuckets.get(hit.id).push(buff)
    }
  }

  // 2. 组装「异常与状态」词条
  const statusEntries = []
  for (const rule of STATUS_RULES) {
    const buffs = statusBuckets.get(rule.id) || []
    const enc = STATUS_ENCYCLOPEDIA[rule.id] || {
      name: rule.name,
      category: rule.category,
      summary: `${rule.name}状态，在战斗中产生相应的战术影响。`,
      defaultTags: [rule.category, '战斗状态'],
      defaultRules: []
    }

    const iconBuff = buffs.find(b => b.buffIcon)
    const icon = iconBuff ? resolveBuffIcon(iconBuff.buffIcon) : ''

    // 动态提取特征：仅对持续伤害及急冻输出「伤害类型」，避免定身/嘲讽/护盾被附带伤害污染
    const isDamageStatus = rule.category === '持续伤害' || rule.id === 'jidong'
    const durText = extractDurationText(buffs)
    const intervalText = extractIntervalText(buffs)
    const dmgTypeText = isDamageStatus ? extractDamageTypeText(buffs) : ''

    const rules = []
    if (durText) rules.push({ label: '持续时间', value: durText })
    if (intervalText) rules.push({ label: '结算频率', value: intervalText })
    if (dmgTypeText) rules.push({ label: '伤害类型', value: dmgTypeText })

    for (const r of (enc.defaultRules || [])) {
      if (!rules.some(item => item.label === r.label)) {
        rules.push(r)
      }
    }

    const sources = aggregateSources(buffs, sourceIndex)

    statusEntries.push({
      id: rule.id,
      name: enc.name || rule.name,
      group: 'status',
      category: enc.category || rule.category,
      icon,
      tags: [...new Set((enc.defaultTags || []).filter(t => t && t !== (enc.category || rule.category)))],
      summary: enc.summary,
      rules,
      sources,
      buffCount: buffs.length
    })
  }

  // 2.5 并入战斗倒地核心状态「重伤」（当前 general.json 配置 onlyHelpOnce=true，「轻伤」不触发）
  const hardNearDeadEnc = STATUS_ENCYCLOPEDIA.hardNearDead
  if (hardNearDeadEnc) {
    const rawHard = buffData.hardNearDead
    statusEntries.push({
      id: 'hardNearDead',
      name: hardNearDeadEnc.name,
      group: 'status',
      category: hardNearDeadEnc.category,
      icon: rawHard?.buffIcon ? resolveBuffIcon(rawHard.buffIcon) : '',
      tags: [...new Set((hardNearDeadEnc.defaultTags || []).filter(t => t && t !== hardNearDeadEnc.category))],
      summary: hardNearDeadEnc.summary,
      rules: hardNearDeadEnc.defaultRules || [],
      sources: emptySources(),
      buffCount: rawHard ? 1 : 0
    })
  }

  // 3. 组装精英怪与秘境异变状态
  for (const [name, buffs] of eliteByName) {
    const enc = ELITE_ENCYCLOPEDIA?.[name]
    const iconBuff = buffs.find(b => b.buffIcon)
    const icon = iconBuff ? resolveBuffIcon(iconBuff.buffIcon) : ''
    const des = enc?.summary || buffs.find(b => b.buffDes)?.buffDes || '精英怪物携带的异变特质，强化怪物的战斗能力。'
    const sources = aggregateSources(buffs, sourceIndex)
    statusEntries.push({
      id: `elite_${name}`,
      name,
      group: 'status',
      category: '怪物异变',
      icon,
      tags: enc?.defaultTags || ['怪物特质', '异变'],
      summary: des,
      rules: enc?.defaultRules || [
        { label: '特质类型', value: '精英首领常驻被动' },
        { label: '生效机制', value: '怪物入场即生效，无法被驱散' }
      ],
      sources,
      buffCount: buffs.length
    })
  }

  // 4. 组装「战斗属性」与「核心机制」
  const statsEntries = STATS_ENCYCLOPEDIA.map(item => ({
    ...item,
    icon: '',
    sources: emptySources()
  }))

  const mechanicsEntries = MECHANICS_ENCYCLOPEDIA.map(item => ({
    ...item,
    icon: '',
    sources: emptySources()
  }))

  // 5. 组装「职业被动」（六大职业 9 条官方被动）
  const jobEntries = buildJobPassiveEntries({ generalJson, buffData, heroJson, visibleHeroIds })

  const allEntries = [...statusEntries, ...statsEntries, ...mechanicsEntries, ...jobEntries]

  // 分组统计
  const groupCounts = countBy(allEntries.map(e => e.group))
  const sections = GLOSSARY_SECTIONS.map(sec => ({
    ...sec,
    count: groupCounts.get(sec.id) || 0
  }))

  return {
    meta: {
      skillLevelCap: levelIndex.cap,
      totalBuffs: Object.keys(buffData).length,
      entries: allEntries.length
    },
    sections,
    // 兼容字段
    groups: sections,
    entries: allEntries,
    buffs: allEntries
  }
}
