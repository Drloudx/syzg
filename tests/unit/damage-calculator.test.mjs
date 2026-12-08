import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  calcDefenseK,
  calcLevelSuppression,
  calcNetCritChance,
  calculateSegmentDamage,
  calculateSkillDamage,
  truncInt,
} from '../../src/utils/damageCalculator.js'
import { parseMonsterWeakness } from '../../src/utils/damageCalcData.js'
import {
  aggregateDamageEffects,
  checkEffectHpCondition,
  computeEffectUptime,
  isEffectApplicable,
} from '../../src/utils/damageEffects.js'
import {
  calcEffectiveAtkSpeed,
  calcEffectiveCooldown,
  calculateDpsStatWeights,
  calculateHeroDpsRotation,
  compareAgainstBaseline,
  decodeSharePayload,
  encodeCompactShareCode,
  evaluateAbilityExtraEquipHits,
  evaluateHeroAbility,
} from '../../src/utils/damageDps.js'
import {
  applyStarTransformsToSkill,
  calculateHeroStarEffects,
  checkStarHpCondition,
} from '../../src/utils/heroStarsDamage.js'
import { validateResource } from '../../src/utils/resourceSchemas.js'

test('truncInt 向零截断（不四舍五入、负数不向下取整）', () => {
  assert.equal(truncInt(123.99), 123)
  assert.equal(truncInt(-1.8), -1)
})

test('物理与魔法防御常数 K(L) 与 COMBAT_FORMULAS 口径表一致', () => {
  assert.ok(Math.abs(calcDefenseK('phyAtk', 1) - 397.8615) < 1e-4)
  assert.ok(Math.abs(calcDefenseK('magicAtk', 1) - 325.5201) < 1e-4)
  assert.ok(Math.abs(calcDefenseK('phyAtk', 20) - 1502.36) < 1e-3)
  assert.ok(Math.abs(calcDefenseK('magicAtk', 20) - 1229.20) < 1e-3)
  assert.ok(Math.abs(calcDefenseK('phyAtk', 100) - 11003.88) < 1e-3)
  assert.ok(Math.abs(calcDefenseK('magicAtk', 100) - 9002.88) < 1e-3)
})

test('等级压制仅对高等级目标生效且 16 级起封顶 0.5', () => {
  assert.equal(calcLevelSuppression(60, 40), 1)
  assert.equal(calcLevelSuppression(60, 60), 1)
  assert.ok(Math.abs(calcLevelSuppression(60, 65) - (1 - 0.008 * Math.pow(5, 1.5))) < 1e-6)
  assert.equal(calcLevelSuppression(60, 76), 0.5)
  assert.equal(calcLevelSuppression(60, 100), 0.5)
})

test('第一增减伤区同区相加：火增伤 20% + 火弱点 -30% 合成 ×1.50（非连乘 ×1.56）', () => {
  const res = calculateSegmentDamage({
    attacker: { level: 60, magicAtk: 1000, damAddElement: { fire: 0.2 } },
    target: { level: 60, magicDef: 0, damResElement: { fire: -0.3 } },
    segment: { damageType: 'magicAtk', elementType: 'fire', scaling: 'magicAtk', multiplier: 1, baseDamage: 0 },
    form: 'skill',
    allowCrit: false,
    needFloat: false,
  })
  assert.equal(res.noCrit.mid, 1500)
  assert.ok(Math.abs(res.steps.zone1Mult - 1.5) < 1e-9)
})

test('真实伤害 realDam 跳过防御且 scaling=auto 取物/魔攻较大值', () => {
  const normalRes = calculateSegmentDamage({
    attacker: { level: 20, phyAtk: 1000, magicAtk: 2000, realDam: false },
    target: { level: 20, magicDef: 1229.20 },
    segment: { damageType: 'magicAtk', elementType: 'none', scaling: 'auto', multiplier: 1, baseDamage: 0 },
    form: 'skill',
    allowCrit: false,
    needFloat: false,
  })
  // 有效防御 == K(20) 时减伤 50%
  assert.equal(normalRes.noCrit.mid, 1000)

  const trueDamRes = calculateSegmentDamage({
    attacker: { level: 20, phyAtk: 1000, magicAtk: 2000, realDam: true },
    target: { level: 20, magicDef: 1229.20 },
    segment: { damageType: 'magicAtk', elementType: 'none', scaling: 'auto', multiplier: 1, baseDamage: 0 },
    form: 'skill',
    allowCrit: false,
    needFloat: false,
  })
  assert.equal(trueDamRes.noCrit.mid, 2000)
})

test('1.7.15 暴击判定与 realCrit / 技能禁止暴击 / 浮动首次截断', () => {
  assert.equal(calcNetCritChance({ allowCrit: false, realCrit: false, crit: 100, critRes: 0 }), 0)
  assert.equal(calcNetCritChance({ allowCrit: false, realCrit: true, crit: 0, critRes: 50 }), 1)
  assert.ok(Math.abs(calcNetCritChance({ allowCrit: true, realCrit: false, crit: 35, critRes: 15 }) - 0.2) < 1e-9)

  const res = calculateSegmentDamage({
    attacker: {
      level: 60,
      phyAtk: 1000,
      crit: 50,
      critDam: 150,
      floatMin: 0.8,
      floatMax: 1.2,
      unitNormalDamAdd: 0.2,
    },
    target: { level: 60, phyDef: 0, critRes: 0 },
    segment: { damageType: 'phyAtk', elementType: 'none', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 },
    form: 'normalAtk',
    allowCrit: true,
    needFloat: true,
  })
  assert.equal(res.noCrit.min, 960)
  assert.equal(res.noCrit.max, 1440)
  assert.equal(res.crit.min, 1440)
  assert.equal(res.crit.max, 2160)
  assert.equal(res.expected, 1500)
})

test('保底 1 伤校验与怪物弱点正则解析', () => {
  const minRes = calculateSegmentDamage({
    attacker: { level: 1, phyAtk: 1 },
    target: { level: 100, phyDef: 99999, unitPhyRes: 1 },
    segment: { damageType: 'phyAtk', elementType: 'none', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 },
    form: 'skill',
    allowCrit: false,
    needFloat: false,
  })
  assert.equal(minRes.noCrit.mid, 1)

  assert.deepEqual(parseMonsterWeakness('受到火属性伤害增加{20%}'), { weakElement: 'fire', weakPct: 0.2 })
  assert.deepEqual(parseMonsterWeakness('受到风属性伤害增加{30%}'), { weakElement: 'wind', weakPct: 0.3 })
  assert.deepEqual(parseMonsterWeakness(''), { weakElement: null, weakPct: 0 })
})

test('damage-calc.json 产物通过 schema 校验且支持整招多段技能计算', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  assert.equal(validateResource('data/parsed/damage-calc.json', data), true)
  assert.equal(data.heroes.length, 40)
  // 黑名单地区（如黑森林）怪物不应混入伤害计算器预设列表
  assert.equal(data.monsters.some((m) => m.name === '吵吵蕈'), false)

  const qiwa = data.heroes.find((h) => h.name === '奇瓦')
  assert.ok(qiwa)
  assert.equal(qiwa.img, 'chara019_0')
  assert.equal(qiwa.talentSkills.length, 1)
  const passiveSkill = qiwa.talentSkills[0]
  assert.equal(passiveSkill.name, '火种引燃')
  assert.equal(passiveSkill.isTalent, true)
  const passiveRes = calculateSkillDamage({
    attacker: { level: 60, magicAtk: 1000, unitSkillDamAdd: 0.5 },
    target: { level: 60, magicDef: 0 },
    skill: passiveSkill,
    levelIndex: 0,
  })
  // form='buff' 不吃 unitSkillDamAdd，60% × 1000 = 600
  assert.equal(passiveRes.noCrit.mid, 600)

  const fireImpact = qiwa.skills.find((s) => s.name === '焚火冲击')
  assert.ok(fireImpact)
  assert.equal(fireImpact.segments.length, 2)

  const skillRes = calculateSkillDamage({
    attacker: { level: 60, magicAtk: 1000, floatMin: qiwa.floatMin, floatMax: qiwa.floatMax },
    target: { level: 60, magicDef: 0 },
    skill: fireImpact,
    levelIndex: 0,
  })
  assert.equal(skillRes.allowCrit, false)
  assert.equal(skillRes.segments.length, 2)
  assert.equal(skillRes.noCrit.mid, 1600)
})

