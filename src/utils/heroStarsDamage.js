/**
 * 全角色 160 枚星阶技能（命座）的构建期提取与运行时乘区/技能改写聚合。
 *
 * 严格按 1.7.15 Assembly-CSharp `*Star*.cs` 核对口径：
 * - panelStatic（raw/skillTrigger buffEffect 为空，即 HeroBattleAttributeGroup.heroStarSkill_*）：
 *   已在游戏角色面板白字中体现，计算器仅展示说明、不重复叠加；
 * - utility：护盾、回血、回蓝、减伤、冷缩、召唤物持续等非直伤增幅机制，标注说明；
 * - combat：实战进图激活的独立乘区、技能倍率乘算（muPower *= 1+rate）、额外伤害段、必暴、暴伤、战斗加攻、目标降防等。
 */
import { checkHpCondition, isEffectApplicable } from './damageEffects.js'
import { getSkillDotProfile } from './damageDoTAndSummons.js'

export const STAR_HP_CONDITIONS = {
  '03206': { target: 'target', op: 'lt', threshold: 50, suggestedHp: 40, label: '目标 HP < 50%' },
  '03208': { target: 'target', op: 'lt', threshold: 50, suggestedHp: 40, label: '目标 HP < 50%' },
}

export function checkStarHpCondition(starOrId, context = {}) {
  const id = typeof starOrId === 'string' ? starOrId : starOrId?.id
  const cond = (typeof starOrId === 'object' && starOrId?.hpCondition) || STAR_HP_CONDITIONS[id] || null
  return checkHpCondition(cond, context)
}

const ELEM_ZH_TO_EN = {
  火: 'fire',
  水: 'water',
  风: 'wind',
  地: 'earth',
}

function stripBraces(text) {
  return String(text || '').replace(/\{([^}]*)\}/g, '$1').trim()
}

function num(val, fallback = 0) {
  const n = Number(val)
  return Number.isFinite(n) ? n : fallback
}

function round4(val) {
  return Math.round(num(val) * 10000) / 10000
}

function normElem(el) {
  if (!el) return 'none'
  return ELEM_ZH_TO_EN[el] || el
}

function toSeg(damageInfo, extra = {}) {
  if (!damageInfo) return null
  return {
    damageType: damageInfo.damageType || 'phyAtk',
    elementType: normElem(damageInfo.elementType),
    scaling: damageInfo.muAddType || damageInfo.damageType || 'phyAtk',
    multiplier: round4(damageInfo.muPower),
    baseDamage: num(damageInfo.baseDamage),
    ...extra,
  }
}

/**
 * 160 枚星阶中真正参与「伤害数值计算」的战斗向规则表（按星阶 ID 索引）。
 * 未列入的 ID 根据是否有 buffId / buffEffect 自动识别为 panelStatic（-）或 utility。
 */
