import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  STATUS_RULES,
  describeBuff,
  isCookBuff,
  isInternalBuffName,
  matchCanonicalStatus
} from '../../src/utils/buffParser.js'
import { buildGlossaryData, facetCountsForGroup, GLOSSARY_SECTIONS } from '../../src/utils/glossaryData.js'
import { ENABLE_DESIGNER_FORMULAS, ENABLE_SP2_DUNGEON_CONTENT } from '../../src/config/featureFlags.js'
import { HIDDEN_FORMULA_GLOSSARY_IDS } from '../../src/config/glossaryEncyclopedia.js'

const readRaw = name => JSON.parse(readFileSync(new URL(`../../raw/${name}`, import.meta.url), 'utf8'))
const buffJson = readRaw('buff.json')
const readParsed = name => JSON.parse(readFileSync(new URL(`../../public/data/parsed/${name}`, import.meta.url), 'utf8'))
const monstersJson = readParsed('monsters.json').monsters
// 与 `scripts/parse/glossary.mjs` 一致：来源按三张图鉴的可见 id 过滤。
const heroList = readParsed('heroes.json').heroes
const petList = readParsed('pets.json').pets
const glossary = buildGlossaryData({
  buffJson,
  heroJson: readRaw('hero.json'),
  petJson: readRaw('pet.json'),
  monJson: readRaw('mon.json'),
  skillJson: readRaw('skill.json'),
  skillTriggerJson: readRaw('skillTrigger.json'),
  itemJson: readRaw('item.json'),
  heroSkillUpgradeJson: readRaw('heroSkillUpgrade.json'),
  fileMonJson: readRaw('fileMon.json'),
  equipSuitJson: readRaw('equip/equipSuit.json'),
  equipEnchantJson: readRaw('equip/equipEnchant.json'),
  equipGlobalConfigJson: readRaw('equip/装备符石数据对应表equipGlobalConfig.json'),
  relicDungeonInfoJson: readRaw('relicDungeonInfo.json'),
  relicDungeonEventsJson: readRaw('relicDungeonEvents.json'),
  activityListJson: readRaw('activityList.json'),
  relicInfoJson: readRaw('relicInfo.json'),
  generalJson: readRaw('general.json'),
  battleBuffCardJson: readRaw('battleBuffCard.json'),
  monstersJson,
  visibleHeroIds: new Set(heroList.map(h => h.id).filter(Boolean)),
  visiblePetIds: new Set(petList.map(p => p.id).filter(Boolean)),
  visibleMonsterIds: new Set(monstersJson.flatMap(m => [m.id, ...(m.forms || []).map(f => f.id)]).filter(Boolean))
})
const buffData = buffJson

test('四大板块分组清晰，且每组的 count 与实际词条数一致', () => {
  assert.deepEqual(GLOSSARY_SECTIONS.map(g => g.id), ['status', 'stats', 'mechanics', 'jobs'])
  assert.deepEqual(glossary.sections.map(g => g.id), ['status', 'stats', 'mechanics', 'jobs'])
  for (const sec of glossary.sections) {
    const actual = glossary.entries.filter(entry => entry.group === sec.id).length
    assert.equal(sec.count, actual, `分组「${sec.name}」标注 ${sec.count}，实际 ${actual}`)
    assert.ok(sec.count > 0, `分组「${sec.name}」不应为空`)
  }
  const known = new Set(GLOSSARY_SECTIONS.map(g => g.id))
  for (const entry of glossary.entries) {
    assert.ok(known.has(entry.group), `${entry.name} 的分组 ${entry.group} 未定义`)
  }
  assert.equal(glossary.sections.reduce((sum, g) => sum + g.count, 0), glossary.meta.entries)
})

test('词条名唯一，且每条词条都具备百科人话摘要与规则列表', () => {
  const names = glossary.entries.map(e => e.name)
  assert.equal(new Set(names).size, names.length, '词条名不应重复')
  for (const entry of glossary.entries) {
    assert.ok(entry.summary && entry.summary.trim().length > 0, `词条「${entry.name}」缺少百科摘要`)
    assert.ok(entry.rules && entry.rules.length > 0, `词条「${entry.name}」缺少规则列表`)
    for (const r of entry.rules) {
      assert.ok(r.label && r.label.trim().length > 0, `词条「${entry.name}」有空 label 规则`)
      assert.ok(r.value && r.value.trim().length > 0, `词条「${entry.name}」有空 value 规则`)
    }
  }
})