test('全角色被动天赋已完成源码核实且倍率与形态口径准确', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const findTalent = (heroName) => {
    const hero = data.heroes.find((h) => h.name === heroName)
    assert.ok(hero, `缺少角色 ${heroName}`)
    assert.equal(hero.talentSkills.length, 1)
    return hero.talentSkills[0]
  }

  // 0 个未核实（pending）天赋
  const pendingTalents = data.heroes.flatMap((h) => (h.talentSkills || []).filter((t) => t.reviewStatus === 'pending'))
  assert.equal(pendingTalents.length, 0)

  // 纯增益类被动不应有误提出来的假伤害段
  assert.equal(findTalent('诺姿').segments.length, 0)
  assert.equal(findTalent('皮塔').segments.length, 0)

  // 去伪/合并/补全后的伤害被动断言
  const edith = findTalent('埃迪蒂')
  assert.equal(edith.form, 'normalAtk')
  assert.equal(edith.crit, 'yes')
  assert.equal(edith.segments.length, 1)
  assert.equal(edith.segments[0].elementType, 'water')
  assert.deepEqual(edith.levels[0].segments, [[1, 0]])

  const shakuntala = findTalent('夏库塔拉')
  assert.equal(shakuntala.form, 'buff')
  assert.equal(shakuntala.segments.length, 1)
  assert.equal(shakuntala.segments[0].elementType, 'fire')
  assert.deepEqual(shakuntala.levels[0].segments, [[0.3, 0]])

  const aug = findTalent('奥格')
  assert.equal(aug.form, 'skill')
  assert.equal(aug.crit, 'no')
  assert.equal(aug.segments.length, 1)
  assert.equal(aug.segments[0].damageType, 'phyAtk')
  assert.equal(aug.segments[0].elementType, 'water')
  assert.deepEqual(aug.levels[0].segments, [[0.75, 0]])

  const galatea = findTalent('伽拉忒亚')
  assert.equal(galatea.form, 'buff')
  assert.equal(galatea.crit, 'no')
  assert.equal(galatea.segments[0].scaling, 'phyAtk')
  assert.deepEqual(galatea.levels[0].segments, [[1.5, 0]])

  const garrit = findTalent('嘉莉缇')
  assert.equal(garrit.form, 'skill')
  assert.equal(garrit.crit, 'no')
  assert.deepEqual(garrit.levels[0].segments, [[0.8, 0]])

  const alkes = findTalent('阿尔克丝')
  assert.equal(alkes.form, 'normalAtk')
  assert.equal(alkes.crit, 'yes')
  assert.equal(alkes.segments[0].elementType, 'earth')
  assert.deepEqual(alkes.levels[0].segments, [[2, 0]])

  const potwin = findTalent('波特温')
  assert.equal(potwin.form, 'buff')
  assert.equal(potwin.crit, 'no')
  assert.deepEqual(potwin.levels[0].segments, [[0.5, 0]])

  const elphipa = findTalent('艾尔菲帕')
  assert.equal(elphipa.form, 'buff')
  assert.equal(elphipa.crit, 'no')
  assert.deepEqual(elphipa.levels[0].segments, [[0.65, 0]])

  const adila = findTalent('阿迪拉')
  assert.equal(adila.form, 'normalAtk')
  assert.equal(adila.crit, 'yes')
  assert.equal(adila.segments[0].elementType, 'wind')
  assert.deepEqual(adila.levels[0].segments, [[0.8, 0], [0.4, 0]])

  const xiuwali = findTalent('修瓦莉')
  assert.equal(xiuwali.form, 'buff')
  assert.equal(xiuwali.crit, 'no')
  assert.equal(xiuwali.segments[0].elementType, 'earth')
  assert.deepEqual(xiuwali.levels[0].segments, [[0.03, 0]])

  const upa = findTalent('乌帕·萝特')
  assert.equal(upa.form, 'normalAtk')
  assert.equal(upa.crit, 'no')
  assert.equal(upa.segments.length, 2)
  assert.equal(upa.segments[1].scaling, 'maxHp')
  assert.deepEqual(upa.levels[0].segments, [[1, 0], [0.03, 0]])
})

test('魔物特性、套装与装备词条特效目录已过滤隐藏装备且乘区归类与 C# 源码一致', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  assert.equal(validateResource('data/parsed/damage-calc.json', data), true)
  assert.equal(data.effects.pets.length, 22)
  assert.equal(data.effects.suits.length, 8)
  assert.equal(data.effects.equips.length, 12)

  // 已隐藏的 4/5 阶套装与 SP2/4/5 阶词条不得进入目录
  const suitIds = new Set(data.effects.suits.map((s) => s.id))
  const equipIds = new Set(data.effects.equips.map((e) => e.id))
  for (const hiddenSuitId of ['suit_413', 'suit_423', 'suit_433', 'suit_523']) {
    assert.equal(suitIds.has(hiddenSuitId), false)
  }
  for (const hiddenEquipId of ['equip_sp0203_1', 'equip_403', 'equip_404', 'equip_405', 'equip_501', 'equip_502', 'equip_504']) {
    assert.equal(equipIds.has(hiddenEquipId), false)
  }

  // 1. 事件独立连乘（荆棘1件 +7% 与 荒原2件 +13% 与 荆棘词条3层 +9% 连乘）+ 臭臭蕈 Lv.7 + 吵吵蕈联动（+36% skillDam, +15% crit）
  const skillMods = aggregateDamageEffects(
    data.effects,
    {
      petId: 'pet_017',
      petLevel: 7,
      petSynergy: true,
      suitIds: ['suit_111', 'suit_122', 'suit_133', 'suit_333'],
      equipIds: ['equip_sp0102_1', 'equip_014', 'equip_301', 'equip_305'],
      equipStacks: { equip_301: 3 },
    },
    { form: 'skill', damageType: 'magicAtk', elementType: 'fire' },
  )
  assert.ok(Math.abs(skillMods.unitSkillDamAdd - 0.36) < 1e-6)
  assert.equal(skillMods.crit, 15)
  assert.ok(Math.abs(skillMods.extraEventMult - 1.07 * 1.13 * 1.09) < 1e-6)
  assert.ok(Math.abs(skillMods.damAddMagic - 0.2) < 1e-6) // 湖水3件进入一区 magicAtk
  assert.ok(Math.abs(skillMods.unitElemDamAdd.fire - 0.15) < 1e-6) // 高温进入火属性独立乘区
  assert.ok(Math.abs(skillMods.phyAtkPct - 0.1) < 1e-6) // 魔爪 +10% 进图物攻
  assert.equal(skillMods.damAddElement.earth, 0) // 地之灵在火系技能不生效

  // 2. 切换到普通攻击：技能限定项（荆棘1/荒原2/臭臭蕈）失活，麦田3件（×1.40）+ 射水杜吉芽 Lv.7（×3.60）+ 山岩3件（realCrit）+ 罪孽重锤（×1.20）激活
  const normalMods = aggregateDamageEffects(
    data.effects,
    {
      petId: 'pet_062',
      petLevel: 7,
      suitIds: ['suit_111', 'suit_133', 'suit_223'],
      equipIds: ['equip_sp0103_1'],
    },
    { form: 'normalAtk', damageType: 'phyAtk', elementType: 'earth' },
  )
  assert.equal(normalMods.realCrit, true)
  assert.ok(Math.abs(normalMods.extraEventMult - 1.4 * 3.6 * 1.2) < 1e-6)
  assert.equal(isEffectApplicable({ when: { form: 'skill' } }, { form: 'normalAtk' }), false)

  // 3. 验证 tagDamAdd 与 tgtPhyDefPct 聚合及普攻 D0 之后生效（CombatPanel:6686）
  const syntheticMods = aggregateDamageEffects(
    {
      equips: [
        { id: 'syn_def', maxStacks: 5, when: { always: true }, mods: { tgtPhyDefPct: -0.02 } },
        { id: 'syn_tag', maxStacks: 1, when: { form: 'normalAtk' }, mods: { tagDamAdd: 0.13 } },
      ],
    },
    { equipIds: ['syn_def', 'syn_tag'], equipStacks: { syn_def: 5 } },
    { form: 'normalAtk', damageType: 'phyAtk', elementType: 'none' },
  )
  assert.ok(Math.abs(syntheticMods.tgtPhyDefPct - (-0.10)) < 1e-6)
  assert.ok(Math.abs(syntheticMods.tagDamAdd - 0.13) < 1e-6)
  const baseNormal = calculateSegmentDamage({
    attacker: { level: 50, phyAtk: 1000 },
    target: { level: 50, phyDef: 0 },
    segment: { damageType: 'phyAtk', elementType: 'none', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 },
    form: 'normalAtk',
    allowCrit: false,
    needFloat: false,
  })
  const tagNormal = calculateSegmentDamage({
    attacker: { level: 50, phyAtk: 1000, tagDamAdd: syntheticMods.tagDamAdd },
    target: { level: 50, phyDef: 0 },
    segment: { damageType: 'phyAtk', elementType: 'none', scaling: 'phyAtk', multiplier: 1, baseDamage: 0 },
    form: 'normalAtk',
    allowCrit: false,
    needFloat: false,
  })
  assert.equal(baseNormal.noCrit.mid, 1000)
  assert.equal(tagNormal.noCrit.mid, 1130)
})