const COMBAT_STAR_EXTRACTORS = {
  // ===== 希尔 001 =====
  '00106': {
    label: '普攻对眩晕标签增伤',
    when: { form: 'normalAtk' },
    extract: (p) => ({ mods: { tagDamAdd: round4(p.addDamage) }, badge: `普攻对眩晕+${Math.round(num(p.addDamage) * 100)}%` }),
  },
  '00107': {
    label: '技能1命中降目标双防',
    when: { always: true },
    extract: (p, buffs) => {
      const val = num(buffs[p.addBuff]?.para?.value)
      return { mods: { tgtPhyDefPct: val, tgtMagicDefPct: val }, badge: `目标双防${Math.round(val * 100)}%` }
    },
  },
  '00108': {
    label: '护盾消失时重置技能1冷却（8秒内置冷却）',
    when: { always: true },
    extract: (p) => {
      const cd = Math.max(1, num(p.cd, 8))
      return {
        skillResetHook: { skillId: p.skillId || '00102', intervalSec: cd },
        badge: `破盾/消盾重置重锤眩晕（内置CD ${cd}s）`,
      }
    },
  },

  // ===== 茜塔 005 =====
  '00505': {
    label: '技能1事件独立连乘',
    when: { skillId: '00502' },
    extract: (p) => ({ mods: { eventMult: round4(p.skillDamAdd) }, badge: `狂斧一击×${(1 + num(p.skillDamAdd)).toFixed(2)}` }),
  },

  // ===== 拉碧丝 007 =====
  '00707': {
    label: '技能2附加友方全伤增益',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addBuffId]?.para?.damAddRate)
      return { mods: { unitAtkDamAdd: val }, badge: `通用全伤+${Math.round(val * 100)}%` }
    },
  },

  // ===== 夏库塔拉 008 =====
  '00805': {
    label: '技能1倍率提升',
    when: { skillId: '00802' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAddRate), badge: `妖炎风暴倍率+${Math.round(num(p.skill1DamAddRate) * 100)}%` }),
  },
  '00806': {
    label: '光环友方全伤增益',
    when: { always: true },
    extract: (p) => ({ mods: { unitAtkDamAdd: round4(p.damAddRate) }, badge: `全伤+${Math.round(num(p.damAddRate) * 100)}%` }),
  },
  '00808': {
    label: '技能2沙炎舞步附加5秒灼烧DoT',
    when: { skillId: '00803' },
    extract: () => ({
      extraDots: [
        {
          name: '烈焰舞步灼烧（Buff DoT）',
          damageType: 'magicAtk',
          elementType: 'fire',
          scaling: 'magicAtk',
          multiplier: 0.3,
          baseDamage: 0,
          ticks: 5,
        },
      ],
      badge: '技能2附加灼烧 30%/s×5s',
    }),
  },

  // ===== 可可娜 009 =====
  '00905': {
    label: '技能1夜鳞毒倍率提高并范围扩散',
    when: { skillId: '00902' },
    extract: (p) => {
      const add = round4(p.buffDamAddRate)
      return {
        segmentMuPowerAdd: { 1: add },
        badge: `夜鳞毒倍率+${Math.round(add * 100)}%`,
      }
    },
  },
  '00907': {
    label: '最近友方物攻加成（仅对队友生效，测他人/组队可用）',
    when: { always: true },
    extract: (p, buffs) => {
      const bid = (p.addBuff || [])[0]
      const val = round4(buffs[bid]?.para?.atk)
      return { mods: { phyAtkPct: val }, badge: `最近友方物攻+${Math.round(val * 100)}%` }
    },
  },
  '00908': {
    label: '技能2改为发射16枚月光箭（对单全命中）',
    when: { skillId: '00903' },
    extract: (p) => {
      const hits = Math.max(9, num(p.hitCount, 16))
      return {
        segmentTicksOverride: { 0: hits },
        dotSummaryOverride: `月华齐射 ${hits} 枚月光箭（对单全命中）`,
        badge: `月光箭 9 → ${hits} 枚`,
      }
    },
  },

  // ===== 缇莎 011 =====
  '01105': {
    label: '技能2附加5秒结晶持续魔法伤害',
    when: { skillId: '01103' },
    extract: (p, buffs) => {
      const bConf = buffs[p.addBuffId] || {}
      const d = bConf?.para?.damage || {}
      const mul = round4(d.muPower)
      const ticks = Math.max(1, Math.round(num(bConf.buffTime, 5) / Math.max(0.1, num(bConf?.para?.spTime, 1))))
      return {
        extraDots: mul > 0
          ? [{
              name: `${bConf.buffName || '结晶'}（Buff DoT）`,
              damageType: d.damageType || 'magicAtk',
              elementType: d.elementType || 'none',
              scaling: d.muAddType || 'magicAtk',
              multiplier: mul,
              baseDamage: num(d.baseDamage, 0),
              ticks,
            }]
          : [],
        badge: `结晶 ${Math.round(mul * 100)}%/s×${ticks}s`,
      }
    },
  },
  '01107': {
    label: '每触发天赋无尽魔力减少全技能冷却',
    when: { always: true },
    extract: (p) => {
      const cdDownSec = num(p.cdDown)
      return {
        normalEveryCooldownCut: { every: 5, cdDownSec },
        badge: `每5次普攻全技能CD -${cdDownSec}s`,
      }
    },
  },
  '01108': {
    label: '施放技能后下1次普攻附加60%魔攻魔法伤害',
    when: { always: true },
    extract: (p, buffs) => {
      const d = buffs[p.addBuffId]?.para?.damage || {}
      const mul = round4(d.muPower || 0.6)
      return {
        starProc: {
          id: '01108',
          name: '地脉潜能（星阶4）',
          kind: 'perSkillCast',
          damageType: d.damageType || 'magicAtk',
          elementType: d.elementType || 'none',
          scaling: d.muAddType || 'magicAtk',
          multiplier: mul,
          form: 'normalAtk',
          allowCrit: false,
          ruleLabel: `每次放技能后下1次普攻附加 ${Math.round(mul * 100)}% 魔伤`,
        },
        badge: `放技能后下1次普攻+${Math.round(mul * 100)}%魔攻`,
      }
    },
  },

  // ===== 沃夫加 012 =====
  '01205': {
    label: '普攻多重射击总倍率（单目标全吃；多目标由敌人均摊）',
    when: { skillId: '01201' },
    extract: (p) => ({
      skillMultScale: round4(Math.max(0, num(p.muPowerAdd, 1) - 1)),
      badge: `普攻总倍率${Math.round(num(p.muPowerAdd) * 100)}%（单目标）`,
    }),
  },
  '01206': {
    label: '房间仅剩1名敌人时攻速加成提高',
    when: { always: true },
    extract: (p) => {
      const val = num(p.atkSpeedUp)
      return { mods: { atkSpeedAddPct: val }, badge: `对单攻速+${val}%` }
    },
  },
  '01208': {
    label: '小队仅剩自己时物攻提升',
    when: { always: true },
    extract: (p) => ({ mods: { phyAtkPct: round4(p.atkAdd) }, badge: `孤狼物攻+${Math.round(num(p.atkAdd) * 100)}%` }),
  },

  // ===== 皮塔 014 =====
  '01405': {
    label: '技能1事件独立连乘',
    when: { skillId: '01402' },
    extract: (p) => ({ mods: { eventMult: round4(p.skillDamAddRate) }, badge: `痛宰背刺×${(1 + num(p.skillDamAddRate)).toFixed(2)}` }),
  },
  '01406': {
    label: '附近流血敌人数技能连乘',
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '附近流血敌人',
    when: { skillIds: ['01402', '01403'] },
    extract: (p) => ({ mods: { eventMult: round4(p.skillDamAddRate) }, badge: `技能+${Math.round(num(p.skillDamAddRate) * 100)}%/名(连乘)` }),
  },
  '01408': {
    label: '普攻附加5秒15%物攻流血DoT',
    when: { always: true },
    extract: (p, buffs) => {
      const bid = (p.addBuff || [])[0]
      const d = buffs[bid]?.para?.damage || {}
      const mul = round4(d.muPower || 0.15)
      return {
        starProc: {
          id: '01408',
          name: '山狐流血（星阶4）',
          kind: 'sustainedBuffDot',
          damageType: d.damageType || 'phyAtk',
          elementType: d.elementType || 'none',
          scaling: d.muAddType || 'phyAtk',
          multiplier: mul,
          form: 'buff',
          allowCrit: false,
          ruleLabel: `普攻维持流血每秒 ${Math.round(mul * 100)}% 物攻`,
        },
        badge: `普攻附加流血 ${Math.round(mul * 100)}%/s`,
      }
    },
  },

  // ===== 芭杜尔 015 =====
  '01505': {
    label: '技能2额外附带风魔法伤害段',
    when: { skillId: '01503' },
    extract: (p) => {
      const seg = toSeg(p.damage)
      return { extraSegs: seg ? [seg] : [], badge: `藤蔓缠绕追加${Math.round(num(p.damage?.muPower) * 100)}%风伤段` }
    },
  },
  '01507': {
    label: '技能1光环治愈按回复量倍率造成风属性范围技能伤',
    when: { skillId: '01502' },
    extract: (p, buffs) => {
      // Buff_LuRenStar3.cs:46-65：取 1067_1 治疗倍率 0.35 × rate，每秒1跳持续5秒，formType=skill
      const healConf = buffs['1067_1'] || {}
      const healPower = num(healConf?.para?.muPower, 0.35)
      const rate = num(p.rate, 2)
      const mul = round4(healPower * rate)
      const ticks = Math.max(1, Math.round(num(healConf.buffTime, 5)))
      return {
        extraSegs: [{
          damageType: 'magicAtk',
          elementType: 'wind',
          scaling: 'magicAtk',
          multiplier: mul,
          baseDamage: 0,
          allowCrit: false,
        }],
        segmentTicksOverride: { 0: ticks },
        dotSummaryOverride: `光环治愈每秒 ${Math.round(mul * 100)}% 风属性技能伤（5s 共 ${ticks} 跳）`,
        badge: `治疗转风伤 ${Math.round(mul * 100)}%/s×${ticks}s`,
      }
    },
  },

  // ===== 奇瓦 019 =====
  '01905': {
    label: '技能1间隔缩短并附加燃烧DoT',
    when: { skillId: '01902' },
    extract: (p, buffs) => {
      const intervalSec = round4(p.time || 0.49)
      // QiWaSkill1.cs: totleTime=3s, t=0 立即触发 1 跳，WaitForSeconds(3) 在 [0, 3) 截断协程
      const ticks = Math.max(1, Math.ceil((3 - 1e-6) / intervalSec))
      const bid = (p.buffs || [])[0]
      const bConf = buffs?.[bid] || {}
      const dmg = bConf?.para?.damage || {}
      const mul = round4(dmg.muPower)
      // BuffControl.cs:432/978 canOverlay=false 每次命中销毁重挂并清零 spTimer，喷射结束后完整结算 5s=5 跳
      const dotTicks = Math.max(1, Math.round(num(bConf.buffTime, 5) / Math.max(0.1, num(bConf?.para?.spTime, 1))))
      return {
        segmentTicksOverride: { 0: ticks },
        dotSummaryOverride: `3s 喷射每 ${intervalSec}s 1 跳（共 ${ticks} 跳）+ 火种 1 段`,
        extraDots: mul > 0
          ? [
              {
                name: `${bConf.buffName || '燃烧'}（Buff DoT）`,
                damageType: dmg.damageType || 'magicAtk',
                elementType: dmg.elementType || 'fire',
                scaling: dmg.muAddType || dmg.damageType || 'magicAtk',
                multiplier: mul,
                baseDamage: num(dmg.baseDamage, 0),
                ticks: dotTicks,
              },
            ]
          : [],
        badge: `喷射${intervalSec}s(${ticks}跳)+燃烧${Math.round(mul * 100)}%/s×${dotTicks}s`,
      }
    },
  },
  '01906': {
    label: '技能2事件独立连乘',
    when: { skillId: '01903' },
    extract: (p) => ({ mods: { eventMult: round4(p.damageAddRate) }, badge: `浮游烈焰×${(1 + num(p.damageAddRate)).toFixed(2)}` }),
  },
  '01907': {
    label: '引燃火种叠层魔攻加成',
    maxStacks: 6,
    defaultStacks: 6,
    stackLabel: '引燃层数',
    when: { always: true },
    extract: (p, buffs) => {
      const bid = (p.buffs || [])[0]
      const val = round4(buffs[bid]?.para?.attr?.magicAtk?.percent)
      return { mods: { magicAtkPct: val }, badge: `魔攻+${Math.round(val * 100)}%/层` }
    },
  },
  '01908': {
    label: '天赋引燃追加魔法伤害段',
    when: { skillId: '01904' },
    extract: (p) => {
      const seg = toSeg({ ...p.damage, elementType: 'fire' })
      return { extraSegs: seg ? [seg] : [], badge: `引燃追加${Math.round(num(p.damage?.muPower) * 100)}%魔伤段` }
    },
  },

  // ===== 卡夫 023 =====
  '02305': {
    label: '技能伤害事件独立连乘',
    when: { form: 'skill' },
    extract: (p, buffs) => {
      const val = round4(buffs[p.skillDamgeBuff]?.para?.rate)
      return { mods: { eventMult: val }, badge: `技能×${(1 + val).toFixed(2)}(独立连乘)` }
    },
  },
  '02306': {
    label: '普攻主目标倍率提升（另溅射周围）',
    when: { skillId: '02301' },
    extract: (p) => ({ skillMultScale: round4(p.rate), badge: `普攻主目标倍率+${Math.round(num(p.rate) * 100)}%` }),
  },
  '02307': {
    label: '释放技能2后提高物理攻击',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.buffId]?.para?.attr?.phyAtk?.percent)
      return { mods: { phyAtkPct: val }, badge: `狂风后物攻+${Math.round(val * 100)}%` }
    },
  },

  // ===== 嘉莉缇 025 =====
  '02505': {
    label: '技能2倍率提升',
    when: { skillId: '02503' },
    extract: (p) => ({ skillMultScale: round4(p.skill2DamAdd), badge: `箭如雨下倍率+${Math.round(num(p.skill2DamAdd) * 100)}%` }),
  },
  '02506': {
    label: '天赋追加弩箭倍率提升',
    when: { skillId: '02504' },
    extract: (p) => ({ skillMultScale: round4(p.talentDamAddRate), badge: `猎手节律倍率+${Math.round(num(p.talentDamAddRate) * 100)}%` }),
  },
  '02507': {
    label: '技能1追加穿风地物理伤害段',
    when: { skillId: '02502' },
    extract: (p) => {
      const seg = toSeg(p.skill1DamageAdd)
      return { extraSegs: seg ? [seg] : [], badge: `技能1追加${Math.round(num(p.skill1DamageAdd?.muPower) * 100)}%地伤段` }
    },
  },
  '02508': {
    label: '技能1额外散射2支弩箭（同目标后续50%伤害）',
    maxStacks: 2,
    defaultStacks: 1,
    stackLabel: '额外命中散射箭',
    when: { skillId: '02502' },
    extract: (p) => {
      const dec = round4(p.damDecRate || 0.5)
      return {
        skillMultScale: dec,
        badge: `每多命中1支散射箭+${Math.round(dec * 100)}%`,
      }
    },
  },

  // ===== 贝拉多娜 026 =====
  '02605': {
    label: '技能1附加10秒撕裂物理DoT',
    when: { skillId: '02602' },
    extract: (p, buffs) => {
      const bConf = buffs[p.changeBuffId] || {}
      const d = bConf?.para?.damage || {}
      const mul = round4(d.muPower)
      const ticks = Math.max(1, Math.round(num(bConf.buffTime, 10) / Math.max(0.1, num(bConf?.para?.spTime, 1))))
      return {
        extraDots: mul > 0
          ? [{
              name: `${bConf.buffName || '撕裂'}（Buff DoT）`,
              damageType: d.damageType || 'phyAtk',
              elementType: d.elementType || 'none',
              scaling: d.muAddType || 'phyAtk',
              multiplier: mul,
              baseDamage: num(d.baseDamage, 0),
              ticks,
            }]
          : [],
        badge: `技能1附加撕裂 ${Math.round(mul * 100)}%/s×${ticks}s`,
      }
    },
  },
  '02606': {
    label: '释放技能2后自身与蝙蝠物攻提高',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addBuffId]?.para?.attr?.phyAtk?.percent)
      return {
        mods: { phyAtkPct: val },
        summonSkillIds: ['02603'],
        summonMods: { summonPhyAtkPct: val },
        badge: `自身与蝙蝠物攻+${Math.round(val * 100)}%`,
      }
    },
  },
  '02608': {
    label: '技能2额外召唤2只吸血蝙蝠',
    when: { skillId: '02603' },
    extract: () => ({
      summonMods: { summonExtraCount: 2 },
      badge: '额外召唤 +2 只蝙蝠（共3只）',
    }),
  },

  // ===== 梅莉莉 027 =====
  '02705': {
    label: '解锁技能/天赋暴击并提高战斗暴伤',
    when: { always: true },
    extract: (p) => ({
      allowCritSkillIds: ['02702', '02703', '02704'],
      mods: { critDam: num(p.critDamAdd) },
      badge: `厨刀解锁暴击 · 暴伤+${num(p.critDamAdd)}%`,
    }),
  },
  '02706': {
    label: '技能1每把厨刀倍率提升',
    when: { skillId: '02702' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAdd), badge: `厨刀投掷倍率+${Math.round(num(p.skill1DamAdd) * 100)}%` }),
  },
  '02707': {
    label: '放技能后获得战斗暴击率',
    when: { always: true },
    extract: (p) => {
      const val = num(p.addNewBuff?.newBuffPara?.attr?.crit?.baseValue)
      return { mods: { crit: val }, badge: `放技能暴击率+${val}%` }
    },
  },
  '02708': {
    label: '叠满6层标记追加100%无视防御风伤段',
    when: { skillId: '02701' },
    extract: (p, buffs) => {
      const d = buffs[p.addBuffId]?.para?.damage
      const seg = toSeg(d, { ignoreDef: num(d?.ignoreDef, 1) })
      return { extraSegs: seg ? [seg] : [], badge: `6层印记追加100%无视防御段` }
    },
  },

  // ===== 安娜 029 =====
  '02905': {
    label: '火精灵每3秒额外释放范围火属性魔法攻击',
    when: { skillId: '02902' },
    extract: (p) => {
      const mul = round4(p.skillMuPower)
      return {
        summonMods: {
          extraSkill: {
            skillId: '02902',
            name: '轻快和弦(每3s)',
            intervalSec: 3,
            multiplier: mul,
            ticks: 1,
            damageType: 'magicAtk',
            elementType: 'fire',
            crit: false,
          },
        },
        badge: `火精灵每3s ${Math.round(mul * 100)}%范围火伤`,
      }
    },
  },
  '02906': {
    label: '风精灵每4秒施放4秒风暴造成每秒风魔伤',
    when: { skillId: '02903' },
    extract: (p) => {
      const mul = round4(p.skillMuPower)
      return {
        summonMods: {
          extraSkill: {
            skillId: '02903',
            name: '热情和声风暴(每4s×4跳)',
            intervalSec: 4,
            multiplier: mul,
            ticks: 4,
            damageType: 'magicAtk',
            elementType: 'wind',
            crit: false,
          },
        },
        badge: `风精灵风暴每秒 ${Math.round(mul * 100)}%×4s`,
      }
    },
  },
  '02907': {
    label: '召唤精灵额外继承安娜属性',
    when: { skillIds: ['02902', '02903'] },
    extract: (p) => {
      const val = round4(p.attAddRate)
      return {
        summonMods: { summonInheritAtkAdd: val },
        badge: `火/风精灵额外继承属性+${Math.round(val * 100)}%`,
      }
    },
  },
  '02908': {
    label: '召唤精灵存在时间延长',
    when: { skillIds: ['02902', '02903'] },
    extract: (p) => {
      const dur = num(p.sumTimeAdd)
      return {
        summonMods: { summonDurtimeAdd: dur },
        badge: `火/风精灵存在+${dur}秒`,
      }
    },
  },

  // ===== 阿尔克丝 030 =====
  '03005': {
    label: '技能1倍率提升',
    when: { skillId: '03002' },
    extract: (p) => ({ skillMultScale: round4(p.damageAddRate), badge: `狂野挥击倍率+${Math.round(num(p.damageAddRate) * 100)}%` }),
  },
  '03007': {
    label: '技能2倍率提升',
    when: { skillId: '03003' },
    extract: (p) => ({ skillMultScale: round4(p.damageAddRate), badge: `挑衅姿态倍率+${Math.round(num(p.damageAddRate) * 100)}%` }),
  },
  '03008': {
    label: '周围每名敌人提高8%技能冷却缩减（上限32%）',
    maxStacks: 4,
    defaultStacks: 1,
    stackLabel: '6u范围内敌人数',
    when: { always: true },
    extract: (p) => {
      const perEnemy = num(p.coolDownPerEnemy, 8)
      return { mods: { coolDownPct: perEnemy }, badge: `冷却缩减+${perEnemy}%/敌` }
    },
  },

  // ===== 波特温 031 =====
  '03106': {
    label: '技能2降低命中敌人物理防御',
    when: { always: true },
    extract: (p, buffs) => {
      const val = num(buffs[p.addBuffId]?.para?.attr?.phyDef?.percent)
      return { mods: { tgtPhyDefPct: val }, badge: `目标物防${Math.round(val * 100)}%` }
    },
  },
  '03107': {
    label: '每次触发天赋钉刺箭袋减少全技能冷却',
    when: { always: true },
    extract: (p) => {
      const cdDownSec = num(p.cdDown)
      return {
        normalEveryCooldownCut: { every: 5, cdDownSec },
        badge: `每5次普攻全技能CD -${cdDownSec}s`,
      }
    },
  },
  '03108': {
    label: '技能1额外再射击一轮五发箭矢（对单2箭）',
    when: { skillId: '03102' },
    extract: () => ({
      segmentTicksOverride: { 0: 2 },
      dotSummaryOverride: '额外再射一轮五箭（对单共 2 箭命中）',
      badge: '多重射击再射一轮(对单×2)',
    }),
  },

  // ===== 诺姿 032 =====
  '03205': {
    label: '技能1倍率提升',
    when: { skillId: '03202' },
    extract: (p) => ({ skillMultScale: round4(p.damageAddRate), badge: `夺命连斩倍率+${Math.round(num(p.damageAddRate) * 100)}%` }),
  },
  '03206': {
    label: '技能2对半血以下额外倍率',
    when: { skillId: '03203' },
    hpCondition: STAR_HP_CONDITIONS['03206'],
    extract: (p) => ({ skillMultScale: round4(p.lowHpDamageAddRate), badge: `目标<50%HP 断命十字倍率+${Math.round(num(p.lowHpDamageAddRate) * 100)}%` }),
  },
  '03208': {
    label: '追猎印记上限升至5层 & 技能命中半血以下返还15%冷却',
    when: { always: true },
    hpCondition: STAR_HP_CONDITIONS['03208'],
    extract: (p) => {
      const refund = round4(p.cooldownRefundRate || 0.15)
      // Hero032Talent.cs: 每层 +3% phyAtk、+3% atkSpeed，4星从3层扩至5层（+2层 = +6% 物攻/+6% 攻速）
      return {
        mods: { phyAtkPct: 0.06, atkSpeedAddPct: 6 },
        skillCdMult: Math.max(0.1, 1 - refund),
        badge: `目标<50%HP 额外+2层追猎(+6%物攻/攻速) · 技能CD×${(1 - refund).toFixed(2)}`,
      }
    },
  },

  // ===== 乌帕·萝特 033 =====
  '03306': {
    label: '放技能后自身全伤提高',
    when: { always: true },
    extract: (p) => {
      const val = round4(p.addNewBuff?.newBuffPara?.damAddRate)
      return { mods: { unitAtkDamAdd: val }, badge: `全伤+${Math.round(val * 100)}%` }
    },
  },
  '03307': {
    label: '技能2倍率提升',
    when: { skillId: '03303' },
    extract: (p) => ({ skillMultScale: round4(p.damAddRate), badge: `涌泉爆裂倍率+${Math.round(num(p.damAddRate) * 100)}%` }),
  },

  // ===== 露帕·萝特 034 =====
  '03405': {
    label: '技能1倍率提升',
    when: { skillId: '03402' },
    extract: (p) => ({ skillMultScale: round4(p.skill_1DamAddRate), badge: `跃涌浪潮倍率+${Math.round(num(p.skill_1DamAddRate) * 100)}%` }),
  },
  '03406': {
    label: '所有技能冷却时间缩短',
    when: { always: true },
    extract: (p) => {
      const cdr = num(p.addNewBuff?.newBuffPara?.attr?.skillCool?.baseValue)
      return { mods: { coolDownPct: cdr }, badge: `冷却缩减+${cdr}%` }
    },
  },
  '03407': {
    label: '按场上召唤物数提高魔攻',
    maxStacks: 3,
    defaultStacks: 3,
    stackLabel: '召唤物数',
    when: { always: true },
    extract: (p) => ({ mods: { magicAtkPct: round4(p.magicAddRate) }, badge: `魔攻+${Math.round(num(p.magicAddRate) * 100)}%/召唤物` }),
  },

  // ===== 贝尔卡 036 =====
  '03605': {
    label: '普攻/技能对目标附加易伤',
    when: { always: true },
    extract: (p) => ({ mods: { unitDamageAdd: round4(p.damAddValue) }, badge: `目标易伤+${Math.round(num(p.damAddValue) * 100)}%` }),
  },
  '03606': {
    label: '技能2倍率提升',
    when: { skillId: '03603' },
    extract: (p) => ({ skillMultScale: round4(p.skill_2DamAddRate), badge: `水元素扩散倍率+${Math.round(num(p.skill_2DamAddRate) * 100)}%` }),
  },
  '03607': {
    label: '技能1事件独立连乘',
    when: { skillId: '03602' },
    extract: (p) => ({ mods: { eventMult: round4(p.skillDamAdd) }, badge: `水球术×${(1 + num(p.skillDamAdd)).toFixed(2)}` }),
  },
  '03608': {
    label: '技能2水之领域提供水伤+15%与敌方易伤+10%（10秒）',
    when: { always: true },
    extract: (p, buffs) => {
      const waterVal = round4(buffs[p.heroAddBuffId]?.para?.damAddItems?.[0]?.value ?? 0.15)
      const vulnVal = round4(buffs[p.monAddBuffId]?.para?.damAddValue ?? 0.1)
      const dur = Math.max(1, num(p.durTime, 10))
      return {
        domainBuff: {
          id: '03608',
          name: '水之领域',
          skillId: '03603',
          durationSec: dur,
          damAddElement: { water: waterVal },
          unitDamageAdd: vulnVal,
        },
        badge: `水之领域(${dur}s) 水伤+${Math.round(waterVal * 100)}%·易伤+${Math.round(vulnVal * 100)}%`,
      }
    },
  },

  // ===== 埃迪蒂 041 =====
  '04106': {
    label: '技能1倍率提升',
    when: { skillId: '04102' },
    extract: (p) => ({ skillMultScale: round4(p.skill_1DamAddRate), badge: `涌流斩倍率+${Math.round(num(p.skill_1DamAddRate) * 100)}%` }),
  },
  '04107': {
    label: '技能2对命中目标附加3秒流血DoT',
    when: { skillId: '04103' },
    extract: (p) => {
      const mul = round4(p.buffDamRate)
      const ticks = Math.max(1, Math.round(num(p.buffDurTime, 3)))
      return {
        extraDots: mul > 0
          ? [{
              name: '血澜流血（Buff DoT）',
              damageType: 'phyAtk',
              elementType: 'none',
              scaling: 'phyAtk',
              multiplier: mul,
              baseDamage: 0,
              ticks,
            }]
          : [],
        badge: `狂澜刺附加流血 ${Math.round(mul * 100)}%/s×${ticks}s`,
      }
    },
  },

  // ===== 阿娜洛洁 043 =====
  '04306': {
    label: '技能2爆炸附加5秒地属性利息DoT',
    when: { skillId: '04303' },
    extract: (p) => {
      const d = p.addNewBuff?.newBuffPara?.damage || {}
      const mul = round4(d.muPower)
      return {
        extraDots: [
          {
            name: '追偿利息（Buff DoT）',
            damageType: d.damageType || 'magicAtk',
            elementType: d.elementType || 'earth',
            scaling: d.muAddType || 'magicAtk',
            multiplier: mul,
            baseDamage: 0,
            ticks: 5,
          },
        ],
        badge: `强买强卖附加利息 ${Math.round(mul * 100)}%/秒×5秒`,
      }
    },
  },

  // ===== 艾尔菲帕 045 =====
  '04505': {
    label: '天赋爆伤提升并附加闪电链段',
    when: { skillId: '04504' },
    extract: (p) => {
      const seg = toSeg(p.lightAtkConf?.damage)
      return {
        skillMultScale: round4(p.buffDamAddRate),
        extraSegs: seg ? [seg] : [],
        badge: `电能引爆+${Math.round(num(p.buffDamAddRate) * 100)}% · 追加${Math.round(num(p.lightAtkConf?.damage?.muPower) * 100)}%闪电链`,
      }
    },
  },
  '04506': {
    label: '技能2每道雷电倍率提升',
    when: { skillId: '04503' },
    extract: (p) => ({ skillMultScale: round4(p.skill2DamAddRate), badge: `聚雷力场倍率+${Math.round(num(p.skill2DamAddRate) * 100)}%` }),
  },
  '04507': {
    label: '电能爆发叠层提高魔攻',
    maxStacks: 11,
    defaultStacks: 5,
    stackLabel: '传导层数',
    when: { always: true },
    extract: (p) => {
      const maxLay = num(p.addNewBuff?.newBuffPara?.maxLayPara, 5)
      const val = round4(p.addNewBuff?.newBuffPara?.attr?.magicAtk?.percent)
      return { mods: { magicAtkPct: val }, maxStacksOverride: maxLay, badge: `魔攻+${Math.round(val * 100)}%/层(至多${maxLay}层)` }
    },
  },
  '04508': {
    label: '技能1五雷轰顶重复施放一次',
    when: { skillId: '04502' },
    extract: (p) => {
      const extra = Math.max(1, num(p.skillAtkAddCount, 1))
      return {
        segmentTicksOverride: { 1: 1 + extra },
        dotSummaryOverride: `奔涌雷电对主目标重击 ${1 + extra} 段 + 周围溅射 1 段`,
        badge: `五雷轰顶主目标重击 ×${1 + extra}`,
      }
    },
  },

  // ===== 迈妮娅 046 =====
  '04605': {
    label: '反击稻草人销毁/到期引爆地伤',
    when: { skillId: '04603' },
    extract: (p) => {
      const seg = toSeg(p.damage)
      return { extraSegs: seg ? [seg] : [], badge: `假人自爆${Math.round(num(p.damage?.muPower) * 100)}%地物理` }
    },
  },

  // ===== 阿迪拉 047 =====
  '04705': {
    label: '技能1命中叠层提高暴击率',
    maxStacks: 10,
    defaultStacks: 5,
    stackLabel: '叠层',
    when: { always: true },
    extract: (p) => {
      const val = num(p.addNewBuff?.newBuffPara?.attr?.crit?.baseValue)
      return { mods: { crit: val }, badge: `暴击+${val}%/层` }
    },
  },
  '04706': {
    label: '普攻命中眩晕/撕裂目标提高攻速（8秒）',
    when: { always: true },
    extract: (p) => {
      const spd = num(p.addNewBuff?.newBuffPara?.attr?.atkSpeed?.baseValue)
      return {
        atkSpeedBuff: { id: '04706', name: '嗜血狂热', bonusPct: spd, durationSec: 8, trigger: 'always' },
        badge: `对异常普攻攻速+${spd}%（8s）`,
      }
    },
  },
  '04708': {
    label: '普攻对眩晕/撕裂目标独立连乘',
    when: { form: 'normalAtk' },
    extract: (p) => ({ mods: { eventMult: round4(p.damAddRate) }, badge: `普攻对异常×${(1 + num(p.damAddRate)).toFixed(2)}` }),
  },

  // ===== 菲莉娜 049 =====
  '04905': {
    label: '普攻弹射追加伤害段',
    when: { skillId: '04901' },
    extract: (p) => ({
      extraSegs: [{ damageType: 'phyAtk', elementType: 'wind', scaling: 'phyAtk', multiplier: round4(p.damRate), baseDamage: 0, allowCrit: true }],
      badge: `普攻弹射追加${Math.round(num(p.damRate) * 100)}%段`,
    }),
  },
  '04906': {
    label: '技能1倍率提升',
    when: { skillId: '04902' },
    extract: (p) => ({ skillMultScale: round4(p.skillDamAddRate), badge: `集束箭头倍率+${Math.round(num(p.skillDamAddRate) * 100)}%` }),
  },
  '04907': {
    label: '周期性使下个技能冷却时间缩短50%',
    when: { always: true },
    extract: (p) => {
      const iv = Math.max(1, num(p.cd, 18))
      return {
        periodicHalfCdIntervalSec: iv,
        badge: `每 ${iv}s 首个技能CD减半`,
      }
    },
  },
  '04908': {
    label: '技能2特殊攻击必定暴击',
    when: { skillId: '04903' },
    extract: () => ({ realCritSkillIds: ['04903'], badge: `穿甲箭头必定暴击(realCrit)` }),
  },

  // ===== 米拉贝尔 050 =====
  '05006': {
    label: '每次进入狂怒造成600%地属性范围物理伤害',
    when: { always: true },
    extract: (p) => {
      const d = p.damage || {}
      const mul = round4(d.muPower)
      return {
        starProc: {
          id: '05006',
          name: '唯我独尊（进狂怒）',
          kind: 'mirabelRage',
          damageType: d.damageType || 'phyAtk',
          elementType: d.elementType || 'earth',
          scaling: d.muAddType || 'phyAtk',
          multiplier: mul,
          form: 'skill',
          allowCrit: false,
          ruleLabel: `每次进入狂怒造成 ${Math.round(mul * 100)}% 地物理`,
        },
        badge: `进狂怒范围震击 ${Math.round(mul * 100)}% 地伤`,
      }
    },
  },
  '05008': {
    label: '狂怒状态下物理攻击提高',
    when: { always: true },
    extract: (p) => ({ mods: { phyAtkPct: round4(p.atkAddRate) }, badge: `狂怒物攻+${Math.round(num(p.atkAddRate) * 100)}%` }),
  },

  // ===== 阿莱克西娅 051 =====
  '05105': {
    label: '天赋触发叠层魔法攻击提升',
    maxStacks: 2,
    defaultStacks: 2,
    stackLabel: '祷言层数',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addBuffId]?.para?.magicAtkAddRate)
      return { mods: { magicAtkPct: val }, badge: `魔攻+${Math.round(val * 100)}%/层` }
    },
  },
  '05106': {
    label: '护盾期间全伤提升',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addBuffId]?.para?.damAddValueRate)
      return { mods: { unitAtkDamAdd: val }, badge: `持盾全伤+${Math.round(val * 100)}%` }
    },
  },
  '05107': {
    label: '技能2对命中敌人施加易伤',
    when: { always: true },
    extract: (p) => ({ mods: { unitDamageAdd: round4(p.damAddValue) }, badge: `目标易伤+${Math.round(num(p.damAddValue) * 100)}%` }),
  },

  // ===== 艾薇杜尔 053 =====
  '05305': {
    label: '技能1倍率提升',
    when: { skillId: '05302' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAddRate), badge: `降灵猎袭倍率+${Math.round(num(p.skill1DamAddRate) * 100)}%` }),
  },
  '05306': {
    label: '技能2追加凶灵之炎范围爆发段',
    when: { skillId: '05303' },
    extract: (p) => {
      const seg = toSeg(p.damage)
      return { extraSegs: seg ? [seg] : [], badge: `凶灵刈割追加${Math.round(num(p.damage?.muPower) * 100)}%风伤段` }
    },
  },
  '05307': {
    label: '攻击叠层物理攻击提高',
    maxStacks: 20,
    defaultStacks: 10,
    stackLabel: '魔眼层数',
    when: { always: true },
    extract: (p) => {
      const maxLay = num(p.addNewBuff?.newBuffPara?.maxLayPara, 10)
      const val = round4(p.addNewBuff?.newBuffPara?.attr?.phyAtk?.percent)
      return { mods: { phyAtkPct: val }, maxStacksOverride: maxLay, badge: `物攻+${Math.round(val * 100)}%/层(至多${maxLay}层)` }
    },
  },
  '05308': {
    label: '每15秒自动对最近敌人造成2×150%风属性普攻伤害',
    when: { always: true },
    extract: (p) => {
      const d = p.damage || {}
      const mul = round4(d.muPower || 1.5)
      const cd = Math.max(1, num(p.cd, 15))
      return {
        starProc: {
          id: '05308',
          name: '御灵守护（星阶4）',
          kind: 'fixedInterval',
          intervalSec: cd,
          hits: 2,
          damageType: d.damageType || 'phyAtk',
          elementType: d.elementType || 'wind',
          scaling: d.muAddType || 'phyAtk',
          multiplier: mul,
          form: 'normalAtk',
          allowCrit: true,
          ruleLabel: `每 ${cd}s 自动 2×${Math.round(mul * 100)}% 风属性普攻`,
        },
        badge: `每${cd}s自动 2×${Math.round(mul * 100)}%风伤`,
      }
    },
  },

  // ===== 迦南 055 =====
  '05505': {
    label: '技能1追加大范围斩击段',
    when: { skillId: '05502' },
    extract: (p) => {
      const seg = toSeg(p.damage)
      return { extraSegs: seg ? [seg] : [], badge: `秘剑追加${Math.round(num(p.damage?.muPower) * 100)}%风斩段` }
    },
  },
  '05506': {
    label: '释放任意技能后攻速加成提高（持续5秒）',
    when: { always: true },
    extract: (p, buffs) => {
      const bConf = buffs[p.addBuffId] || {}
      const spd = num(bConf?.para?.attr?.atkSpeed?.baseValue)
      const dur = Math.max(1, num(bConf.buffTime, 5))
      return {
        atkSpeedBuff: { id: '05506', name: '身剑合一', bonusPct: spd, durationSec: dur, trigger: 'doSkillEnd' },
        badge: `放技能攻速+${spd}%（${dur}s）`,
      }
    },
  },
  '05507': {
    label: '技能2额外进行1次穿梭攻击（4 → 5 次）',
    when: { skillId: '05503' },
    extract: (p) => {
      const ticks = 4 + Math.max(1, num(p.addAtkNum, 1))
      return {
        segmentTicksOverride: { 0: ticks },
        dotSummaryOverride: `穿梭攻击 ${ticks} 次`,
        badge: `奥义·神鸦渡 穿梭 4 → ${ticks} 次`,
      }
    },
  },
  '05508': {
    label: '一式·飞翎必暴并附加目标-30%物防',
    when: { always: true },
    extract: (p, buffs) => {
      const defPct = num(buffs[p.addBuffId]?.para?.attr?.phyDef?.percent, -0.3)
      return {
        realCritSkillIds: ['05504'],
        mods: { tgtPhyDefPct: defPct },
        badge: `一式飞翎必暴 · 破甲目标物防${Math.round(defPct * 100)}%`,
      }
    },
  },

  // ===== 德莉 060 =====
  '06005': {
    label: '征召号令侍从伤害提高',
    when: { skillId: '06002' },
    extract: (p) => {
      const val = round4(p.sumDamAdd)
      return {
        summonMods: { summonUnitAtkDamAdd: val },
        badge: `征召侍从伤害+${Math.round(val * 100)}%`,
      }
    },
  },
  '06006': {
    label: '魔弹增加且侍从攻速提高',
    when: { skillIds: ['06002', '06003'] },
    extract: (p) => {
      const spd = num(p.addNewBuff?.newBuffPara?.attr?.atkSpeed?.baseValue)
      return {
        summonMods: { summonAtkSpeedPct: spd },
        badge: `侍从攻速+${spd}% · 魔弹+1`,
      }
    },
  },

  // ===== 斯卡莉安 061 =====
  '06105': {
    label: '技能1旋转次数8→10次 & 命中降目标物理防御（8秒）',
    when: { always: true },
    extract: (p) => {
      const defPct = num(p.addNewBuff?.newBuffPara?.attr?.phyDef?.percent, -0.2)
      return {
        mods: { tgtPhyDefPct: defPct },
        skillTicksTargetId: '06102',
        segmentTicksOverrideOnTarget: { 1: 10 },
        dotSummaryOverrideOnTarget: '旋转 10 次 + 收尾重击 1 段',
        badge: `狱锤旋转8→10次 · 目标物防${Math.round(defPct * 100)}%`,
      }
    },
  },
  '06106': {
    label: '技能2罪魂裂痕直接伤害提高',
    when: { skillId: '06103' },
    extract: (p) => {
      const rate = round4(p.skill2DamAddRate)
      // Hero061Skill2.cs:56-59 放大 damage(段0) 与 spDamage(段1)，不改变反伤与诅咒DoT倍率
      return {
        segmentMultScales: { 0: rate, 1: rate },
        badge: `罪魂裂痕直伤+${Math.round(rate * 100)}%`,
      }
    },
  },
  '06107': {
    label: '受击叠层提高物理伤害（一区物伤加成）',
    maxStacks: 12,
    defaultStacks: 8,
    stackLabel: '赎罪层数',
    when: { always: true },
    extract: (p) => {
      const maxLay = num(p.addNewBuff?.newBuffPara?.maxLayPara, 8)
      const val = round4(p.addNewBuff?.newBuffPara?.damAdd?.phy)
      return {
        mods: { damAddPhy: val },
        maxStacksOverride: maxLay,
        badge: `物伤+${Math.round(val * 100)}%/层(至多${maxLay}层)`,
      }
    },
  },

  // ===== 露比特·鲁特 062 =====
  '06205': {
    label: '技能1倍率提升',
    when: { skillId: '06202' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAddRate), badge: `炒锅连击倍率+${Math.round(num(p.skill1DamAddRate) * 100)}%` }),
  },
  '06206': {
    label: '技能2投喂伙伴后提高造成伤害',
    when: { always: true },
    extract: (p) => {
      const val = round4(p.addNewBuffConf?.newBuffPara?.damAddRate)
      return { mods: { unitAtkDamAdd: val }, badge: `伙伴全伤+${Math.round(val * 100)}%` }
    },
  },
  '06208': {
    label: '盛宴补给提供全队伤害+8%（前2房间生效，每3房循环）',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addTalentBuffId]?.para?.attr?.atkDamAdd?.baseValue ?? 0.08)
      return { mods: { unitAtkDamAdd: val }, badge: `盛宴全伤+${Math.round(val * 100)}%（2/3房间覆盖）` }
    },
  },

  // ===== 伽拉忒亚 064 =====
  '06405': {
    label: '技能1倍率提升',
    when: { skillId: '06402' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAdd), badge: `魔剑爆发倍率+${Math.round(num(p.skill1DamAdd) * 100)}%` }),
  },
  '06406': {
    label: '技能2终结追加魔剑爆发段',
    when: { skillId: '06403' },
    extract: (p) => {
      const seg = toSeg(p.damageFire)
      return { extraSegs: seg ? [seg] : [], badge: `霜烬终结追加${Math.round(num(p.damageFire?.muPower) * 100)}%魔攻伤` }
    },
  },
  '06407': {
    label: '每次释放技能后提高自身攻速（持续8秒）',
    when: { always: true },
    extract: (p) => {
      const spd = num(p.addNewBuff?.newBuffPara?.attr?.atkSpeed?.baseValue)
      return {
        atkSpeedBuff: { id: '06407', name: '先时激励', bonusPct: spd, durationSec: 8, trigger: 'doSkillEnd' },
        badge: `放技能攻速+${spd}%（8s）`,
      }
    },
  },
  '06408': {
    label: '业炎5层爆发倍率叠加+70%',
    when: { skillId: '06404' },
    extract: (p) => ({ muPowerAdd: round4(p.fireDamAdd), badge: `业炎5层爆发倍率+${Math.round(num(p.fireDamAdd) * 100)}%` }),
  },

  // ===== 乌尔勒 065 =====
  '06505': {
    label: '先时浮游炮物理攻击提高（并降低承伤）',
    when: { skillIds: ['06502', '06504'] },
    extract: (p) => {
      const val = round4(p.summonAddNewBuff?.newBuffPara?.attr?.phyAtk?.percent)
      return {
        summonMods: { summonPhyAtkPct: val },
        badge: `浮游炮物攻+${Math.round(val * 100)}%（承伤-30%）`,
      }
    },
  },
  '06506': {
    label: '技能2主光束倍率提升（外围50%溅射）',
    when: { skillId: '06503' },
    extract: (p) => ({ skillMultScale: round4(p.skill2AddDamRate), badge: `清扫指令倍率+${Math.round(num(p.skill2AddDamRate) * 100)}%` }),
  },
  '06508': {
    label: '浮游炮退场/销毁自爆',
    when: { skillIds: ['06502', '06504'] },
    extract: (p) => {
      const d = p.deadDamage || {}
      const mul = round4(d.muPower ?? 2)
      return {
        summonMods: {
          expiryBlast: {
            multiplier: mul,
            damageType: d.damageType || 'phyAtk',
            elementType: d.elementType || 'fire',
            scaling: d.muAddType || 'phyAtk',
          },
        },
        badge: `浮游炮退场自爆 ${Math.round(mul * 100)}%物攻(每只)`,
      }
    },
  },

  // ===== 奥格 066 =====
  '06605': {
    label: '技能1每次凿击倍率提升',
    when: { skillId: '06602' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAdd), badge: `冰岩凿击倍率+${Math.round(num(p.skill1DamAdd) * 100)}%` }),
  },
  '06606': {
    label: '击碎冰岩时提高攻速（持续8秒）',
    when: { always: true },
    extract: (p) => {
      const spd = num(p.speedAddNewBuff?.newBuffPara?.attr?.atkSpeed?.baseValue)
      return {
        atkSpeedBuff: { id: '06606', name: '探险家的振奋', bonusPct: spd, durationSec: 8, trigger: 'doSkillEnd' },
        badge: `碎冰攻速+${spd}%（8s）`,
      }
    },
  },

  // ===== 修瓦莉 069 =====
  '06905': {
    label: '技能1倍率提升 & 后续普攻按层连乘',
    maxStacks: 5,
    defaultStacks: 3,
    stackLabel: '专注层数',
    when: { always: true },
    extract: (p) => {
      const focusRate = round4(p.addNewBuff?.newBuffPara?.damageAddRate)
      return {
        skill1TargetId: '06902',
        skillMultScaleOnTarget: round4(p.damageAddRate),
        normalEventMult: focusRate,
        badge: `技能1+${Math.round(num(p.damageAddRate) * 100)}% · 普攻+${Math.round(focusRate * 100)}%/层`,
      }
    },
  },
  '06907': {
    label: '技能2倍率提升且第一段必定暴击',
    when: { skillId: '06903' },
    extract: (p) => ({
      skillMultScale: round4(p.damageAddRate),
      firstHitRealCrit: true,
      badge: `骑士连击倍率+${Math.round(num(p.damageAddRate) * 100)}% · 首段必暴`,
    }),
  },
  '06908': {
    label: '攻击蜂毒目标叠层提高攻速（最高5层）',
    maxStacks: 5,
    defaultStacks: 5,
    stackLabel: '越战层数',
    when: { always: true },
    extract: (p) => {
      const maxLay = num(p.addNewBuff?.newBuffPara?.maxLayPara, 5)
      const spd = num(p.addNewBuff?.newBuffPara?.attr?.atkSpeed?.baseValue, 8)
      return {
        mods: { atkSpeedAddPct: spd },
        maxStacksOverride: maxLay,
        badge: `攻速+${spd}%/层(至多${maxLay}层)`,
      }
    },
  },

  // ===== 洛莉安 071 =====
  '07105': {
    label: '技能1基础倍率提升',
    when: { skillId: '07102' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamRateAdd), badge: `幽夜领域倍率+${Math.round(num(p.skill1DamRateAdd) * 100)}%` }),
  },
  '07107': {
    label: '技能2每秒幽夜法球数量增至4/5枚（并提升献祭伤害比）',
    when: { skillId: '07103' },
    extract: (p) => {
      const orbs = Math.max(3, num(p.skill2NewAtkCount, 4))
      const hpAdd = Math.round(num(p.skill2HpDamRateAdd) * 100)
      return {
        segmentTicksOverride: { 0: orbs },
        dotSummaryOverride: `每秒生成 ${orbs} 枚幽夜法球（单次齐射，献祭伤害比 +${hpAdd}%）`,
        badge: `法球3→${orbs}枚 · 献祭比+${hpAdd}%`,
      }
    },
  },
  '07108': {
    label: '累计失血40%后全伤提升',
    when: { always: true },
    extract: (p, buffs) => {
      const val = round4(buffs[p.addBuffId]?.para?.attr?.unitDamAdd?.baseValue)
      return { mods: { unitAtkDamAdd: val }, badge: `全伤+${Math.round(val * 100)}%` }
    },
  },

  // ===== 米托拉 new_002 =====
  'new_00205': {
    label: '技能1倍率提升',
    when: { skillId: 'new00202' },
    extract: (p) => ({ skillMultScale: round4(p.skill1DamAddRate), badge: `瞬杀匕首倍率+${Math.round(num(p.skill1DamAddRate) * 100)}%` }),
  },
  'new_00206': {
    label: '技能2倍率提升 & 终结击破防',
    when: { always: true },
    extract: (p, buffs) => {
      const defPct = num(buffs[(p.addBuff || [])[0]]?.para?.value)
      return {
        skill2TargetId: 'new00203',
        skillMultScaleOnTarget: round4(p.skill2DamAddRate),
        mods: { tgtPhyDefPct: defPct, tgtMagicDefPct: defPct },
        badge: `落幕之舞+${Math.round(num(p.skill2DamAddRate) * 100)}% · 破双防${Math.round(defPct * 100)}%`,
      }
    },
  },
}