test('分类筛选按当前大组准确统计，且不漏项', () => {
  for (const sec of glossary.sections) {
    const { categories } = facetCountsForGroup(glossary.entries, sec.id)
    const scoped = glossary.entries.filter(entry => entry.group === sec.id)
    for (const { category, count } of categories) {
      const actual = scoped.filter(e => e.category === category).length
      assert.equal(count, actual, `分组「${sec.name}」分类「${category}」计数 ${count}，实际 ${actual}`)
    }
  }
})

test('异常状态板块包含玩家重点关注的核心状态', () => {
  const statusNames = glossary.entries.filter(e => e.group === 'status').map(e => e.name)
  for (const expected of ['中毒', '燃烧', '流血', '撕裂', '眩晕', '定身', '嘲讽', '护盾', '防御下降', '霸体', '急冻']) {
    assert.ok(statusNames.includes(expected), `异常状态板块应包含「${expected}」`)
  }

  // 霸体校验：Boss 来源与免控
  const bati = glossary.entries.find(e => e.name === '霸体')
  assert.ok(bati, '应存在霸体词条')
  assert.equal(bati.category, '增益与生存', '霸体应归类在「增益与生存」')
  assert.ok(bati.sources.monsters.length > 0, '霸体应包含 Boss 施加来源')
  assert.ok(bati.sources.monsters.some(m => m.name.includes('砂蜘蛛女王')), '霸体来源应包含砂蜘蛛女王')
  assert.ok(bati.icon.includes('buff_022'), '霸体应关联 buff_022 图标')

  // 急冻校验：独立削弱与减速
  const jidong = glossary.entries.find(e => e.name === '急冻')
  assert.ok(jidong, '应存在急冻词条')
  assert.equal(jidong.category, '削弱与减益', '急冻应归类在「削弱与减益」')
  assert.ok(jidong.rules.some(r => r.value.includes('50%')), '急冻应包含 50% 移速削弱规则')
  assert.ok(jidong.rules.some(r => r.value.includes('5 秒')), '急冻应包含 5 秒持续时间')
  assert.ok(jidong.icon.includes('buff_001'), '急冻应关联 buff_001 图标')
})

test('怪物异变分类收录完整，包含常规精英异变与已开放秘境词缀，且按源码校准数值', () => {
  const eliteEntries = glossary.entries.filter(e => e.category === '怪物异变')
  const names = eliteEntries.map(e => e.name)
  const expectedCount = ENABLE_SP2_DUNGEON_CONTENT ? 9 : 8
  assert.equal(eliteEntries.length, expectedCount, `怪物异变应收录 ${expectedCount} 条特质，当前 ${eliteEntries.length} 条`)
  for (const expected of ['异变：震颤', '异变：灼热', '异变：活性', '异变：电涌', '异变：地刺', '异变：剧毒', '异变：风暴', '嗜血']) {
    assert.ok(names.includes(expected), `怪物异变应包含「${expected}」`)
  }
  const shixue = eliteEntries.find(e => e.name === '嗜血')
  assert.ok(shixue.tags.includes('嗜血的'), '嗜血词条应包含「嗜血的」别名标签供搜索')
  assert.ok(shixue.rules.some(r => r.value.includes('15%')), '嗜血词条应包含 15% 普攻吸血规则')
  assert.ok(shixue.icon.includes('buff_019'), '嗜血词条应关联 buff_019 图标')

  // 源码校准：活性每 10 秒生成（非 5 秒）、地刺每 3 次攻击（非 3 秒）、震颤附带 1 秒眩晕、电涌每 5 秒、灼热每 3 次普攻
  const huoxing = eliteEntries.find(e => e.name === '异变：活性')
  assert.ok(huoxing.summary.includes('每 10 秒') && huoxing.summary.includes('持续 5 秒') && huoxing.summary.includes('5% 最大生命值'))
  const dici = eliteEntries.find(e => e.name === '异变：地刺')
  assert.ok(dici.summary.includes('每 3 次攻击') && !dici.summary.includes('每 3 秒'))
  const zhenchan = eliteEntries.find(e => e.name === '异变：震颤')
  assert.ok(zhenchan.summary.includes('1 秒眩晕'))
  const dianyong = eliteEntries.find(e => e.name === '异变：电涌')
  assert.ok(dianyong.summary.includes('每 5 秒'))
  const zhuore = eliteEntries.find(e => e.name === '异变：灼热')
  assert.ok(zhuore.summary.includes('每 3 次普通攻击') && zhuore.summary.includes('燃烧'))

  if (ENABLE_SP2_DUNGEON_CONTENT) {
    const ziyu = eliteEntries.find(e => e.name === '自愈')
    assert.ok(ziyu && ziyu.tags.includes('自愈的') && ziyu.rules.some(r => r.value.includes('25%')))
  } else {
    assert.equal(names.includes('自愈'), false, '未开放的瓦希什塔秘境异变「自愈」不应收录')
  }
})

