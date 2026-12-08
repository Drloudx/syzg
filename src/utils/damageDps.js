/**
 * 通用 DPS 循环、属性边际收益权重与 A/B 方案对比引擎。
 *
 * 复用 `damageCalculator.js`（1.7.15 八步伤害结算）、`damageEffects.js`（魔物/套装/词条特效）
 * 与 `heroStarsDamage.js`（全角色星阶技能）逐技能独立判定生效乘区后按攻速与有效冷却合成 DPS。
 */

import { calculateSkillDamage } from './damageCalculator.js'
import {
  aggregateDamageEffects,
  checkEffectHpCondition,
  computeEffectUptime,
  computeMistRotationStats,
  EFFECT_UPTIME_RULES,
  getEquipTierEntry,
} from './damageEffects.js'
import { evaluateSkillDotSummary, evaluateSkillSummons } from './damageDoTAndSummons.js'
import { applyStarTransformsToSkill, calculateHeroStarEffects } from './heroStarsDamage.js'

const VALID_ELEMENTS = ['fire', 'water', 'wind', 'earth']
const ELEMENT_NAMES = { fire: '火', water: '水', wind: '风', earth: '地' }

export const DEFAULT_ROTATION_DURATION_SEC = 30
export const DEFAULT_SKILL_CAST_LOSS_SEC = 0.5
export const DEFAULT_PASSIVE_INTERVAL_SEC = 4
export const ATK_SPEED_ADD_CAP_PCT = 300
export const COOLDOWN_CAP_PCT = 50

/**
 * 全角色无显式冷却（cd = 0）伤害被动的触发规则表。
 * 除明确依赖受击频率的条目（manualInterval）外，均在循环中按攻速/技能次数/固定周期自动推算触发频率。
 */
export const PASSIVE_TRIGGER_RULES = {
  '01904': { kind: 'everyNormalAttacks', every: 3, label: '每3次普攻触发' },
  '04304': { kind: 'everyNormalAttacks', every: 4, label: '每4次普攻触发' },
  '05504': { kind: 'everyNormalAttacks', every: 5, label: '每5次普攻触发' },
  '02504': { kind: 'everyNormalAttacks', every: 6, label: '每6次普攻触发' },
  '01204': { kind: 'everyNormalAttacks', every: 6, label: '每6次普攻触发' },
  '03104': { kind: 'everyNormalAttacks', every: 5, dotDurationSec: 3, label: '每5次普攻触发' },
  '02704': { kind: 'everyNormalAttacks', every: 1, label: '随每次普攻触发' },
  '04704': { kind: 'everyNormalAttacks', every: 1, label: '随每次普攻触发' },
  '06404': { kind: 'stackFromNormalAndSkillHits', threshold: 5, label: '普攻/技能叠5层触发' },
  '04504': { kind: 'stackFromNormalAndSkillHits', threshold: 5, label: '普攻/技能叠5层触发' },
  '03004': { kind: 'fixedInterval', intervalSec: 8, label: '固定每8s触发' },
  '06904': { kind: 'fixedInterval', intervalSec: 5, requireAttack: true, label: '常驻DoT · 5s/轮' },
  '03404': { kind: 'perActiveSkillCast', label: '每次放技能触发' },
  '02604': { kind: 'normalProb', prob: 0.4, label: '普攻40%概率触发' },
  '00804': { kind: 'normalCritDot', dotDurationSec: 5, label: '暴击触发 · 5s灼烧' },
  '03304': { kind: 'manualInterval', defaultIntervalSec: 6, minIntervalSec: 0.5, label: '每受击5次触发(可调间隔)' },
  '04104': { kind: 'manualInterval', defaultIntervalSec: 6, minIntervalSec: 4, label: '受击反击 · 4s冷却(可调间隔)' },
  '06604': { kind: 'manualInterval', defaultFromNormalEvery: 5, minIntervalSec: 0.5, label: '受击/普攻叠5层(可调间隔)' },
}

/**
 * 按 UnitAttribute.AtkSpeed (326-345) 计算有效攻速与普攻间隔。
 * 游戏内 AtkSpeedAdd 封顶 +300%（最多基础攻速的 4 倍）。
 */
export function calcEffectiveAtkSpeed(baseAtkSpeed = 0.7, atkSpeedAddPct = 0) {
  const base = Math.max(0.05, Number(baseAtkSpeed) || 0.7)
  const rawAddPct = Number(atkSpeedAddPct) || 0
  const cappedAddPct = Math.min(ATK_SPEED_ADD_CAP_PCT, rawAddPct)
  const effectiveAtkSpeed = Math.max(0.05, base * (1 + cappedAddPct / 100))
  return {
    baseAtkSpeed: base,
    rawAddPct,
    cappedAddPct,
    isCapped: rawAddPct > ATK_SPEED_ADD_CAP_PCT,
    effectiveAtkSpeed,
    attackInterval: 1 / effectiveAtkSpeed,
  }
}

/**
 * 按 CombatPanel.cs:6303 与 UnitAttribute.coolDown (358-367) 计算技能有效冷却。
 * 游戏内 coolDown 上限 50%。
 */
export function calcEffectiveCooldown(baseCd = 0, coolDownPct = 0) {
  const rawCd = Math.max(0, Number(baseCd) || 0)
  const rawCoolDownPct = Number(coolDownPct) || 0
  const cappedCoolDownPct = Math.min(COOLDOWN_CAP_PCT, rawCoolDownPct)
  const effectiveCd = rawCd > 0 ? Math.max(0.1, rawCd * (1 - cappedCoolDownPct / 100)) : 0
  return {
    baseCd: rawCd,
    rawCoolDownPct,
    cappedCoolDownPct,
    isCapped: rawCoolDownPct > COOLDOWN_CAP_PCT,
    effectiveCd,
  }
}

/**
 * 判断技能在指定等级下是否包含任何有效直伤段。
 */
export function skillHasDamageSegments(skill, levelIndex = 0) {
  if (!skill?.segments?.length) return false
  const lv = skill.levels?.[levelIndex] || skill.levels?.[0]
  return skill.segments.some((_, idx) => {
    const pair = lv?.segments?.[idx]
    return pair && (Number(pair[0]) > 0 || Number(pair[1]) > 0)
  })
}

/**
 * 读取技能的主伤害类型与主元素属性。
 */
export function getSkillPrimaryProfile(skill) {
  const seg0 = skill?.segments?.[0]
  const damageType = seg0?.damageType === 'magicAtk' ? 'magicAtk' : 'phyAtk'
  const rawEl = seg0?.elementType
  const elementType = VALID_ELEMENTS.includes(rawEl) ? rawEl : 'none'
  return {
    form: skill?.form || 'skill',
    damageType,
    elementType,
  }
}

/**
 * 统一评估单名角色某一个技能/被动在当前面板、星阶与特效下的单次结算结果。
 * 单发结果卡片与全循环 DPS 共用此函数，避免重复组装攻击/目标参数。
 */
