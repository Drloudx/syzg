import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import {
  TextureAtlas,
  AtlasAttachmentLoader,
  SkeletonBinary,
  SkeletonJson
} from '@esotericsoftware/spine-webgl'
import { buildHeroSpineActions, describeSpineAnimation } from '../../src/utils/heroSpineAnimations.js'
import { decodeSpineBundle } from '../../src/utils/spineBundleCodec.js'
import { ENABLE_ENTITY_SPINE } from '../../src/config/featureFlags.js'
import { getHeroSpineConfig, getSkinSpineConfig } from '../../src/utils/heroModels.js'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

test('describeSpineAnimation 正确映射常见动作、元素变体与专属动作', () => {
  assert.deepEqual(describeSpineAnimation('idle_front'), {
    anim: 'idle_front',
    label: '正面待机',
    group: 'basic',
    loop: true
  })
  assert.deepEqual(describeSpineAnimation('digging'), {
    anim: 'digging',
    label: '挖矿',
    group: 'camp',
    loop: true
  })
  assert.equal(describeSpineAnimation('attack2_front_fire').label, '普攻 2（正/火）')
  assert.equal(describeSpineAnimation('skill2_3b').label, '技能 2 - 3B')
  assert.equal(describeSpineAnimation('spec_dance_2').label, '专属：舞蹈 2')
  assert.equal(describeSpineAnimation('spec_dance_2').loop, true)
  assert.equal(describeSpineAnimation('idle_front_blink').loop, false)
  assert.equal(describeSpineAnimation('idle_front_blink').pauseMs, 1400)
})

test('buildHeroSpineActions 稳定生成 5 个高频快捷项并完整保留全部动作分组', () => {
  const anims = [
    'idle_front', 'idle_back', 'walk_front', 'run_front',
    'attack1_front', 'attack2_front', 'skill1', 'skill2',
    'hurt_front', 'win', 'win_idle', 'die',
    'collect', 'digging', 'logging', 'spec_dance'
  ]
  const catalog = buildHeroSpineActions(anims)
  assert.equal(catalog.totalCount, anims.length)
  assert.deepEqual(catalog.quick.map(x => x.label), ['待机', '行走', '攻击', '技能', '胜利'])
  const groupedCount = catalog.groups.reduce((sum, g) => sum + g.items.length, 0)
  assert.equal(groupedCount, anims.length)
  const winItem = catalog.groups.find(g => g.key === 'combat')?.items.find(i => i.anim === 'win')
  assert.equal(winItem?.returnTo, 'win_idle')
})

test('魔物/宠物骨架动作命名映射与无胜利动作时的受击/阵亡快捷补位', () => {
  assert.equal(describeSpineAnimation('attackA_front').label, '普攻 A（正）')
  assert.equal(describeSpineAnimation('attack_sling_front').label, '投石攻击（正）')
  assert.equal(describeSpineAnimation('skill1_front').label, '技能 1（正）')
  assert.equal(describeSpineAnimation('die_floor').label, '地面阵亡')

  const monsterCatalog = buildHeroSpineActions(['idle', 'walk_front', 'attackA_front', 'hurt', 'die_front'])
  assert.deepEqual(monsterCatalog.quick.map(x => x.label), ['待机', '行走', '攻击', '受击', '阵亡'])
})

test('pets.json 与 monsters.json 的生物 Spine 绑定状态与 ENABLE_ENTITY_SPINE 开关一致', () => {
  const petsData = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/parsed/pets.json'), 'utf8'))
  const monstersData = JSON.parse(fs.readFileSync(path.join(repoRoot, 'public/data/parsed/monsters.json'), 'utf8'))

  if (!ENABLE_ENTITY_SPINE) {
    assert.equal(getHeroSpineConfig('hero_001', 'female'), null)
    assert.equal(getHeroSpineConfig('hero_001', 'male'), null)
    assert.equal(getSkinSpineConfig('skin_001'), null)

    for (const dir of ['public/images/spine/creatures', 'public/images/gacha/spine/packs']) {
      const fullDir = path.join(repoRoot, dir)
      if (!fs.existsSync(fullDir)) continue
      const remaining = fs.readdirSync(fullDir).filter(name => name.toLowerCase().endsWith('.sbp'))
      assert.equal(remaining.length, 0, `${dir} 在下架状态不应残留 .sbp 文件`)
    }

    assert.equal(petsData.pets.length, 42)
    for (const pet of petsData.pets) {
      assert.equal(pet.spine ?? null, null, `pet:${pet.id} 下架态不应含 spine 绑定`)
      for (const variant of (pet.variants || [])) {
        assert.equal(variant.spine ?? null, null, `pet_variant:${pet.id}:${variant.type} 下架态不应含 spine 绑定`)
      }
    }
    for (const mon of monstersData.monsters) {
      for (const form of (mon.forms || [])) {
        assert.equal(form.spine ?? null, null, `mon:${form.id} 下架态不应含 spine 绑定`)
      }
    }
    for (const form of Object.values(monstersData.extraMonsters || {})) {
      assert.equal(form.spine ?? null, null, `extra_mon:${form.id} 下架态不应含 spine 绑定`)
    }
    return
  }

  const verifiedBundles = new Set()
  const assertBundleExists = (spine, label) => {
    assert.ok(spine?.bundleUrl, `${label} 缺少 spine.bundleUrl`)
    const rel = spine.bundleUrl.replace(/^\/+/, '')
    const full = path.join(repoRoot, 'public', rel)
    assert.ok(fs.existsSync(full), `${label} 绑定的 .sbp 不存在：${full}`)
    if (verifiedBundles.has(full)) return
    const decoded = decodeSpineBundle(fs.readFileSync(full))
    const atlas = new TextureAtlas(decoded.atlasText)
    for (const page of atlas.pages) {
      assert.ok(decoded.pages.has(page.name), `${label} 缺少图集贴图页：${page.name}`)
      page.setTexture({ getImage: () => ({ width: page.width || 1, height: page.height || 1 }), setFilters() {}, setWraps() {} })
    }
    const loader = new AtlasAttachmentLoader(atlas)
    const data = decoded.binary
      ? new SkeletonBinary(loader).readSkeletonData(decoded.skeletonBytes)
      : new SkeletonJson(loader).readSkeletonData(JSON.parse(new TextDecoder('utf-8').decode(decoded.skeletonBytes)))
    assert.ok((data.animations?.length || 0) > 0, `${label} 骨骼不含任何动画`)
    verifiedBundles.add(full)
  }

  assert.equal(petsData.pets.length, 42)
  for (const pet of petsData.pets) {
    assertBundleExists(pet.spine, `pet:${pet.id}`)
    for (const variant of (pet.variants || [])) {
      assertBundleExists(variant.spine, `pet_variant:${pet.id}:${variant.type}`)
    }
  }

  let bossCount = 0
  for (const mon of monstersData.monsters) {
    for (const form of (mon.forms || [])) {
      if (form.monRank === 3) {
        assertBundleExists(form.spine, `boss:${form.id}`)
        bossCount++
      } else if (form.spine) {
        assertBundleExists(form.spine, `mon:${form.id}`)
      }
    }
  }
  for (const form of Object.values(monstersData.extraMonsters || {})) {
    if (form.monRank === 3) {
      assertBundleExists(form.spine, `extra_boss:${form.id}`)
      bossCount++
    } else if (form.spine) {
      assertBundleExists(form.spine, `extra_mon:${form.id}`)
    }
  }
  assert.ok(bossCount >= 60, `预期覆盖全部 BOSS（实测 ${bossCount}）`)
})
