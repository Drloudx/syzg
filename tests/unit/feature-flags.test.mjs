import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import {
  ENABLE_DESIGNER_FORMULAS,
  ENABLE_ENTITY_SPINE,
  ENABLE_GACHA_SIMULATOR,
  ENABLE_GLOSSARY_FORMULA_DIAGRAMS,
  ENABLE_NIGHTMARE_TRIAL,
  ENABLE_SP2_DUNGEON_CONTENT,
  isDisabledFeatureRoute
} from '../../src/config/featureFlags.js'
import { NAV_ROUTES } from '../../src/config/navRoutes.js'
import { sanitizeHomeConfig, DEFAULT_TOOL_LINKS } from '../../src/utils/homeConfig.js'
import { buildGlobalPageEntries } from '../../src/composables/app/useGlobalSearch.js'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

test('isDisabledFeatureRoute 精准匹配 /gacha 且不误伤 /gacha/analysis', () => {
  if (!ENABLE_GACHA_SIMULATOR) {
    assert.equal(isDisabledFeatureRoute('/gacha'), true)
    assert.equal(isDisabledFeatureRoute('/gacha/'), true)
    assert.equal(isDisabledFeatureRoute('/gacha?kind=hero&pool=1'), true)
    assert.equal(isDisabledFeatureRoute('#/gacha?view=pool'), true)
    assert.equal(isDisabledFeatureRoute('/gacha/analysis'), false)
    assert.equal(isDisabledFeatureRoute('/gacha-analysis'), false)
    assert.equal(isDisabledFeatureRoute('/heroes'), false)
  } else {
    assert.equal(isDisabledFeatureRoute('/gacha'), false)
  }
})

test('模拟招募开关关闭时：导航、全局搜索、首页 D1 配置与静态素材均完成隔离，同时保留抽卡分析', () => {
  if (ENABLE_GACHA_SIMULATOR) return

  assert.equal(NAV_ROUTES.some(r => r.path === '/gacha'), false)
  assert.equal(NAV_ROUTES.some(r => r.path === '/gacha/analysis'), true)

  const pageEntries = buildGlobalPageEntries()
  assert.equal(pageEntries.some(e => e.targetPath === '/gacha'), false)
  assert.equal(pageEntries.some(e => e.targetPath === '/gacha/analysis'), true)

  assert.equal(DEFAULT_TOOL_LINKS.some(l => l.route === '/gacha'), false)
  assert.equal(DEFAULT_TOOL_LINKS.length, 4)

  const d1Mock = {
    banners: [
      { id: 'b1', actionType: 'route', actionValue: '/gacha' },
      { id: 'b2', actionType: 'route', actionValue: '/gacha/analysis' },
      { id: 'b3', actionType: 'route', actionValue: '/heroes' }
    ],
    coreLinks: [{ slot: 1, route: '/heroes' }, { slot: 2, route: '/gacha' }],
    toolLinks: [
      { slot: 1, title: '模拟招募', route: '/gacha' },
      { slot: 2, title: '魔物出战推荐', route: '/monster-team' },
      { slot: 3, title: '魔物收益速查', route: '/petseggs' },
      { slot: 4, title: '食谱查询', route: '/recipes' }
    ]
  }
  const sanitized = sanitizeHomeConfig(d1Mock)
  assert.deepEqual(sanitized.banners.map(b => b.id), ['b2', 'b3'])
  assert.deepEqual(sanitized.coreLinks.map(l => l.route), ['/heroes'])
  assert.equal(sanitized.toolLinks.some(l => l.route === '/gacha'), false)
  assert.equal(sanitized.toolLinks.length, 4)
  assert.equal(sanitized.toolLinks.some(l => l.route === '/damage'), true)

  assert.equal(
    fs.existsSync(path.join(repoRoot, 'public/images/gacha')),
    false,
    '模拟招募与角色 Spine 均下架时 public/images/gacha 不应残留外放文件'
  )
})

test('动态骨骼开关关闭时 public/images/spine 不残留外放文件', () => {
  if (ENABLE_ENTITY_SPINE) return
  assert.equal(
    fs.existsSync(path.join(repoRoot, 'public/images/spine/creatures')),
    false
  )
})

test('词条与货运站部分公式开关及未开放噩梦试炼开关已生效，且保留常用属性上限', () => {
  assert.equal(ENABLE_GLOSSARY_FORMULA_DIAGRAMS, false)
  assert.equal(ENABLE_DESIGNER_FORMULAS, false)
  assert.equal(ENABLE_NIGHTMARE_TRIAL, false)
  assert.equal(ENABLE_SP2_DUNGEON_CONTENT, false)

  const glossarySrc = fs.readFileSync(path.join(repoRoot, 'src/views/GlossaryView.vue'), 'utf8')
  assert.ok(glossarySrc.includes('ENABLE_GLOSSARY_FORMULA_DIAGRAMS'))

  const freightSrc = fs.readFileSync(path.join(repoRoot, 'src/views/FreightView.vue'), 'utf8')
  assert.ok(freightSrc.includes('ENABLE_DESIGNER_FORMULAS'))

  const glossaryData = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/parsed/glossary.json'), 'utf8'))
  const ids = new Set(glossaryData.entries.map(e => e.id))
  for (const hiddenId of ['mech_damage_flow', 'mech_level_suppression', 'mech_growth_attribute', 'mech_pet_stat_rules', 'mech_icd_trigger']) {
    assert.equal(ids.has(hiddenId), false, `glossary.json 不应包含已隐藏的公式词条 ${hiddenId}`)
  }
  assert.equal(ids.has('stat_atk_speed'), true, '应保留攻击速度上限词条')
  assert.equal(ids.has('stat_cd_reduce'), true, '应保留冷却缩减上限词条')

  const rawText = JSON.stringify(glossaryData)
  for (const forbidden of ['0.6125', '0.5011', 'K(L)', '0.008', '噩梦试炼', '瓦希什塔']) {
    assert.equal(rawText.includes(forbidden), false, `glossary.json 不应残留已隐藏内容 ${forbidden}`)
  }

  const searchIndex = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/parsed/search-index.json'), 'utf8'))
  assert.equal(
    searchIndex.some(item => item.type === 'glossary' && ['mech_damage_flow', 'mech_level_suppression', 'mech_growth_attribute', 'mech_pet_stat_rules', 'mech_icd_trigger'].includes(item.id)),
    false,
    'search-index.json 不应包含已隐藏的公式词条'
  )
  assert.equal(
    searchIndex.some(item => /噩梦试炼/.test(item.name || '')),
    false,
    'search-index.json 不应包含未开放的噩梦试炼词条'
  )
})
