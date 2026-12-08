/**
 * 魔物特性（22 种影响伤害结算的战斗加成）与装备/套装战斗特效的提取、条件过滤与乘区聚合。
 *
 * 所有数值均按 1.7.15 Assembly-CSharp 源码调用链与 raw/buff.json 字段口径分类：
 * - phyAtkPct / magicAtkPct        -> 战斗内临时加攻（乘在养成面板攻上）
 * - atkSpeedPct                    -> 战斗内攻速加成（并入 AtkSpeedAdd，上限 +300%）
 * - crit / critDam / realCrit      -> 战斗内暴击增益 / 必暴（如山岩3件）
 * - damAddPhy / damAddMagic / damAddElement -> Step 2 第一增减伤区（damAddTypes）
 * - tgtPhyDefPct / tgtMagicDefPct  -> 目标战斗降防（乘在目标防御上）
 * - tagDamAdd                      -> Step 5a 普攻对指定 Buff 标签增伤（如霜寒对急冻）
 * - unitAtkDamAdd / unitPhyDamAdd / unitMagicDamAdd / unitNormalDamAdd / unitSkillDamAdd / unitElemDamAdd
 *                                  -> Step 5b 后半段独立累加乘区（CombatPanel:6875-6919）
 * - eventMult                      -> Step 6 攻击事件独立连乘（target.unitDamage *= 1 + rate）
 */

function stripRichBraces(text) {
  return String(text || '').replace(/\{([^}]*)\}/g, '$1').trim()
}

function num(val, fallback = 0) {
  const n = Number(val)
  return Number.isFinite(n) ? n : fallback
}

function round4(val) {
  return Math.round(num(val) * 10000) / 10000
}

/** 从 pet_xxx04 的某一等级 buff 数据提取战斗加成字典 */
function extractPetTraitLevelMods(petId, para, buffDatas) {
  switch (petId) {
    case 'pet_007':
      return { phyAtkPct: round4(para?.addNewBuff?.newBuffPara?.attr?.phyAtk?.percent) }
    case 'pet_016': {
      const list = para?.addNewBuffList || []
      return {
        unitNormalDamAdd: round4(list[1]?.newBuffPara?.damAdd?.normalAtk),
        synergyMods: { critDam: num(list[0]?.newBuffPara?.attr?.critDam?.baseValue) },
      }
    }
    case 'pet_017': {
      const list = para?.addNewBuffList || []
      return {
        unitSkillDamAdd: round4(list[0]?.newBuffPara?.damAdd?.skill),
        synergyMods: { crit: num(list[1]?.newBuffPara?.attr?.crit?.baseValue) },
      }
    }
    case 'pet_036':
      return { phyAtkPct: round4(para?.attr?.phyAtk?.percent) }
    case 'pet_037':
      return { unitElemDamAdd: { earth: round4(para?.damAdd?.earth) } }
    case 'pet_038':
      return { magicAtkPct: round4(para?.magicAtkAddRate) }
    case 'pet_043':
      return { unitSkillDamAdd: round4(para?.addNewBuff?.newBuffPara?.damAdd?.skill) }
    case 'pet_046':
      return { critDam: num(para?.addNewBuff?.newBuffPara?.attr?.critDam?.baseValue) }
    case 'pet_058':
      return { magicAtkPct: round4(para?.attr?.magicAtk?.percent) }
    case 'pet_062':
      return { eventMult: round4(para?.addNewBuff?.newBuffPara?.damAddRate) }
    case 'pet_063':
      return { unitElemDamAdd: { water: round4(para?.waterDamAdd) } }
    case 'pet_065':
      return { phyAtkPct: round4(para?.addNewBuff?.newBuffPara?.attr?.phyAtk?.percent) }
    case 'pet_071':
      return { unitPhyDamAdd: round4(para?.addNewBuff?.newBuffPara?.damAdd?.phy) }
    case 'pet_074':
      return {
        crit: num(para?.attr?.crit?.baseValue),
        critDam: num(para?.attr?.critDam?.baseValue),
      }
    case 'pet_077':
      return { unitElemDamAdd: { fire: round4(para?.addNewBuff?.newBuffPara?.damAdd?.fire) } }
    case 'pet_078': {
      const targetBuff = buffDatas[para?.atkAddBuffId]?.para
      return { tgtMagicDefPct: round4(targetBuff?.attr?.magicDef?.percent ?? -0.1) }
    }
    case 'pet_088':
      return { magicAtkPct: round4(para?.attr?.magicAtk?.percent) }
    case 'pet_093':
      return { phyAtkPct: round4(para?.addNewBuff?.newBuffPara?.attr?.phyAtk?.percent) }
    case 'pet_104':
      return { unitAtkDamAdd: round4(para?.addNewBuffList?.[0]?.newBuffPara?.attr?.unitDamAdd?.baseValue) }
    case 'pet_106': {
      const rate = round4(para?.addNewBuff?.newBuffPara?.damageAddRate)
      return { unitAtkDamAdd: rate, summonUnitAtkDamAdd: rate }
    }
    case 'pet_117':
      return { eventMult: round4(para?.addNewBuff?.newBuffPara?.damageAddRate) }
    case 'pet_118':
      return { eventMult: round4(para?.addNewBuff?.newBuffPara?.damageAddRate) }
    default:
      return null
  }
}