test('全角色 160 枚星阶技能（命座）覆盖完整且额外段/倍率/首段必暴/破防结算精确', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const totalStars = data.heroes.reduce((sum, h) => sum + (h.starSkills?.length || 0), 0)
  assert.equal(totalStars, 160)

  // 1. 奇瓦：01908（4星）在火种引燃 01904 追加 30% 段；01906 Lv.4 在浮游烈焰 01903 走事件连乘 ×1.24；01907 Lv.4 ×6 叠 18% 魔攻
  const qiwa = data.heroes.find((h) => h.name === '奇瓦')
  const qiwaTalent = qiwa.talentSkills[0]
  const qiwaStarsTalent = calculateHeroStarEffects(
    qiwa,
    { starLevels: { '01907': 4, '01908': 1 }, starStacks: { '01907': 6 } },
    qiwaTalent,
    { form: qiwaTalent.form, damageType: 'magicAtk', elementType: 'fire' },
  )
  assert.ok(Math.abs(qiwaStarsTalent.magicAtkPct - 0.18) < 1e-6)
  assert.equal(qiwaStarsTalent.extraSegs.length, 1)
  const txQiwaTalent = applyStarTransformsToSkill(qiwaTalent, 0, qiwaStarsTalent)
  assert.equal(txQiwaTalent.segments.length, 2)
  assert.deepEqual(txQiwaTalent.levels[0].segments, [[0.6, 0], [0.3, 0]])

  // 2. 伽拉忒亚：06408（4星）把火剑5层爆发 muPower 直接 +0.70（1.50 -> 2.20），不是 ×1.70
  const galatea = data.heroes.find((h) => h.name === '伽拉忒亚')
  const galTalent = galatea.talentSkills[0]
  const galStars = calculateHeroStarEffects(
    galatea,
    { starLevels: { '06408': 1 } },
    galTalent,
    { form: galTalent.form, damageType: 'magicAtk', elementType: 'fire' },
  )
  const txGalTalent = applyStarTransformsToSkill(galTalent, 0, galStars)
  assert.ok(Math.abs(txGalTalent.levels[0].segments[0][0] - 2.2) < 1e-6)

  // 3. 修瓦莉：06907（3星 Lv.4）给骑士连击 06903 倍率 ×1.50 且仅第 1 段强制必暴（第 2 段不可暴击）
  const xiuwali = data.heroes.find((h) => h.name === '修瓦莉')
  const xiuSkill2 = xiuwali.skills.find((s) => s.id === '06903')
  const xiuStars = calculateHeroStarEffects(
    xiuwali,
    { starLevels: { '06907': 4 } },
    xiuSkill2,
    { form: 'skill', damageType: 'phyAtk', elementType: 'earth' },
  )
  const txXiuSkill2 = applyStarTransformsToSkill(xiuSkill2, xiuSkill2.levels.length - 1, xiuStars)
  const xiuRes = calculateSkillDamage({
    attacker: { level: 60, phyAtk: 1000, crit: 0, critDam: 150 },
    target: { level: 60, phyDef: 0 },
    skill: txXiuSkill2,
    levelIndex: xiuSkill2.levels.length - 1,
  })
  assert.equal(xiuRes.segments.length, 2)
  assert.equal(xiuRes.segments[0].critChance, 1)
  assert.equal(xiuRes.segments[1].critChance, 0)
  assert.equal(xiuRes.expected, xiuRes.segments[0].crit.mid + xiuRes.segments[1].noCrit.mid)

  // 4. 梅莉莉：02705 解锁 02702 暴击 +60 暴伤；02708 给 02701 追加 100% 无视防御风属性段
  const melili = data.heroes.find((h) => h.name === '梅莉莉')
  const melNormal = melili.skills.find((s) => s.id === '02701')
  const melSkill1 = melili.skills.find((s) => s.id === '02702')
  const melStarsOnSkill1 = calculateHeroStarEffects(melili, { starLevels: { '02705': 4 } }, melSkill1, { form: 'skill' })
  assert.equal(melStarsOnSkill1.allowCritOverrideFromStar, true)
  assert.equal(melStarsOnSkill1.critDam, 60)

  const melStarsOnNormal = calculateHeroStarEffects(melili, { starLevels: { '02708': 1 } }, melNormal, { form: 'normalAtk' })
  const txMelNormal = applyStarTransformsToSkill(melNormal, 0, melStarsOnNormal)
  const melNormalRes = calculateSkillDamage({
    attacker: { level: 60, phyAtk: 1000, crit: 0, needFloat: false },
    target: { level: 60, phyDef: 10000 },
    skill: txMelNormal,
    levelIndex: 0,
    needFloatOverride: false,
  })
  assert.equal(melNormalRes.segments.length, 2)
  assert.equal(melNormalRes.segments[1].noCrit.mid, 1000) // 第2段 100% ignoreDef 完整打穿 10000 物防

  // 5. 米托拉：new_00206 Lv.4 给 new00203 倍率 ×1.30 并施加目标双防 -25%；panelStatic（如 03207）不重复叠加属性
  const mituola = data.heroes.find((h) => h.name === '米托拉')
  const mitSkill2 = mituola.skills.find((s) => s.id === 'new00203')
  const mitStars = calculateHeroStarEffects(mituola, { starLevels: { new_00206: 4, new_00207: 4 } }, mitSkill2, { form: 'skill' })
  assert.ok(Math.abs(mitStars.skillMultScale - 1.3) < 1e-6)
  assert.ok(Math.abs(mitStars.tgtPhyDefPct - (-0.25)) < 1e-6)
  assert.ok(Math.abs(mitStars.tgtMagicDefPct - (-0.25)) < 1e-6)
  assert.equal(mitStars.activeCount, 2)
})