export function evaluateHeroAbility({
  hero,
  skill,
  levelIndex = 0,
  atk = {},
  tgt = {},
  effectsCatalog = {},
  effectState = {},
  starSelection = {},
  allowCritOverride,
  needFloatOverride,
  effectUptimeMap = null,
  starUptimeMap = null,
  forceRealCritOverride = undefined,
} = {}) {
  if (!hero || !skill) {
    return {
      skill: skill || null,
      activeEffects: null,
      starEffects: null,
      result: {
        allowCrit: false,
        needFloat: false,
        critChance: 0,
        noCrit: { min: 0, mid: 0, max: 0 },
        crit: { min: 0, mid: 0, max: 0 },
        expected: 0,
        segments: [],
      },
    }
  }

  const ctx = {
    ...getSkillPrimaryProfile(skill),
    selfHpPct: atk.selfHpPct,
    targetHpPct: tgt.targetHpPct,
    starUptimeMap,
  }
  const eff = aggregateDamageEffects(effectsCatalog, effectState, ctx, { uptimeMap: effectUptimeMap })
  const se = calculateHeroStarEffects(hero, starSelection, skill, ctx)
  const transformedSkill = applyStarTransformsToSkill(skill, levelIndex, se)

  const dType = ctx.damageType
  const elKey = ctx.elementType
  const elemAddMap = atk.unitElemDamAddPct || {}

  const attackerInput = {
    level: atk.level,
    phyAtk: (Number(atk.phyAtk) || 0) * (1 + eff.phyAtkPct + se.phyAtkPct),
    magicAtk: (Number(atk.magicAtk) || 0) * (1 + eff.magicAtkPct + se.magicAtkPct),
    maxHp: atk.maxHp,
    crit: (Number(atk.crit) || 0) + eff.crit + se.crit,
    critDam: Number(atk.critDam ?? 155) + eff.critDam + se.critDam,
    phyAtkPen: (Number(atk.phyAtkPenPct) || 0) / 100,
    magicAtkPen: (Number(atk.magicAtkPenPct) || 0) / 100,
    normalAtkPhyPen: (Number(atk.normalAtkPhyPenPct) || 0) / 100,
    normalAtkMagPen: (Number(atk.normalAtkMagPenPct) || 0) / 100,
    ignoreDef: (Number(atk.ignoreDefPct) || 0) / 100,
    floatMin: hero.floatMin,
    floatMax: hero.floatMax,
    damAddPhy: (dType === 'phyAtk' ? (Number(atk.damAddZone1Pct) || 0) / 100 : 0) + eff.damAddPhy + se.damAddPhy,
    damAddMagic: (dType === 'magicAtk' ? (Number(atk.damAddZone1Pct) || 0) / 100 : 0) + eff.damAddMagic + se.damAddMagic,
    damAddElement: {
      fire: (eff.damAddElement?.fire || 0) + (se.damAddElement?.fire || 0),
      water: (eff.damAddElement?.water || 0) + (se.damAddElement?.water || 0),
      wind: (eff.damAddElement?.wind || 0) + (se.damAddElement?.wind || 0),
      earth: (eff.damAddElement?.earth || 0) + (se.damAddElement?.earth || 0),
    },
    tagDamAdd: eff.tagDamAdd + se.tagDamAdd,
    unitAtkDamAdd: (Number(atk.unitAtkDamAddPct) || 0) / 100 + eff.unitAtkDamAdd + se.unitAtkDamAdd,
    unitPhyDamAdd: (Number(atk.unitPhyDamAddPct) || 0) / 100 + eff.unitPhyDamAdd + se.unitPhyDamAdd,
    unitMagicDamAdd: (Number(atk.unitMagicDamAddPct) || 0) / 100 + eff.unitMagicDamAdd + se.unitMagicDamAdd,
    unitNormalDamAdd: (Number(atk.unitNormalDamAddPct) || 0) / 100 + eff.unitNormalDamAdd + se.unitNormalDamAdd,
    unitSkillDamAdd: (Number(atk.unitSkillDamAddPct) || 0) / 100 + eff.unitSkillDamAdd + se.unitSkillDamAdd,
    unitElemDamAdd: {
      fire: (Number(elemAddMap.fire) || 0) / 100 + eff.unitElemDamAdd.fire + (se.unitElemDamAdd?.fire || 0),
      water: (Number(elemAddMap.water) || 0) / 100 + eff.unitElemDamAdd.water + (se.unitElemDamAdd?.water || 0),
      wind: (Number(elemAddMap.wind) || 0) / 100 + eff.unitElemDamAdd.wind + (se.unitElemDamAdd?.wind || 0),
      earth: (Number(elemAddMap.earth) || 0) / 100 + eff.unitElemDamAdd.earth + (se.unitElemDamAdd?.earth || 0),
    },
    spRelicSkillDmgAdd: (Number(atk.spRelicSkillDmgAddPct) || 0) / 100,
    extraEventMult: (Number(atk.extraEventMult) || 1) * eff.extraEventMult * se.extraEventMult,
    realDam: Boolean(atk.realDam),
    realCrit: Boolean(atk.realCrit || se.realCrit || (typeof forceRealCritOverride === 'boolean' ? forceRealCritOverride : eff.realCrit)),
  }

  const targetInput = {
    level: tgt.level,
    phyDef: (Number(tgt.phyDef) || 0) * Math.max(0, 1 + eff.tgtPhyDefPct + se.tgtPhyDefPct),
    magicDef: (Number(tgt.magicDef) || 0) * Math.max(0, 1 + eff.tgtMagicDefPct + se.tgtMagicDefPct),
    critRes: tgt.critRes,
    damResPhy: dType === 'phyAtk' ? (Number(tgt.damResTypePct) || 0) / 100 : 0,
    damResMagic: dType === 'magicAtk' ? (Number(tgt.damResTypePct) || 0) / 100 : 0,
    damResElement: elKey !== 'none' ? { [elKey]: (Number(tgt.damResElementPct) || 0) / 100 } : {},
    unitDamageAdd: (Number(tgt.unitDamageAddPct) || 0) / 100 + se.unitDamageAdd,
    unitBeHitSkillDamAdd: (Number(tgt.unitBeHitSkillDamAddPct) || 0) / 100,
    unitPhyRes: dType === 'phyAtk' ? (Number(tgt.unitTypeResPct) || 0) / 100 : 0,
    unitMagicRes: dType === 'magicAtk' ? (Number(tgt.unitTypeResPct) || 0) / 100 : 0,
    unitElemRes: elKey !== 'none' ? { [elKey]: (Number(tgt.unitElemResPct) || 0) / 100 } : {},
  }

  const resolvedAllowCrit = typeof allowCritOverride === 'boolean'
    ? Boolean(allowCritOverride || se.allowCritOverrideFromStar)
    : undefined

  const result = calculateSkillDamage({
    attacker: attackerInput,
    target: targetInput,
    skill: transformedSkill,
    levelIndex,
    allowCritOverride: resolvedAllowCrit,
    needFloatOverride: typeof needFloatOverride === 'boolean' ? needFloatOverride : undefined,
  })

  const lvData = transformedSkill?.levels?.[levelIndex] || transformedSkill?.levels?.[0]
  const cdInfo = calcEffectiveCooldown(Number(lvData?.cd || 0), (Number(atk.coolDownPct) || 0) + (se.coolDownPct || 0))
  const effectiveCdWithStars = cdInfo.effectiveCd > 0 ? Math.max(0.1, cdInfo.effectiveCd * (se.skillCdMult || 1)) : 0

  const dotSummary = evaluateSkillDotSummary({
    skill: transformedSkill,
    baseResult: result,
    attackerInput,
    targetInput,
    needFloat: result.needFloat,
  })

  const sm = se.summonMods || {}
  const summonResults = evaluateSkillSummons({
    skill: transformedSkill,
    levelIndex,
    atk,
    tgt,
    effPhyAtkPct: eff.phyAtkPct + se.phyAtkPct,
    effMagicAtkPct: eff.magicAtkPct + se.magicAtkPct,
    effTgtPhyDefPct: eff.tgtPhyDefPct + se.tgtPhyDefPct,
    effTgtMagicDefPct: eff.tgtMagicDefPct + se.tgtMagicDefPct,
    effTgtUnitDamageAdd: se.unitDamageAdd || 0,
    effectiveCd: effectiveCdWithStars,
    summonMods: {
      summonUnitAtkDamAdd: (eff.summonUnitAtkDamAdd || 0) + (sm.summonUnitAtkDamAdd || 0),
      summonPhyAtkPct: sm.summonPhyAtkPct || 0,
      summonMagicAtkPct: sm.summonMagicAtkPct || 0,
      summonAtkSpeedPct: sm.summonAtkSpeedPct || 0,
      summonInheritAtkAdd: sm.summonInheritAtkAdd || 0,
      summonDurtimeAdd: sm.summonDurtimeAdd || 0,
      summonExtraCount: sm.summonExtraCount || 0,
      expiryBlasts: sm.expiryBlasts || [],
      extraSkills: sm.extraSkills || [],
    },
  })

  return {
    skill: transformedSkill,
    activeEffects: eff,
    starEffects: se,
    result,
    dotSummary,
    summonResults,
  }
}

function resolveSelectedEquipDescriptors(effectsCatalog = {}, effectState = {}) {
  const equips = Array.isArray(effectsCatalog?.equips) ? effectsCatalog.equips : []
  const equipStacks = effectState?.equipStacks || {}
  const list = []
  const seen = new Set()
  for (const rawId of effectState?.equipIds || []) {
    const mistMatch = /^equip_sp0101_(\d+)$/.exec(String(rawId))
    const id = mistMatch ? 'equip_sp0101' : rawId
    if (seen.has(id)) continue
    seen.add(id)
    const eq = equips.find((e) => e.id === id)
    if (!eq) continue
    const tierLevel = eq.levels?.length
      ? Number(equipStacks[id] ?? equipStacks[rawId] ?? (mistMatch ? Number(mistMatch[1]) : eq.defaultLevel) ?? 4)
      : null
    const stacks = eq.levels?.length
      ? 1
      : Math.max(1, Math.min(eq.maxStacks || 1, Number(equipStacks[id] || eq.defaultStacks || 1)))
    list.push({ eq, id, stacks, tierLevel })
  }
  return list
}

function buildEquipExtraEval({
  eq,
  extra,
  hero,
  atk,
  tgt,
  effectsCatalog,
  effectState,
  starSelection,
  normalSkill = null,
  normalLvIdx = 0,
}) {
  if (extra.kind === 'critEchoNormal') {
    if (!normalSkill) return null
    const lvData = normalSkill.levels?.[normalLvIdx] || normalSkill.levels?.[0]
    const scale = Number(extra.multiplierScale) || 0.5
    const scaledSegments = (lvData?.segments || []).map((pair) => [
      (Number(pair?.[0]) || 0) * scale,
      (Number(pair?.[1]) || 0) * scale,
    ])
    const syntheticSkill = {
      id: `eq::${eq.id}`,
      name: eq.name,
      form: extra.form || 'normalAtk',
      segments: normalSkill.segments || [],
      levels: [{ segments: scaledSegments }],
    }
    return evaluateHeroAbility({
      hero,
      skill: syntheticSkill,
      levelIndex: 0,
      atk,
      tgt,
      effectsCatalog,
      effectState,
      starSelection,
      allowCritOverride: Boolean(extra.allowCrit),
      needFloatOverride: false,
    })
  }

  const syntheticSkill = {
    id: `eq::${eq.id}`,
    name: eq.name,
    form: extra.form || 'buff',
    segments: [{
      damageType: extra.damageType || 'phyAtk',
      elementType: extra.elementType || 'none',
      scaling: extra.scaling || extra.damageType || 'phyAtk',
    }],
    levels: [{ segments: [[Number(extra.multiplier) || 0, 0]] }],
  }
  return evaluateHeroAbility({
    hero,
    skill: syntheticSkill,
    levelIndex: 0,
    atk,
    tgt,
    effectsCatalog,
    effectState,
    starSelection,
    allowCritOverride: Boolean(extra.allowCrit),
    needFloatOverride: false,
    forceRealCritOverride: extra.form === 'normalAtk' ? undefined : false,
  })
}

/**
 * 评估当前单发查看的技能/普攻会触发的装备额外伤害段预期值（供单发卡片提示展示）。
 */
