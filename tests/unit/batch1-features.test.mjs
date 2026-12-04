import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV_ROUTES, getGroupedNavRoutes } from '../../src/config/navRoutes.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('新增角色皮肤导航紧跟关卡图鉴之后，且已彻底移除启程之书', () => {
  const groups = getGroupedNavRoutes()
  const encyclopedia = groups.find(g => g.key === 'encyclopedia')
  assert.ok(encyclopedia, '应存在图鉴资料分组')

  const paths = encyclopedia.items.map(i => i.path)
  const chaptersIdx = paths.indexOf('/chapters')
  const skinsIdx = paths.indexOf('/skins')

  assert.ok(chaptersIdx >= 0 && skinsIdx === chaptersIdx + 1, '角色皮肤应紧跟在关卡图鉴之后')
  assert.ok(!NAV_ROUTES.some(r => r.path === '/guidebook'), '应已移除启程之书路由')

  const entry = NAV_ROUTES.find(r => r.path === '/skins')
  assert.ok(entry, 'NAV_ROUTES 应包含 /skins')
  assert.ok(existsSync(join(repoRoot, 'public', entry.icon.replace(/^\//, ''))), `图标应存在: ${entry.icon}`)
})

test('skins.json 解析全部可见皮肤与详情字段，SkinsView 满足 PC 6 列 / 手机 4 列、仅含品质筛选并含专属详情弹窗', () => {
  const data = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/skins.json'), 'utf8'))
  assert.ok(Array.isArray(data.skins) && data.skins.length >= 7, '应收录至少 7 套可见角色皮肤')
  for (const skin of data.skins) {
    assert.ok(skin.id && skin.name && skin.heroId && skin.heroName)
    assert.ok(skin.des && !skin.des.includes('策划备注用'), `皮肤 ${skin.name} 应读取真实描述，而非策划备注`)
    assert.ok(skin.heroJob && skin.heroElement, `皮肤 ${skin.name} 应包含职业与元素编码`)
    assert.ok(Array.isArray(skin.sourceItems), `皮肤 ${skin.name} 应包含结构化 sourceItems 数组`)
    assert.ok(skin.cardImage, `皮肤 ${skin.name} 应有卡面路径`)
    assert.ok(skin.portraitImage, `皮肤 ${skin.name} 应有立绘路径`)
    assert.ok(existsSync(join(repoRoot, 'public', skin.cardImage.replace(/^\//, ''))), `皮肤卡文件存在: ${skin.cardImage}`)
    assert.ok(existsSync(join(repoRoot, 'public', skin.portraitImage.replace(/^\//, ''))), `皮肤立绘存在: ${skin.portraitImage}`)
    assert.ok(Array.isArray(skin.attributes) && skin.attributes.length > 0, `皮肤 ${skin.name} 应有属性加成`)
    assert.ok(Array.isArray(skin.sources) && skin.sources.length > 0, `皮肤 ${skin.name} 应有获取来源`)
  }

  const itemSources = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/item-sources.json'), 'utf8'))
  const skin60 = data.skins.find(s => s.id === 'hero_060_skin01')
  assert.ok(skin60, '应包含彩虹芭菲公主皮肤')
  assert.equal(
    skin60.sourceItems.filter(s => s.id === 'fuZhuang007').length,
    1,
    '商城皮肤来源应合并去重，不应同时出现同 ID 的兑换与商城购买'
  )
  assert.deepEqual(
    { type: skin60.sourceItems[0].type, category: skin60.sourceItems[0].category, sub: skin60.sourceItems[0].sub },
    { type: 'shop', category: 'shop', sub: 'fuZhuang' },
    '时装商店皮肤来源应归入商城购买并带可跳转路由'
  )
  assert.equal(
    (itemSources.skin060a || []).filter(s => s.id === 'fuZhuang007').length,
    1,
    'item-sources.json 中的商城皮肤也应合并去重'
  )

  const skin05 = data.skins.find(s => s.id === 'hero_005_skin01')
  assert.ok(skin05, '应包含难得的休息日皮肤')
  assert.equal(skin05.sourceItems.length, 0, '未上架皮肤 sourceItems 应为空')
  assert.equal(skin05.sourceText, '暂未开放获取', '未上架皮肤不得兜底误显示商城购买')

  const skinsVue = readFileSync(join(repoRoot, 'src/views/SkinsView.vue'), 'utf8')
  const heroesVue = readFileSync(join(repoRoot, 'src/views/HeroesView.vue'), 'utf8')
  assert.match(skinsVue, /grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/, 'PC 端应为 6 列')
  assert.match(skinsVue, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/, '手机端应为 4 列')
  assert.match(skinsVue, /label="品质："/, '角色皮肤顶部应提供品质筛选')
  assert.doesNotMatch(skinsVue, /label="属性："/, '角色皮肤顶部不做属性筛选')
  assert.doesNotMatch(skinsVue, /\.skin-card__art img\s*\{[^}]*transform:\s*scale\(1\.1\)/, 'SkinsView 不得放大裁切 skincard 四角')
  assert.match(skinsVue, /badge-icon--element/, 'SkinsView 应放大元素属性图标')
  assert.match(heroesVue, /badge-icon--element/, 'HeroesView 应放大元素属性图标')
  assert.match(skinsVue, /<UiModal\b/, 'SkinsView 应包含专属皮肤详情弹窗')
  assert.match(skinsVue, /<UiSegmentedToggle\b/, '皮肤详情应支持立绘与战斗模型切换')
})

test('英雄召唤物机制补充宠物被动规则，且关卡细节页保持精简不渲染路线图', () => {
  const hero60 = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/heroes/hero_060.json'), 'utf8'))
  const skill = [...(hero60.skills || []), ...(hero60.talentSkills || [])].find(s =>
    (s.levelData || []).some(lv => (lv.summons || []).length > 0)
  )
  assert.ok(skill, 'hero_060 应存在带召唤物的技能')
  const summon = skill.levelData.find(lv => (lv.summons || []).length > 0).summons[0]
  assert.ok(
    summon.bonusNotes?.some(n => n.key === 'petPassive' && n.value.includes('不作用于召唤物')),
    '召唤物加成规则应包含宠物被动不作用于召唤物'
  )

  const chaptersVue = readFileSync(join(repoRoot, 'src/views/ChaptersView.vue'), 'utf8')
  assert.doesNotMatch(chaptersVue, /<DungeonRouteMap\b/, 'ChaptersView 不再渲染关卡内部路线图')
})

function hasGlobalDescendantSelector(css) {
  let idx = 0
  while ((idx = css.indexOf(':global(', idx)) !== -1) {
    let depth = 1
    let pos = idx + ':global('.length
    while (pos < css.length && depth > 0) {
      if (css[pos] === '(') depth += 1
      else if (css[pos] === ')') depth -= 1
      pos += 1
    }
    if (depth === 0) {
      const rest = css.slice(pos).match(/^([^\n{,]*)/)?.[1] || ''
      if (/\S/.test(rest)) return true
    }
    idx = pos
  }
  return false
}

test('所有 views/*.vue 不得出现污染全局的 :global(X) Y 写法', () => {
  const viewsDir = join(repoRoot, 'src/views')
  for (const file of readdirSync(viewsDir).filter(f => f.endsWith('.vue'))) {
    const content = readFileSync(join(viewsDir, file), 'utf8')
    const scopedBlocks = [...content.matchAll(/<style\b[^>]*\bscoped\b[^>]*>([\s\S]*?)<\/style>/gi)]
    for (const block of scopedBlocks) {
      assert.equal(hasGlobalDescendantSelector(block[1]), false, `${file} 不得出现 :global(...) 后接后代选择器的写法`)
    }
  }
})