test('通用 DPS 循环、攻速/冷缩上限、按技能生效乘区、词条边际收益与基准对比精确', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  assert.equal(data.heroes.every((h) => typeof h.baseAtkSpeed === 'number' && h.baseAtkSpeed > 0), true)

  // 1. 攻速上限 +300% 与冷缩上限 50%
  const aspdCap = calcEffectiveAtkSpeed(0.7, 450)
  assert.equal(aspdCap.isCapped, true)
  assert.equal(aspdCap.cappedAddPct, 300)
  assert.ok(Math.abs(aspdCap.effectiveAtkSpeed - 2.8) < 1e-6)

  const cdrCap = calcEffectiveCooldown(20, 80)
  assert.equal(cdrCap.isCapped, true)
  assert.equal(cdrCap.cappedCoolDownPct, 50)
  assert.equal(cdrCap.effectiveCd, 10)

  // 2. 奇瓦 30s 自动木桩循环：验证普攻/技能独立吃各自特效（麦田3件只加成普攻，荒原2件只加成技能）
  const qiwa = data.heroes.find((h) => h.name === '奇瓦')
  const baseAtk = {
    level: 50,
    phyAtk: 4500,
    magicAtk: 4500,
    crit: 10,
    critDam: 155,
    atkSpeedAddPct: 0,
    coolDownPct: 0,
    unitElemDamAddPct: { fire: 0, water: 0, wind: 0, earth: 0 },
  }
  const baseTgt = { level: 50, phyDef: 0, magicDef: 0, critRes: 0, damResElementPct: 0 }

  const rot0 = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
  })
  assert.ok(rot0.totalDps > 0)
  assert.equal(rot0.entries.length, qiwa.skills.length + qiwa.talentSkills.length)
  const shareSum = rot0.entries.reduce((s, e) => s + e.sharePct, 0)
  assert.ok(Math.abs(shareSum - 100) < 1e-6)

  // +100% 攻速提升普攻与普攻计数型被动（如奇瓦 01904 火种引燃）DPS，不改变主动技能 DPS
  const rotAspd = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, atkSpeedAddPct: 100 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
  })
  assert.ok(Math.abs(rotAspd.normalDps - rot0.normalDps * 2) < 1e-6)
  assert.ok(Math.abs(rotAspd.talentDps - rot0.talentDps * 2) < 1e-6)
  assert.ok(Math.abs(rotAspd.skillDps - rot0.skillDps) < 1e-6)

  // +50% 冷却缩减使技能输出翻倍
  const rotCdr = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, coolDownPct: 50 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0 },
  })
  const rotNoLoss = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0 },
  })
  assert.ok(Math.abs(rotCdr.skillDps - rotNoLoss.skillDps * 2) < 1e-4)

  // 套装按技能形态分流：同时选 荒原2件（技能独立×1.13）和 麦田3件（12s CD 放技能强化下1刀普攻×1.40）
  const rotSuitsRealistic = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { suitIds: ['suit_122', 'suit_133'] },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'realistic' },
  })
  const rotSuitsPeak = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { suitIds: ['suit_122', 'suit_133'] },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'peak' },
  })
  assert.ok(rotSuitsRealistic.normalDps > rot0.normalDps && rotSuitsRealistic.normalDps < rotSuitsPeak.normalDps)
  assert.ok(rotSuitsPeak.normalDps > rot0.normalDps * 1.38)
  assert.ok(rotSuitsRealistic.skillDps > rot0.skillDps * 1.12)

  // 3. 自定义爆发轴模式：手填普攻 10 次 + 技能各 1 次 / 20s
  const rotCustom = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: {
      mode: 'custom',
      durationSec: 20,
      abilities: { '01901': { customCasts: 10 }, '01902': { customCasts: 1 }, '01903': { customCasts: 1 }, '01904': { enabled: false } },
    },
  })
  const normalEntry = rotCustom.entries.find((e) => e.id === '01901')
  const skill1Entry = rotCustom.entries.find((e) => e.id === '01902')
  assert.equal(normalEntry.casts, 10)
  assert.equal(rotCustom.talentDps, 0)
  assert.ok(Math.abs(rotCustom.totalDps - (normalEntry.totalDamage + skill1Entry.totalDamage + rotCustom.entries.find((e) => e.id === '01903').totalDamage) / 20) < 1e-6)

  // 4. 词条边际收益排序正确且过滤未用伤害属性（奇瓦纯魔法不含物攻/物穿），且支持自定义增量试算
  const weights = calculateDpsStatWeights({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
  })
  assert.equal(weights.some((w) => w.key === 'phyAtk'), false)
  assert.equal(weights.some((w) => w.key === 'magicAtk'), true)
  assert.equal(weights.some((w) => w.key === 'elem_fire'), true)
  for (let i = 1; i < weights.length; i += 1) {
    assert.ok(weights[i - 1].diffPct >= weights[i].diffPct)
  }

  const baseMagicWeight = weights.find((w) => w.key === 'magicAtk')
  const customWeights = calculateDpsStatWeights({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
    customDeltas: { magicAtk: 1000, crit: -5, unitAtkDamAdd: '' },
  })
  const doubleMagicWeight = customWeights.find((w) => w.key === 'magicAtk')
  const negativeCritWeight = customWeights.find((w) => w.key === 'crit')
  const emptyFallbackWeight = customWeights.find((w) => w.key === 'unitAtkDamAdd')
  assert.equal(doubleMagicWeight.delta, 1000)
  assert.ok(doubleMagicWeight.diffPct > baseMagicWeight.diffPct)
  assert.equal(negativeCritWeight.delta, -5)
  assert.ok(negativeCritWeight.diffPct < 0)
  assert.equal(emptyFallbackWeight.delta, 15)

  // 5. A/B 基准对比差值
  const cmp = compareAgainstBaseline(rotAspd.totalDps, rot0.totalDps)
  assert.equal(cmp.direction, 'up')
  assert.ok(cmp.diff > 0 && cmp.diffPct > 0)
})

test('持续伤害 DoT 跳数、召唤物独立继承结算与无服务端 DC2 短码分享精确', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const baseAtk = {
    level: 50,
    phyAtk: 4500,
    magicAtk: 4500,
    crit: 10,
    critDam: 155,
    phyAtkPenPct: 20,
    magicAtkPenPct: 20,
    unitElemDamAddPct: { fire: 50, water: 0, wind: 0, earth: 0 },
  }
  const baseTgt = { level: 50, phyDef: 500, magicDef: 500, critRes: 0, damResElementPct: 0 }

  // 1. DoT：奇瓦 01902 7跳喷射 + 1段火种；艾薇杜尔 05303 6跳火焰 + 1段重击；修瓦莉 06904 3层×5跳；斯卡莉安 06103 附加罪魂诅咒 5 跳
  const qiwa = data.heroes.find((h) => h.name === '奇瓦')
  const fireSkill = qiwa.skills.find((s) => s.id === '01902')
  const qiwaEval = evaluateHeroAbility({
    hero: qiwa,
    skill: fireSkill,
    levelIndex: fireSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
  })
  assert.equal(qiwaEval.dotSummary.hasDot, true)
  assert.equal(qiwaEval.dotSummary.totalTicks, 8) // 7 跳喷射 + 1 次火种
  assert.ok(qiwaEval.dotSummary.fullExpected > qiwaEval.result.expected * 4)

  const xiuwali = data.heroes.find((h) => h.name === '修瓦莉')
  const beeTalent = xiuwali.talentSkills[0]
  const beeEval = evaluateHeroAbility({
    hero: xiuwali,
    skill: beeTalent,
    levelIndex: 0,
    atk: baseAtk,
    tgt: baseTgt,
  })
  assert.equal(beeEval.dotSummary.hasDot, true)
  assert.equal(beeEval.dotSummary.tickBreakdown[0].factor, 15) // 3层 × 5跳

  const scar = data.heroes.find((h) => h.name === '斯卡莉安')
  const curseSkill = scar.skills.find((s) => s.id === '06103')
  const curseEval = evaluateHeroAbility({
    hero: scar,
    skill: curseSkill,
    levelIndex: curseSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
  })
  assert.equal(curseEval.dotSummary.extraDotResults.length, 1)
  assert.equal(curseEval.dotSummary.extraDotResults[0].ticks, 5)

  // 2. 召唤物：德莉 06002 常驻 2 弓箭手 + 1 剑盾且继承 100% 魔穿；乌尔勒 06502 2 枚先时浮游炮；安娜火精灵不吃装备 50% 火伤
  const deli = data.heroes.find((h) => h.name === '德莉')
  const deliRot = calculateHeroDpsRotation({
    hero: deli,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
  })
  const summonEntries = deliRot.entries.filter((e) => e.category === 'summon')
  assert.equal(summonEntries.length, 2)
  assert.ok(deliRot.summonDps > 0)

  const anna = data.heroes.find((h) => h.name === '安娜')
  const annaCall = anna.skills.find((s) => s.id === '02902')
  const annaEval0 = evaluateHeroAbility({
    hero: anna,
    skill: annaCall,
    levelIndex: annaCall.levels.length - 1,
    atk: { ...baseAtk, unitElemDamAddPct: { fire: 0, water: 0, wind: 0, earth: 0 } },
    tgt: baseTgt,
  })
  const annaEvalFire = evaluateHeroAbility({
    hero: anna,
    skill: annaCall,
    levelIndex: annaCall.levels.length - 1,
    atk: baseAtk, // +50% fire
    tgt: baseTgt,
  })
  assert.equal(annaEval0.summonResults.length, 1)
  assert.equal(annaEvalFire.summonResults[0].singleExpected, annaEval0.summonResults[0].singleExpected)

  // 3. 无服务端差量短码 DC2 往返编码一致且精简
  const sampleSnap = {
    heroId: 'hero_060',
    skillIndex: 1,
    skillLevelMap: { '06003': 11 },
    monsterId: 'mon_010',
    presetMonLevel: 65,
    atk: {
      level: 55,
      phyAtk: 4500,
      magicAtk: 6200,
      maxHp: 12000,
      crit: 35,
      critDam: 185,
      phyAtkPenPct: 0,
      magicAtkPenPct: 25,
      normalAtkPhyPenPct: 0,
      normalAtkMagPenPct: 0,
      atkSpeedAddPct: 40,
      coolDownPct: 20,
      ignoreDefPct: 0,
      damAddZone1Pct: 0,
      unitAtkDamAddPct: 0,
      unitPhyDamAddPct: 0,
      unitMagicDamAddPct: 0,
      unitNormalDamAddPct: 0,
      unitSkillDamAddPct: 0,
      unitElemDamAddPct: { fire: 0, water: 0, wind: 15, earth: 0 },
      spRelicSkillDmgAddPct: 0,
      extraEventMult: 1,
      realDam: false,
      realCrit: false,
    },
    tgt: {
      level: 65,
      phyDef: 0,
      magicDef: 420,
      critRes: 0,
      damResElementPct: -20,
      damResTypePct: 0,
      unitDamageAddPct: 0,
      unitBeHitSkillDamAddPct: 0,
      unitTypeResPct: 0,
      unitElemResPct: 0,
    },
    starSelection: { starLevels: { '06005': 4 }, starStacks: {} },
    effectState: { petId: 'pet_017', petLevel: 7, petStacks: 1, petSynergy: true, suitIds: ['suit_122'], suitStacks: {}, equipIds: [], equipStacks: {} },
    rotationConfig: { mode: 'auto', durationSec: 60, skillCastLossSec: 0.5, abilities: {} },
  }
  const code = encodeCompactShareCode(sampleSnap)
  assert.ok(code.startsWith('DC2:'))
  assert.ok(code.length < 480)
  const decoded = decodeSharePayload(code)
  assert.equal(decoded.heroId, 'hero_060')
  assert.equal(decoded.atk.magicAtk, 6200)
  assert.equal(decoded.atk.unitElemDamAddPct.wind, 15)
  assert.equal(decoded.tgt.damResElementPct, -20)
  assert.equal(decoded.effectState.petId, 'pet_017')
  assert.equal(decoded.rotationConfig.durationSec, 60)
})