const PET_TRAIT_META = {
  pet_007: { when: { always: true }, effectLabel: '3次普攻后物攻加成', note: '' },
  pet_016: {
    when: { form: 'normalAtk' },
    effectLabel: '普攻独立增伤（可与臭臭蕈联动）',
    synergyLabel: '队友装备【臭臭蕈】(+30% 暴伤)',
    note: '',
  },
  pet_017: {
    when: { form: 'skill' },
    effectLabel: '技能独立增伤（可与吵吵蕈联动）',
    synergyLabel: '队友装备【吵吵蕈】(+15% 暴击率)',
    note: '',
  },
  pet_036: {
    when: { always: true },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '风属性队友数',
    effectLabel: '按风队人数提高物理攻击',
    note: '',
  },
  pet_037: {
    when: { elementType: 'earth' },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '地属性队友数',
    effectLabel: '按地队人数提高地伤',
    note: '',
  },
  pet_038: { when: { always: true }, effectLabel: '生命高于80%时魔攻加成', note: '' },
  pet_043: { when: { form: 'skill' }, effectLabel: '充能期间技能增伤', note: '' },
  pet_046: {
    when: { always: true },
    maxStacks: 9,
    defaultStacks: 9,
    stackLabel: '连击层数',
    effectLabel: '每层提供暴击伤害',
    note: '',
  },
  pet_058: {
    when: { always: true },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '水属性队友数',
    effectLabel: '按水队人数提高魔法攻击',
    note: '',
  },
  pet_062: { when: { form: 'normalAtk' }, effectLabel: '放技能后下次普攻独立倍率', note: '' },
  pet_063: {
    when: { elementType: 'water' },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '持盾友方数',
    effectLabel: '按持盾友方提高水伤',
    note: '',
  },
  pet_065: {
    when: { always: true },
    maxStacks: 3,
    defaultStacks: 3,
    stackLabel: '叠加层数',
    effectLabel: '暴击叠层提高物理攻击',
    note: '',
  },
  pet_071: { when: { damageType: 'phyAtk' }, effectLabel: '受治疗后物理增伤', note: '' },
  pet_074: {
    when: { always: true },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '近卫队友数',
    effectLabel: '按近卫人数加暴击与暴伤',
    note: '',
  },
  pet_077: {
    when: { elementType: 'fire' },
    maxStacks: 50,
    defaultStacks: 10,
    stackLabel: '灼热层数',
    effectLabel: '造成火伤叠层提高火属性伤害',
    note: '4~7级配置实值每层为 2%（描述写为 2.2%）',
  },
  pet_078: {
    when: { always: true },
    effectLabel: '星陨命中降低目标 10% 魔法防御',
    note: '另含每轮冷却一次的 500%~1100% 魔法陨石独立轰击',
  },
  pet_088: {
    when: { always: true },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '秘术队友数',
    effectLabel: '按秘术人数提高魔法攻击',
    note: '',
  },
  pet_093: {
    when: { always: true },
    maxStacks: 10,
    defaultStacks: 10,
    stackLabel: '硬壳层数',
    effectLabel: '受击叠层提高物理攻击',
    note: '',
  },
  pet_104: { when: { always: true }, effectLabel: '满血状态(≥70%HP)放技能后全伤加成', note: '中/低血量分支仅加防御或吸血，不影响本次伤害' },
  pet_106: {
    when: { always: true },
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '友方召唤物数',
    effectLabel: '按召唤物数量提高召唤师与友方召唤物全伤',
    note: '同步作用于角色本体及所有友方召唤物',
  },
  pet_117: { when: { damageType: 'magicAtk' }, effectLabel: '对【纯白标记】目标魔法独立连乘', note: '' },
  pet_118: { when: { form: ['normalAtk', 'skill'] }, effectLabel: '对【虹彩标记】目标普攻/技能独立连乘', note: '' },
}

const SUIT_EFFECT_SPECS = [
  { triggerId: 'suit_111', suitNum: 1, effectLabel: '技能伤害 +7%（独立连乘）', when: { form: 'skill' }, extract: (b) => ({ eventMult: round4(b?.rate) }) },
  { triggerId: 'suit_122', suitNum: 2, effectLabel: '技能伤害 +13%（独立连乘）', when: { form: 'skill' }, extract: (b) => ({ eventMult: round4(b?.rate) }) },
  { triggerId: 'suit_133', suitNum: 3, effectLabel: '下次普攻 +40%（独立连乘）', when: { form: 'normalAtk' }, extract: (b, buffs) => ({ eventMult: round4(buffs[b?.addBuffId]?.para?.damAddRate) }) },
  { triggerId: 'suit_221', suitNum: 1, effectLabel: '技能伤害 +7%（独立连乘）', when: { form: 'skill' }, extract: (b) => ({ eventMult: round4(b?.rate) }) },
  { triggerId: 'suit_223', suitNum: 3, effectLabel: '下次普通攻击必定暴击', when: { form: 'normalAtk' }, extract: () => ({ realCrit: true }) },
  { triggerId: 'suit_232', suitNum: 2, effectLabel: '技能伤害 +13%（独立连乘）', when: { form: 'skill' }, extract: (b) => ({ eventMult: round4(b?.rate) }) },
  { triggerId: 'suit_313', suitNum: 3, effectLabel: 'HP<65% 普攻增伤 +30%', when: { form: 'normalAtk' }, extract: (b) => ({ unitNormalDamAdd: round4(b?.normalAtkDamAddRate) }) },
  { triggerId: 'suit_333', suitNum: 3, effectLabel: '恢复后第一区魔法伤害 +20%', when: { damageType: 'magicAtk' }, extract: (b, buffs) => ({ damAddMagic: round4(buffs[b?.addBuffId]?.para?.addRate) }) },
  { triggerId: 'suit_413', suitNum: 3, maxStacks: 5, defaultStacks: 5, stackLabel: '魔花层数', effectLabel: '技能增伤 +10%/层（1~5层）', when: { form: 'skill' }, extract: (b, buffs) => ({ unitSkillDamAdd: round4(buffs[b?.addBuffId]?.para?.damAdd?.skill) }) },
  { triggerId: 'suit_423', suitNum: 3, maxStacks: 5, defaultStacks: 5, stackLabel: '鼓舞层数', effectLabel: '普攻增伤 +10%/层（1~5层）', when: { form: 'normalAtk' }, extract: (b, buffs) => ({ unitNormalDamAdd: round4(buffs[b?.addBuffId]?.para?.damAdd?.normalAtk) }) },
  { triggerId: 'suit_433', suitNum: 3, effectLabel: 'HP≥80% 技能增伤 +20%', when: { form: 'skill' }, extract: (b) => ({ unitSkillDamAdd: round4(b?.skillDamAddRate) }) },
  { triggerId: 'suit_523', suitNum: 3, maxStacks: 9, defaultStacks: 5, stackLabel: '失血10%段数', effectLabel: '每失10%HP 技能增伤 +3%', when: { form: 'skill' }, extract: (b) => ({ unitSkillDamAdd: round4(b?.skillDamAddRate) }) },
]