/**
 * 从 heroes.json 的 starSkills + skillTrigger.json + buff.json 提取精简星阶数据，供写入 damage-calc.json。
 */
export function buildHeroStarRecords({ rawHero, skillTriggersData = {}, buffDatas = {} }) {
  const stars = Array.isArray(rawHero?.starSkills) ? rawHero.starSkills : []
  return stars.map((star, idx) => {
    const id = star.id
    const extractor = COMBAT_STAR_EXTRACTORS[id] || null
    const triggerLevels = skillTriggersData?.[id]?.levelData || {}
    const lvList = Array.isArray(star.levelData) ? star.levelData : []
    const maxLevel = Number(star.maxLevel || lvList.length || 1)
    const firstTrigger = triggerLevels['1'] || triggerLevels[Object.keys(triggerLevels)[0]]
    const firstBuff = firstTrigger?.buffId ? buffDatas[firstTrigger.buffId] : null
    const isPanelStatic = !extractor && (!firstTrigger?.buffId || !firstBuff?.buffEffect)

    const effectKind = extractor ? 'combat' : (isPanelStatic ? 'panelStatic' : 'utility')
    const levels = []
    for (let lv = 1; lv <= maxLevel; lv += 1) {
      const desEntry = lvList.find((d) => Number(d.level) === lv) || lvList[lv - 1] || {}
      const tLv = triggerLevels[String(lv)] || triggerLevels['1']
      const bPara = tLv?.buffId ? (buffDatas[tLv.buffId]?.para || {}) : {}
      const payload = extractor ? extractor.extract(bPara, buffDatas) : {}
      levels.push({
        level: lv,
        des: stripBraces(desEntry.des),
        ...payload,
      })
    }

    const lastPayload = levels[levels.length - 1] || {}
    return {
      id,
      slot: idx + 1,
      name: star.name || '',
      icon: star.icon || '',
      maxLevel,
      effectKind,
      label: extractor?.label || (isPanelStatic ? '角色面板基础属性（已计入手动面板，不重复叠加）' : '生存 / 回复 / 冷缩 / 召唤机制向星阶'),
      maxStacks: lastPayload.maxStacksOverride || extractor?.maxStacks || 1,
      defaultStacks: extractor?.defaultStacks || 1,
      stackLabel: extractor?.stackLabel || '',
      when: extractor?.when || { always: false },
      hpCondition: extractor?.hpCondition || STAR_HP_CONDITIONS[id] || null,
      levels,
    }
  })
}