test('圣骑士史莱姆与召唤向星阶生效、乌尔勒清扫指令单点扫射跳数校准', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const baseAtk = { level: 50, phyAtk: 4500, magicAtk: 4500, crit: 10, critDam: 155 }
  const baseTgt = { level: 50, phyDef: 0, magicDef: 0 }

  // 1. 乌尔勒：06503 单点静止扫射按 7 跳结算；圣骑士史莱姆 Lv.7 (4层) 使 06502 浮游炮折算秒伤精确提升 80%
  const wuerle = data.heroes.find((h) => h.id === 'hero_065')
  const sweepSkill = wuerle.skills.find((s) => s.id === '06503')
  const droneSkill = wuerle.skills.find((s) => s.id === '06502')

  const sweepEval = evaluateHeroAbility({
    hero: wuerle,
    skill: sweepSkill,
    levelIndex: sweepSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
  })
  assert.equal(sweepEval.dotSummary.totalTicks, 7)

  const droneBase = evaluateHeroAbility({
    hero: wuerle,
    skill: droneSkill,
    levelIndex: droneSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
  })
  const droneSlime = evaluateHeroAbility({
    hero: wuerle,
    skill: droneSkill,
    levelIndex: droneSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_106', petLevel: 7, petStacks: 4 },
  })
  assert.ok(droneSlime.summonResults[0].singleExpected > droneBase.summonResults[0].singleExpected * 1.79)
  assert.ok(droneSlime.summonResults[0].steadyDps > droneBase.summonResults[0].steadyDps * 1.79)

  // 乌尔勒 1星(06505 浮游炮+60%物攻) + 4星(06508 退场200%自爆) 均生效
  const droneFullStar = evaluateHeroAbility({
    hero: wuerle,
    skill: droneSkill,
    levelIndex: droneSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '06505': 4, '06508': 1 }, starStacks: {} },
  })
  assert.ok(droneFullStar.summonResults[0].singleExpected > droneBase.summonResults[0].singleExpected * 1.59)
  assert.ok(droneFullStar.summonResults[0].expiryBlastPerUnit > 0)
  assert.ok(droneFullStar.summonResults[0].steadyDps > droneFullStar.summonResults[0].singleExpected * 0.81 * 0.5)

  // 2. 德莉：06005(+60%侍从伤) + 06006(+40%侍从攻速) 与圣骑士加成生效
  const deli = data.heroes.find((h) => h.id === 'hero_060')
  const callSkill = deli.skills.find((s) => s.id === '06002')
  const callBase = evaluateHeroAbility({
    hero: deli,
    skill: callSkill,
    levelIndex: callSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
  })
  const callStar = evaluateHeroAbility({
    hero: deli,
    skill: callSkill,
    levelIndex: callSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '06005': 4, '06006': 4 }, starStacks: {} },
  })
  assert.ok(Math.abs(callStar.summonResults[0].atkSpeed - 1.05) < 1e-6)
  assert.ok(callStar.summonResults[0].steadyDps > callBase.summonResults[0].steadyDps * 2.2)

  // 3. 贝拉多娜 4星(02608 +2只蝙蝠=3只) & 安娜 3/4星(02907/02908)
  const bella = data.heroes.find((h) => h.id === 'hero_026')
  const batSkill = bella.skills.find((s) => s.id === '02603')
  const batStar = evaluateHeroAbility({
    hero: bella,
    skill: batSkill,
    levelIndex: batSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '02608': 1 }, starStacks: {} },
  })
  assert.equal(batStar.summonResults[0].count, 3)

  const anna = data.heroes.find((h) => h.id === 'hero_029')
  const spiritSkill = anna.skills.find((s) => s.id === '02902')
  const spiritStar = evaluateHeroAbility({
    hero: anna,
    skill: spiritSkill,
    levelIndex: spiritSkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '02907': 4, '02908': 1 }, starStacks: {} },
  })
  assert.ok(Math.abs(spiritStar.summonResults[0].atkPct - 0.7) < 1e-6)
  assert.equal(spiritStar.summonResults[0].durtime, 20)

  // 4. 阿娜洛洁：04303 强买强卖为 2 段（无重复幻影第3段）、04304 清算欠账仅算 90% 债务追加且按 4 攻周期折算、04306 2星「追偿利息」附加 5 跳地魔 DoT
  const ana = data.heroes.find((h) => h.id === 'hero_043')
  const buySkill = ana.skills.find((s) => s.id === '04303')
  const debtTalent = ana.talentSkills.find((s) => s.id === '04304')
  assert.equal(buySkill.segments.length, 2)
  assert.equal(debtTalent.segments.length, 1)
  assert.ok(Math.abs(debtTalent.levels[0].segments[0][0] - 0.9) < 1e-6)

  const buyBase = evaluateHeroAbility({
    hero: ana,
    skill: buySkill,
    levelIndex: buySkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
  })
  const buyStar2 = evaluateHeroAbility({
    hero: ana,
    skill: buySkill,
    levelIndex: buySkill.levels.length - 1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '04306': 4 }, starStacks: {} },
  })
  assert.equal(buyBase.dotSummary.hasDot, false)
  assert.equal(buyStar2.dotSummary.hasDot, true)
  assert.equal(buyStar2.dotSummary.extraDotResults.length, 1)
  assert.equal(buyStar2.dotSummary.extraDotResults[0].ticks, 5)
  assert.equal(buyStar2.dotSummary.extraDotResults[0].totalExpected, 29250)

  const anaRot0 = calculateHeroDpsRotation({
    hero: ana,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
  })
  const anaRot2 = calculateHeroDpsRotation({
    hero: ana,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: { starLevels: { '04306': 4 }, starStacks: {} },
  })
  assert.ok(anaRot2.skillDps > anaRot0.skillDps + 1500)
})