test('自动提取施加来源：中毒与眩晕包含角色与怪物跳转数据', () => {
  const poison = glossary.entries.find(e => e.name === '中毒')
  assert.ok(poison, '应存在中毒词条')
  assert.ok(poison.sources.heroes.length > 0, '中毒应有施加角色')
  assert.ok(poison.sources.monsters.length > 0, '中毒应有施加怪物')
  assert.ok(poison.sources.heroes.every(h => h.id && h.name), '角色的来源数据必须包含 id 和 name')
  assert.ok(poison.sources.monsters.every(m => m.id && m.name), '怪物的来源数据必须包含 id 和 name')

  // 黑名单联动校验：黑森林与霜烬平原怪物不应出现在来源中
  const poisonMonNames = poison.sources.monsters.map(m => m.name)
  assert.ok(!poisonMonNames.some(n => n.includes('蕈')), '黑森林蕈类怪物（如腐朽蕈、尸术蕈、尖笑蕈）必须从来源中过滤')
  assert.ok(!poisonMonNames.some(n => n.includes('辛普拉')), '黑森林怪物辛普拉的长子必须从来源中过滤')
  assert.ok(!poisonMonNames.some(n => n.includes('艾伦瑟')), '腐朽灵鹿艾伦瑟必须从来源中过滤')
  assert.ok(poisonMonNames.includes('砂蜘蛛女王'), '正常大世界怪物（砂蜘蛛女王）必须保留')

  const stun = glossary.entries.find(e => e.name === '眩晕')
  assert.ok(stun, '应存在眩晕词条')
  assert.ok(stun.sources.heroes.length > 0, '眩晕应有施加角色')
  assert.ok(stun.sources.monsters.length > 0, '眩晕应有施加怪物')
  assert.ok(stun.tags.includes('特殊眩晕'), '眩晕标签中应包含「特殊眩晕」别名以供搜索')
  const tulode = stun.sources.monsters.find(m => m.name.includes('图洛德'))
  assert.ok(tulode, '眩晕施加来源中应包含怪物“魔爪”图洛德')
  assert.equal(tulode.skillName, '尖刺', '图洛德施加特殊眩晕的技能应为「尖刺」')

  // 怪物图鉴技能名与实体对齐校验：
  const kongshou = stun.sources.monsters.find(m => m.name.includes('强壮恐兽'))
  assert.ok(kongshou, '眩晕施加怪物中应包含强壮恐兽')
  assert.notEqual(kongshou.skillName, 'mon_04702', '强壮恐兽技能名不应为内部代码 ID mon_04702')
  assert.equal(kongshou.skillName, '技能1', '强壮恐兽技能名应与怪物图鉴完全一致显示为「技能1」')

  const ansen = stun.sources.monsters.find(m => m.name.includes('安瑟恩单元'))
  if (ansen) {
    assert.notEqual(ansen.skillName, '遗迹boss三技能', '安瑟恩单元不应显示废弃占位名「遗迹boss三技能」')
  }

  assert.ok(!stun.sources.monsters.some(m => m.name.includes('木桩') || m.name.includes('稻草人')), '怪物来源不应包含攻击木桩与稻草人等道具')
  assert.ok(!stun.sources.monsters.some(m => m.name.includes('米拉贝尔') || m.name.includes('埃迪蒂') || m.name.includes('艾尔菲帕')), '怪物来源不应包含NPC角色')

  const shield = glossary.entries.find(e => e.name === '护盾')
  assert.ok(shield, '应存在护盾词条')
  assert.ok(shield.tags.includes('水盾'), '护盾标签中应包含「水盾」以供搜索')
  const alexia = shield.sources.heroes.find(h => h.name.includes('阿莱克西娅'))
  assert.ok(alexia, '护盾施加角色应包含阿莱克西娅')
  assert.equal(alexia.skillName, '胜军之加护', '阿莱克西娅施加护盾技能应为「胜军之加护」')
})