const EQUIP_EFFECT_SPECS = [
  {
    prefixId: 'equip_001',
    effectLabel: '普攻20%概率叠5秒20%魔攻毒DoT',
    when: { form: 'normalAtk' },
    extract: () => ({}),
    extractExtraAttack: (b, buffs) => {
      const dotId = (b?.addBuff || [])[0]
      const dotBuff = dotId ? buffs?.[dotId] : null
      const dotPara = dotBuff?.para || {}
      const dmg = dotPara?.damage || {}
      return {
        kind: 'normalProbDot',
        prob: round4(b?.race ?? 0.2),
        cdSec: num(b?.cd, 3),
        durationSec: num(dotBuff?.buffTime, 5),
        tickSec: num(dotPara?.spTime, 1),
        damageType: dmg.damageType || 'magicAtk',
        elementType: dmg.elementType || 'none',
        scaling: dmg.muAddType || dmg.damageType || 'magicAtk',
        multiplier: round4(dmg.muPower ?? 0.2),
        form: 'buff',
        allowCrit: false,
      }
    },
  },
  {
    prefixId: 'equip_007',
    effectLabel: '每3次普攻释放50%物攻闪电',
    note: '实机按物理伤害单目标 1 跳结算',
    when: { form: 'normalAtk' },
    extract: () => ({}),
    extractExtraAttack: (b) => {
      const dmg = b?.actionPara?.damage || {}
      return {
        kind: 'everyNormalAttacks',
        every: Math.max(1, num(b?.checkNum, 3)),
        damageType: dmg.damageType || 'phyAtk',
        elementType: dmg.elementType || 'none',
        scaling: dmg.muAddType || dmg.damageType || 'phyAtk',
        multiplier: round4(dmg.muPower ?? 0.5),
        form: 'buff',
        allowCrit: false,
      }
    },
  },
  {
    prefixId: 'equip_011',
    effectLabel: '普攻附带10%物攻水属性伤害',
    when: { form: 'normalAtk' },
    extract: () => ({}),
    extractExtraAttack: (b) => {
      const dmg = b?.damage || {}
      return {
        kind: 'perNormalAtk',
        damageType: dmg.damageType || 'phyAtk',
        elementType: dmg.elementType || 'water',
        scaling: dmg.muAddType || dmg.damageType || 'phyAtk',
        multiplier: round4(dmg.muPower ?? 0.1),
        form: 'buff',
        allowCrit: false,
      }
    },
  },
  {
    prefixId: 'equip_015',
    maxStacks: 4,
    defaultStacks: 4,
    stackLabel: '层数',
    effectLabel: '普攻叠层 +4% 攻速/层（至多4层）',
    when: { always: true },
    extract: (b, buffs) => ({
      atkSpeedPct: round4(buffs?.[b?.addBuffId]?.para?.attr?.atkSpeed?.baseValue ?? 4),
    }),
  },
  { prefixId: 'equip_sp0102_1', effectLabel: '火属性伤害 +15%', when: { elementType: 'fire' }, extract: (b) => ({ unitElemDamAdd: { fire: round4(b?.attr?.fire?.baseValue) } }) },
  { prefixId: 'equip_sp0103_1', effectLabel: '对眩晕目标普攻/技能 +20%（独立连乘）', when: { form: ['normalAtk', 'skill'] }, extract: (b) => ({ eventMult: round4(b?.damageAddRate) }) },
  { prefixId: 'equip_sp0203_1', maxStacks: 4, defaultStacks: 4, stackLabel: '召唤物数', effectLabel: '魔法攻击 +8%/召唤物（至多4层）', when: { always: true }, extract: (b) => ({ magicAtkPct: round4(b?.magicAttackAddRate) }) },
  { prefixId: 'equip_014', effectLabel: '第一区地属性伤害 +18%', when: { elementType: 'earth' }, extract: (b) => ({ damAddElement: { earth: round4(b?.damAddItems?.[0]?.value) } }) },
  { prefixId: 'equip_301', maxStacks: 3, defaultStacks: 3, stackLabel: '层数', effectLabel: '普攻叠层技能伤害 +3%/层（独立连乘）', when: { form: 'skill' }, extract: (b, buffs) => ({ eventMult: round4(buffs[(b?.addBuff || [])[0]]?.para?.rate) }) },
  {
    prefixId: 'equip_302',
    effectLabel: '普攻暴击额外造成50%普攻伤害',
    note: '单目标时也可命中自身',
    when: { form: 'normalAtk' },
    extract: () => ({}),
    extractExtraAttack: (b) => ({
      kind: 'critEchoNormal',
      multiplierScale: round4(b?.damRate ?? 0.5),
      form: 'normalAtk',
      allowCrit: false,
    }),
  },
  {
    prefixId: 'equip_304',
    effectLabel: '每2次技能喷射100%水属性魔伤',
    note: '单目标时命中 1 发',
    when: { always: true },
    extract: () => ({}),
    extractExtraAttack: (b) => {
      const dmg = b?.damage || {}
      return {
        kind: 'everySkills',
        every: Math.max(1, num(b?.skillUseCount, 2)),
        damageType: dmg.damageType || 'magicAtk',
        elementType: dmg.elementType || 'water',
        scaling: dmg.muAddType || dmg.damageType || 'magicAtk',
        multiplier: round4(dmg.muPower ?? 1),
        form: 'buff',
        allowCrit: false,
      }
    },
  },
  { prefixId: 'equip_403', effectLabel: '附近敌人≤2名 技能增伤 +10%', when: { form: 'skill' }, extract: (b) => ({ unitSkillDamAdd: round4(b?.skillDamAddRate) }) },
  { prefixId: 'equip_404', maxStacks: 5, defaultStacks: 5, stackLabel: '层数', effectLabel: '普攻窃取目标物防 -2%/层（至多5层）', when: { always: true }, extract: (b, buffs) => ({ tgtPhyDefPct: round4(buffs[b?.targetBuffId]?.para?.attr?.phyDef?.percent) }) },
  { prefixId: 'equip_405', effectLabel: '技能增伤 +27%', when: { form: 'skill' }, extract: (b) => ({ unitSkillDamAdd: round4(b?.skillDamAddRate) }) },
  { prefixId: 'equip_501', effectLabel: '对急冻目标普攻标签增伤 +13%', when: { form: 'normalAtk' }, extract: (b) => ({ tagDamAdd: round4(b?.checkBuffDamAddRate) }) },
  { prefixId: 'equip_502', effectLabel: '获盾后技能增伤 +10%', when: { form: 'skill' }, extract: (b, buffs) => ({ unitSkillDamAdd: round4(buffs[b?.addBuffId]?.para?.damAdd?.skill) }) },
  { prefixId: 'equip_504', effectLabel: '施放技能后战斗魔攻 +10%', when: { always: true }, extract: (b, buffs) => ({ magicAtkPct: round4(buffs[(b?.addBuff || [])[1]]?.para?.attr?.magicAtk?.percent) }) },
  { prefixId: 'equip_305', effectLabel: '进图物理攻击 +10%', when: { always: true }, extract: (b, buffs) => ({ phyAtkPct: round4(buffs[(b?.addBuff || [])[0]]?.para?.attr?.phyAtk?.percent) }) },
]