export function evaluateAbilityExtraEquipHits({
  hero,
  skill,
  levelIndex = 0,
  atk = {},
  tgt = {},
  effectsCatalog = {},
  effectState = {},
  starSelection = {},
  evaluatedActive = null,
} = {}) {
  if (!hero || !skill) return []
  const descriptors = resolveSelectedEquipDescriptors(effectsCatalog, effectState)
  const form = skill.form || 'skill'
  const out = []

  for (const { eq } of descriptors) {
    const extra = eq.extraAttack
    if (!extra) continue
    if (extra.kind === 'critEchoNormal' || extra.kind === 'perNormalAtk' || extra.kind === 'everyNormalAttacks' || extra.kind === 'normalProbDot') {
      if (form !== 'normalAtk') continue
      const ev = buildEquipExtraEval({
        eq,
        extra,
        hero,
        atk,
        tgt,
        effectsCatalog,
        effectState,
        starSelection,
        normalSkill: evaluatedActive?.skill || skill,
        normalLvIdx: levelIndex,
      })
      if (!ev) continue
      const rawExpected = ev.result.expected
      if (extra.kind === 'critEchoNormal') {
        const critP = Math.max(0, Math.min(1, evaluatedActive?.result?.critChance || 0))
        out.push({
          id: eq.id,
          name: eq.name,
          singleExpected: rawExpected,
          weightedExpected: rawExpected * critP,
          note: `暴击时触发 +${Math.round(rawExpected)}（按 ${Math.round(critP * 100)}% 暴击折算 +${Math.round(rawExpected * critP)}/刀）`,
        })
      } else if (extra.kind === 'perNormalAtk') {
        out.push({
          id: eq.id,
          name: eq.name,
          singleExpected: rawExpected,
          weightedExpected: rawExpected,
          note: `每刀普攻附带 +${Math.round(rawExpected)}`,
        })
      } else if (extra.kind === 'everyNormalAttacks') {
        const avg = rawExpected / Math.max(1, extra.every)
        out.push({
          id: eq.id,
          name: eq.name,
          singleExpected: rawExpected,
          weightedExpected: avg,
          note: `每${extra.every}次普攻触发 +${Math.round(rawExpected)}（均摊 +${Math.round(avg)}/刀）`,
        })
      } else if (extra.kind === 'normalProbDot') {
        const ticks = Math.max(1, Math.round((extra.durationSec || 5) / Math.max(0.1, extra.tickSec || 1)))
        out.push({
          id: eq.id,
          name: eq.name,
          singleExpected: rawExpected * ticks,
          weightedExpected: rawExpected * ticks * (extra.prob || 0.2),
          note: `${Math.round((extra.prob || 0.2) * 100)}%概率触发 ${ticks}跳总伤 +${Math.round(rawExpected * ticks)}（${extra.cdSec}s CD）`,
        })
      }
    } else if (extra.kind === 'everySkills' && form === 'skill') {
      const ev = buildEquipExtraEval({
        eq,
        extra,
        hero,
        atk,
        tgt,
        effectsCatalog,
        effectState,
        starSelection,
      })
      if (!ev) continue
      const rawExpected = ev.result.expected
      out.push({
        id: eq.id,
        name: eq.name,
        singleExpected: rawExpected,
        weightedExpected: rawExpected / Math.max(1, extra.every),
        note: `每${extra.every}次技能触发 +${Math.round(rawExpected)}（均摊 +${Math.round(rawExpected / Math.max(1, extra.every))}/次）`,
      })
    }
  }
  return out
}

/**
 * 计算整名角色在「自动稳态循环」或「自定义爆发轴」下的综合 DPS 与伤害构成占比。
 */