test('来源只保留图鉴里点得开的条目（角色/魔物/怪物）', () => {
  const heroIds = new Set(heroList.map(h => h.id))
  const petIds = new Set(petList.map(p => p.id))
  const monIds = new Set(monstersJson.flatMap(m => [m.id, ...(m.forms || []).map(f => f.id)]).filter(Boolean))

  // 判据：来源 chip 的 id 必须存在于目标图鉴 —— 否则点下去静默无反应。
  for (const entry of glossary.entries) {
    for (const h of entry.sources?.heroes || []) {
      assert.ok(heroIds.has(h.id), `词条「${entry.name}」的角色来源「${h.name}」(${h.id}) 不在角色图鉴`)
    }
    for (const p of entry.sources?.pets || []) {
      assert.ok(petIds.has(p.id), `词条「${entry.name}」的魔物来源「${p.name}」(${p.id}) 不在魔物图鉴`)
    }
    for (const m of entry.sources?.monsters || []) {
      assert.ok(monIds.has(m.id), `词条「${entry.name}」的怪物来源「${m.name}」(${m.id}) 不在怪物图鉴`)
    }
  }

  // 原表 hide=true 的角色不进图鉴，因此不应出现在任何来源里。
  // 2026-11-09（1.7.15 数据更新）：阿迪拉（hero_047）的 hide 被官方解除、已进图鉴，
  // 从本名单移除；保留其余仍未收录的角色。
  const hiddenNames = ['格薇勒', '艾茵', '米托拉（旧）']
  for (const entry of glossary.entries) {
    for (const h of entry.sources?.heroes || []) {
      assert.ok(!hiddenNames.includes(h.name), `词条「${entry.name}」不应把图鉴未收录的「${h.name}」列为来源`)
    }
  }

  // 过滤不得**新造**空来源段：原本有来源的词条，过滤后仍须有来源。
  // （属性与机制类词条本来就没有来源，58 条里 25 条如此，属既有设计。）
  const before = buildGlossaryData({
    buffJson,
    heroJson: readRaw('hero.json'),
    petJson: readRaw('pet.json'),
    monJson: readRaw('mon.json'),
    skillJson: readRaw('skill.json'),
    skillTriggerJson: readRaw('skillTrigger.json'),
    itemJson: readRaw('item.json'),
    heroSkillUpgradeJson: readRaw('heroSkillUpgrade.json'),
    fileMonJson: readRaw('fileMon.json'),
    monstersJson
  })
  const totalOf = entry => {
    const s = entry.sources || {}
    return (s.heroes || []).length + (s.monsters || []).length + (s.pets || []).length + (s.items || []).length
  }
  for (const entry of before.entries) {
    if (totalOf(entry) === 0) continue
    const after = glossary.entries.find(e => e.id === entry.id)
    assert.ok(after, `词条「${entry.name}」不应因过滤而消失`)
    assert.ok(totalOf(after) > 0, `词条「${entry.name}」过滤前有来源，过滤后不应变空`)
  }
  assert.ok(!glossary.entries.some(e => e.name === '不屈的蛮勇'), '隐藏角色的专属 Buff 不应进入词条百科')

  const stun = glossary.entries.find(e => e.name === '眩晕')
  assert.ok(stun.sources.heroes.length > 0, '眩晕仍应有可跳转的角色来源')
  assert.ok(!stun.sources.heroes.some(h => h.name === '艾茵'), '艾茵不在图鉴，不应出现')
  assert.ok(stun.sources.heroes.some(h => h.name === '米托拉'), '新版米托拉在图鉴，应保留')
})