/**
 * 血量阈值条件配置（按魔物 ID / 套装 triggerId / 装备 prefixId 索引）。
 * target: 'self' | 'target'
 * op: 'gt' | 'gte' | 'lt' | 'lte'
 */
export const EFFECT_HP_CONDITIONS = {
  pet_038: { target: 'self', op: 'gt', threshold: 80, suggestedHp: 85, label: '自身 HP > 80%' },
  pet_104: { target: 'self', op: 'gte', threshold: 70, suggestedHp: 75, label: '自身 HP ≥ 70%' },
  suit_313: { target: 'self', op: 'lt', threshold: 65, suggestedHp: 60, label: '自身 HP < 65%' },
  suit_433: { target: 'self', op: 'gte', threshold: 80, suggestedHp: 85, label: '自身 HP ≥ 80%' },
}

/**
 * 实战覆盖率规则配置（用于 DPS 循环折算“下次普攻强化”与“周期/冷却型”Buff）。
 */
export const EFFECT_UPTIME_RULES = {
  pet_062: { kind: 'nextNormalAtk', triggerSource: 'skillCasts', cdSec: 0, label: '放技能强化下1刀普攻' },
  suit_133: { kind: 'nextNormalAtk', triggerSource: 'skillCasts', cdSec: 12, label: '放技能强化下1刀普攻（12s冷却）' },
  suit_223: { kind: 'nextNormalAtk', triggerSource: 'interval', intervalSec: 5, label: '每5s强化下1刀普攻必暴' },
  pet_007: { kind: 'timedBuff', triggerSource: 'normalAtkInterval', intervalHits: 3, durationSec: 10, cdSec: 15, label: '15s冷却+3次普攻触发10s' },
  pet_043: { kind: 'timedBuff', triggerSource: 'interval', intervalSec: 10, durationSec: 5, label: '每10s持续5s' },
  pet_104: { kind: 'timedBuff', triggerSource: 'skillCasts', durationSec: 8, cdSec: 8, label: '放技能持续8s（8s冷却）' },
  pet_078: { kind: 'cdReductionTimedDebuff', baseCdSec: 60, normReduceSec: 2, skillReduceSec: 10, durationSec: 8, label: '60s冷却(普攻-2s/技能-10s)持续8s' },
  equip_504: { kind: 'timedBuff', triggerSource: 'skillCasts', durationSec: 8, cdSec: 8, label: '放技能持续8s（8s冷却）' },
}

export function checkHpCondition(cond, context = {}) {
  if (!cond) return { ok: true, condition: null, reason: '' }
  const rawHp = cond.target === 'target' ? context?.targetHpPct : context?.selfHpPct
  if (rawHp === undefined || rawHp === null || rawHp === '') {
    return { ok: true, condition: cond, reason: '' }
  }
  const raw = Number(rawHp)
  if (!Number.isFinite(raw)) {
    return { ok: true, condition: cond, reason: '' }
  }
  const hp = Math.max(1, Math.min(100, raw))
  let ok = true
  if (cond.op === 'gt') ok = hp > cond.threshold
  else if (cond.op === 'gte') ok = hp >= cond.threshold
  else if (cond.op === 'lt') ok = hp < cond.threshold
  else if (cond.op === 'lte') ok = hp <= cond.threshold
  const who = cond.target === 'target' ? '目标' : '自身'
  const reason = ok ? '' : `当前${who}HP ${Math.round(hp)}% 未满足 ${cond.label}`
  return { ok, condition: cond, reason }
}

export function checkEffectHpCondition(effectOrId, context = {}) {
  const id = typeof effectOrId === 'string' ? effectOrId : effectOrId?.id
  const cond = (typeof effectOrId === 'object' && effectOrId?.hpCondition) || EFFECT_HP_CONDITIONS[id] || null
  return checkHpCondition(cond, context)
}