export function calculateHeroDpsRotation({
  hero,
  atk = {},
  tgt = {},
  effectsCatalog = {},
  effectState = {},
  starSelection = {},
  skillLevelMap = {},
  rotationConfig = {},
} = {}) {
  const equipDescriptors = resolveSelectedEquipDescriptors(effectsCatalog, effectState)
  const quickShadowDesc = equipDescriptors.find((d) => d.id === 'equip_015') || null
  const mistDesc = equipDescriptors.find((d) => d.id === 'equip_sp0101') || null

  const abilityConfigsEarly = rotationConfig.abilities || {}
  const normalRawEarly = Array.isArray(hero?.skills) ? hero.skills.find((s) => s.form === 'normalAtk') : null
  const normalEnabledEarly = Boolean(normalRawEarly) && abilityConfigsEarly[normalRawEarly.id]?.enabled !== false
  const quickShadowSpeedPct = (quickShadowDesc && normalEnabledEarly)
    ? (Number(quickShadowDesc.eq?.mods?.atkSpeedPct) || 4) * quickShadowDesc.stacks
    : 0

  const globalStarEffects = hero
    ? calculateHeroStarEffects(hero, starSelection, null, {
        targetHpPct: tgt.targetHpPct,
        selfHpPct: atk.selfHpPct,
        form: 'skill',
      })
    : {
        atkSpeedAddPct: 0,
        coolDownPct: 0,
        skillCdMult: 1,
        atkSpeedBuffs: [],
        normalEveryCooldownCuts: [],
        periodicHalfCdIntervalSec: 0,
        skillResetHooks: [],
        domainBuffs: [],
        starProcs: [],
      }

  const starBaseAtkSpeedPct = globalStarEffects.atkSpeedAddPct || 0
  const starCoolDownPct = globalStarEffects.coolDownPct || 0
  const starCdMult = globalStarEffects.skillCdMult || 1

  let atkSpeedInfo = calcEffectiveAtkSpeed(
    hero?.baseAtkSpeed ?? 0.7,
    (Number(atk.atkSpeedAddPct) || 0) + quickShadowSpeedPct + starBaseAtkSpeedPct,
  )
  const coolDownInfo = calcEffectiveCooldown(10, (Number(atk.coolDownPct) || 0) + starCoolDownPct)

  const uptimeMode = rotationConfig.uptimeMode === 'peak' ? 'peak' : 'realistic'

  if (!hero) {
    return {
      mode: 'auto',
      uptimeMode,
      uptimeSummary: [],
      durationSec: DEFAULT_ROTATION_DURATION_SEC,
      skillCastLossSec: DEFAULT_SKILL_CAST_LOSS_SEC,
      atkSpeedInfo,
      coolDownInfo,
      normalWindowSec: 0,
      totalDamage: 0,
      totalDps: 0,
      normalDps: 0,
      skillDps: 0,
      talentDps: 0,
      summonDps: 0,
      equipDps: 0,
      entries: [],
    }
  }

  const mode = rotationConfig.mode === 'custom' ? 'custom' : 'auto'
  const durationSec = Math.max(1, Number(rotationConfig.durationSec) || DEFAULT_ROTATION_DURATION_SEC)
  const skillCastLossSec = Math.max(0, Math.min(5, Number(rotationConfig.skillCastLossSec ?? DEFAULT_SKILL_CAST_LOSS_SEC)))
  const abilityConfigs = rotationConfig.abilities || {}

  const rawAbilities = [
    ...(Array.isArray(hero.skills) ? hero.skills : []).map((sk, idx) => ({
      sk,
      category: sk.form === 'normalAtk' ? 'normal' : 'skill',
      abilityIndex: idx,
    })),
    ...(Array.isArray(hero.talentSkills) ? hero.talentSkills : []).map((sk, idx) => ({
      sk,
      category: 'talent',
      abilityIndex: (hero.skills?.length || 0) + idx,
    })),
  ]

  const computeSummonBonusDamage = (sumSpec, sumCycleCd, parentCasts = 0) => {
    if (!sumSpec) return 0
    if (mode === 'auto') {
      const blast = (sumSpec.expiryBlastPerUnit > 0 && sumCycleCd > 0)
        ? (durationSec / sumCycleCd) * sumSpec.count * sumSpec.expiryBlastPerUnit
        : 0
      const nextUptime = (sumSpec.durtime > 0 && sumCycleCd > 0)
        ? Math.min(1, sumSpec.durtime / sumCycleCd)
        : (sumSpec.uptimeRatio ?? 1)
      const baseUptime = sumSpec.uptimeRatio || 1
      const scaledExtraDps = baseUptime > 0
        ? (sumSpec.extraSkillDps || 0) * (nextUptime / baseUptime)
        : (sumSpec.extraSkillDps || 0)
      return blast + scaledExtraDps * durationSec
    }
    return parentCasts * sumSpec.count * ((sumSpec.expiryBlastPerUnit || 0) + (sumSpec.extraSkillSinglePerUnit || 0))
  }

  let castTimeLoss = 0
  const staged = []

  for (const { sk, category, abilityIndex } of rawAbilities) {
    const maxIdx = Math.max(0, (sk.levels?.length || 1) - 1)
    const lvIdx = Number.isInteger(skillLevelMap[sk.id])
      ? Math.max(0, Math.min(maxIdx, skillLevelMap[sk.id]))
      : maxIdx

    const evaluated = evaluateHeroAbility({
      hero,
      skill: sk,
      levelIndex: lvIdx,
      atk,
      tgt,
      effectsCatalog,
      effectState,
      starSelection,
    })

    const hasDirectDamage = skillHasDamageSegments(evaluated.skill, lvIdx)
    const dotSum = evaluated.dotSummary
    const hasDamage = hasDirectDamage || Boolean(dotSum?.extraDotResults?.length)
    const singleCastExpected = dotSum?.hasDot ? dotSum.fullExpected : evaluated.result.expected

    const lvData = evaluated.skill?.levels?.[lvIdx] || evaluated.skill?.levels?.[0]
    const baseCd = Number(lvData?.cd || 0)
    const cdRawInfo = calcEffectiveCooldown(baseCd, (Number(atk.coolDownPct) || 0) + starCoolDownPct)
    const baseEffCd = cdRawInfo.effectiveCd > 0 ? Math.max(0.1, cdRawInfo.effectiveCd * starCdMult) : 0
    const cdInfo = { ...cdRawInfo, effectiveCd: baseEffCd }
    const cfg = abilityConfigs[sk.id] || {}
    const enabled = hasDamage && cfg.enabled !== false

    let casts = 0
    let intervalSec = cdInfo.effectiveCd

    if (category === 'skill') {
      if (mode === 'auto') {
        casts = enabled && cdInfo.effectiveCd > 0 ? durationSec / cdInfo.effectiveCd : 0
        castTimeLoss += casts * skillCastLossSec
      } else {
        casts = enabled ? Math.max(0, Number(cfg.customCasts ?? 1)) : 0
      }
    } else if (category === 'talent') {
      const dotInterval = dotSum?.buffDurationSec > 0 ? dotSum.buffDurationSec : 0
      const fallbackInterval = baseCd > 0
        ? cdInfo.effectiveCd
        : (dotInterval || DEFAULT_PASSIVE_INTERVAL_SEC)
      intervalSec = baseCd > 0
        ? cdInfo.effectiveCd
        : Math.max(0.5, Number(cfg.intervalSec ?? fallbackInterval))
      if (mode === 'auto') {
        casts = enabled ? durationSec / intervalSec : 0
      } else {
        casts = enabled ? Math.max(0, Number(cfg.customCasts ?? 1)) : 0
      }
    }

    staged.push({
      id: sk.id,
      name: sk.name,
      icon: sk.icon || '',
      type: sk.type || category,
      category,
      abilityIndex,
      hasDamage,
      hasDot: Boolean(dotSum?.hasDot),
      dotTicks: dotSum?.totalTicks || 1,
      dotLabel: dotSum?.summaryLabel || '',
      enabled,
      level: lvIdx + 1,
      baseCd,
      effectiveCd: cdInfo.effectiveCd,
      intervalSec,
      intervalEditable: false,
      minIntervalSec: 0,
      triggerRuleLabel: '',
      singleExpected: singleCastExpected,
      critChance: evaluated.result.critChance,
      segments: evaluated.skill?.segments || [],
      casts,
      cfg,
      _eval: evaluated,
      _lvIdx: lvIdx,
      _skill: sk,
      _baseEffCd: baseEffCd,
      _dotDurationSec: dotSum?.buffDurationSec || 0,
    })

    // 提取召唤物独立输出条目
    for (const sum of evaluated.summonResults || []) {
      const sumEntryId = `sum::${sk.id}::${sum.id}`
      const sumCfg = abilityConfigs[sumEntryId] || {}
      const sumEnabled = sumCfg.enabled !== undefined ? Boolean(sumCfg.enabled) : !sum.defaultDisabled
      const rawSpeed = sum.effectiveAtkSpeed || sum.atkSpeed
      const sumCycleCd = sum.cd > 0 ? sum.cd : cdInfo.effectiveCd
      let sumHits = 0
      let bonusDamage = 0
      if (sumEnabled) {
        if (mode === 'auto') {
          sumHits = sum.count * sum.uptimeRatio * durationSec * rawSpeed
          bonusDamage = computeSummonBonusDamage(sum, sumCycleCd, 0)
        } else {
          const parentCasts = Math.max(0, Number(sumCfg.customCasts ?? (sum.durtime <= 0 ? 1 : (cfg.customCasts ?? 1))))
          const activeSec = sum.durtime <= 0
            ? (parentCasts > 0 ? durationSec : 0)
            : Math.min(durationSec, parentCasts * sum.durtime)
          sumHits = sum.count * activeSec * rawSpeed
          bonusDamage = computeSummonBonusDamage(sum, sumCycleCd, parentCasts)
        }
      }
      staged.push({
        id: sumEntryId,
        name: `${sum.name}${sum.count > 1 ? ` ×${sum.count}` : ''}`,
        parentSkillName: sk.name,
        category: 'summon',
        hasDamage: true,
        enabled: sumEnabled,
        level: lvIdx + 1,
        baseCd: sum.cd > 0 ? sum.cd : baseCd,
        effectiveCd: sumCycleCd,
        intervalSec: 1 / rawSpeed,
        atkSpeed: sum.atkSpeed,
        uptimeRatio: sum.uptimeRatio,
        durtime: sum.durtime,
        atkPct: sum.atkPct,
        singleExpected: sum.singleExpected,
        critChance: sum.critChance,
        segments: [{ damageType: sum.damageType, elementType: sum.elementType, scaling: sum.scaling }],
        casts: sumHits,
        bonusDamage,
        cfg: sumCfg,
        _parentSkillId: sk.id,
        _sumSpec: sum,
        _parentCasts: mode === 'custom' ? Math.max(0, Number(sumCfg.customCasts ?? (sum.durtime <= 0 ? 1 : (cfg.customCasts ?? 1)))) : 0,
      })
    }
  }

  let normalWindowSec = mode === 'auto' ? Math.max(0, durationSec - castTimeLoss) : durationSec

  for (const item of staged) {
    if (item.category !== 'normal') continue
    item.intervalSec = atkSpeedInfo.attackInterval
    if (mode === 'auto') {
      item.casts = item.enabled ? normalWindowSec * atkSpeedInfo.effectiveAtkSpeed : 0
    } else {
      item.casts = item.enabled ? Math.max(0, Number(item.cfg.customCasts ?? 10)) : 0
    }
  }

  // 幽界薄雾（洛莉安的晚礼服 1~4 阶）与星阶动态攻速/冷却缩减（05506/06407/06606/04706/01107/03107/04907/00108）不动点收敛
  const countSkillCastsForMist = () => staged
    .filter((x) => x.category === 'skill' && (
      x.enabled || (x.effectiveCd > 0 && staged.some((sub) => sub.id.startsWith(`sum::${x.id}::`) && sub.enabled))
    ))
    .reduce((sum, x) => {
      if (mode === 'auto') {
        return sum + (x.effectiveCd > 0 ? durationSec / x.effectiveCd : 0)
      }
      return sum + Math.max(0, Number(x.cfg?.customCasts ?? (x.enabled ? x.casts : 1)))
    }, 0)

  const hasDynamicStarFlow = Boolean(
    globalStarEffects.atkSpeedBuffs.length
    || globalStarEffects.normalEveryCooldownCuts.length
    || globalStarEffects.periodicHalfCdIntervalSec > 0
    || globalStarEffects.skillResetHooks.length,
  )

  let mistStats = null
  const starSpeedUptimes = []

  if (mistDesc || hasDynamicStarFlow) {
    const skill2Entry = staged.find((x) => (x.category === 'skill' && x.abilityIndex === 2 && x.baseCd > 0)) || null
    const cd2Base = skill2Entry ? (skill2Entry._baseEffCd || calcEffectiveCooldown(skill2Entry.baseCd, (Number(atk.coolDownPct) || 0) + starCoolDownPct).effectiveCd) : 0
    const activeSkillsCount = Math.max(1, staged.filter((x) => x.category === 'skill' && x._baseEffCd > 0 && (
      x.enabled || staged.some((sub) => sub.id.startsWith(`sum::${x.id}::`) && sub.enabled)
    )).length)
    const iterations = mode === 'auto' ? 4 : 1

    for (let iter = 0; iter < iterations; iter += 1) {
      const skillCastsForFlow = countSkillCastsForMist()
      const normalCastsForFlow = staged
        .filter((x) => x.category === 'normal' && x.enabled)
        .reduce((s, x) => s + Math.max(0, Number(x.casts) || 0), 0)

      if (mistDesc) {
        mistStats = computeMistRotationStats(mistDesc.eq, mistDesc.tierLevel, {
          durationSec,
          skillCastsTotal: skillCastsForFlow,
          normalCastsTotal: normalCastsForFlow,
          uptimeMode,
        })
      }

      const skillRate = skillCastsForFlow / durationSec
      const normalRate = normalCastsForFlow / durationSec
      let dynamicStarSpeedPct = 0
      starSpeedUptimes.length = 0
      for (const ab of globalStarEffects.atkSpeedBuffs) {
        const up = ab.trigger === 'doSkillEnd'
          ? Math.min(1, ab.durationSec * skillRate)
          : 1
        dynamicStarSpeedPct += ab.bonusPct * up
        starSpeedUptimes.push({ ...ab, uptime: up, bonus: ab.bonusPct * up })
      }

      atkSpeedInfo = calcEffectiveAtkSpeed(
        hero?.baseAtkSpeed ?? 0.7,
        (Number(atk.atkSpeedAddPct) || 0) + quickShadowSpeedPct + starBaseAtkSpeedPct + dynamicStarSpeedPct + (mistStats?.atkSpeedBonusPct || 0),
      )

      const normalCdCutRate = globalStarEffects.normalEveryCooldownCuts.reduce(
        (sum, c) => sum + c.cdDownSec * (normalRate / Math.max(1, c.every)),
        0,
      )

      if (mode === 'auto') {
        for (const skItem of staged) {
          if (skItem.category !== 'skill' || skItem._baseEffCd <= 0) continue
          let nextCd = skItem._baseEffCd
          if (normalCdCutRate > 0) {
            nextCd = nextCd / (1 + normalCdCutRate)
          }
          if (mistDesc && skill2Entry && skItem.id === skill2Entry.id && cd2Base > 0 && mistStats?.skill2CdReducePerSec > 0) {
            nextCd = nextCd / (1 + mistStats.skill2CdReducePerSec)
          }
          if (globalStarEffects.periodicHalfCdIntervalSec > 0) {
            const halfBoost = (0.5 * Math.min(1, nextCd / globalStarEffects.periodicHalfCdIntervalSec)) / activeSkillsCount
            nextCd = nextCd / (1 + halfBoost)
          }
          for (const hk of globalStarEffects.skillResetHooks) {
            if (hk.skillId === skItem.id && hk.intervalSec > 0) {
              nextCd = Math.min(nextCd, Math.max(hk.intervalSec, nextCd * 0.5))
            }
          }
          skItem.effectiveCd = Math.max(0.1, nextCd)
          skItem.intervalSec = skItem.effectiveCd
          if (skItem.enabled) {
            skItem.casts = durationSec / skItem.effectiveCd
          }
          for (const sub of staged) {
            if (sub.category !== 'summon' || sub._parentSkillId !== skItem.id || !sub._sumSpec) continue
            if (sub._sumSpec.cd <= 0) {
              sub.effectiveCd = skItem.effectiveCd
              const nextUptime = (sub._sumSpec.durtime > 0 && sub.effectiveCd > 0)
                ? Math.min(1, sub._sumSpec.durtime / sub.effectiveCd)
                : sub._sumSpec.uptimeRatio
              sub.uptimeRatio = nextUptime
              if (sub.enabled) {
                const subRawSpeed = sub._sumSpec.effectiveAtkSpeed || sub._sumSpec.atkSpeed
                sub.casts = sub._sumSpec.count * nextUptime * durationSec * subRawSpeed
                sub.bonusDamage = computeSummonBonusDamage(sub._sumSpec, sub.effectiveCd, sub._parentCasts)
              }
            }
          }
        }

        const nextCastLoss = staged
          .filter((x) => x.category === 'skill' && x.enabled)
          .reduce((sum, x) => sum + Math.max(0, Number(x.casts) || 0) * skillCastLossSec, 0)
        normalWindowSec = Math.max(0, durationSec - nextCastLoss)
      }

      for (const item of staged) {
        if (item.category !== 'normal') continue
        item.intervalSec = atkSpeedInfo.attackInterval
        if (mode === 'auto') {
          item.casts = item.enabled ? normalWindowSec * atkSpeedInfo.effectiveAtkSpeed : 0
        }
      }
    }

    if (mistDesc) {
      mistStats = computeMistRotationStats(mistDesc.eq, mistDesc.tierLevel, {
        durationSec,
        skillCastsTotal: countSkillCastsForMist(),
        normalCastsTotal: staged.filter((x) => x.category === 'normal' && x.enabled).reduce((s, x) => s + Math.max(0, Number(x.casts) || 0), 0),
        uptimeMode,
      })
    }
  }

  // Stage 2: 按循环施法与普攻次数折算有覆盖率/触发次数限制的特效
  const skillCastsTotal = staged
    .filter((x) => x.category === 'skill' && x.enabled)
    .reduce((sum, x) => sum + Math.max(0, Number(x.casts) || 0), 0)
  const normalCastsTotal = staged
    .filter((x) => x.category === 'normal' && x.enabled)
    .reduce((sum, x) => sum + Math.max(0, Number(x.casts) || 0), 0)

  const selectedEffectIds = []
  if (effectState?.petId) selectedEffectIds.push(effectState.petId)
  for (const id of effectState?.suitIds || []) {
    if (!selectedEffectIds.includes(id)) selectedEffectIds.push(id)
  }
  for (const d of equipDescriptors) {
    if (!selectedEffectIds.includes(d.id)) selectedEffectIds.push(d.id)
  }

  const effectUptimeMap = {}
  const uptimeSummary = []
  const hpContext = { selfHpPct: atk.selfHpPct, targetHpPct: tgt.targetHpPct }

  if (quickShadowDesc && normalEnabledEarly) {
    uptimeSummary.push({
      id: quickShadowDesc.id,
      label: `${quickShadowDesc.eq.name}×${quickShadowDesc.stacks}`,
      kind: 'atkSpeed',
      ratio: 1,
      enhancedHits: 0,
      detail: `+${quickShadowSpeedPct}% 攻速`,
      hpOk: true,
    })
  }
  if (mistDesc && mistStats) {
    const tierEntry = getEquipTierEntry(mistDesc.eq, mistDesc.tierLevel)
    uptimeSummary.push({
      id: mistDesc.id,
      label: `${mistDesc.eq.name} ${tierEntry?.level || 4}阶`,
      kind: 'mistSpeedAndCd',
      ratio: mistStats.mistRatio,
      enhancedHits: Math.round(mistStats.consumedStacks * 10) / 10,
      detail: mistStats.detail,
      hpOk: true,
    })
  }

  for (const id of selectedEffectIds) {
    if (!EFFECT_UPTIME_RULES[id]) continue
    const up = computeEffectUptime(
      id,
      {
        durationSec,
        skillCasts: skillCastsTotal,
        normalCasts: normalCastsTotal,
        attackInterval: atkSpeedInfo.attackInterval,
      },
      uptimeMode,
    )
    effectUptimeMap[id] = up
    const petObj = (effectsCatalog?.pets || []).find((p) => p.id === id)
    const suitObj = (effectsCatalog?.suits || []).find((s) => s.id === id)
    const eqObj = (effectsCatalog?.equips || []).find((e) => e.id === id)
    const label = petObj
      ? `${petObj.name}·${petObj.traitName}`
      : (suitObj?.name || eqObj?.name || id)
    const hpCheck = checkEffectHpCondition(petObj || suitObj || eqObj || id, hpContext)
    uptimeSummary.push({
      id,
      label,
      kind: up.rule?.kind || '',
      ratio: hpCheck.ok ? up.ratio : 0,
      enhancedHits: hpCheck.ok ? up.enhancedHits : 0,
      detail: hpCheck.ok ? up.detail : hpCheck.reason,
      hpOk: hpCheck.ok,
    })
  }

  const starUptimeMap = {}
  for (const db of globalStarEffects.domainBuffs) {
    const srcSkill = staged.find((x) => x.id === db.skillId)
    const up = (srcSkill && srcSkill.effectiveCd > 0)
      ? Math.min(1, db.durationSec / srcSkill.effectiveCd)
      : 1
    starUptimeMap[db.id] = up
    uptimeSummary.push({
      id: `star::${db.id}`,
      label: db.name,
      kind: 'starDomain',
      ratio: up,
      enhancedHits: 0,
      detail: `领域覆盖 ${Math.round(up * 100)}%（${db.durationSec}s / ${(srcSkill?.effectiveCd || db.durationSec).toFixed(1)}sCD）`,
      hpOk: true,
    })
  }
  for (const su of starSpeedUptimes) {
    uptimeSummary.push({
      id: `star::${su.id}`,
      label: su.name,
      kind: 'atkSpeed',
      ratio: su.uptime,
      enhancedHits: 0,
      detail: `攻速+${Math.round(su.bonus * 10) / 10}%（覆盖${Math.round(su.uptime * 100)}%）`,
      hpOk: true,
    })
  }

  // Stage 3: 用覆盖率字典重算受影响的技能 / 普攻期望与必暴加权
  const hasUptimeRules = Object.keys(effectUptimeMap).length > 0 || Object.keys(starUptimeMap).length > 0
  if (hasUptimeRules) {
    for (const item of staged) {
      if (item.category === 'summon' || !item._skill) continue
      const evalNow = evaluateHeroAbility({
        hero,
        skill: item._skill,
        levelIndex: item._lvIdx,
        atk,
        tgt,
        effectsCatalog,
        effectState,
        starSelection,
        effectUptimeMap,
        starUptimeMap,
      })

      if (item.category === 'normal') {
        const realCritRatio = evalNow.activeEffects?.realCritRatio || 0
        if (realCritRatio > 0 && realCritRatio < 1) {
          const evalNoReal = evaluateHeroAbility({
            hero,
            skill: item._skill,
            levelIndex: item._lvIdx,
            atk,
            tgt,
            effectsCatalog,
            effectState,
            starSelection,
            effectUptimeMap,
            forceRealCritOverride: false,
          })
          const evalReal = evaluateHeroAbility({
            hero,
            skill: item._skill,
            levelIndex: item._lvIdx,
            atk,
            tgt,
            effectsCatalog,
            effectState,
            starSelection,
            effectUptimeMap,
            forceRealCritOverride: true,
          })
          const expNoReal = evalNoReal.dotSummary?.hasDot ? evalNoReal.dotSummary.fullExpected : evalNoReal.result.expected
          const expReal = evalReal.dotSummary?.hasDot ? evalReal.dotSummary.fullExpected : evalReal.result.expected
          item.singleExpected = (1 - realCritRatio) * expNoReal + realCritRatio * expReal
          item.critChance = (1 - realCritRatio) * evalNoReal.result.critChance + realCritRatio * evalReal.result.critChance
        } else {
          item.singleExpected = evalNow.dotSummary?.hasDot ? evalNow.dotSummary.fullExpected : evalNow.result.expected
          item.critChance = evalNow.result.critChance
        }

        const enhancedDetails = []
        for (const ai of evalNow.activeEffects?.activeItems || []) {
          if (ai.applied && EFFECT_UPTIME_RULES[ai.id]?.kind === 'nextNormalAtk') {
            const up = effectUptimeMap[ai.id]
            enhancedDetails.push({
              id: ai.id,
              label: ai.label,
              enhancedHits: up?.enhancedHits ?? item.casts,
              ratio: up?.ratio ?? 1,
              detail: up?.detail || '',
            })
          }
        }
        item.enhancedNormalDetails = enhancedDetails
        item.enhancedNormalHits = enhancedDetails.length
          ? Math.max(...enhancedDetails.map((d) => d.enhancedHits))
          : 0
      } else {
        item.singleExpected = evalNow.dotSummary?.hasDot ? evalNow.dotSummary.fullExpected : evalNow.result.expected
        item.critChance = evalNow.result.critChance
        for (const sum of evalNow.summonResults || []) {
          const sumItem = staged.find((x) => x.id === `sum::${item.id}::${sum.id}`)
          if (!sumItem) continue
          sumItem.singleExpected = sum.singleExpected
          sumItem.critChance = sum.critChance
          if (sumItem.enabled && (sum.expiryBlastPerUnit > 0 || sum.extraSkillDps > 0 || sum.extraSkillSinglePerUnit > 0)) {
            const sumCycleCd = sum.cd > 0 ? sum.cd : item.effectiveCd
            sumItem.bonusDamage = computeSummonBonusDamage(sum, sumCycleCd, sumItem._parentCasts)
          }
        }
      }
    }
  }

  // Stage 4: 按被动触发机制与普攻/技能最终次数统一结算无冷却被动的自动次数与可编辑标识
  const normalEntry = staged.find((x) => x.category === 'normal')
  const finalNormalCasts = normalEntry?.enabled ? Math.max(0, Number(normalEntry.casts) || 0) : 0
  const finalSkillCasts = staged
    .filter((x) => x.category === 'skill' && x.enabled)
    .reduce((s, x) => s + Math.max(0, Number(x.casts) || 0), 0)

  for (const item of staged) {
    if (item.category !== 'talent') continue
    if (item.baseCd > 0) {
      item.intervalEditable = false
      item.minIntervalSec = 0
      item.triggerRuleLabel = ''
      continue
    }

    const rule = PASSIVE_TRIGGER_RULES[item.id] || null
    if (!rule || rule.kind === 'manualInterval') {
      const minSec = rule?.minIntervalSec || 0.5
      const fallback = rule?.defaultFromNormalEvery > 0
        ? rule.defaultFromNormalEvery / Math.max(0.1, atkSpeedInfo.effectiveAtkSpeed)
        : (rule?.defaultIntervalSec || item._dotDurationSec || DEFAULT_PASSIVE_INTERVAL_SEC)
      item.intervalEditable = true
      item.minIntervalSec = minSec
      item.triggerRuleLabel = rule?.label || '触发间隔(可调)'
      item.intervalSec = Math.max(minSec, Number(item.cfg.intervalSec ?? fallback))
      if (mode === 'auto') {
        item.casts = item.enabled && item.intervalSec > 0 ? durationSec / item.intervalSec : 0
      }
      continue
    }

    item.intervalEditable = false
    item.minIntervalSec = 0
    item.triggerRuleLabel = rule.label
    if (mode !== 'auto') continue
    if (!item.enabled) {
      item.casts = 0
      item.intervalSec = 0
      continue
    }

    let autoCasts = 0
    if (rule.kind === 'everyNormalAttacks') {
      const rawCasts = finalNormalCasts / Math.max(1, rule.every)
      autoCasts = rule.dotDurationSec > 0 ? Math.min(rawCasts, durationSec / rule.dotDurationSec) : rawCasts
    } else if (rule.kind === 'stackFromNormalAndSkillHits') {
      const skillHits = staged
        .filter((x) => x.category === 'skill' && x.enabled)
        .reduce((s, x) => s + Math.max(0, Number(x.casts) || 0) * Math.max(1, x.segments?.length || 1), 0)
      autoCasts = (finalNormalCasts + skillHits) / Math.max(1, rule.threshold)
    } else if (rule.kind === 'fixedInterval') {
      const hasAttack = finalNormalCasts > 0 || finalSkillCasts > 0
      autoCasts = (rule.requireAttack && !hasAttack) ? 0 : (durationSec / Math.max(0.5, rule.intervalSec))
    } else if (rule.kind === 'perActiveSkillCast') {
      autoCasts = staged
        .filter((x) => x.category === 'skill')
        .reduce((s, x) => {
          if (x.enabled) return s + Math.max(0, Number(x.casts) || 0)
          if (!x.hasDamage && x.effectiveCd > 0 && staged.some((sub) => sub.id.startsWith(`sum::${x.id}::`) && sub.enabled)) {
            return s + durationSec / x.effectiveCd
          }
          return s
        }, 0)
    } else if (rule.kind === 'normalProb') {
      autoCasts = finalNormalCasts * Math.max(0, Math.min(1, rule.prob))
    } else if (rule.kind === 'normalCritDot') {
      const critChance = normalEntry?.enabled ? Math.max(0, Math.min(1, normalEntry.critChance || 0)) : 0
      autoCasts = finalNormalCasts > 0
        ? Math.min(finalNormalCasts * critChance, durationSec / Math.max(0.5, rule.dotDurationSec || 5))
        : 0
    }

    item.casts = autoCasts
    item.intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
  }

  // Stage 5: 结算装备特技独立额外伤害段（溃敌 / 泼溅 / 水刃 / 闪电 / 弱毒）
  const activeSkillCastsForEquip = staged
    .filter((x) => x.category === 'skill' && (
      x.enabled || (x.effectiveCd > 0 && staged.some((sub) => sub.id.startsWith(`sum::${x.id}::`) && sub.enabled))
    ))
    .reduce((s, x) => s + Math.max(0, Number(x.casts) || 0), 0)

  for (const { eq } of equipDescriptors) {
    const extra = eq.extraAttack
    if (!extra) continue
    const entryId = `eq::${eq.id}`
    const cfg = abilityConfigs[entryId] || {}
    const enabled = cfg.enabled !== false

    const ev = buildEquipExtraEval({
      eq,
      extra,
      hero,
      atk,
      tgt,
      effectsCatalog,
      effectState,
      starSelection,
      normalSkill: normalEntry?._eval?.skill || normalEntry?._skill || null,
      normalLvIdx: normalEntry?._lvIdx || 0,
    })
    if (!ev) continue

    let singleExpected = ev.result.expected
    let autoCasts = 0
    let intervalSec = 0
    let triggerRuleLabel = ''

    if (extra.kind === 'critEchoNormal') {
      const critP = normalEntry?.enabled ? Math.max(0, Math.min(1, normalEntry.critChance || 0)) : 0
      autoCasts = finalNormalCasts * critP
      intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
      triggerRuleLabel = `普攻暴击(${Math.round(critP * 100)}%)触发 · 50%范围伤`
    } else if (extra.kind === 'everySkills') {
      autoCasts = activeSkillCastsForEquip / Math.max(1, extra.every)
      intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
      triggerRuleLabel = `每${extra.every}次主动技能触发`
    } else if (extra.kind === 'perNormalAtk') {
      autoCasts = finalNormalCasts
      intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
      triggerRuleLabel = '每次普攻附带'
    } else if (extra.kind === 'everyNormalAttacks') {
      autoCasts = finalNormalCasts / Math.max(1, extra.every)
      intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
      triggerRuleLabel = `每${extra.every}次普攻触发`
    } else if (extra.kind === 'normalProbDot') {
      const tickSec = Math.max(0.1, Number(extra.tickSec) || 1)
      const fullTicks = Math.max(1, Math.round((Number(extra.durationSec) || 5) / tickSec))
      if (finalNormalCasts > 0) {
        const normalRate = finalNormalCasts / durationSec
        const meanInterval = Math.max(0.1, (Number(extra.cdSec) || 3) + 1 / Math.max(1e-6, normalRate * (Number(extra.prob) || 0.2)))
        autoCasts = durationSec / meanInterval
        const effectiveTicks = Math.min(fullTicks, meanInterval / tickSec)
        singleExpected = ev.result.expected * effectiveTicks
        intervalSec = meanInterval
      } else {
        singleExpected = ev.result.expected * fullTicks
      }
      triggerRuleLabel = `普攻${Math.round((extra.prob || 0.2) * 100)}%概率(${extra.cdSec}sCD) · ${extra.durationSec}s毒伤`
    }

    const casts = !enabled
      ? 0
      : (mode === 'auto' ? autoCasts : Math.max(0, Number(cfg.customCasts ?? Math.round(autoCasts * 10) / 10)))

    staged.push({
      id: entryId,
      name: eq.name,
      icon: '',
      type: 'equip',
      category: 'equip',
      abilityIndex: 100 + staged.length,
      hasDamage: true,
      hasDot: extra.kind === 'normalProbDot',
      dotTicks: extra.kind === 'normalProbDot' ? Math.max(1, Math.round((extra.durationSec || 5) / Math.max(0.1, extra.tickSec || 1))) : 1,
      dotLabel: '',
      enabled,
      level: 1,
      baseCd: 0,
      effectiveCd: 0,
      intervalSec,
      intervalEditable: false,
      minIntervalSec: 0,
      triggerRuleLabel,
      singleExpected,
      critChance: ev.result.critChance,
      segments: ev.skill?.segments || [],
      casts,
      cfg,
    })
  }

  // Stage 5.5: 星阶独立派生输出项（如艾薇杜尔4星御灵守护 / 米拉贝尔2星唯我独尊 / 缇莎4星地脉潜能 / 皮塔4星山狐流血）
  for (const proc of globalStarEffects.starProcs) {
    const entryId = `starproc::${proc.id}`
    const cfg = abilityConfigs[entryId] || {}
    const enabled = cfg.enabled !== false

    const syntheticStarSkill = {
      id: entryId,
      form: proc.form || 'skill',
      crit: proc.allowCrit ? 'yes' : 'no',
      segments: [{
        damageType: proc.damageType || 'phyAtk',
        elementType: proc.elementType || 'none',
        scaling: proc.scaling || proc.damageType || 'phyAtk',
      }],
      levels: [{ segments: [[Number(proc.multiplier) || 0, 0]] }],
    }
    const ev = evaluateHeroAbility({
      hero,
      skill: syntheticStarSkill,
      levelIndex: 0,
      atk,
      tgt,
      effectsCatalog,
      effectState,
      starSelection,
      allowCritOverride: Boolean(proc.allowCrit),
      needFloatOverride: false,
      forceRealCritOverride: proc.form === 'normalAtk' ? undefined : false,
    })

    let autoCasts = 0
    let intervalSec = 0
    let singleExpected = ev.result.expected

    if (proc.kind === 'fixedInterval') {
      const iv = Math.max(1, Number(proc.intervalSec) || 15)
      autoCasts = (finalNormalCasts > 0 || finalSkillCasts > 0) ? durationSec / iv : 0
      intervalSec = iv
      singleExpected = ev.result.expected * Math.max(1, Number(proc.hits) || 1)
    } else if (proc.kind === 'mirabelRage') {
      const ragePerSec = (finalNormalCasts / durationSec) * 5 + (activeSkillCastsForEquip / durationSec) * 13
      const cycleSec = (100 / Math.max(5, ragePerSec)) + 15
      autoCasts = (finalNormalCasts > 0 || activeSkillCastsForEquip > 0) ? durationSec / cycleSec : 0
      intervalSec = cycleSec
    } else if (proc.kind === 'perSkillCast') {
      autoCasts = Math.min(finalNormalCasts, activeSkillCastsForEquip)
      intervalSec = autoCasts > 0 ? durationSec / autoCasts : 0
    } else if (proc.kind === 'sustainedBuffDot') {
      autoCasts = finalNormalCasts > 0 ? durationSec : 0
      intervalSec = 1
    }

    const casts = !enabled
      ? 0
      : (mode === 'auto' ? autoCasts : Math.max(0, Number(cfg.customCasts ?? Math.round(autoCasts * 10) / 10)))

    staged.push({
      id: entryId,
      name: proc.name,
      icon: '',
      type: 'talent',
      category: 'talent',
      abilityIndex: 200 + staged.length,
      hasDamage: true,
      hasDot: proc.kind === 'sustainedBuffDot',
      dotTicks: proc.kind === 'sustainedBuffDot' ? 5 : 1,
      dotLabel: '',
      enabled,
      level: 1,
      baseCd: 0,
      effectiveCd: 0,
      intervalSec,
      intervalEditable: false,
      minIntervalSec: 0,
      triggerRuleLabel: proc.ruleLabel || '',
      singleExpected,
      critChance: ev.result.critChance,
      segments: ev.skill?.segments || [],
      casts,
      cfg,
    })
  }

  for (const item of staged) {
    delete item._eval
    delete item._lvIdx
    delete item._skill
    delete item._baseEffCd
    delete item._parentCasts
    delete item._parentSkillId
    delete item._sumSpec
    delete item._dotDurationSec
  }

  let totalDamage = 0
  let normalDamage = 0
  let skillDamage = 0
  let talentDamage = 0
  let summonDamage = 0
  let equipDamage = 0

  const entries = staged.map((item) => {
    const damage = item.casts * item.singleExpected + (item.bonusDamage || 0)
    const dps = damage / durationSec
    totalDamage += damage
    if (item.category === 'normal') normalDamage += damage
    else if (item.category === 'skill') skillDamage += damage
    else if (item.category === 'summon') summonDamage += damage
    else if (item.category === 'equip') equipDamage += damage
    else talentDamage += damage
    return {
      ...item,
      totalDamage: damage,
      dps,
      sharePct: 0,
    }
  })

  for (const entry of entries) {
    entry.sharePct = totalDamage > 0 ? (entry.totalDamage / totalDamage) * 100 : 0
  }

  return {
    mode,
    uptimeMode,
    uptimeSummary,
    durationSec,
    skillCastLossSec,
    atkSpeedInfo,
    coolDownInfo,
    normalWindowSec,
    totalDamage,
    totalDps: totalDamage / durationSec,
    normalDps: normalDamage / durationSec,
    skillDps: skillDamage / durationSec,
    talentDps: talentDamage / durationSec,
    summonDps: summonDamage / durationSec,
    equipDps: equipDamage / durationSec,
    entries,
  }
}