function addMods(acc, mods, scale = 1) {
  if (!mods || scale <= 0) return
  if (mods.phyAtkPct) acc.phyAtkPct += num(mods.phyAtkPct) * scale
  if (mods.magicAtkPct) acc.magicAtkPct += num(mods.magicAtkPct) * scale
  if (mods.crit) acc.crit += num(mods.crit) * scale
  if (mods.critDam) acc.critDam += num(mods.critDam) * scale
  if (mods.atkSpeedAddPct) acc.atkSpeedAddPct += num(mods.atkSpeedAddPct) * scale
  if (mods.coolDownPct) acc.coolDownPct += num(mods.coolDownPct) * scale
  if (mods.damAddPhy) acc.damAddPhy += num(mods.damAddPhy) * scale
  if (mods.damAddMagic) acc.damAddMagic += num(mods.damAddMagic) * scale
  if (mods.damAddElement) {
    for (const el of ['fire', 'water', 'wind', 'earth']) {
      if (mods.damAddElement[el]) acc.damAddElement[el] += num(mods.damAddElement[el]) * scale
    }
  }
  if (mods.tagDamAdd) acc.tagDamAdd += num(mods.tagDamAdd) * scale
  if (mods.tgtPhyDefPct) acc.tgtPhyDefPct += num(mods.tgtPhyDefPct) * scale
  if (mods.tgtMagicDefPct) acc.tgtMagicDefPct += num(mods.tgtMagicDefPct) * scale
  if (mods.unitAtkDamAdd) acc.unitAtkDamAdd += num(mods.unitAtkDamAdd) * scale
  if (mods.unitPhyDamAdd) acc.unitPhyDamAdd += num(mods.unitPhyDamAdd) * scale
  if (mods.unitMagicDamAdd) acc.unitMagicDamAdd += num(mods.unitMagicDamAdd) * scale
  if (mods.unitNormalDamAdd) acc.unitNormalDamAdd += num(mods.unitNormalDamAdd) * scale
  if (mods.unitSkillDamAdd) acc.unitSkillDamAdd += num(mods.unitSkillDamAdd) * scale
  if (mods.unitElemDamAdd) {
    for (const el of ['fire', 'water', 'wind', 'earth']) {
      if (mods.unitElemDamAdd[el]) acc.unitElemDamAdd[el] += num(mods.unitElemDamAdd[el]) * scale
    }
  }
  if (mods.unitDamageAdd) acc.unitDamageAdd += num(mods.unitDamageAdd) * scale
  if (mods.eventMult) acc.extraEventMult *= (1 + num(mods.eventMult) * scale)
}

