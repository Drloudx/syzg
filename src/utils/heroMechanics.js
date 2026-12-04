// Build the compact combat summary shown below hero skill descriptions.
// Raw tables provide the common fields; source-audited overrides cover custom skills.

const DAMAGE_TYPE_LABELS = {
  phyAtk: '物理',
  magicAtk: '魔法',
  realAtk: '真实'
}

const ELEMENT_LABELS = {
  water: '水',
  fire: '火',
  wind: '风',
  earth: '地'
}

const FORM_LABELS = {
  normalAtk: '普通攻击',
  skill: '技能伤害',
  summon: '召唤物攻击',
  buff: 'Buff伤害',
  none: '无直接伤害'
}

const OUTCOME_LABELS = {
  damage: '伤害',
  heal: '治疗',
  shield: '护盾',
  resource: '资源恢复',
  statBuff: '属性增益',
  statDebuff: '属性削弱',
  statInherit: '属性继承',
  damageReduction: '伤害减免',
  control: '控制',
  damageOverTime: '持续伤害',
  reflect: '反伤',
  summon: '召唤'
}

// These are intentionally per-skill facts, not a global character count or rule table.
// Add a source-audited entry only when the generic table interpretation is insufficient.
export const HERO_SKILL_MECHANICS_OVERRIDES = {
  '01904': {
    reviewStatus: 'verified',
    damage: { form: 'buff', formLabel: 'Buff伤害', crit: 'no' },
    bonuses: {
      applies: ['magicAtk', 'magicDamage', 'magicPenetration', 'fireDamage', 'attackDamage'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    conditions: ['普通攻击负责叠加火种；达到3层后触发一次引燃伤害'],
    notes: []
  },
  '04901': {
    reviewStatus: 'verified',
    damage: { form: 'normalAtk', crit: 'yes' },
    features: ['远程射击'],
    notes: []
  },
  '04902': {
    reviewStatus: 'verified',
    damage: { form: 'skill', crit: 'no' },
    features: ['范围', '持续', '6段'],
    notes: []
  },
  '04903': {
    reviewStatus: 'verified',
    damage: { form: 'skill', crit: 'yes' },
    features: ['范围', '穿透目标', '3次特殊攻击'],
    bonuses: {
      excludes: ['normalDamage']
    },
    conditions: ['升星4后特殊攻击必定暴击'],
    notes: [
      '描述称为普通攻击，但实际按技能伤害结算'
    ]
  },
  '04904': {
    reviewStatus: 'verified',
    damage: { form: 'none', crit: 'na' },
    features: ['普攻命中附加减速'],
    effects: ['移动速度降低20%'],
    notes: []
  },
  '02702': {
    reviewStatus: 'verified',
    damage: { crit: 'conditional' },
    features: ['多段'],
    conditions: [
      '解锁星阶技能“领班的心得”后，投掷出的厨刀可以暴击；未解锁时不能暴击。'
    ],
    notes: []
  },
  '02703': {
    reviewStatus: 'verified',
    damage: { crit: 'conditional' },
    features: ['多段', '穿透目标'],
    conditions: [
      '解锁星阶技能“领班的心得”后，投掷出的厨刀可以暴击；未解锁时不能暴击。'
    ],
    notes: []
  },
  '02704': {
    reviewStatus: 'verified',
    damage: { form: 'normalAtk', formLabel: '普通攻击', crit: 'conditional' },
    features: ['多段'],
    conditions: [
      '解锁星阶技能“领班的心得”后，天赋投掷出的厨刀可以暴击；未解锁时不能暴击。'
    ],
    notes: []
  },
  '04303': {
    reviewStatus: 'verified',
    damage: { form: 'skill', formLabel: '技能伤害', crit: 'no' },
    conditions: ['对至多3名敌人各射出1支弩箭（对单仅命中1支），1秒后禁锢结束在目标位置爆炸；开启2星「追偿利息」后附加5秒地属性利息DoT。'],
    notes: []
  },
  '04304': {
    reviewStatus: 'verified',
    damage: {
      form: 'skill',
      formLabel: '被动·技能伤害',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: [],
      elementLabels: [],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 0.9,
      segments: [{ damageType: 'phyAtk', elementType: '', scaling: 'phyAtk', multiplier: 0.9, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'skillDamage', 'normalAndSkillDamage'],
      excludes: ['normalDamage']
    },
    conditions: ['每第3次普通攻击后的下1次普攻会替换为100%物理攻击加成的地属性技能箭（与原普攻二选一，不额外叠加）并标记1层【欠账】；目标每次受物理普攻时消耗1层【欠账】，额外造成90%物理攻击加成的物理技能伤害。'],
    notes: []
  },
  '05504': {
    reviewStatus: 'verified',
    damage: { crit: 'conditional' },
    conditions: ['解锁星阶技能“炼剑为我”后，【一式·飞翎】的强化斩击必定暴击；未解锁时不能暴击。'],
    notes: []
  },
  '06404': {
    reviewStatus: 'verified',
    damage: {
      form: 'buff',
      formLabel: 'Buff伤害',
      types: ['magicAtk'],
      typeLabels: ['魔法'],
      elements: ['fire'],
      elementLabels: ['火'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 1.5,
      segments: [{ damageType: 'magicAtk', elementType: 'fire', scaling: 'phyAtk', multiplier: 1.5, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['phyAtk', 'magicDamage', 'magicPenetration', 'fireDamage'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    outcomes: ['damage'],
    outcomeLabels: ['伤害'],
    conditions: ['普通攻击改造部分按普通攻击结算并可暴击；魔剑5层元素爆发（150%物理攻击加成，按烬刃火/霜锋水对应属性结算）与切换引爆均按Buff伤害结算且不能暴击。'],
    notes: []
  },
  '02504': {
    reviewStatus: 'verified',
    damage: { form: 'skill', formLabel: '技能伤害', crit: 'no' },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'earthDamage', 'skillDamage', 'normalAndSkillDamage'],
      excludes: ['normalDamage']
    },
    features: ['多段'],
    conditions: ['天赋额外发射的弩箭按技能伤害结算（同一目标连续命中后续伤害衰减50%），不能暴击；普通攻击本体仍可暴击。'],
    notes: []
  },
  '02604': {
    reviewStatus: 'verified',
    damage: { form: 'buff', formLabel: 'Buff伤害', crit: 'no' },
    conditions: ['【撕裂】的持续伤害不能暴击；普攻本体仍按普通攻击结算。'],
    notes: []
  },
  '03304': {
    reviewStatus: 'verified',
    damage: {
      form: 'normalAtk',
      formLabel: '普通攻击',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['water'],
      elementLabels: ['水'],
      scaling: ['phyAtk', 'maxHp'],
      scalingLabels: ['物理攻击', '最大生命'],
      multiplier: 1,
      segments: [
        { damageType: 'phyAtk', elementType: 'water', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 },
        { damageType: 'phyAtk', elementType: 'water', scaling: 'maxHp', multiplier: 0.03, baseDamage: 0 }
      ],
      crit: 'no'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'waterDamage', 'normalDamage', 'normalAndSkillDamage'],
      excludes: ['skillDamage']
    },
    outcomes: ['damage'],
    outcomeLabels: ['伤害'],
    conditions: ['受击5次后的强化范围挥砍（100%物理攻击水属性 + 3%自身最大生命值附加水属性物理伤害）均不启用暴击；其余常规普攻仍可暴击。'],
    notes: []
  },
  '03404': {
    reviewStatus: 'verified',
    damage: { form: 'summon', formLabel: '召唤物攻击', crit: 'no' },
    outcomes: ['damage'],
    outcomeLabels: ['伤害'],
    conditions: ['魔水精灵触发的强力魔水弹不能暴击；魔水精灵普通攻击本体按其自身攻击规则结算。'],
    notes: []
  },
  '03402': {
    reviewStatus: 'verified',
    features: ['弹射']
  },
  '06604': {
    reviewStatus: 'verified',
    damage: {
      form: 'skill',
      formLabel: '技能伤害',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['water'],
      elementLabels: ['水'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 0.75,
      segments: [{ damageType: 'phyAtk', elementType: 'water', scaling: 'phyAtk', multiplier: 0.75, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'waterDamage', 'skillDamage', 'normalAndSkillDamage'],
      excludes: ['normalDamage']
    },
    conditions: ['冰爆伤害按技能伤害结算，实际配置为水属性物理伤害（与文本“魔法伤害”不一致）且不能暴击；触发冰岩的普通攻击仍按普通攻击结算。'],
    notes: []
  },
  '00104': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: { applies: [], excludes: [] },
    outcomes: ['control'],
    outcomeLabels: ['控制'],
    conditions: [],
    notes: []
  },
  '00804': {
    reviewStatus: 'verified',
    damage: {
      form: 'buff',
      formLabel: 'Buff伤害',
      types: ['magicAtk'],
      typeLabels: ['魔法'],
      elements: ['fire'],
      elementLabels: ['火'],
      scaling: ['magicAtk'],
      scalingLabels: ['魔法攻击'],
      multiplier: 0.3,
      segments: [{ damageType: 'magicAtk', elementType: 'fire', scaling: 'magicAtk', multiplier: 0.3, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['magicAtk', 'magicDamage', 'magicPenetration', 'fireDamage'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    outcomes: ['damageOverTime'],
    outcomeLabels: ['持续伤害'],
    conditions: ['【灼烧】每秒造成1次持续伤害、持续5秒（共5跳），按Buff伤害结算且不能暴击；实际配置倍率为每秒30%魔法攻击（与技能文本“10%”不一致）。'],
    notes: []
  },
  '01204': {
    reviewStatus: 'verified',
    damage: { crit: 'no' },
    conditions: ['第5次普攻触发100%火属性物理附加箭矢（按普通攻击结算但不可暴击）并附加持续3秒的【灼烧】（每秒1跳20%火属性物理伤害，共3跳，不可暴击）；普通攻击本体仍可暴击。'],
    notes: []
  },
  '04104': {
    reviewStatus: 'verified',
    damage: {
      form: 'normalAtk',
      formLabel: '普通攻击',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['water'],
      elementLabels: ['水'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 1,
      segments: [{ damageType: 'phyAtk', elementType: 'water', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 }],
      crit: 'yes'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'waterDamage', 'normalDamage', 'normalAndSkillDamage'],
      excludes: ['skillDamage']
    },
    conditions: ['反击有30%概率触发，造成100%水属性普通攻击伤害并可暴击；触发后有4秒冷却。'],
    notes: []
  },
  '01404': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: { applies: [], excludes: [] },
    outcomes: ['statBuff'],
    outcomeLabels: ['属性增益'],
    conditions: ['对处于【流血】状态的敌人进行普通攻击时，该次普攻对流血标签伤害加成提高30%，不单独造成额外一段伤害。'],
    notes: []
  },
  '03004': {
    reviewStatus: 'verified',
    damage: {
      form: 'normalAtk',
      formLabel: '普通攻击',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['earth'],
      elementLabels: ['地'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 2,
      segments: [{ damageType: 'phyAtk', elementType: 'earth', scaling: 'phyAtk', multiplier: 2, baseDamage: 0 }],
      crit: 'yes'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'earthDamage', 'normalDamage', 'normalAndSkillDamage'],
      excludes: ['skillDamage']
    },
    outcomes: ['damage', 'statBuff'],
    outcomeLabels: ['伤害', '属性增益'],
    conditions: ['触发狂暴后的强化挥砍将普攻倍率提升至200%地属性物理伤害，按普通攻击结算并可暴击。'],
    notes: []
  },
  '03104': {
    reviewStatus: 'verified',
    damage: {
      form: 'buff',
      formLabel: 'Buff伤害',
      types: ['magicAtk'],
      typeLabels: ['魔法'],
      elements: [],
      elementLabels: [],
      scaling: ['magicAtk'],
      scalingLabels: ['魔法攻击'],
      multiplier: 0.5,
      segments: [{ damageType: 'magicAtk', elementType: '', scaling: 'magicAtk', multiplier: 0.5, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['magicAtk', 'magicDamage', 'magicPenetration'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    outcomes: ['damageOverTime'],
    outcomeLabels: ['持续伤害'],
    conditions: ['每第4次普通攻击使目标中毒3秒，每秒造成50%魔法攻击加成的无属性魔法伤害（共3跳），按Buff伤害结算且不能暴击。'],
    notes: []
  },
  '03204': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: { applies: [], excludes: [] },
    outcomes: ['statBuff'],
    outcomeLabels: ['属性增益'],
    conditions: ['目标生命值低于50%时每层提供3%物理攻击、3点攻速与5%移速（最多叠加3层），不造成直接伤害。'],
    notes: []
  },
  '04504': {
    reviewStatus: 'verified',
    damage: {
      form: 'buff',
      formLabel: 'Buff伤害',
      types: ['magicAtk'],
      typeLabels: ['魔法'],
      elements: [],
      elementLabels: [],
      scaling: ['magicAtk'],
      scalingLabels: ['魔法攻击'],
      multiplier: 0.65,
      segments: [{ damageType: 'magicAtk', elementType: '', scaling: 'magicAtk', multiplier: 0.65, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['magicAtk', 'magicDamage', 'magicPenetration'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    outcomes: ['damage'],
    outcomeLabels: ['伤害'],
    conditions: ['普攻叠满5层电荷后引爆，造成1次65%魔法攻击加成的无属性魔法伤害（按Buff伤害结算，不能暴击）。'],
    notes: []
  },
  '04704': {
    reviewStatus: 'verified',
    damage: {
      form: 'normalAtk',
      formLabel: '普通攻击',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['wind'],
      elementLabels: ['风'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 0.8,
      segments: [
        { damageType: 'phyAtk', elementType: 'wind', scaling: 'phyAtk', multiplier: 0.8, baseDamage: 0 },
        { damageType: 'phyAtk', elementType: 'wind', scaling: 'phyAtk', multiplier: 0.4, baseDamage: 0 }
      ],
      crit: 'yes'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'windDamage', 'normalDamage', 'normalAndSkillDamage'],
      excludes: ['skillDamage']
    },
    outcomes: ['damage'],
    outcomeLabels: ['伤害'],
    conditions: ['将普攻改为扇形顺劈：主目标80%风属性物理伤害、其余范围内目标40%风属性物理伤害；两段均按普通攻击结算并可暴击。'],
    notes: []
  },
  '06904': {
    reviewStatus: 'verified',
    damage: {
      form: 'buff',
      formLabel: 'Buff伤害',
      types: ['phyAtk'],
      typeLabels: ['物理'],
      elements: ['earth'],
      elementLabels: ['地'],
      scaling: ['phyAtk'],
      scalingLabels: ['物理攻击'],
      multiplier: 0.03,
      segments: [{ damageType: 'phyAtk', elementType: 'earth', scaling: 'phyAtk', multiplier: 0.03, baseDamage: 0 }],
      crit: 'no'
    },
    bonuses: {
      applies: ['phyAtk', 'physicalDamage', 'physicalPenetration', 'earthDamage'],
      excludes: ['normalDamage', 'skillDamage', 'normalAndSkillDamage']
    },
    outcomes: ['damageOverTime'],
    outcomeLabels: ['持续伤害'],
    conditions: ['普攻附加持续5秒的【蜂毒】（最多3层），每秒每层造成3%物理攻击加成的地属性物理伤害（满层每秒9%，共5跳），按Buff伤害结算且不能暴击。'],
    notes: []
  },
  '03703': {
    reviewStatus: 'verified',
    damage: { crit: 'conditional' },
    conditions: ['解锁星阶技能“梵海修罗”后，【禅天极震】可以暴击；未解锁时不能暴击。'],
    notes: []
  },
  '02303': {
    reviewStatus: 'verified',
    features: ['强化普攻']
  },
  '02502': {
    reviewStatus: 'verified',
    features: ['穿透目标']
  },
  '02503': {
    reviewStatus: 'verified',
    features: ['多段']
  },
  '05002': {
    reviewStatus: 'verified',
    features: ['多段']
  },
  '05502': {
    reviewStatus: 'verified',
    features: ['多段']
  },
  '05503': {
    reviewStatus: 'verified',
    features: ['弹射']
  },
  '05102': {
    reviewStatus: 'verified',
    damage: { form: 'skill', crit: 'no' },
    notes: []
  },
  '05302': {
    reviewStatus: 'verified',
    damage: { crit: 'no' },
    notes: []
  },
  '05303': {
    reviewStatus: 'verified',
    damage: { crit: 'no' },
    notes: []
  },
  '04603': {
    reviewStatus: 'verified',
    damage: { form: 'none', formLabel: '无直接伤害', crit: 'na' },
    outcomes: ['summon', 'control', 'reflect'],
    outcomeLabels: ['召唤', '控制', '反伤'],
    conditions: [
      '反击仅在敌人的普通攻击命中假人时触发；每次符合条件的命中触发1次，没有独立次数上限或反击冷却。',
      '假人的反击伤害不能暴击。',
      '被嘲讽的敌人无法使用技能，只能进行普通攻击。',
      'Boss是否受嘲讽取决于目标的控制抗性；具有控制抗性的Boss可能免疫嘲讽。'
    ],
    notes: []
  },
  '03403': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: {
      applies: [],
      excludes: []
    },
    features: [],
    outcomes: ['statInherit'],
    outcomeLabels: ['属性继承'],
    effectScalings: ['magicAtk', 'maxHp'],
    effectScalingLabels: ['法术强度', '最大生命'],
    conditions: [],
    notes: []
  },
  '06502': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: {
      applies: [],
      excludes: []
    },
    features: [],
    outcomes: ['statInherit'],
    outcomeLabels: ['属性继承'],
    effectScalings: ['phyAtk', 'maxHp'],
    effectScalingLabels: ['物理攻击', '最大生命'],
    conditions: [],
    notes: []
  },
  '02603': {
    reviewStatus: 'verified',
    conditions: [
      '技能本体造成的范围斩击按技能伤害结算，不能暴击。',
      '召唤出的吸血蝙蝠攻击为近战普通攻击，造成火属性物理伤害，可以暴击（蝙蝠基础暴击率35%、暴击伤害125%），攻击附带吸血恢复；吸血蝙蝠不继承角色装备的火属性伤害加成。'
    ],
    notes: []
  },
  '02902': {
    reviewStatus: 'verified',
    conditions: [
      '技能发射的音波斩击按技能伤害结算，不能暴击。',
      '召唤出的火精灵自动攻击为火属性普通攻击，造成火属性魔法伤害，可以暴击（火精灵基础暴击率25%、暴击伤害125%）；火精灵不继承角色装备的火属性伤害加成。'
    ],
    notes: []
  },
  '02903': {
    reviewStatus: 'verified',
    conditions: [
      '技能为群体治疗，无直接伤害。',
      '召唤出的风精灵持续演奏，为附近的友方单位提供持续治疗；其音波攻击造成风属性魔法伤害。'
    ],
    notes: []
  },
  '06504': {
    reviewStatus: 'verified',
    damage: {
      form: 'none',
      formLabel: '无直接伤害',
      types: [],
      typeLabels: [],
      elements: [],
      elementLabels: [],
      scaling: [],
      scalingLabels: [],
      multiplier: 0,
      segments: [],
      crit: 'na'
    },
    bonuses: {
      applies: [],
      excludes: []
    },
    features: [],
    outcomes: ['statInherit'],
    outcomeLabels: ['属性继承'],
    effectScalings: ['phyAtk', 'maxHp'],
    effectScalingLabels: ['物理攻击', '最大生命'],
    conditions: [],
    notes: []
  },
  '04604': {
    reviewStatus: 'verified',
    conditions: [
      '生命值低于阈值时自动放置2个反击假人，假人机制与技能【反击假人】相同，反击伤害不能暴击。'
    ],
    notes: []
  }
}

function asObject(value) {
  return value && typeof value === 'object' ? value : null
}

function collectDamageEntries(value, entries = []) {
  const object = asObject(value)
  if (!object) return entries
  for (const [key, child] of Object.entries(object)) {
    // 技能表同时使用 damage、damage1、damage2 等字段表示伤害段。
    if ((key === 'damage' || /^damage\d+$/.test(key)) && asObject(child) && (child.damageType || child.muAddType || child.elementType || Number(child.muPower) || Number(child.baseDamage))) entries.push(child)
    if (asObject(child)) collectDamageEntries(child, entries)
  }
  return entries
}

function collectBuffIds(value, ids = []) {
  const object = asObject(value)
  if (!object) return ids
  for (const [key, child] of Object.entries(object)) {
    if (key === 'addBuff' && Array.isArray(child)) ids.push(...child.filter(Boolean))
    if ((key === 'buffId' || key === 'addBuffId') && typeof child === 'string') ids.push(child)
    if ((key === 'addBuff' || key === 'buffs') && Array.isArray(child)) ids.push(...child.filter(Boolean))
    if (asObject(child)) collectBuffIds(child, ids)
  }
  return ids
}

function collectBuffDamageEntries(buffIds, buffDatas) {
  const entries = []
  const queue = [...buffIds]
  const seen = new Set()
  while (queue.length) {
    const id = queue.shift()
    if (!id || seen.has(id)) continue
    seen.add(id)
    const buff = buffDatas?.[id]
    if (!buff) continue
    const payload = buff.para || buff
    entries.push(...collectDamageEntries(payload))
    queue.push(...collectBuffIds(payload))
  }
  return entries
}

function containsAppliedBuff(value) {
  const object = asObject(value)
  if (!object) return false
  for (const [key, child] of Object.entries(object)) {
    if (key === 'addBuff' && (Array.isArray(child) ? child.length > 0 : Boolean(child))) return true
    if (asObject(child) && containsAppliedBuff(child)) return true
  }
  return false
}

function unique(values) {
  return [...new Set(values.filter(Boolean))]
}

function hasSummonDescription(description) {
  return /召唤/.test(description)
    || (/部署[^。；，,]*(?:浮游炮|召唤物|单位|装置|傀儡|图腾)/.test(description)
      && /拥有|继承|自动攻击|不可移动/.test(description))
    || /放置[^。；，,]*(?:拥有|反击|召唤物|稻草人|装置|傀儡)/.test(description)
}

function detectOutcomes(description, hasDamage, hasDescribedDamage = false) {
  const outcomes = []
  if (hasDamage || hasDescribedDamage) outcomes.push('damage')
  if (/治疗|恢复[^。；，,]*生命|回复[^。；，,]*生命/.test(description)) outcomes.push('heal')
  if (/护盾/.test(description)) outcomes.push('shield')
  if (/(?:恢复|回复|获得)[^。；，,]*(?:法力|魔力|能量|MP)/i.test(description)) outcomes.push('resource')
  // 游戏文本既使用“召唤”，也使用“部署某个单位/装置”描述召唤物。
  if (hasSummonDescription(description)) outcomes.push('summon')
  if (/眩晕|禁锢|击退|击飞|拉扯|嘲讽|减速|沉默|冻结|定身/.test(description)) outcomes.push('control')
  if (/(?:提高|增加|提升)[^。；，,]*(?:攻击|防御|攻速|移速|暴击|伤害|抗性|穿透|冷却)|(?:攻击|防御|攻速|移速|暴击|伤害|抗性|穿透|冷却)[^。；，,]*(?:提高|增加|提升)/.test(description)) outcomes.push('statBuff')
  // “受到的伤害减少”是自身减伤；“连续命中伤害减少”是伤害衰减，二者都不是敌方属性削弱。
  const selfDamageReduction = /受到的(?:所有)?伤害(?:降低|减少)/.test(description)
  const repeatedDamageReduction = /(?:单个敌人|同一目标)[^。；，,]*连续[^。；，,]*伤害[^。；，,]*(?:降低|减少|降至)|连续[^。；，,]*伤害[^。；，,]*(?:降低|减少|降至)/.test(description)
  if (selfDamageReduction) outcomes.push('damageReduction')
  if (!selfDamageReduction && !repeatedDamageReduction && /(?:降低|减少)[^。；，,]*(?:攻击|防御|攻速|移速|暴击|伤害|抗性|穿透|冷却)|(?:攻击|防御|攻速|移速|暴击|伤害|抗性|穿透|冷却)[^。；，,]*(?:降低|减少)/.test(description)) outcomes.push('statDebuff')
  if (/继承[^。；，,]*(?:属性|攻击|防御|生命|抗性|穿透)/.test(description)) outcomes.push('statInherit')
  if (/(?:反击|反伤|等同于该次攻击)[^。；，,]*伤害/.test(description)) outcomes.push('reflect')
  if ((hasDamage || hasDescribedDamage) && /每\s*\{?\s*\d+(?:\.\d+)?\s*\}?\s*秒[^。；，,]*(?:造成|受到)[^。；，,]*伤害/.test(description) && /持续/.test(description)) outcomes.push('damageOverTime')
  return unique(outcomes)
}

function collectEffectScalings(description) {
  const formulaText = [...description.matchAll(/\{([^}]*)\}/g)].map(match => match[1]).join(' ')
  const scalings = []
  // 属性名称有时位于花括号外（如“继承 {100%} 物理攻击力”），不能只查公式本体。
  if (/物理攻击/.test(`${formulaText} ${description}`)) scalings.push('phyAtk')
  if (/魔法攻击|法术强度/.test(`${formulaText} ${description}`)) scalings.push('magicAtk')
  if (/最大生命|拥有[^。；，,]*生命值/.test(description)) scalings.push('maxHp')
  if (/最大法力|最大魔力/.test(description)) scalings.push('maxSp')
  return unique(scalings)
}

// 部分技能由召唤物自身攻击，技能表没有可遍历的 damage 字段，伤害公式只存在于描述文本。
// 仅在公式附近明确出现“伤害”且同时能识别攻击属性时采集，避免把普通百分比误判为伤害。
function collectDescriptionDamageEntries(description) {
  const entries = []
  for (const match of description.matchAll(/\{([^}]*)\}/g)) {
    const formula = match[1]
    const remainder = description.slice(match.index + match[0].length)
    const tail = remainder.match(/^[^。；！？]*/)?.[0] || ''
    const context = `${formula} ${tail}`
    if (!/伤害/.test(context)) continue

    const percent = context.match(/(\d+(?:\.\d+)?)\s*%/)
    if (!percent) continue
    const scaling = /物理攻击/.test(context)
      ? 'phyAtk'
      : /魔法攻击|法术强度/.test(context)
        ? 'magicAtk'
        : /最大生命/.test(context)
          ? 'maxHp'
          : ''
    if (!scaling) continue

    const damageType = /真实伤害/.test(context)
      ? 'realAtk'
      : /魔法伤害/.test(context)
        ? 'magicAtk'
        : /物理伤害/.test(context)
          ? 'phyAtk'
          : scaling === 'magicAtk'
            ? 'magicAtk'
            : 'phyAtk'
    entries.push({
      damageType,
      elementType: '',
      scaling,
      multiplier: Number(percent[1]) / 100,
      baseDamage: 0
    })
  }
  return entries
}

function hasSummonConfig(value, buffDatas) {
  const object = asObject(value)
  if (!object) return false
  if (asObject(object.summonData)) return true
  if (Object.values(object).some(child => asObject(child) && hasSummonConfig(child, buffDatas))) return true
  return collectBuffIds(value).some(id => {
    const buff = buffDatas?.[id]
    return Boolean(buff && hasSummonConfig(buff.para || buff, buffDatas))
  })
}

function normalizeDamageEntry(entry) {
  const damageType = entry.damageType || entry.muAddType || ''
  const scaling = entry.muAddType || ''
  return {
    damageType,
    elementType: entry.elementType || '',
    scaling,
    multiplier: Number(entry.muPower || 0),
    baseDamage: Number(entry.baseDamage || 0)
  }
}

function mergeMechanics(base, override) {
  if (!override) return base
  const merged = {
    ...base,
    ...override,
    damage: { ...base.damage, ...(override.damage || {}) },
    bonuses: { ...base.bonuses, ...(override.bonuses || {}) },
    features: override.features !== undefined ? override.features : unique([...(base.features || []), ...(override.features || [])]),
    effects: override.effects !== undefined ? override.effects : unique([...(base.effects || []), ...(override.effects || [])]),
    outcomes: override.outcomes !== undefined ? override.outcomes : unique([...(base.outcomes || []), ...(override.outcomes || [])]),
    outcomeLabels: override.outcomeLabels !== undefined ? override.outcomeLabels : (override.outcomes ? override.outcomes.map(o => OUTCOME_LABELS[o] || o) : base.outcomeLabels),
    effectScalings: override.effectScalings !== undefined ? override.effectScalings : base.effectScalings,
    effectScalingLabels: override.effectScalingLabels !== undefined ? override.effectScalingLabels : base.effectScalingLabels,
    conditions: override.conditions !== undefined ? override.conditions : unique([...(base.conditions || []), ...(override.conditions || [])]),
    notes: override.notes !== undefined ? override.notes : unique([...(base.notes || []), ...(override.notes || [])])
  }
  return merged
}

function buildBaseMechanics({ type, levelValue, buffDatas }) {
  const description = String(levelValue?.des || '')
  // 有些防御型天赋的 buff 内带有受击/反制伤害配置，但天赋本身并不造成直接伤害。
  const defensiveOnly = /受到的(?:所有)?伤害(?:减少|降低)/.test(description) && !/(?:造成|对.+?伤害)/.test(description)
  const rawEntries = defensiveOnly ? [] : collectDamageEntries(levelValue)
  const buffIds = collectBuffIds(levelValue)
  const buffEntries = defensiveOnly ? [] : collectBuffDamageEntries(buffIds, buffDatas)
  const structuredEntries = [...rawEntries, ...buffEntries].map(normalizeDamageEntry)
  const damageKey = entry => JSON.stringify([entry.damageType, entry.scaling, entry.multiplier, entry.baseDamage])
  const structuredKeys = new Set(structuredEntries.map(damageKey))
  const textEntries = defensiveOnly ? [] : collectDescriptionDamageEntries(description)
    .filter(entry => !structuredEntries.some(s =>
      s.damageType === entry.damageType
      && s.scaling === entry.scaling
      && Math.abs(s.multiplier - entry.multiplier) <= 0.02
      && s.baseDamage === entry.baseDamage))
  const entries = structuredEntries.concat(textEntries)
  const uniqueEntries = entries.filter((entry, index, list) => {
    const key = JSON.stringify(entry)
    return list.findIndex(item => JSON.stringify(item) === key) === index
  })

  const damageTypes = unique(uniqueEntries.map(entry => entry.damageType))
  const elements = unique(uniqueEntries.map(entry => entry.elementType))
  const scaling = unique(uniqueEntries.map(entry => entry.scaling))
  const hasDamage = uniqueEntries.length > 0
  // 天赋通常是被动，但替换普通攻击的天赋仍按普通攻击结算。
  const hasSummonText = hasSummonDescription(description)
  const summonConfig = hasSummonConfig(levelValue, buffDatas)
  const hasSummonAttack = summonConfig && hasSummonText && /(?:会(?:自动)?攻击|自动攻击|每次攻击|持续[^。；，,]{0,12}攻击|助战|喷射|发射)/.test(description)
  const hasDirectStructuredDamage = rawEntries.length > 0 || buffEntries.length > 0
  const form = hasSummonAttack && !hasDirectStructuredDamage
    ? 'summon'
    : !hasDamage
      ? hasSummonAttack ? 'summon' : 'none'
    : type === 'normal'
      ? 'normalAtk'
      : type === 'active'
        ? 'skill'
        : /普通攻击|普攻|自动射击/.test(description)
          ? 'normalAtk'
          : 'none'
  const hasRange = Boolean(levelValue?.range || levelValue?.radius || levelValue?.rectRange || levelValue?.aniEvents?.some(event => {
    const arg = event?.arg || {}
    return arg.range || arg.radius || arg.rectRange
  })) || /范围内|范围伤害|目标范围|附近敌人|周围的敌人|其下方敌人/.test(description)
  const hasDuration = Boolean(levelValue?.durTime || levelValue?.spTime || levelValue?.aniEvents?.some(event => {
    const arg = event?.arg || {}
    return arg.durTime || arg.spTime
  })) || /持续\s*\{?\s*\d+(?:\.\d+)?\s*\}?\s*(?:秒|s)/.test(description)
  const hasBuff = containsAppliedBuff(levelValue)
  const reductionRates = unique((levelValue?.aniEvents || [])
    .map(event => Number(event?.arg?.damDecRate))
    .filter(rate => Number.isFinite(rate) && rate >= 0 && rate < 1))
  const features = []
  if (hasRange) features.push('范围')
  if (hasDuration) features.push('持续')
  if (uniqueEntries.length > 1) features.push('多段')
  if (hasBuff) features.push('附加状态')

  const effects = reductionRates.map(rate => `同一目标连续命中时，后续伤害降至${Math.round(rate * 100)}%`)
  // 排除“造成的所有伤害提高/降低”这类伤害增益描述；它不是技能本身的直接伤害。
  const hasDescribedDamage = /(?:造成|反击|反伤|等同于该次攻击)[^。；，,]*伤害(?!提高|增加|提升|降低|减少)/.test(description)
  const outcomes = detectOutcomes(description, hasDamage, hasDescribedDamage)
  const effectScalings = collectEffectScalings(description)
  const notes = []

  const applies = []
  if (hasDamage) {
    if (scaling.includes('phyAtk')) applies.push('phyAtk')
    if (scaling.includes('magicAtk')) applies.push('magicAtk')
    if (damageTypes.includes('phyAtk')) applies.push('physicalDamage', 'physicalPenetration')
    if (damageTypes.includes('magicAtk')) applies.push('magicDamage', 'magicPenetration')
    elements.forEach(element => {
      if (ELEMENT_LABELS[element]) applies.push(`${element}Damage`)
    })
    if (form === 'normalAtk') applies.push('normalDamage', 'normalAndSkillDamage')
    if (form === 'skill') applies.push('skillDamage', 'normalAndSkillDamage')
  }

  const excludes = []
  if (hasDamage && form === 'normalAtk') excludes.push('skillDamage')
  if (hasDamage && form === 'skill') excludes.push('normalDamage')

  // CalculateMaster's needCirt parameter defaults to false. Normal attacks are
  // dispatched through the normal-attack controller (which enables crit), while
  // regular active-skill damage must opt in explicitly. Source-audited exceptions
  // such as 04903 are represented in HERO_SKILL_MECHANICS_OVERRIDES above.
  const crit = hasDamage
    ? type === 'normal'
      ? 'yes'
      : type === 'active'
        ? 'no'
        : 'unknown'
    : 'na'

  return {
    reviewStatus: hasDamage ? (type === 'talent' ? 'pending' : 'verified') : 'table-derived',
    damage: {
      form,
      formLabel: FORM_LABELS[form],
      types: damageTypes,
      typeLabels: damageTypes.map(typeName => DAMAGE_TYPE_LABELS[typeName] || typeName),
      elements,
      elementLabels: elements.map(element => ELEMENT_LABELS[element] || element),
      scaling,
      scalingLabels: scaling.map(stat => stat === 'phyAtk' ? '物理攻击' : stat === 'magicAtk' ? '魔法攻击' : stat),
      multiplier: uniqueEntries[0]?.multiplier || 0,
      segments: uniqueEntries,
      crit
    },
    bonuses: {
      applies: unique(applies),
      excludes: unique(excludes)
    },
    features,
    effects,
    outcomes,
    outcomeLabels: outcomes.map(outcome => OUTCOME_LABELS[outcome] || outcome),
    effectScalings,
    effectScalingLabels: effectScalings.map(stat => stat === 'phyAtk' ? '物理攻击' : stat === 'magicAtk' ? '魔法攻击' : stat === 'maxHp' ? '最大生命' : stat === 'maxSp' ? '最大法力' : stat),
    conditions: [],
    notes,
    sourceRefs: []
  }
}

export function buildSkillMechanics({ skillId, type, levelValue, buffDatas }) {
  const base = buildBaseMechanics({ type, levelValue, buffDatas })
  return mergeMechanics(base, HERO_SKILL_MECHANICS_OVERRIDES[skillId])
}

/**
 * 从技能配置里找出**召唤物**及其属性口径。
 *
 * ## 依据（源码核实，`Assembly-CSharp`）
 *
 * | 事实 | 位置 |
 * | --- | --- |
 * | 召唤物只继承 **攻击/双防/生命** 三项 | `Unit.cs:1467-1484` 的 `extendSummoner` 块 |
 * | 攻速/暴击/爆伤取自**怪物配置表**，不读召唤师 | `UnitAttribute.cs:609/613/614` |
 * | 召唤物会进入 `allHeros` | `Unit.cs:1613-1627` |
 * | 全体攻速技能遍历 `GetUnitsByTargetType` 且**不传** `canelSummon` → 含召唤物 | `XiLu_Skill2.SkillPointAction` |
 * | `canelSummon: true` 的用途是选治疗/清 buff 目标，**与攻速加成无关** | 25 处调用点逐处核对，0 处涉及攻速 |
 *
 * 所以「吃不吃角色加成」要分项说，合并成一句会误导。
 *
 * ## 召唤物的两种来源（`monTypeId` 不同，属性也不同）
 *
 * | 来源 | 例 | 召唤物 |
 * | --- | --- | --- |
 * | 主动技能 `aniEvents[].arg.summonData` | 乌尔勒「追击指令」`06502` | `065Summon1` 攻速 0.81 / 暴击 12% / 爆伤 150% |
 * | **被动天赋 buff.para.summonData** | 乌尔勒「驻守指令」`06504` → buff `hero065Talent` | **`065Summon2`** 攻速 1.5 / 暴击 20% / 爆伤 125% |
 *
 * @param {object} levelValue 技能的某一级配置（含 `aniEvents` 或 `buffId`）
 * @param {object} summonMon 召唤物的 `mon.json` 条目（取 `unitData`）
 * @param {object} [summonData] 已知的 `summonData`；缺省时从 `levelValue`（含 buff）里找
 * @param {object} [buffDatas] buff 表；被动天赋的召唤配置在这里
 */
export function buildSummonMechanics(levelValue, summonMon, summonData = null, buffDatas = null) {
  const config = summonData || findSummonConfig(levelValue, buffDatas)
  if (!config || !config.monTypeId) return null

  const unit = summonMon?.unitData || null
  const extendsSummoner = Boolean(config.extendSummoner)
  const percent = value => (typeof value === 'number' && value > 0 ? `${Math.round(value * 100)}%` : null)

  /*
   * 召唤物是否会**主动攻击**。
   *
   * 🔴 `noAtk: 1` 时它永远不攻击：源码 `UnitAI.cs:701` 是
   *   `yield return new WaitUntil(() => self.noAtk <= 0);`
   * —— AI 会一直停在这里等，`noAtk` 恒为 1 就永不出手。
   *
   * 此时配置表里的 `atkSpeed` / `crit` / `cirtDam` 是**该表的默认占位值**
   * （实测 14 个不攻击的召唤物几乎都是 `0.35 / 35% / 125%`），
   * 显示它们会让读者以为「反击假人有 35% 暴击」，而它压根不攻击。
   *
   * 不攻击的典型：反击假人、蛛网、冰岩、晶石、各类路障/爆桶（靠 `rebDam` 反伤）。
   */
  const canAttack = unit ? !unit.noAtk : true

  // 继承项：只有 extendSummoner 为真时这些比例才生效（见 Unit.cs:1946-1970）
  const inherit = extendsSummoner
    ? [
      percent(config.hpPrecent) && { key: 'maxHp', label: '生命', value: percent(config.hpPrecent) },
      percent(config.atkPercent) && { key: 'atk', label: '攻击', value: percent(config.atkPercent) },
      percent(config.defPercent) && { key: 'def', label: '防御', value: percent(config.defPercent) }
    ].filter(Boolean)
    : []

  // 固定项：来自怪物配置表。**只有会主动攻击时才显示攻速/暴击/爆伤**
  // ⚠️ 暴击伤害字段：原表拼写是 `cirtDam`，`scripts/parse/shared.mjs` 的 `normalizeMonJson`
  // 会归一化成 `critDam`。这里两个都读，避免调用方传了未归一化的原始表时静默丢失。
  const critDam = unit ? (unit.critDam ?? unit.cirtDam) : null
  const fixed = unit && canAttack
    ? [
      unit.atkSpeed != null && { key: 'atkSpeed', label: '基础攻速', value: String(unit.atkSpeed) },
      unit.crit != null && { key: 'crit', label: '暴击率', value: `${unit.crit}%` },
      critDam != null && { key: 'critDam', label: '暴击伤害', value: `${critDam}%` }
    ].filter(Boolean)
    : []

  /*
   * 「加成规则」只写**与属性传递有关**的结论，措辞按源码事实。
   * 「宠物被动不作用于召唤物」依据 `BattleManager.cs:7604`（`if (unit.summonUnit) continue`）。
   *
   * 🔴 不要写「排除召唤物」这类泛化表述：`canelSummon: true` 在源码里出现 25 处，
   * 用途是**选单体治疗目标 / 清除 buff / 按血量判定队友**（如 `Hero007_Skill1` 治疗、
   * `Hero043Skill1` 查血量、`Hero051_Skill1` 清 buff），**与攻速类加成无关**。
   * 把它写成「个别技能不生效」会让读者以为攻速 buff 也会被排除 —— 那是错的。
   */
  const bonusNotes = extendsSummoner
    ? [
      { key: 'inherited', label: '继承', value: '只继承物攻、魔攻、物防、魔防、生命（按上述比例）' },
      { key: 'elementLimit', label: '属性结算', value: '攻击自带对应元素属性，但独立结算，不继承角色装备的元素伤害加成' },
      { key: 'teamBuff', label: '全体加成', value: '生效（召唤物计入友方单位列表）' },
      { key: 'petPassive', label: '宠物被动', value: '不作用于召唤物' }
    ]
    : [
      { key: 'noExtend', label: '独立属性', value: '不继承召唤师属性，全部取自怪物配置' },
      { key: 'teamBuff', label: '全体加成', value: '生效（召唤物计入友方单位列表）' },
      { key: 'petPassive', label: '宠物被动', value: '不作用于召唤物' }
    ]

  /*
   * 不主动攻击时的说明：写清「为什么没有攻速/暴击」。
   * 这类召唤物靠 `rebDam`（反伤）或触发效果起作用，攻速无意义。
   */
  const attackNote = canAttack
    ? null
    : {
      noAtk: true,
      rebDam: unit?.rebDam || 0,
      text: unit?.rebDam
        ? `不会主动攻击，靠反击造成伤害（反伤率 ${unit.rebDam}%）`
        : '不会主动攻击'
    }

  return {
    monTypeId: config.monTypeId,
    name: summonMon?.name || config.monTypeId,
    icon: summonMon?.icon || '',
    maxCount: config.maxCount || 0,
    duration: config.durtime || 0,
    extendsSummoner,
    canAttack,
    attackNote,
    inherit,
    fixed,
    bonusNotes,
    // 用于排查：原始比例（0.8 → 80%）
    rawPercents: {
      hp: config.hpPrecent || 0,
      atk: config.atkPercent || 0,
      def: config.defPercent || 0
    }
  }
}

/**
 * 在技能某一级配置里递归找 `summonData`。
 *
 * 位置有三种，都要覆盖：
 *   1. `levelValue.summonData` —— 直接挂在技能级上
 *   2. `levelValue.aniEvents[].arg.summonData` —— 主动技能（如乌尔勒「追击指令」）
 *   3. **`levelValue.buffId` 指向的 buff 的 `para.summonData`** —— 被动天赋
 *      （如乌尔勒「驻守指令」`06504` → buff `hero065Talent` → `summonData`）
 *
 * 第 3 种是 `Hero065Talent.Update()` 里 `CreatSummon(self, summonData, ...)` 的来源，
 * 与主动技能走同一条召唤路径，所以口径完全一致。
 *
 * @param {object} value 技能某一级配置
 * @param {object} [buffDatas] buff 表；缺省时跳过第 3 种查找
 */
function findSummonConfig(value, buffDatas = null) {
  const object = asObject(value)
  if (!object) return null
  if (asObject(object.summonData)) return object.summonData
  for (const child of Object.values(object)) {
    const found = findSummonConfig(child, buffDatas)
    if (found) return found
  }
  // 3) 天赋：召唤配置在 buff 里
  const buffIds = collectBuffIds(value)
  for (const id of buffIds) {
    const buff = buffDatas?.[id]
    if (!buff) continue
    const para = buff.para || buff
    if (asObject(para.summonData)) return para.summonData
  }
  return null
}

/**
 * 收集某一级配置里**全部**召唤配置。
 *
 * 有的技能一次召唤**多种**单位，配置里不是单一 `summonData`，而是多个以 `SummonData` 结尾的字段，
 * 例如德莉「征号召令」`06002` 的 `aniEvents[].arg`：
 *   - `nearOneSummonData`（近战史莱姆 ×1，monTypeId 060_2，hp 60% / atk 12%）
 *   - `longTwoSummonData`（远程史莱姆 ×2，monTypeId 060_1，hp 30% / atk 30%）
 * 旧逻辑只认 `summonData`，会漏掉这类技能（图鉴「召唤物」行不显示）。此函数递归收集所有
 * key 以 `summonData` 结尾（不区分大小写）的对象，兼容单召唤与多召唤。
 */
function findSummonConfigs(value, buffDatas = null, out = [], seen = new Set()) {
  const object = asObject(value)
  if (!object || seen.has(object)) return out
  seen.add(object)
  for (const [key, child] of Object.entries(object)) {
    if (/summonData$/i.test(key) && asObject(child) && child.monTypeId) {
      if (!out.some(c => c.monTypeId === child.monTypeId && c.maxCount === child.maxCount)) out.push(child)
    } else {
      findSummonConfigs(child, buffDatas, out, seen)
    }
  }
  // buff 里也可能带 summonData（被动天赋）
  const buffIds = collectBuffIds(value)
  for (const id of buffIds) {
    const buff = buffDatas?.[id]
    if (!buff) continue
    const para = buff.para || buff
    findSummonConfigs(para, buffDatas, out, seen)
  }
  return out
}

/** 供解析器判断某级是否带召唤物（多召唤）、返回全部 configs。 */
export function resolveSummonConfigs(levelValue, buffDatas = null) {
  return findSummonConfigs(levelValue, buffDatas)
}

/** 供解析器判断某级是否带召唤物并拿到 `monTypeId`（需要 buff 表才能覆盖被动天赋）。 */
export function resolveSummonConfig(levelValue, buffDatas = null) {
  return findSummonConfig(levelValue, buffDatas)
}

export function buildTalentMechanics({ skillId, trigger, buffDatas }) {
  const base = buildBaseMechanics({ type: 'talent', levelValue: trigger?.levelData?.['1'] || trigger, buffDatas })
  const override = HERO_SKILL_MECHANICS_OVERRIDES[skillId]
  return mergeMechanics(base, override)
}

export const MECHANICS_LABELS = {
  phyAtk: '物理攻击',
  magicAtk: '魔法攻击',
  physicalDamage: '物理伤害',
  magicDamage: '魔法伤害',
  waterDamage: '水属性伤害',
  fireDamage: '火属性伤害',
  windDamage: '风属性伤害',
  earthDamage: '地属性伤害',
  physicalPenetration: '物理穿透',
  magicPenetration: '魔法穿透',
  normalDamage: '普通攻击伤害加成',
  skillDamage: '技能伤害',
  normalAndSkillDamage: '普通攻击与技能伤害加成',
  attackDamage: '造成的伤害加成'
}

export const MECHANICS_CRIT_LABELS = {
  yes: '可以暴击',
  no: '不能暴击',
  conditional: '条件满足时暴击',
  guaranteed: '必定暴击',
  unknown: '实际暴击规则待核对',
  na: '无直接伤害'
}