/**
 * 词条边际收益分析的默认试算步长（可通过 customDeltas 按词条 key 覆盖）。
 */
export const DEFAULT_STAT_WEIGHT_DELTAS = {
  phyAtk: 500,
  magicAtk: 500,
  crit: 10,
  critDam: 20,
  phyAtkPen: 10,
  magicAtkPen: 10,
  atkSpeed: 20,
  coolDown: 10,
  elem: 15,
  unitPhyDamAdd: 15,
  unitMagicDamAdd: 15,
  unitSkillDamAdd: 15,
  unitAtkDamAdd: 15,
}

function formatWeightDeltaLabel(delta, unit, statName) {
  const sign = delta >= 0 ? '+' : ''
  return `${sign}${delta}${unit} ${statName}`
}

/**
 * 基于当前角色配置试算常见词条增量的 DPS 边际收益权重榜，降序返回。
 * 支持通过 `customDeltas`（按词条 key 传入自定义增量数值）覆盖默认试算步长。
 */
export function calculateDpsStatWeights({
  hero,
  atk = {},
  tgt = {},
  effectsCatalog = {},
  effectState = {},
  starSelection = {},
  skillLevelMap = {},
  rotationConfig = {},
  customDeltas = {},
} = {}) {
  if (!hero) return []

  const baseRot = calculateHeroDpsRotation({
    hero,
    atk,
    tgt,
    effectsCatalog,
    effectState,
    starSelection,
    skillLevelMap,
    rotationConfig,
  })
  const baseDps = baseRot.totalDps
  if (baseDps <= 0) return []

  const resolveDelta = (key, defaultDelta) => {
    const raw = customDeltas?.[key]
    if (raw === '' || raw === null || raw === undefined) return defaultDelta
    const n = Number(raw)
    return Number.isFinite(n) ? n : defaultDelta
  }

  const usedDamageTypes = new Set()
  const usedElements = new Set()
  let usesSkill = false

  for (const entry of baseRot.entries) {
    if (!entry.enabled || entry.totalDamage <= 0) continue
    if (entry.category === 'skill') usesSkill = true
    for (const seg of entry.segments) {
      const dmgType = seg.damageType === 'magicAtk' ? 'magicAtk' : 'phyAtk'
      if (entry.category === 'summon') {
        const sc = seg.scaling === 'magicAtk' ? 'magicAtk' : dmgType
        usedDamageTypes.add(sc)
        continue
      }
      usedDamageTypes.add(dmgType)
      if (VALID_ELEMENTS.includes(seg.elementType)) {
        usedElements.add(seg.elementType)
      }
    }
  }

  const probes = []
  const pushProbe = ({ key, statName, unit = '', defaultDelta, makePatch }) => {
    const delta = resolveDelta(key, defaultDelta)
    probes.push({
      key,
      statName,
      unit,
      delta,
      defaultDelta,
      label: formatWeightDeltaLabel(delta, unit, statName),
      patch: makePatch(delta),
    })
  }

  if (usedDamageTypes.has('phyAtk')) {
    pushProbe({
      key: 'phyAtk',
      statName: '物理攻击',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.phyAtk,
      makePatch: (d) => (a) => ({ ...a, phyAtk: Math.max(0, (Number(a.phyAtk) || 0) + d) }),
    })
  }
  if (usedDamageTypes.has('magicAtk')) {
    pushProbe({
      key: 'magicAtk',
      statName: '魔法攻击',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.magicAtk,
      makePatch: (d) => (a) => ({ ...a, magicAtk: Math.max(0, (Number(a.magicAtk) || 0) + d) }),
    })
  }
  pushProbe({
    key: 'crit',
    statName: '暴击率',
    unit: '%',
    defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.crit,
    makePatch: (d) => (a) => ({ ...a, crit: Math.max(0, (Number(a.crit) || 0) + d) }),
  })
  pushProbe({
    key: 'critDam',
    statName: '暴击伤害',
    unit: '%',
    defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.critDam,
    makePatch: (d) => (a) => ({ ...a, critDam: Math.max(100, Number(a.critDam ?? 155) + d) }),
  })
  if (usedDamageTypes.has('phyAtk')) {
    pushProbe({
      key: 'phyAtkPen',
      statName: '物理穿透',
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.phyAtkPen,
      makePatch: (d) => (a) => ({ ...a, phyAtkPenPct: Math.min(100, Math.max(0, (Number(a.phyAtkPenPct) || 0) + d)) }),
    })
  }
  if (usedDamageTypes.has('magicAtk')) {
    pushProbe({
      key: 'magicAtkPen',
      statName: '魔法穿透',
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.magicAtkPen,
      makePatch: (d) => (a) => ({ ...a, magicAtkPenPct: Math.min(100, Math.max(0, (Number(a.magicAtkPenPct) || 0) + d)) }),
    })
  }
  pushProbe({
    key: 'atkSpeed',
    statName: '攻速加成',
    unit: '%',
    defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.atkSpeed,
    makePatch: (d) => (a) => ({ ...a, atkSpeedAddPct: (Number(a.atkSpeedAddPct) || 0) + d }),
  })
  pushProbe({
    key: 'coolDown',
    statName: '冷却缩减',
    unit: '%',
    defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.coolDown,
    makePatch: (d) => (a) => ({ ...a, coolDownPct: (Number(a.coolDownPct) || 0) + d }),
  })

  for (const el of usedElements) {
    pushProbe({
      key: `elem_${el}`,
      statName: `${ELEMENT_NAMES[el]}属性增伤`,
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.elem,
      makePatch: (d) => (a) => ({
        ...a,
        unitElemDamAddPct: {
          ...(a.unitElemDamAddPct || {}),
          [el]: (Number(a.unitElemDamAddPct?.[el]) || 0) + d,
        },
      }),
    })
  }
  if (usedDamageTypes.has('phyAtk')) {
    pushProbe({
      key: 'unitPhyDamAdd',
      statName: '物理增伤',
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.unitPhyDamAdd,
      makePatch: (d) => (a) => ({ ...a, unitPhyDamAddPct: (Number(a.unitPhyDamAddPct) || 0) + d }),
    })
  }
  if (usedDamageTypes.has('magicAtk')) {
    pushProbe({
      key: 'unitMagicDamAdd',
      statName: '魔法增伤',
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.unitMagicDamAdd,
      makePatch: (d) => (a) => ({ ...a, unitMagicDamAddPct: (Number(a.unitMagicDamAddPct) || 0) + d }),
    })
  }
  if (usesSkill) {
    pushProbe({
      key: 'unitSkillDamAdd',
      statName: '技能增伤',
      unit: '%',
      defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.unitSkillDamAdd,
      makePatch: (d) => (a) => ({ ...a, unitSkillDamAddPct: (Number(a.unitSkillDamAddPct) || 0) + d }),
    })
  }
  pushProbe({
    key: 'unitAtkDamAdd',
    statName: '通用输出增伤',
    unit: '%',
    defaultDelta: DEFAULT_STAT_WEIGHT_DELTAS.unitAtkDamAdd,
    makePatch: (d) => (a) => ({ ...a, unitAtkDamAddPct: (Number(a.unitAtkDamAddPct) || 0) + d }),
  })

  return probes
    .map((probe) => {
      const nextRot = calculateHeroDpsRotation({
        hero,
        atk: probe.patch(atk),
        tgt,
        effectsCatalog,
        effectState,
        starSelection,
        skillLevelMap,
        rotationConfig,
      })
      const diffDps = nextRot.totalDps - baseDps
      const diffPct = baseDps > 0 ? (diffDps / baseDps) * 100 : 0
      return {
        key: probe.key,
        statName: probe.statName,
        unit: probe.unit,
        delta: probe.delta,
        defaultDelta: probe.defaultDelta,
        label: probe.label,
        nextDps: nextRot.totalDps,
        diffDps,
        diffPct,
      }
    })
    .sort((a, b) => b.diffPct - a.diffPct)
}