export function computeEffectUptime(effectId, rotationStats = {}, mode = 'realistic') {
  const rule = EFFECT_UPTIME_RULES[effectId] || null
  if (!rule) {
    return { ratio: 1, enhancedHits: 0, triggers: 0, rule: null, detail: '' }
  }
  const durationSec = Math.max(0.01, num(rotationStats.durationSec, 30))
  const skillCasts = Math.max(0, num(rotationStats.skillCasts, 0))
  const normalCasts = Math.max(0, num(rotationStats.normalCasts, 0))
  const attackInterval = Math.max(0.05, num(rotationStats.attackInterval, 1.5))

  if (mode === 'peak') {
    const enhancedHits = rule.kind === 'nextNormalAtk' ? normalCasts : 0
    return {
      ratio: 1,
      enhancedHits,
      triggers: enhancedHits,
      rule,
      detail: '满覆盖峰值 100%',
    }
  }

  if (rule.kind === 'nextNormalAtk') {
    let triggers = 0
    if (rule.triggerSource === 'skillCasts') {
      if (skillCasts > 0) {
        triggers = rule.cdSec > 0 ? Math.min(skillCasts, durationSec / rule.cdSec) : skillCasts
      }
    } else if (rule.triggerSource === 'interval') {
      triggers = durationSec / Math.max(0.1, num(rule.intervalSec, 5))
    }
    const enhancedHits = Math.min(normalCasts, triggers)
    const ratio = normalCasts > 0 ? Math.min(1, Math.max(0, enhancedHits / normalCasts)) : 0
    return {
      ratio,
      enhancedHits: Math.round(enhancedHits * 100) / 100,
      triggers: Math.round(triggers * 100) / 100,
      rule,
      detail: `强化普攻 ${Math.round(enhancedHits * 10) / 10}/${Math.round(normalCasts * 10) / 10} 刀 (${Math.round(ratio * 100)}%)`,
    }
  }

  if (rule.kind === 'timedBuff') {
    let ratio = 1
    if (rule.triggerSource === 'normalAtkInterval') {
      if (normalCasts <= 0) {
        ratio = 0
      } else {
        const cycleSec = Math.max(
          num(rule.durationSec, 10),
          num(rule.cdSec, 15) + num(rule.intervalHits, 3) * attackInterval,
        )
        ratio = Math.min(1, num(rule.durationSec, 10) / cycleSec)
      }
    } else if (rule.triggerSource === 'interval') {
      ratio = Math.min(1, num(rule.durationSec, 5) / Math.max(0.1, num(rule.intervalSec, 10)))
    } else if (rule.triggerSource === 'skillCasts') {
      if (skillCasts <= 0) {
        ratio = 0
      } else {
        const avgSkillCycle = durationSec / skillCasts
        const effectiveCycle = Math.max(num(rule.cdSec, 8), avgSkillCycle)
        ratio = Math.min(1, num(rule.durationSec, 8) / effectiveCycle)
      }
    }
    return {
      ratio: Math.max(0, ratio),
      enhancedHits: 0,
      triggers: 0,
      rule,
      detail: `周期覆盖 ${Math.round(ratio * 100)}%`,
    }
  }

  if (rule.kind === 'cdReductionTimedDebuff') {
    const cdReducePerSec = (normalCasts * num(rule.normReduceSec, 2) + skillCasts * num(rule.skillReduceSec, 10)) / durationSec
    const speed = 1 + Math.max(0, cdReducePerSec)
    const effectiveCd = num(rule.baseCdSec, 60) / speed
    const ratio = Math.min(1, num(rule.durationSec, 8) / Math.max(0.1, effectiveCd))
    return {
      ratio: Math.max(0, ratio),
      enhancedHits: 0,
      triggers: Math.round((durationSec / effectiveCd) * 100) / 100,
      rule,
      detail: `等效冷却 ${Math.round(effectiveCd * 10) / 10}s · 覆盖 ${Math.round(ratio * 100)}%`,
    }
  }

  return { ratio: 1, enhancedHits: 0, triggers: 0, rule, detail: '' }
}

/**
 * 构建供 damage-calc.json 使用的精简特效目录（零手写倍率，直接读取原表）。
 */