test('实战覆盖率折算（下次普攻强化/必暴加权/周期Buff）与血量阈值条件生效互斥', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const qiwa = data.heroes.find((h) => h.name === '奇瓦')
  const baseAtk = {
    level: 50,
    phyAtk: 4500,
    magicAtk: 4500,
    crit: 10,
    critDam: 155,
    atkSpeedAddPct: 0,
    coolDownPct: 0,
    selfHpPct: 100,
  }
  const baseTgt = { level: 50, phyDef: 0, magicDef: 0, critRes: 0, targetHpPct: 100 }

  // 1. 射水杜吉芽（Lv.7 +260% 下次普攻）：实战按循环技能次数拆分强化刀数，与分段期望严格相等
  const rotBase = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5 },
  })
  const rotPetReal = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_062', petLevel: 7 },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'realistic' },
  })
  const rotPetPeak = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_062', petLevel: 7 },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'peak' },
  })
  const normBaseEntry = rotBase.entries.find((e) => e.category === 'normal')
  const normRealEntry = rotPetReal.entries.find((e) => e.category === 'normal')
  const skillCasts = rotPetReal.entries.filter((e) => e.category === 'skill' && e.enabled).reduce((s, e) => s + e.casts, 0)
  const expectedEnhancedHits = Math.min(normRealEntry.casts, skillCasts)
  assert.ok(Math.abs(normRealEntry.enhancedNormalHits - expectedEnhancedHits) < 0.05)
  const expectedBlendedNormalDps = ((normRealEntry.casts - expectedEnhancedHits) * normBaseEntry.singleExpected
    + expectedEnhancedHits * (normBaseEntry.singleExpected * 3.6)) / 30
  assert.ok(Math.abs(rotPetReal.normalDps - expectedBlendedNormalDps) < 1)
  assert.ok(Math.abs(rotPetPeak.normalDps - rotBase.normalDps * 3.6) < 2)

  // 冷却缩减提高技能施放次数，从而在实战覆盖下增加强化普攻占比
  const rotPetCdr = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, coolDownPct: 40 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_062', petLevel: 7 },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'realistic' },
  })
  const normCdrEntry = rotPetCdr.entries.find((e) => e.category === 'normal')
  assert.ok(normCdrEntry.enhancedNormalHits > normRealEntry.enhancedNormalHits)

  // 2. 山岩守护者 3件（每 5s 下次普攻必暴）：在普通暴击与满暴之间精确线性加权
  const rotRockReal = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, crit: 20, critDam: 200 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { suitIds: ['suit_223'] },
    rotationConfig: { mode: 'custom', durationSec: 20, abilities: { '01901': { customCasts: 20 } }, uptimeMode: 'realistic' },
  })
  const rotRockPeak = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, crit: 20, critDam: 200 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { suitIds: ['suit_223'] },
    rotationConfig: { mode: 'custom', durationSec: 20, abilities: { '01901': { customCasts: 20 } }, uptimeMode: 'peak' },
  })
  const rotRockNone = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, crit: 20, critDam: 200 },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'custom', durationSec: 20, abilities: { '01901': { customCasts: 20 } } },
  })
  const rockEntry = rotRockReal.entries.find((e) => e.category === 'normal')
  assert.equal(rockEntry.enhancedNormalHits, 4) // 20s / 5s = 4 刀必暴
  const manualRockDps = (16 * rotRockNone.entries.find((e) => e.category === 'normal').singleExpected
    + 4 * rotRockPeak.entries.find((e) => e.category === 'normal').singleExpected) / 20
  assert.ok(Math.abs(rotRockReal.normalDps - manualRockDps) < 1e-3)

  // 3. 周期 / 冷却折算（角布林/顽劣灯火/洛莉安眷属/星云史莱姆/equip_504）
  assert.equal(computeEffectUptime('pet_043', { durationSec: 30, skillCasts: 4, normalCasts: 15, attackInterval: 1.5 }, 'realistic').ratio, 0.5)
  const pet007Up = computeEffectUptime('pet_007', { durationSec: 30, skillCasts: 4, normalCasts: 15, attackInterval: 1.5 }, 'realistic')
  assert.ok(pet007Up.ratio > 0.45 && pet007Up.ratio < 0.6)
  const pet078Up = computeEffectUptime('pet_078', { durationSec: 30, skillCasts: 5, normalCasts: 15, attackInterval: 1.5 }, 'realistic')
  assert.ok(pet078Up.ratio > 0.3 && pet078Up.ratio < 0.7)
  const rotLampReal = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_043', petLevel: 7, equipIds: ['equip_504'] },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'realistic' },
  })
  const rotLampPeak = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { petId: 'pet_043', petLevel: 7, equipIds: ['equip_504'] },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'peak' },
  })
  assert.ok(rotLampReal.totalDps > rotBase.totalDps && rotLampReal.totalDps < rotLampPeak.totalDps)
  assert.ok(rotLampReal.uptimeSummary.some((u) => u.id === 'pet_043' && u.ratio === 0.5))

  // 4. 自身 HP% 条件与互斥校验：pet_038(>80%) 与 suit_313(<65%) 不可同时触发
  const effAt100 = aggregateDamageEffects(
    data.effects,
    { petId: 'pet_038', petLevel: 7, suitIds: ['suit_313', 'suit_433'] },
    { form: 'normalAtk', damageType: 'magicAtk', elementType: 'fire', selfHpPct: 100 },
  )
  assert.ok(effAt100.magicAtkPct > 0)
  assert.equal(effAt100.unitNormalDamAdd, 0)
  assert.equal(checkEffectHpCondition('suit_313', { selfHpPct: 100 }).ok, false)

  const effAt60 = aggregateDamageEffects(
    data.effects,
    { petId: 'pet_038', petLevel: 7, suitIds: ['suit_313', 'suit_433'] },
    { form: 'normalAtk', damageType: 'magicAtk', elementType: 'fire', selfHpPct: 60 },
  )
  assert.equal(effAt60.magicAtkPct, 0)
  assert.ok(effAt60.unitNormalDamAdd > 0.29)
  assert.equal(checkEffectHpCondition('pet_038', { selfHpPct: 60 }).ok, false)

  // 5. 星阶目标血量阈值（诺姿 03206 2星：目标 HP < 50% 提升断命十字倍率）
  const nuozi = data.heroes.find((h) => h.id === 'hero_032')
  const crossSkill = nuozi.skills.find((s) => s.id === '03203')
  assert.equal(checkStarHpCondition('03206', { targetHpPct: 100 }).ok, false)
  assert.equal(checkStarHpCondition('03206', { targetHpPct: 40 }).ok, true)
  const crossFull = evaluateHeroAbility({
    hero: nuozi,
    skill: crossSkill,
    levelIndex: crossSkill.levels.length - 1,
    atk: baseAtk,
    tgt: { ...baseTgt, targetHpPct: 100 },
    starSelection: { starLevels: { '03206': 4 }, starStacks: {} },
  })
  const crossLow = evaluateHeroAbility({
    hero: nuozi,
    skill: crossSkill,
    levelIndex: crossSkill.levels.length - 1,
    atk: baseAtk,
    tgt: { ...baseTgt, targetHpPct: 40 },
    starSelection: { starLevels: { '03206': 4 }, starStacks: {} },
  })
  assert.ok(crossLow.result.expected > crossFull.result.expected * 1.15)

  // 6. DC2 短码往返保留 selfHpPct、targetHpPct 与 uptimeMode，并对越界血量夹紧至 [1, 100]
  const code = encodeCompactShareCode({
    heroId: 'hero_019',
    atk: { ...baseAtk, selfHpPct: 60 },
    tgt: { ...baseTgt, targetHpPct: 40 },
    rotationConfig: { mode: 'auto', durationSec: 30, skillCastLossSec: 0.5, uptimeMode: 'peak', abilities: {} },
  })
  const decoded = decodeSharePayload(code)
  assert.equal(decoded.atk.selfHpPct, 60)
  assert.equal(decoded.tgt.targetHpPct, 40)
  assert.equal(decoded.rotationConfig.uptimeMode, 'peak')

  const clampedCode = encodeCompactShareCode({
    heroId: 'hero_019',
    atk: { ...baseAtk, selfHpPct: 1000 },
    tgt: { ...baseTgt, targetHpPct: -20 },
  })
  const clampedDecoded = decodeSharePayload(clampedCode)
  assert.equal(clampedDecoded.atk.selfHpPct, 100)
  assert.equal(clampedDecoded.tgt.targetHpPct, 1)
  assert.equal(checkEffectHpCondition('pet_038', { selfHpPct: 1000 }).ok, true)
  assert.equal(checkEffectHpCondition('suit_313', { selfHpPct: 0 }).ok, true)
})