/**
 * 计算当前数值相对基准方案 A 的差值与提升比例。
 */
export function compareAgainstBaseline(currentVal, baselineVal) {
  const cur = Number(currentVal) || 0
  const base = Number(baselineVal) || 0
  const diff = cur - base
  const diffPct = base > 0 ? (diff / base) * 100 : 0
  let direction = 'flat'
  if (diff > 0.005) direction = 'up'
  else if (diff < -0.005) direction = 'down'
  return {
    currentVal: cur,
    baselineVal: base,
    diff,
    diffPct,
    direction,
  }
}

export const DEFAULT_PANEL_ATK = {
  level: 50,
  phyAtk: 4500,
  magicAtk: 4500,
  maxHp: 12000,
  crit: 10,
  critDam: 155,
  phyAtkPenPct: 0,
  magicAtkPenPct: 0,
  normalAtkPhyPenPct: 0,
  normalAtkMagPenPct: 0,
  atkSpeedAddPct: 0,
  coolDownPct: 0,
  ignoreDefPct: 0,
  damAddZone1Pct: 0,
  unitAtkDamAddPct: 0,
  unitPhyDamAddPct: 0,
  unitMagicDamAddPct: 0,
  unitNormalDamAddPct: 0,
  unitSkillDamAddPct: 0,
  spRelicSkillDmgAddPct: 0,
  extraEventMult: 1,
  selfHpPct: 100,
  realDam: false,
  realCrit: false,
}