export function buildDamageEffectsCatalog({
  petsData = {},
  skillTriggersData = {},
  buffDatas = {},
  equipSuitsData = {},
  equipGlobalConfigData = {},
  visibleSuitIds = null,
  visibleEquipPrefixIds = null,
} = {}) {
  const petList = Array.isArray(petsData?.pets) ? petsData.pets : []
  const pets = []

  for (const pet of petList) {
    const meta = PET_TRAIT_META[pet.id]
    if (!meta) continue
    const traitSkill = (pet.skills || []).find((s) => s.type === 'trait')
    const triggerConf = skillTriggersData?.[traitSkill?.id]
    if (!traitSkill || !triggerConf?.levelData) continue

    const levelEntries = Object.keys(triggerConf.levelData)
      .sort((a, b) => Number(a) - Number(b))
      .map((lvKey) => {
        const lvTrigger = triggerConf.levelData[lvKey]
        const buff = buffDatas[lvTrigger?.buffId]
        const mods = extractPetTraitLevelMods(pet.id, buff?.para || {}, buffDatas)
        return {
          level: Number(lvTrigger?.skillLevel || lvKey),
          des: stripRichBraces(lvTrigger?.des),
          mods: mods || {},
        }
      })

    if (!levelEntries.length) continue
    pets.push({
      id: pet.id,
      name: pet.name,
      icon: pet.monImg || '',
      elementName: pet.elementName || '',
      traitName: traitSkill.name || '',
      effectLabel: meta.effectLabel,
      synergyLabel: meta.synergyLabel || '',
      note: meta.note || '',
      maxStacks: meta.maxStacks || 1,
      defaultStacks: meta.defaultStacks || 1,
      stackLabel: meta.stackLabel || '',
      when: meta.when,
      hpCondition: EFFECT_HP_CONDITIONS[pet.id] || null,
      uptimeRule: EFFECT_UPTIME_RULES[pet.id] || null,
      levels: levelEntries,
    })
  }

  // 套装特效按 equipSuit 映射关联套装名
  const suitByTrigger = new Map()
  for (const suit of Object.values(equipSuitsData || {})) {
    for (const sd of suit?.suitData || []) {
      if (sd?.skillTriggerId) {
        suitByTrigger.set(sd.skillTriggerId, { suitId: suit.typeId, suitName: suit.suitName, suitDes: stripRichBraces(sd.suitDes) })
      }
    }
  }

  const suits = []
  for (const spec of SUIT_EFFECT_SPECS) {
    const trigger = skillTriggersData?.[spec.triggerId]?.levelData?.['1']
    const suitInfo = suitByTrigger.get(spec.triggerId)
    if (!trigger || !suitInfo) continue
    if (visibleSuitIds && !visibleSuitIds.has(suitInfo.suitId)) continue
    const buffPara = buffDatas?.[trigger.buffId]?.para || {}
    const mods = spec.extract(buffPara, buffDatas)
    suits.push({
      id: spec.triggerId,
      suitId: suitInfo.suitId,
      suitName: suitInfo.suitName,
      suitNum: spec.suitNum,
      name: `${suitInfo.suitName} (${spec.suitNum}件)`,
      effectLabel: spec.effectLabel,
      des: suitInfo.suitDes || stripRichBraces(trigger.des),
      maxStacks: spec.maxStacks || 1,
      defaultStacks: spec.defaultStacks || 1,
      stackLabel: spec.stackLabel || '',
      when: spec.when,
      hpCondition: EFFECT_HP_CONDITIONS[spec.triggerId] || null,
      uptimeRule: EFFECT_UPTIME_RULES[spec.triggerId] || null,
      mods,
    })
  }

  // 装备词条按 prefixPool 提取真实名字与描述
  const prefixPool = equipGlobalConfigData?.prefixPool || {}
  const equips = []
  for (const spec of EQUIP_EFFECT_SPECS) {
    if (visibleEquipPrefixIds && !visibleEquipPrefixIds.has(spec.prefixId)) continue
    const pool = prefixPool[spec.prefixId]
    const triggerId = pool?.skillTriggerId || spec.prefixId
    const levelKey = String(pool?.level || '1')
    const trigger = skillTriggersData?.[triggerId]?.levelData?.[levelKey] || skillTriggersData?.[triggerId]?.levelData?.['1']
    if (!trigger) continue
    const buffPara = buffDatas?.[trigger.buffId]?.para || {}
    const mods = spec.extract(buffPara, buffDatas)
    const extraAttack = spec.extractExtraAttack ? spec.extractExtraAttack(buffPara, buffDatas) : null
    equips.push({
      id: spec.prefixId,
      name: pool?.name || trigger.skillName || spec.prefixId,
      effectLabel: spec.effectLabel,
      ...(spec.note ? { note: spec.note } : {}),
      des: stripRichBraces(trigger.des),
      maxStacks: spec.maxStacks || 1,
      defaultStacks: spec.defaultStacks || 1,
      stackLabel: spec.stackLabel || '',
      when: spec.when,
      hpCondition: EFFECT_HP_CONDITIONS[spec.prefixId] || null,
      uptimeRule: EFFECT_UPTIME_RULES[spec.prefixId] || null,
      mods,
      ...(extraAttack ? { extraAttack } : {}),
    })
  }

  // 幽界薄雾（洛莉安的晚礼服 1~4 阶）合并为 1 个可切阶数条目
  const mistPrefixIds = ['equip_sp0101_1', 'equip_sp0101_2', 'equip_sp0101_3', 'equip_sp0101_4']
  const mistVisible = !visibleEquipPrefixIds || mistPrefixIds.some((id) => visibleEquipPrefixIds.has(id))
  const mistTriggerLevels = skillTriggersData?.equip_sp0101?.levelData || {}
  const mistLevels = [1, 2, 3, 4]
    .filter((lv) => !visibleEquipPrefixIds || visibleEquipPrefixIds.has(`equip_sp0101_${lv}`))
    .map((lv) => {
      const trig = mistTriggerLevels[String(lv)]
      if (!trig) return null
      const para = buffDatas?.[trig.buffId]?.para || {}
      const subPara = para?.addNewBuff?.newBuffPara || {}
      return {
        level: lv,
        label: Number(subPara.skill2CdReduce) > 0 ? `${lv}阶(满)` : `${lv}阶`,
        des: stripRichBraces(trig.des),
        addLayers: num(para.addLayerNum, 3),
        maxStacks: num(subPara.maxLayPara, 6),
        durationSec: num(para.addNewBuff?.newBuffTime, 15),
        attackSpeedAdd: num(subPara.attackSpeedAdd, 5),
        skill2CdReduce: round4(subPara.skill2CdReduce || 0),
      }
    })
    .filter(Boolean)

  if (mistVisible && mistLevels.length) {
    const topLv = mistLevels[mistLevels.length - 1]
    equips.push({
      id: 'equip_sp0101',
      name: prefixPool.equip_sp0101_4?.name || prefixPool.equip_sp0101_1?.name || '幽界薄雾',
      effectLabel: `放技能+${topLv.addLayers}层/普攻耗1层：+${topLv.attackSpeedAdd}%攻速/层，满级2技能CD-${topLv.skill2CdReduce || 1.5}s`,
      note: `1~3阶仅攻速生效；4阶满级每次耗层可缩减 2 技能当前冷却 ${topLv.skill2CdReduce || 1.5}s`,
      des: topLv.des,
      maxStacks: 1,
      defaultStacks: 1,
      stackLabel: '',
      defaultLevel: topLv.level,
      levels: mistLevels,
      when: { always: true },
      hpCondition: null,
      uptimeRule: null,
      mods: {},
    })
  }

  return { pets, suits, equips }
}

/**
 * 判断某个特效在当前释放的技能形态 / 伤害类型 / 元素属性下是否生效。
 */
export function isEffectApplicable(effect, context = {}) {
  const hpCheck = checkEffectHpCondition(effect, context)
  if (!hpCheck.ok) return false

  const when = effect?.when
  if (!when || when.always) return true
  const form = context.form || 'skill'
  const damageType = context.damageType || 'phyAtk'
  const elementType = context.elementType || 'none'

  if (when.form) {
    const allowed = Array.isArray(when.form) ? when.form : [when.form]
    if (!allowed.includes(form)) return false
  }
  if (when.damageType && when.damageType !== damageType) return false
  if (when.elementType && when.elementType !== elementType) return false
  return true
}