test('无冷却伤害被动按各自机制自动推算，受击型被动保留手动间隔与下限', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const baseAtk = {
    level: 50,
    phyAtk: 4500,
    magicAtk: 4500,
    maxHp: 12000,
    crit: 10,
    critDam: 155,
    atkSpeedAddPct: 0,
    coolDownPct: 0,
  }
  const baseTgt = { level: 50, phyDef: 0, magicDef: 0, critRes: 0 }

  // 1. 奇瓦 01904 火种引燃：每 3 次普攻触发，不可手调间隔且联动攻速
  const qiwa = data.heroes.find((h) => h.id === 'hero_019')
  const qRot = calculateHeroDpsRotation({ hero: qiwa, atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const qNorm = qRot.entries.find((e) => e.id === '01901')
  const qTalent = qRot.entries.find((e) => e.id === '01904')
  assert.equal(qTalent.intervalEditable, false)
  assert.equal(qTalent.triggerRuleLabel, '每3次普攻触发')
  assert.ok(Math.abs(qTalent.casts - qNorm.casts / 3) < 1e-6)

  // 2. 阿尔克丝 03004 狂暴之血：固定每 8s 触发一次（30s -> 3.75 次），不可手调
  const aier = data.heroes.find((h) => h.id === 'hero_030')
  const aRot = calculateHeroDpsRotation({ hero: aier, atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const aTalent = aRot.entries.find((e) => e.id === '03004')
  assert.equal(aTalent.intervalEditable, false)
  assert.equal(aTalent.intervalSec, 8)
  assert.ok(Math.abs(aTalent.casts - 30 / 8) < 1e-6)

  // 3. 露帕·萝特 03404 水纹共鸣：每次放技能触发（含无直伤的魔水精灵召唤技能 03403），随 CDR 增长
  const lupa = data.heroes.find((h) => h.id === 'hero_034')
  const lRot0 = calculateHeroDpsRotation({ hero: lupa, atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const lRotCdr = calculateHeroDpsRotation({ hero: lupa, atk: { ...baseAtk, coolDownPct: 50 }, tgt: baseTgt, effectsCatalog: data.effects })
  const lTalent0 = lRot0.entries.find((e) => e.id === '03404')
  const lTalentCdr = lRotCdr.entries.find((e) => e.id === '03404')
  assert.equal(lTalent0.intervalEditable, false)
  assert.ok(Math.abs(lTalent0.casts - (30 / 15 + 30 / 20)) < 1e-6)
  assert.ok(Math.abs(lTalentCdr.casts - lTalent0.casts * 2) < 1e-6)

  // 4. 受击类被动（乌帕 03304、埃迪蒂 04104）保留手动可调且埃迪蒂受 4s 冷却下限约束
  const wupa = data.heroes.find((h) => h.id === 'hero_033')
  const wRot = calculateHeroDpsRotation({ hero: wupa, atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  assert.equal(wRot.entries.find((e) => e.id === '03304').intervalEditable, true)

  const edith = data.heroes.find((h) => h.id === 'hero_041')
  const eRot = calculateHeroDpsRotation({
    hero: edith,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    rotationConfig: { mode: 'auto', durationSec: 30, abilities: { '04104': { intervalSec: 1 } } },
  })
  const eTalent = eRot.entries.find((e) => e.id === '04104')
  assert.equal(eTalent.intervalEditable, true)
  assert.equal(eTalent.minIntervalSec, 4)
  assert.equal(eTalent.intervalSec, 4)
  assert.ok(Math.abs(eTalent.casts - 30 / 4) < 1e-6)
})

test('幽界薄雾（含4阶2技能减CD）、疾影攻速与溃敌/泼溅/水刃/闪电/弱毒装备特技结算', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const qiwa = data.heroes.find((h) => h.id === 'hero_019')
  const baseAtk = {
    level: 50,
    phyAtk: 4500,
    magicAtk: 4500,
    maxHp: 12000,
    crit: 25,
    critDam: 160,
    atkSpeedAddPct: 0,
    coolDownPct: 0,
  }
  const baseTgt = { level: 50, phyDef: 0, magicDef: 0, critRes: 0 }

  // 1. 幽界薄雾 3阶（仅攻速）vs 4阶满级（攻速 + 每次耗层2技能CD-1.5s）
  const rotBase = calculateHeroDpsRotation({ hero: qiwa, atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const rotMist3 = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_sp0101'], equipStacks: { equip_sp0101: 3 } },
  })
  const rotMist4 = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_sp0101'], equipStacks: { equip_sp0101: 4 } },
  })
  const rotMist4Peak = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_sp0101'], equipStacks: { equip_sp0101: 4 } },
    rotationConfig: { mode: 'auto', uptimeMode: 'peak', durationSec: 30 },
  })

  const sk2Base = rotBase.entries.find((e) => e.id === '01903')
  const sk2Mist3 = rotMist3.entries.find((e) => e.id === '01903')
  const sk2Mist4 = rotMist4.entries.find((e) => e.id === '01903')
  assert.ok(rotMist3.atkSpeedInfo.effectiveAtkSpeed > rotBase.atkSpeedInfo.effectiveAtkSpeed)
  assert.equal(sk2Mist3.effectiveCd, sk2Base.effectiveCd)
  assert.ok(sk2Mist4.effectiveCd < sk2Mist3.effectiveCd)
  assert.ok(sk2Mist4.casts > sk2Mist3.casts)
  assert.ok(rotMist4.totalDps > rotMist3.totalDps)
  assert.ok(Math.abs(rotMist4Peak.atkSpeedInfo.effectiveAtkSpeed - qiwa.baseAtkSpeed * 1.3) < 1e-6)

  // 2. 疾影（4层 +16% 攻速）
  const rotQuick = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_015'], equipStacks: { equip_015: 4 } },
  })
  assert.ok(Math.abs(rotQuick.atkSpeedInfo.effectiveAtkSpeed - qiwa.baseAtkSpeed * 1.16) < 1e-6)

  // 3. 溃敌（equip_302）+ 泼溅（equip_304）+ 水刃（equip_011）+ 闪电（equip_007）+ 弱毒（equip_001）
  const rotExtras = calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: {
      equipIds: ['equip_302', 'equip_304', 'equip_011', 'equip_007', 'equip_001'],
    },
  })
  assert.ok(rotExtras.equipDps > 0)
  const normEntry = rotExtras.entries.find((e) => e.id === '01901')
  const skillCastsSum = rotExtras.entries
    .filter((e) => e.category === 'skill' && e.enabled)
    .reduce((s, e) => s + e.casts, 0)

  const kuiDi = rotExtras.entries.find((e) => e.id === 'eq::equip_302')
  const poJian = rotExtras.entries.find((e) => e.id === 'eq::equip_304')
  const shuiRen = rotExtras.entries.find((e) => e.id === 'eq::equip_011')
  const shanDian = rotExtras.entries.find((e) => e.id === 'eq::equip_007')
  const ruoDu = rotExtras.entries.find((e) => e.id === 'eq::equip_001')

  assert.ok(Math.abs(kuiDi.casts - normEntry.casts * 0.25) < 1e-6)
  assert.ok(Math.abs(kuiDi.singleExpected - 4500 * 0.5) < 1e-6) // 普攻100%×0.5=2250（无暴击无浮动独立结算）
  assert.ok(Math.abs(poJian.casts - skillCastsSum / 2) < 1e-6)
  assert.equal(poJian.singleExpected, 4500)
  assert.ok(Math.abs(shuiRen.casts - normEntry.casts) < 1e-6)
  assert.equal(shuiRen.singleExpected, 450)
  assert.ok(Math.abs(shanDian.casts - normEntry.casts / 3) < 1e-6)
  assert.equal(shanDian.singleExpected, 2250)
  assert.ok(ruoDu.casts > 0 && ruoDu.dps > 0)

  // 溃敌受必暴影响（山岩3件 / 面板必暴 -> 100% 普攻均触发溃敌）
  const rotExtrasRealCrit = calculateHeroDpsRotation({
    hero: qiwa,
    atk: { ...baseAtk, realCrit: true },
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_302'] },
  })
  const kuiDiReal = rotExtrasRealCrit.entries.find((e) => e.id === 'eq::equip_302')
  const normReal = rotExtrasRealCrit.entries.find((e) => e.id === '01901')
  assert.ok(Math.abs(kuiDiReal.casts - normReal.casts) < 1e-6)

  // 单发预览提示
  const normalSkill = qiwa.skills.find((s) => s.form === 'normalAtk')
  const evalNormal = evaluateHeroAbility({
    hero: qiwa,
    skill: normalSkill,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_302', 'equip_011'] },
  })
  const previews = evaluateAbilityExtraEquipHits({
    hero: qiwa,
    skill: normalSkill,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    effectState: { equipIds: ['equip_302', 'equip_011'] },
    evaluatedActive: evalNormal,
  })
  assert.equal(previews.length, 2)
  assert.equal(previews[0].id, 'equip_302')
  assert.equal(previews[1].id, 'equip_011')

  // DC2 分享码往返保留幽界薄雾阶数与新装备词条
  const code = encodeCompactShareCode({
    heroId: qiwa.id,
    effectState: {
      equipIds: ['equip_sp0101', 'equip_302', 'equip_304'],
      equipStacks: { equip_sp0101: 4 },
    },
  })
  const decoded = decodeSharePayload(code)
  assert.deepEqual(decoded.effectState.equipIds, ['equip_sp0101', 'equip_302', 'equip_304'])
  assert.equal(decoded.effectState.equipStacks.equip_sp0101, 4)
})