export const DEFAULT_PANEL_TGT = {
  level: 50,
  phyDef: 0,
  magicDef: 0,
  critRes: 0,
  damResElementPct: 0,
  damResTypePct: 0,
  unitDamageAddPct: 0,
  unitBeHitSkillDamAddPct: 0,
  unitTypeResPct: 0,
  unitElemResPct: 0,
  targetHpPct: 100,
}

function diffFlatObject(current = {}, defaults = {}) {
  const diff = {}
  for (const [k, dVal] of Object.entries(defaults)) {
    if (current[k] !== undefined && current[k] !== dVal) {
      diff[k] = current[k]
    }
  }
  return diff
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  bytes.forEach((b) => { bin += String.fromCharCode(b) })
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token) {
  const b64 = token.replace(/-/g, '+').replace(/_/g, '/')
  const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4))
  const bin = atob(b64 + pad)
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

/**
 * 纯客户端差量编码：仅保留非默认字段生成紧凑短码 `DC2:...`，无需服务端存储。
 */
export function encodeCompactShareCode(snap = {}) {
  const min = { h: snap.heroId || '' }
  if (snap.skillIndex) min.si = snap.skillIndex
  if (snap.skillLevelMap && Object.keys(snap.skillLevelMap).length) min.sl = snap.skillLevelMap
  if (snap.monsterId) {
    min.m = snap.monsterId
    if (snap.presetMonLevel && snap.presetMonLevel !== 50) min.ml = snap.presetMonLevel
  }
  const atkDiff = diffFlatObject(snap.atk, DEFAULT_PANEL_ATK)
  const elemDiff = diffFlatObject(snap.atk?.unitElemDamAddPct, { fire: 0, water: 0, wind: 0, earth: 0 })
  if (Object.keys(elemDiff).length) atkDiff.el = elemDiff
  if (Object.keys(atkDiff).length) min.a = atkDiff

  const tgtDiff = diffFlatObject(snap.tgt, DEFAULT_PANEL_TGT)
  if (Object.keys(tgtDiff).length) min.t = tgtDiff

  const slv = snap.starSelection?.starLevels || {}
  const sst = snap.starSelection?.starStacks || {}
  const activeStars = Object.fromEntries(Object.entries(slv).filter(([, v]) => Number(v) > 0))
  if (Object.keys(activeStars).length) {
    min.st = { l: activeStars }
    if (Object.keys(sst).length) min.st.s = sst
  }

  const es = snap.effectState || {}
  if (es.petId || es.suitIds?.length || es.equipIds?.length) {
    const ef = {}
    if (es.petId) {
      ef.p = es.petId
      if (es.petLevel && es.petLevel !== 7) ef.pl = es.petLevel
      if (es.petStacks && es.petStacks !== 1) ef.ps = es.petStacks
      if (es.petSynergy) ef.py = 1
    }
    if (es.suitIds?.length) ef.su = es.suitIds
    if (es.suitStacks && Object.keys(es.suitStacks).length) ef.sus = es.suitStacks
    if (es.equipIds?.length) ef.eq = es.equipIds
    if (es.equipStacks && Object.keys(es.equipStacks).length) ef.eqs = es.equipStacks
    min.ef = ef
  }

  const rc = snap.rotationConfig || {}
  if (rc.mode === 'custom' || rc.uptimeMode === 'peak' || rc.durationSec !== DEFAULT_ROTATION_DURATION_SEC || rc.skillCastLossSec !== DEFAULT_SKILL_CAST_LOSS_SEC || (rc.abilities && Object.keys(rc.abilities).length)) {
    const r = {}
    if (rc.mode === 'custom') r.m = 'c'
    if (rc.uptimeMode === 'peak') r.u = 'p'
    if (rc.durationSec && rc.durationSec !== DEFAULT_ROTATION_DURATION_SEC) r.d = rc.durationSec
    if (rc.skillCastLossSec !== undefined && rc.skillCastLossSec !== DEFAULT_SKILL_CAST_LOSS_SEC) r.l = rc.skillCastLossSec
    if (rc.abilities && Object.keys(rc.abilities).length) r.ab = rc.abilities
    min.rc = r
  }

  return `DC2:${toBase64Url(JSON.stringify(min))}`
}