test('料理与内部代号不进入词条百科', () => {
  for (const entry of glossary.entries) {
    assert.equal(isInternalBuffName(entry.name), false, `「${entry.name}」是内部代号，不应进入百科`)
    assert.equal(/^料理：/.test(entry.name), false, `料理「${entry.name}」不应进入百科`)
  }
  for (const buff of Object.values(buffData)) {
    if (buff.buffType === 'cook') {
      assert.equal(isCookBuff(buff), true)
    }
  }
})

test('战斗属性板块包含硬性上限约束与公式', () => {
  const statsEntries = glossary.entries.filter(e => e.group === 'stats')
  const atkSpeed = statsEntries.find(e => e.name.includes('攻击速度'))
  assert.ok(atkSpeed, '应包含攻击速度词条')
  assert.ok(atkSpeed.rules.some(r => r.value.includes('300%')), '攻速词条必须明确标注 +300% 上限')

  const cdReduce = statsEntries.find(e => e.name.includes('冷却缩减'))
  assert.ok(cdReduce, '应包含冷却缩减词条')
  assert.ok(cdReduce.rules.some(r => r.value.includes('50%')), '冷却缩减词条必须明确标注 50% 上限')
})

test('核心机制板块与策划公式开关保持一致', () => {
  const mechEntries = glossary.entries.filter(e => e.group === 'mechanics')
  if (ENABLE_DESIGNER_FORMULAS) {
    const dmgFlow = mechEntries.find(e => e.name.includes('伤害计算流程'))
    assert.ok(dmgFlow, '应包含伤害计算流程词条')

    const levelSupp = mechEntries.find(e => e.name.includes('等级压制'))
    assert.ok(levelSupp, '应包含等级压制词条')
    assert.ok(levelSupp.rules.some(r => r.value.includes('50%')), '等级压制必须说明 50% 减伤上限')
  } else {
    for (const hiddenId of HIDDEN_FORMULA_GLOSSARY_IDS) {
      assert.equal(
        glossary.entries.some(e => e.id === hiddenId),
        false,
        `策划公式隐藏态不应包含词条 ${hiddenId}`
      )
    }
    assert.ok(mechEntries.some(e => e.id === 'mech_skills'), '应保留技能体系等纯机制词条')
    assert.ok(mechEntries.some(e => e.id === 'mech_shield'), '应保留护盾承伤机制词条')

    // 确保词条产物中不泄露底层精确系数或公式函数
    const dumped = JSON.stringify(glossary.entries)
    for (const forbidden of ['0.6125', '0.5011', 'K(L)', '0.008', 'AITargetType', 'realCirt']) {
      assert.equal(dumped.includes(forbidden), false, `词条产物不应包含底层公式/字段 ${forbidden}`)
    }
  }
})