function addMods(acc, mods, scale = 1, ratio = 1) {
  if (!mods || scale <= 0) return
  if (mods.phyAtkPct) acc.phyAtkPct += num(mods.phyAtkPct) * scale
  if (mods.magicAtkPct) acc.magicAtkPct += num(mods.magicAtkPct) * scale
  if (mods.atkSpeedPct) acc.atkSpeedPct += num(mods.atkSpeedPct) * scale
  if (mods.crit) acc.crit += num(mods.crit) * scale
  if (mods.critDam) acc.critDam += num(mods.critDam) * scale
  if (mods.realCrit && ratio > 0) {
    acc.realCritRatio = Math.max(acc.realCritRatio || 0, Math.min(1, ratio))
    if (acc.realCritRatio >= 1 - 1e-6) acc.realCrit = true
  }
  if (mods.damAddPhy) acc.damAddPhy += num(mods.damAddPhy) * scale
  if (mods.damAddMagic) acc.damAddMagic += num(mods.damAddMagic) * scale
  if (mods.tagDamAdd) acc.tagDamAdd += num(mods.tagDamAdd) * scale
  if (mods.tgtPhyDefPct) acc.tgtPhyDefPct += num(mods.tgtPhyDefPct) * scale
  if (mods.tgtMagicDefPct) acc.tgtMagicDefPct += num(mods.tgtMagicDefPct) * scale
  if (mods.unitAtkDamAdd) acc.unitAtkDamAdd += num(mods.unitAtkDamAdd) * scale
  if (mods.unitPhyDamAdd) acc.unitPhyDamAdd += num(mods.unitPhyDamAdd) * scale
  if (mods.unitMagicDamAdd) acc.unitMagicDamAdd += num(mods.unitMagicDamAdd) * scale
  if (mods.unitNormalDamAdd) acc.unitNormalDamAdd += num(mods.unitNormalDamAdd) * scale
  if (mods.unitSkillDamAdd) acc.unitSkillDamAdd += num(mods.unitSkillDamAdd) * scale
  if (mods.summonUnitAtkDamAdd) acc.summonUnitAtkDamAdd += num(mods.summonUnitAtkDamAdd) * scale

  for (const el of ['fire', 'water', 'wind', 'earth']) {
    if (mods.damAddElement?.[el]) acc.damAddElement[el] += num(mods.damAddElement[el]) * scale
    if (mods.unitElemDamAdd?.[el]) acc.unitElemDamAdd[el] += num(mods.unitElemDamAdd[el]) * scale
  }
}

/**
 * 汇总当前勾选的魔物特性、套装效果与装备特技词条，返回各公式区的净修正值。
 */
export function aggregateDamageEffects(catalog = {}, selection = {}, context = {}, options = {}) {
  const uptimeMap = options?.uptimeMap || null
  const acc = {
    phyAtkPct: 0,
    magicAtkPct: 0,
    atkSpeedPct: 0,
    crit: 0,
    critDam: 0,
    realCrit: false,
    realCritRatio: 0,
    damAddPhy: 0,
    damAddMagic: 0,
    damAddElement: { fire: 0, water: 0, wind: 0, earth: 0 },
    tagDamAdd: 0,
    tgtPhyDefPct: 0,
    tgtMagicDefPct: 0,
    unitAtkDamAdd: 0,
    unitPhyDamAdd: 0,
    unitMagicDamAdd: 0,
    unitNormalDamAdd: 0,
    unitSkillDamAdd: 0,
    summonUnitAtkDamAdd: 0,
    unitElemDamAdd: { fire: 0, water: 0, wind: 0, earth: 0 },
    extraEventMult: 1,
    activeItems: [],
  }

  const pets = Array.isArray(catalog?.pets) ? catalog.pets : []
  const suits = Array.isArray(catalog?.suits) ? catalog.suits : []
  const equips = Array.isArray(catalog?.equips) ? catalog.equips : []

  // 1. 魔物特性（单选槽位）
  if (selection.petId) {
    const pet = pets.find((p) => p.id === selection.petId)
    if (pet) {
      const lvIdx = Math.max(0, Math.min(pet.levels.length - 1, (Number(selection.petLevel || 7) - 1)))
      const lvEntry = pet.levels[lvIdx] || pet.levels[pet.levels.length - 1]
      const stacks = Math.max(1, Math.min(pet.maxStacks || 1, Number(selection.petStacks || pet.defaultStacks || 1)))
      const hpCheck = checkEffectHpCondition(pet, context)
      const applied = isEffectApplicable(pet, context)
      const mods = lvEntry?.mods || {}
      const uptimeEntry = uptimeMap?.[pet.id]
      const ratio = applied ? (uptimeEntry ? Math.max(0, Math.min(1, num(uptimeEntry.ratio, 1))) : 1) : 0

      // 吵吵蕈 / 臭臭蕈队友联动暴击暴伤为常驻属性
      if (selection.petSynergy && mods.synergyMods) {
        addMods(acc, mods.synergyMods, 1, 1)
      }
      if (applied && ratio > 0) {
        addMods(acc, mods, stacks * ratio, ratio)
        if (mods.eventMult) {
          const factor = 1 + num(mods.eventMult) * stacks * ratio
          acc.extraEventMult *= factor
        }
      }
      acc.activeItems.push({
        id: pet.id,
        label: `${pet.name}·${pet.traitName} Lv.${lvEntry?.level || 7}`,
        applied: (applied && ratio > 0) || Boolean(selection.petSynergy && mods.synergyMods),
        uptimeRatio: ratio,
        uptimeDetail: uptimeEntry?.detail || '',
        hpCheck,
      })
    }
  }

  // 2. 套装特效（多选）
  const suitStacks = selection.suitStacks || {}
  for (const suitId of selection.suitIds || []) {
    const suit = suits.find((s) => s.id === suitId)
    if (!suit) continue
    const stacks = Math.max(1, Math.min(suit.maxStacks || 1, Number(suitStacks[suitId] || suit.defaultStacks || 1)))
    const hpCheck = checkEffectHpCondition(suit, context)
    const applied = isEffectApplicable(suit, context)
    const uptimeEntry = uptimeMap?.[suit.id]
    const ratio = applied ? (uptimeEntry ? Math.max(0, Math.min(1, num(uptimeEntry.ratio, 1))) : 1) : 0
    if (applied && ratio > 0) {
      addMods(acc, suit.mods, stacks * ratio, ratio)
      if (suit.mods?.eventMult) {
        acc.extraEventMult *= (1 + num(suit.mods.eventMult) * stacks * ratio)
      }
    }
    acc.activeItems.push({
      id: suit.id,
      label: suit.maxStacks > 1 ? `${suit.name}×${stacks}` : suit.name,
      applied: applied && ratio > 0,
      uptimeRatio: ratio,
      uptimeDetail: uptimeEntry?.detail || '',
      hpCheck,
    })
  }

  // 3. 装备词条（多选）
  const equipStacks = selection.equipStacks || {}
  const seenEquipIds = new Set()
  for (const rawEquipId of selection.equipIds || []) {
    const mistMatch = /^equip_sp0101_(\d+)$/.exec(String(rawEquipId))
    const equipId = mistMatch ? 'equip_sp0101' : rawEquipId
    if (seenEquipIds.has(equipId)) continue
    seenEquipIds.add(equipId)

    const eq = equips.find((e) => e.id === equipId)
    if (!eq) continue
    const tierLevel = eq.levels?.length
      ? Number(equipStacks[equipId] ?? equipStacks[rawEquipId] ?? (mistMatch ? Number(mistMatch[1]) : eq.defaultLevel) ?? eq.levels[eq.levels.length - 1]?.level ?? 4)
      : null
    const tierEntry = tierLevel ? getEquipTierEntry(eq, tierLevel) : null
    const stacks = eq.levels?.length
      ? 1
      : Math.max(1, Math.min(eq.maxStacks || 1, Number(equipStacks[equipId] || eq.defaultStacks || 1)))
    const hpCheck = checkEffectHpCondition(eq, context)
    const applied = isEffectApplicable(eq, context)
    const uptimeEntry = uptimeMap?.[eq.id]
    const ratio = applied ? (uptimeEntry ? Math.max(0, Math.min(1, num(uptimeEntry.ratio, 1))) : 1) : 0
    if (applied && ratio > 0) {
      addMods(acc, eq.mods, stacks * ratio, ratio)
      if (eq.mods?.eventMult) {
        acc.extraEventMult *= (1 + num(eq.mods.eventMult) * stacks * ratio)
      }
    }
    const label = tierEntry
      ? `${eq.name} ${tierEntry.level}阶`
      : (eq.maxStacks > 1 ? `${eq.name}×${stacks}` : eq.name)
    acc.activeItems.push({
      id: eq.id,
      label,
      applied: applied && ratio > 0,
      uptimeRatio: ratio,
      uptimeDetail: uptimeEntry?.detail || '',
      hpCheck,
    })
  }

  return acc
}