function clampHpPct(val, fallback = 100) {
  if (val === undefined || val === null || val === '') return fallback
  const n = Number(val)
  if (!Number.isFinite(n)) return fallback
  return Math.max(1, Math.min(100, Math.round(n)))
}

/**
 * 解析 `DC2:` 紧凑短码、`DC1:` 全量分享码或原始 JSON 字符串为统一快照结构。
 */
export function decodeSharePayload(raw) {
  const text = String(raw || '').trim()
  if (!text) return null
  if (text.startsWith('{')) return JSON.parse(text)
  if (text.startsWith('DC1:')) {
    const bin = atob(text.slice(4))
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  }
  const clean = text.startsWith('DC2:') ? text.slice(4) : text
  const min = JSON.parse(fromBase64Url(clean))
  if (!min || typeof min !== 'object' || !min.h) return null

  const atkRest = { ...(min.a || {}) }
  const elemPatch = atkRest.el || {}
  delete atkRest.el

  return {
    v: 2,
    heroId: min.h,
    skillIndex: min.si || 0,
    skillLevelMap: min.sl || {},
    monsterId: min.m || '',
    presetMonLevel: min.ml || 50,
    atk: {
      ...DEFAULT_PANEL_ATK,
      ...atkRest,
      selfHpPct: clampHpPct(atkRest.selfHpPct, 100),
      unitElemDamAddPct: { fire: 0, water: 0, wind: 0, earth: 0, ...elemPatch },
    },
    tgt: {
      ...DEFAULT_PANEL_TGT,
      ...(min.t || {}),
      targetHpPct: clampHpPct(min.t?.targetHpPct, 100),
    },
    starSelection: {
      starLevels: min.st?.l || {},
      starStacks: min.st?.s || {},
    },
    effectState: {
      petId: min.ef?.p || '',
      petLevel: min.ef?.pl || 7,
      petStacks: min.ef?.ps || 1,
      petSynergy: Boolean(min.ef?.py),
      suitIds: min.ef?.su || [],
      suitStacks: min.ef?.sus || {},
      equipIds: min.ef?.eq || [],
      equipStacks: min.ef?.eqs || {},
    },
    rotationConfig: {
      mode: min.rc?.m === 'c' ? 'custom' : 'auto',
      uptimeMode: min.rc?.u === 'p' ? 'peak' : 'realistic',
      durationSec: min.rc?.d || DEFAULT_ROTATION_DURATION_SEC,
      skillCastLossSec: min.rc?.l ?? DEFAULT_SKILL_CAST_LOSS_SEC,
      abilities: min.rc?.ab || {},
    },
  }
}