test('奇瓦 1 星「炽热烈焰」(01905) Lv.1~4 缩短 01902 跳间隔并附加 5s 燃烧 DoT', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const qiwa = data.heroes.find((h) => h.id === 'hero_019')
  const skill1 = qiwa.skills.find((s) => s.id === '01902')
  const star1 = qiwa.starSkills.find((s) => s.id === '01905')
  assert.equal(star1.effectKind, 'combat')

  const baseAtk = { phyAtk: 2000, magicAtk: 10000, crit: 0, critDam: 150, atkSpeedAddPct: 0, coolDownPct: 0 }
  const baseTgt = { level: 60, phyDef: 500, magicDef: 500, critRes: 0 }

  const evalByLv = (lv) => evaluateHeroAbility({
    hero: qiwa,
    skill: skill1,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: lv > 0 ? { starLevels: { '01905': lv } } : { starLevels: {} },
  })
  const dpsByLv = (lv) => calculateHeroDpsRotation({
    hero: qiwa,
    atk: baseAtk,
    tgt: baseTgt,
    effectsCatalog: data.effects,
    starSelection: lv > 0 ? { starLevels: { '01905': lv } } : { starLevels: {} },
  }).totalDps

  const e0 = evalByLv(0)
  const e1 = evalByLv(1)
  const e2 = evalByLv(2)
  const e3 = evalByLv(3)
  const e4 = evalByLv(4)

  assert.equal(e0.dotSummary.tickBreakdown[0].ticks, 7)
  assert.equal(e0.dotSummary.extraDotResults.length, 0)
  assert.equal(e1.dotSummary.tickBreakdown[0].ticks, 10)
  assert.equal(e2.dotSummary.tickBreakdown[0].ticks, 10)
  assert.equal(e3.dotSummary.tickBreakdown[0].ticks, 12)
  assert.equal(e4.dotSummary.tickBreakdown[0].ticks, 12)

  assert.equal(e1.dotSummary.extraDotResults[0].ticks, 5)
  assert.ok(e4.dotSummary.extraDotResults[0].totalExpected > e3.dotSummary.extraDotResults[0].totalExpected)
  assert.ok(e3.dotSummary.extraDotResults[0].totalExpected > e2.dotSummary.extraDotResults[0].totalExpected)
  assert.ok(e2.dotSummary.extraDotResults[0].totalExpected > e1.dotSummary.extraDotResults[0].totalExpected)

  // 每一级都有真实 DPS 递进
  assert.ok(dpsByLv(4) > dpsByLv(3))
  assert.ok(dpsByLv(3) > dpsByLv(2))
  assert.ok(dpsByLv(2) > dpsByLv(1))
  assert.ok(dpsByLv(1) > dpsByLv(0))
})

test('全角色剩余战斗向星阶接入校验（斯卡莉安/迦南/洛莉安/诺姿/可可娜/安娜/芭杜尔/贝尔卡/艾薇杜尔/菲莉娜/缇莎/皮塔）', () => {
  const data = JSON.parse(readFileSync('public/data/parsed/damage-calc.json', 'utf8'))
  const baseAtk = { phyAtk: 5000, magicAtk: 5000, crit: 20, critDam: 150, atkSpeedAddPct: 0, coolDownPct: 0 }
  const baseTgt = { level: 60, phyDef: 500, magicDef: 500, critRes: 0, targetHpPct: 40 }

  const getHero = (id) => data.heroes.find((h) => h.id === id)
  const getDps = (hero, stars = {}, tgtOverride = baseTgt) => calculateHeroDpsRotation({
    hero,
    atk: baseAtk,
    tgt: tgtOverride,
    effectsCatalog: data.effects,
    starSelection: { starLevels: stars, starStacks: {} },
  })

  // 1. 斯卡莉安 06105(8->10转 + -20%物防) / 06106(技能2直伤+80%, 不放大诅咒DoT) / 06107(物伤+4%×8)
  const scar = getHero('hero_061')
  const scarHammerBase = evaluateHeroAbility({ hero: scar, skill: scar.skills.find((s) => s.id === '06102'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const scarHammerS1 = evaluateHeroAbility({ hero: scar, skill: scar.skills.find((s) => s.id === '06102'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects, starSelection: { starLevels: { '06105': 4 } } })
  assert.equal(scarHammerBase.dotSummary.tickBreakdown[1].ticks, 8)
  assert.equal(scarHammerS1.dotSummary.tickBreakdown[1].ticks, 10)
  assert.ok(scarHammerS1.dotSummary.fullExpected > scarHammerBase.dotSummary.fullExpected)

  const scarRiftBase = evaluateHeroAbility({ hero: scar, skill: scar.skills.find((s) => s.id === '06103'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const scarRiftS2 = evaluateHeroAbility({ hero: scar, skill: scar.skills.find((s) => s.id === '06103'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects, starSelection: { starLevels: { '06106': 4 } } })
  assert.equal(scarRiftS2.dotSummary.extraDotResults[0].totalExpected, scarRiftBase.dotSummary.extraDotResults[0].totalExpected)
  assert.ok(scarRiftS2.dotSummary.tickBreakdown[0].totalExpected > scarRiftBase.dotSummary.tickBreakdown[0].totalExpected * 1.75)

  assert.ok(getDps(scar, { '06107': 4 }).totalDps > getDps(scar, {}).totalDps)

  // 2. 迦南 05506(放技能攻速+85%) & 05507(05503 4->5段穿梭)
  const jianan = getHero('hero_055')
  const s55Base = evaluateHeroAbility({ hero: jianan, skill: jianan.skills.find((s) => s.id === '05503'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects })
  const s55Star3 = evaluateHeroAbility({ hero: jianan, skill: jianan.skills.find((s) => s.id === '05503'), atk: baseAtk, tgt: baseTgt, effectsCatalog: data.effects, starSelection: { starLevels: { '05507': 4 } } })
  assert.equal(s55Base.dotSummary.tickBreakdown[0].ticks, 4)
  assert.equal(s55Star3.dotSummary.tickBreakdown[0].ticks, 5)
  const jRot0 = getDps(jianan, {})
  const jRot2 = getDps(jianan, { '05506': 4 })
  assert.ok(jRot2.atkSpeedInfo.effectiveAtkSpeed > jRot0.atkSpeedInfo.effectiveAtkSpeed)
  assert.ok(jRot2.totalDps > jRot0.totalDps)

  // 3. 安娜 02905(火精灵每3s和弦) & 02906(风精灵风暴4跳)
  const anna = getHero('hero_029')
  const aBase = getDps(anna, {})
  assert.equal(aBase.entries.filter((e) => e.category === 'summon').length, 1)
  const aS12 = getDps(anna, { '02905': 4, '02906': 4 })
  assert.equal(aS12.entries.filter((e) => e.category === 'summon').length, 2)
  assert.ok(aS12.summonDps > aBase.summonDps * 2)

  // 4. 芭杜尔 01507(治疗转风属性技能伤 5 跳)
  const badu = getHero('hero_015')
  const bRot0 = getDps(badu, {})
  const bRot3 = getDps(badu, { '01507': 4 })
  assert.ok(bRot3.skillDps > bRot0.skillDps)

  // 5. 诺姿 03208(<50% HP 额外追猎层+15%CD返还；>=50% HP 拦截)
  const nuoz = getHero('hero_032')
  const nLow0 = getDps(nuoz, {}, { ...baseTgt, targetHpPct: 40 })
  const nLow4 = getDps(nuoz, { '03208': 1 }, { ...baseTgt, targetHpPct: 40 })
  const nHigh4 = getDps(nuoz, { '03208': 1 }, { ...baseTgt, targetHpPct: 80 })
  const nHigh0 = getDps(nuoz, {}, { ...baseTgt, targetHpPct: 80 })
  assert.ok(nLow4.totalDps > nLow0.totalDps)
  assert.equal(nHigh4.totalDps, nHigh0.totalDps)

  // 6. 可可娜 00905(夜鳞毒倍率+210%) & 00908(月光箭9->16枚)
  const cocona = getHero('hero_009')
  assert.ok(getDps(cocona, { '00905': 4, '00908': 1 }).skillDps > getDps(cocona, {}).skillDps * 1.5)

  // 7. 独立派生星阶 05308(艾薇杜尔御灵)、01108/01107(缇莎)、01408(皮塔流血)、04907(菲莉娜减半CD)、03608(贝尔卡水领域)
  const aiwei = getHero('hero_053')
  assert.ok(getDps(aiwei, { '05308': 1 }).talentDps > getDps(aiwei, {}).talentDps)

  const tisha = getHero('hero_011')
  const tRot0 = getDps(tisha, {})
  const tRot34 = getDps(tisha, { '01107': 4, '01108': 1 })
  assert.ok(tRot34.skillDps > tRot0.skillDps)
  assert.ok(tRot34.talentDps > tRot0.talentDps)

  const pita = getHero('hero_014')
  assert.ok(getDps(pita, { '01408': 1 }).talentDps > getDps(pita, {}).talentDps)

  const felina = getHero('hero_049')
  assert.ok(getDps(felina, { '04907': 4 }).skillDps > getDps(felina, {}).skillDps)

  const beierka = getHero('hero_036')
  const bka0 = getDps(beierka, {})
  const bka4 = getDps(beierka, { '03608': 1 })
  assert.ok(bka4.totalDps > bka0.totalDps)
  assert.ok(bka4.uptimeSummary.some((u) => u.id === 'star::03608'))
})