test('职业被动板块覆盖六大职业全部 9 条官方被动并关联图鉴可见角色', () => {
  const jobEntries = glossary.entries.filter(e => e.group === 'jobs')
  assert.equal(jobEntries.length, 9, `职业被动应收录六大职业全部 9 条官方被动，当前 ${jobEntries.length} 条`)
  for (const expected of ['援护打击', '挑衅', '切入战场', '防御姿态', '魔能回收', '猎人标记', '连攻', '迅闪', '治愈魔法']) {
    const entry = jobEntries.find(e => e.name === expected)
    assert.ok(entry, `职业被动板块应包含「${expected}」`)
    assert.ok(entry.sources.heroes.length > 0, `职业被动「${expected}」应关联该职业可见角色`)
    assert.equal(/<[^<>]+>/.test(entry.summary), false, `职业被动「${expected}」不应残留尖括号`)
  }

  // 异常与状态板块包含「重伤」且不含当前配置不触发的「轻伤」
  const statusEntries = glossary.entries.filter(e => e.group === 'status')
  assert.ok(statusEntries.some(e => e.id === 'hardNearDead' && e.name === '重伤'), '异常与状态应包含「重伤」')
  assert.equal(glossary.entries.some(e => e.name === '轻伤'), false, 'onlyHelpOnce=true 下不触发的轻伤不应收录')
  assert.equal(glossary.entries.some(e => /噩梦试炼/.test(e.name)), false, '未开放的噩梦试炼不应收录')

  // 非伤害类状态不显示伤害类型、易伤不含大巧不工、减伤不被主线剧情拉歪
  for (const nonDmgId of ['root', 'taunt', 'shield']) {
    const st = glossary.entries.find(e => e.id === nonDmgId)
    assert.ok(st && !st.rules.some(r => r.label === '伤害类型'), `状态「${st?.name}」不应被附带伤害污染出伤害类型`)
  }
  const vulnSt = glossary.entries.find(e => e.id === 'vuln')
  assert.ok(vulnSt && !JSON.stringify(vulnSt).includes('大巧不工'), '易伤不应把减防「大巧不工」列为机制变体')
  const damReduceSt = glossary.entries.find(e => e.id === 'damReduce')
  assert.ok(damReduceSt && !JSON.stringify(damReduceSt).includes('900 秒'), '减伤持续时间不应被主线剧情 Buff 拉歪到 900 秒')

  // 百科文案不残留已核销误述或内部代号
  const encyclopediaDump = JSON.stringify(glossary.entries)
  for (const stale of ['芙蕾雅', '稳固阵线', '中毒动态读取', '过量治疗转化为护盾', '刺客「迅闪」', '锁血不屈机制', '关卡阶段锁血', '噩梦试炼', '暴击回蓝', 'sp1 秘境', 'sp2 秘境']) {
    assert.equal(encyclopediaDump.includes(stale), false, `百科文案不应残留已核销误述或内部代号：${stale}`)
  }

  // 不含纯英文/技术标签
  for (const entry of glossary.entries) {
    for (const tag of entry.tags || []) {
      assert.equal(/(?:[a-zA-Z]{2,}_?\d+|\d+_[a-zA-Z]+|^[a-zA-Z0-9_-]+$)/.test(tag), false, `词条「${entry.name}」不应泄露内部技术标签 ${tag}`)
    }
  }
})

test('词条百科中全部带 icon 的条目对应的磁盘图片均真实存在', () => {
  const missing = []
  for (const entry of glossary.entries) {
    if (!entry.icon) continue
    const rel = entry.icon.replace(/^\/+/, '')
    const full = new URL(`../../public/${rel}`, import.meta.url)
    if (!existsSync(full)) {
      missing.push(`${entry.name}: ${entry.icon}`)
    }
  }
  assert.deepEqual(missing, [], `词条图标缺失磁盘文件：\n${missing.join('\n')}`)
})

test('buffParser 字段语义按 C# 源码准确渲染（角色/怪物详情共用）', () => {
  const findItem = (buffId, label) => {
    const parsed = describeBuff(buffData[buffId], { buffData })
    const all = [...(parsed.status || []), ...(parsed.groups || []).flatMap(g => g.items || [])]
    return all.find(i => i.label === label)?.value
  }
  assert.equal(findItem('hero062Star1AddBuff', '护盾（按最大生命比例）'), '10%')
  assert.equal(findItem('hero062Star1AddBuff', '最大生命提升'), undefined)
  assert.equal(findItem('hero026Star3Buff_3', '伤害转化生命'), '+40%')
  assert.equal(findItem('hero026Star3Buff_3', '反伤比例'), undefined)
  assert.equal(findItem('buff_damageDeep02', '受到的伤害'), '+10%')
  assert.equal(findItem('pet_07504AddBuff', '受到的伤害'), '-15%')
  assert.equal(findItem('buff_mon055', '受到的伤害'), '-80%')
  assert.equal(findItem('5032_10', '物理与魔法防御'), '-30%')
  assert.equal(findItem('heroJob1Buff2', '生效时机'), '普通攻击命中时')
  assert.equal(findItem('hero046Star3ShieldBaseBuff', '护盾值'), undefined)
  assert.equal(matchCanonicalStatus(buffData['5032_10'])?.id, 'defDown')
})