function matchesStarScope(star, skill, context) {
  const w = star.when
  if (!w || w.always) return true
  if (w.skillId) return skill?.id === w.skillId
  if (Array.isArray(w.skillIds)) return w.skillIds.includes(skill?.id)
  return isEffectApplicable({ when: w }, context)
}

/**
 * 汇总当前角色已勾选星阶对面板乘区与当前选中技能的作用结果。
 */
export function calculateHeroStarEffects(hero, starSelection = {}, skill = null, context = {}) {
  const acc = {
    phyAtkPct: 0,
    magicAtkPct: 0,
    crit: 0,
    critDam: 0,
    atkSpeedAddPct: 0,
    coolDownPct: 0,
    skillCdMult: 1,
    realCrit: false,
    allowCritOverrideFromStar: null,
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
    unitElemDamAdd: { fire: 0, water: 0, wind: 0, earth: 0 },
    unitDamageAdd: 0,
    extraEventMult: 1,
    skillMultScale: 1,
    segmentMultScales: {},
    muPowerAdd: 0,
    segmentMuPowerAdd: {},
    firstHitRealCrit: false,
    extraSegs: [],
    extraDots: [],
    segmentTicksOverride: {},
    dotSummaryOverride: '',
    atkSpeedBuffs: [],
    normalEveryCooldownCuts: [],
    periodicHalfCdIntervalSec: 0,
    skillResetHooks: [],
    domainBuffs: [],
    starProcs: [],
    summonMods: {
      summonUnitAtkDamAdd: 0,
      summonPhyAtkPct: 0,
      summonMagicAtkPct: 0,
      summonAtkSpeedPct: 0,
      summonInheritAtkAdd: 0,
      summonDurtimeAdd: 0,
      summonExtraCount: 0,
      expiryBlasts: [],
      extraSkills: [],
    },
    activeCount: 0,
    blockedByHp: [],
  }

  const stars = Array.isArray(hero?.starSkills) ? hero.starSkills : []
  const starLevels = starSelection?.starLevels || {}
  const starStacks = starSelection?.starStacks || {}

  for (const star of stars) {
    const lv = Number(starLevels[star.id] || 0)
    if (lv <= 0) continue
    acc.activeCount += 1
    if (star.effectKind !== 'combat') continue

    const hpCheck = checkStarHpCondition(star, context)
    if (!hpCheck.ok) {
      acc.blockedByHp.push({ id: star.id, reason: hpCheck.reason, condition: hpCheck.condition })
      continue
    }

    const entry = star.levels?.find((x) => x.level === lv) || star.levels?.[lv - 1]
    if (!entry) continue

    const maxStacks = entry.maxStacksOverride || star.maxStacks || 1
    const stacks = Math.max(1, Math.min(maxStacks, Number(starStacks[star.id] || star.defaultStacks || 1)))
    const scoped = matchesStarScope(star, skill, context)

    // 针对复合星阶的按技能分拆规则（如 06905 技能1倍率+普攻专注；new_00206 技能2倍率+破防）
    if (entry.skill1TargetId && skill?.id === entry.skill1TargetId && entry.skillMultScaleOnTarget) {
      acc.skillMultScale *= (1 + num(entry.skillMultScaleOnTarget))
    }
    if (entry.skill2TargetId && skill?.id === entry.skill2TargetId && entry.skillMultScaleOnTarget) {
      acc.skillMultScale *= (1 + num(entry.skillMultScaleOnTarget))
    }
    if (entry.normalEventMult && context?.form === 'normalAtk') {
      acc.extraEventMult *= (1 + num(entry.normalEventMult) * stacks)
    }
    if (entry.skillTicksTargetId && skill?.id === entry.skillTicksTargetId) {
      if (entry.segmentTicksOverrideOnTarget) {
        acc.segmentTicksOverride = { ...acc.segmentTicksOverride, ...entry.segmentTicksOverrideOnTarget }
      }
      if (entry.dotSummaryOverrideOnTarget) {
        acc.dotSummaryOverride = entry.dotSummaryOverrideOnTarget
      }
    }

    if (!scoped) continue

    addMods(acc, entry.mods, stacks)
    if (entry.domainBuff) {
      acc.domainBuffs.push(entry.domainBuff)
      const upRatio = context?.starUptimeMap && typeof context.starUptimeMap[star.id] === 'number'
        ? Math.max(0, Math.min(1, context.starUptimeMap[star.id]))
        : 1
      if (upRatio > 0) {
        addMods(acc, {
          damAddElement: entry.domainBuff.damAddElement,
          unitDamageAdd: entry.domainBuff.unitDamageAdd,
        }, upRatio)
      }
    }
    if (entry.skillCdMult) {
      acc.skillCdMult *= num(entry.skillCdMult, 1)
    }
    if (entry.atkSpeedBuff) {
      acc.atkSpeedBuffs.push(entry.atkSpeedBuff)
    }
    if (entry.normalEveryCooldownCut) {
      acc.normalEveryCooldownCuts.push(entry.normalEveryCooldownCut)
    }
    if (entry.periodicHalfCdIntervalSec) {
      const iv = num(entry.periodicHalfCdIntervalSec)
      if (iv > 0) {
        acc.periodicHalfCdIntervalSec = acc.periodicHalfCdIntervalSec > 0
          ? Math.min(acc.periodicHalfCdIntervalSec, iv)
          : iv
      }
    }
    if (entry.skillResetHook) {
      acc.skillResetHooks.push(entry.skillResetHook)
    }
    if (entry.starProc) {
      acc.starProcs.push(entry.starProc)
    }
    if (entry.summonMods && (!entry.summonSkillIds || entry.summonSkillIds.includes(skill?.id))) {
      const sm = entry.summonMods
      if (sm.summonUnitAtkDamAdd) acc.summonMods.summonUnitAtkDamAdd += num(sm.summonUnitAtkDamAdd)
      if (sm.summonPhyAtkPct) acc.summonMods.summonPhyAtkPct += num(sm.summonPhyAtkPct)
      if (sm.summonMagicAtkPct) acc.summonMods.summonMagicAtkPct += num(sm.summonMagicAtkPct)
      if (sm.summonAtkSpeedPct) acc.summonMods.summonAtkSpeedPct += num(sm.summonAtkSpeedPct)
      if (sm.summonInheritAtkAdd) acc.summonMods.summonInheritAtkAdd += num(sm.summonInheritAtkAdd)
      if (sm.summonDurtimeAdd) acc.summonMods.summonDurtimeAdd += num(sm.summonDurtimeAdd)
      if (sm.summonExtraCount) acc.summonMods.summonExtraCount += num(sm.summonExtraCount)
      if (sm.expiryBlast) acc.summonMods.expiryBlasts.push(sm.expiryBlast)
      if (sm.extraSkill) acc.summonMods.extraSkills.push(sm.extraSkill)
    }
    if (entry.skillMultScale) {
      acc.skillMultScale *= (1 + num(entry.skillMultScale) * (maxStacks > 1 ? stacks : 1))
    }
    if (entry.segmentMultScales && typeof entry.segmentMultScales === 'object') {
      for (const [sIdx, r] of Object.entries(entry.segmentMultScales)) {
        const cur = acc.segmentMultScales[sIdx] ?? 1
        acc.segmentMultScales[sIdx] = cur * (1 + num(r))
      }
    }
    if (entry.muPowerAdd) {
      acc.muPowerAdd += num(entry.muPowerAdd)
    }
    if (entry.segmentMuPowerAdd && typeof entry.segmentMuPowerAdd === 'object') {
      for (const [sIdx, addVal] of Object.entries(entry.segmentMuPowerAdd)) {
        acc.segmentMuPowerAdd[sIdx] = num(acc.segmentMuPowerAdd[sIdx], 0) + num(addVal)
      }
    }
    if (Array.isArray(entry.allowCritSkillIds) && entry.allowCritSkillIds.includes(skill?.id)) {
      acc.allowCritOverrideFromStar = true
    }
    if (Array.isArray(entry.realCritSkillIds) && entry.realCritSkillIds.includes(skill?.id)) {
      acc.realCrit = true
    }
    if (entry.firstHitRealCrit) {
      acc.firstHitRealCrit = true
    }
    if (Array.isArray(entry.extraSegs) && entry.extraSegs.length) {
      acc.extraSegs.push(...entry.extraSegs)
    }
    if (Array.isArray(entry.extraDots) && entry.extraDots.length) {
      acc.extraDots.push(...entry.extraDots)
    }
    if (entry.segmentTicksOverride && typeof entry.segmentTicksOverride === 'object') {
      acc.segmentTicksOverride = {
        ...acc.segmentTicksOverride,
        ...entry.segmentTicksOverride,
      }
    }
    if (entry.dotSummaryOverride) {
      acc.dotSummaryOverride = entry.dotSummaryOverride
    }
  }

  return acc
}