export function getEquipTierEntry(eq, tierLevel) {
  const levels = Array.isArray(eq?.levels) ? eq.levels : []
  if (!levels.length) return null
  const lv = Number(tierLevel || eq.defaultLevel || levels[levels.length - 1]?.level || 1)
  return levels.find((l) => l.level === lv) || levels[levels.length - 1]
}

/**
 * 依据 EquipBuff_sp0101.cs / EquipBuff_sp0101AddBuff.cs 推算「幽界薄雾」在循环中的稳态平均层数、
 * 战斗攻速加成（%）以及 2 技能冷却每秒缩减量。
 */
export function computeMistRotationStats(mistEntry, tierLevel, {
  durationSec = 30,
  skillCastsTotal = 0,
  normalCastsTotal = 0,
  uptimeMode = 'realistic',
} = {}) {
  const tier = getEquipTierEntry(mistEntry, tierLevel)
  if (!tier || durationSec <= 0) {
    return {
      level: Number(tierLevel || 4),
      avgStacks: 0,
      atkSpeedBonusPct: 0,
      consumedStacks: 0,
      consumeRatePerSec: 0,
      skill2CdReduce: 0,
      skill2CdReducePerSec: 0,
      mistRatio: 0,
      detail: '未触发',
    }
  }

  const addLayers = Math.max(1, num(tier.addLayers, 3))
  const maxStacks = Math.max(1, num(tier.maxStacks, 6))
  const speedPerLayer = num(tier.attackSpeedAdd, 5)
  const cdReduce = Math.max(0, num(tier.skill2CdReduce, 0))
  const skills = Math.max(0, num(skillCastsTotal, 0))
  const normals = Math.max(0, num(normalCastsTotal, 0))

  if (uptimeMode === 'peak') {
    const consumeRatePerSec = normals / durationSec
    const skill2CdReducePerSec = consumeRatePerSec * cdReduce
    const atkSpeedBonusPct = maxStacks * speedPerLayer
    return {
      level: tier.level,
      avgStacks: maxStacks,
      atkSpeedBonusPct,
      consumedStacks: normals,
      consumeRatePerSec,
      skill2CdReduce: cdReduce,
      skill2CdReducePerSec,
      mistRatio: normals > 0 ? 1 : 0,
      detail: `${tier.level}阶 · 满层 +${atkSpeedBonusPct}%攻速${cdReduce > 0 ? ` · 2技能减CD ${skill2CdReducePerSec.toFixed(2)}s/s` : ''}`,
    }
  }

  if (skills <= 0 || normals <= 0) {
    return {
      level: tier.level,
      avgStacks: 0,
      atkSpeedBonusPct: 0,
      consumedStacks: 0,
      consumeRatePerSec: 0,
      skill2CdReduce: cdReduce,
      skill2CdReducePerSec: 0,
      mistRatio: 0,
      detail: `${tier.level}阶 · 需同时启用普攻与主动技能触发`,
    }
  }

  const consumedStacks = Math.min(normals, skills * addLayers)
  const mistRatio = Math.min(1, consumedStacks / normals)
  const hitsPerSkill = normals / skills

  // 模拟 12 轮放技能→耗层稳态，离散对齐“放技能 +3 层、每次普攻 -1 层”机制
  let stacks = 0
  let steadyAvg = 0
  for (let i = 0; i < 12; i += 1) {
    stacks = Math.min(maxStacks, stacks + addLayers)
    const activeHits = Math.min(stacks, hitsPerSkill)
    const activeMean = activeHits > 0 ? stacks - Math.max(0, activeHits - 1) / 2 : 0
    steadyAvg = (activeHits / hitsPerSkill) * activeMean
    stacks = Math.max(0, stacks - hitsPerSkill)
  }

  const avgStacks = Math.round(Math.max(0, Math.min(maxStacks, steadyAvg)) * 100) / 100
  const atkSpeedBonusPct = Math.round(avgStacks * speedPerLayer * 100) / 100
  const consumeRatePerSec = consumedStacks / durationSec
  const skill2CdReducePerSec = consumeRatePerSec * cdReduce

  return {
    level: tier.level,
    avgStacks,
    atkSpeedBonusPct,
    consumedStacks,
    consumeRatePerSec,
    skill2CdReduce: cdReduce,
    skill2CdReducePerSec,
    mistRatio,
    detail: `${tier.level}阶 · 均${avgStacks.toFixed(1)}层 (+${atkSpeedBonusPct.toFixed(1)}%攻速)${cdReduce > 0 ? ` · 2技能-${cdReduce}s/耗层` : ''}`,
  }
}