/**
 * 把星阶带来的技能倍率放大（muPower *= 1+rate）、倍率累加、首段必暴、额外段应用到技能快照，
 * 不修改原始 data/heroes 缓存对象。
 */
export function applyStarTransformsToSkill(skill, levelIndex = 0, starEffects = null) {
  if (!skill || !starEffects) return skill
  const levels = Array.isArray(skill.levels) ? skill.levels : []
  const lvData = levels[levelIndex] || levels[0]
  if (!lvData) return skill

  const scale = num(starEffects.skillMultScale, 1)
  const segScales = starEffects.segmentMultScales || {}
  const addPower = num(starEffects.muPowerAdd, 0)
  const segPowerAdd = starEffects.segmentMuPowerAdd || {}
  const baseDefs = Array.isArray(skill.segments) ? skill.segments : []
  const baseVals = Array.isArray(lvData.segments) ? lvData.segments : []
  const extraSegs = Array.isArray(starEffects.extraSegs) ? starEffects.extraSegs : []

  const nextDefs = baseDefs.map((seg, idx) => ({
    ...seg,
    ...(idx === 0 && starEffects.firstHitRealCrit ? { realCrit: true } : {}),
  }))
  const nextVals = baseVals.map((pair, idx) => {
    const s = scale * num(segScales[idx], 1)
    const add = (idx === 0 ? addPower : 0) + num(segPowerAdd[idx], 0)
    const mult = num(pair?.[0], 0) * s + add
    const base = Math.trunc(num(pair?.[1], 0) * s)
    return [mult, base]
  })

  for (const extra of extraSegs) {
    nextDefs.push({
      damageType: extra.damageType,
      elementType: extra.elementType,
      scaling: extra.scaling,
      ignoreDef: num(extra.ignoreDef, 0),
      realCrit: Boolean(extra.realCrit),
      allowCrit: typeof extra.allowCrit === 'boolean' ? extra.allowCrit : undefined,
    })
    nextVals.push([num(extra.multiplier, 0), num(extra.baseDamage, 0)])
  }

  const nextLevels = levels.map((lv, i) => (i === (levels[levelIndex] ? levelIndex : 0)
    ? { ...lv, segments: nextVals }
    : lv))

  const starExtraDots = Array.isArray(starEffects.extraDots) ? starEffects.extraDots : []
  const ticksOverride = starEffects.segmentTicksOverride && typeof starEffects.segmentTicksOverride === 'object'
    ? starEffects.segmentTicksOverride
    : null
  const hasTicksOverride = Boolean(ticksOverride && Object.keys(ticksOverride).length)
  const hasSummaryOverride = Boolean(starEffects.dotSummaryOverride)
  const baseProfile = (hasTicksOverride || hasSummaryOverride)
    ? (skill.dotProfile || getSkillDotProfile(skill.id) || {})
    : null

  return {
    ...skill,
    crit: starEffects.allowCritOverrideFromStar ? 'yes' : skill.crit,
    segments: nextDefs,
    levels: nextLevels,
    ...(baseProfile
      ? {
          dotProfile: {
            ...baseProfile,
            segmentTicks: {
              ...(baseProfile.segmentTicks || {}),
              ...(ticksOverride || {}),
            },
            ...(hasSummaryOverride ? { summaryLabel: starEffects.dotSummaryOverride } : {}),
          },
        }
      : {}),
    ...(starExtraDots.length
      ? { starExtraDots: [...(Array.isArray(skill.starExtraDots) ? skill.starExtraDots : []), ...starExtraDots] }
      : {}),
  }
}
