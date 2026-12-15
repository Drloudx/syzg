import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  KNOWN_MODEL_PREVIEWS,
  MODEL_PREVIEW_ALIASES,
  resolveModelPreviewPath
} from '../../src/utils/monsterModelMap.js'
import { getMonsterVisualPath } from '../../src/utils/monsterParser.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PREVIEWS_DIR = path.join(ROOT, 'public/images/model-previews')

test('public/images/model-previews contains no byte-identical duplicate files', () => {
  const files = readdirSync(PREVIEWS_DIR).filter(f => f.endsWith('.webp'))
  const byHash = new Map()
  for (const file of files) {
    const hash = createHash('sha256').update(readFileSync(path.join(PREVIEWS_DIR, file))).digest('hex')
    if (!byHash.has(hash)) byHash.set(hash, [])
    byHash.get(hash).push(file)
  }
  const duplicates = [...byHash.values()].filter(group => group.length > 1)
  assert.deepEqual(duplicates, [])
})

test('all KNOWN_MODEL_PREVIEWS stems and alias targets resolve to real files on disk', () => {
  for (const stem of KNOWN_MODEL_PREVIEWS) {
    const resolved = resolveModelPreviewPath(stem)
    assert.ok(resolved.startsWith('/images/model-previews/'))
    const diskPath = path.join(ROOT, 'public', resolved.slice(1))
    assert.ok(existsSync(diskPath), `Missing canonical preview for "${stem}": ${resolved}`)
  }
  for (const [alias, target] of Object.entries(MODEL_PREVIEW_ALIASES)) {
    assert.ok(!(target in MODEL_PREVIEW_ALIASES), `Alias chain should be flattened: ${alias} -> ${target}`)
  }
})

test('monsters.json and tower.json model-previews references resolve to existing files', () => {
  const checked = new Set()
  const verifyJson = rel => {
    const data = JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'))
    const walk = v => {
      if (!v) return
      if (typeof v === 'string') {
        if (v.includes('/images/model-previews/')) {
          checked.add(v)
          assert.ok(existsSync(path.join(ROOT, 'public', v.slice(1))), `${rel} references missing file: ${v}`)
        }
        return
      }
      if (Array.isArray(v)) { v.forEach(walk); return }
      if (typeof v === 'object') Object.values(v).forEach(walk)
    }
    walk(data)
  }
  verifyJson('public/data/parsed/monsters.json')
  verifyJson('public/data/parsed/tower.json')
  assert.ok(checked.size > 0)
})

test('getMonsterVisualPath prefers PicHandBookPanel_Atlas and falls back cleanly', () => {
  const handbook = getMonsterVisualPath({ typeId: '010', icon: 'avatar_Mon_010' })
  assert.equal(handbook.kind, 'portrait')
  assert.equal(handbook.path, '/images/PicHandBookPanel_Atlas/colect_mon_010.webp')

  const spike = getMonsterVisualPath({ typeId: '069_jianci', viewData: { skeletonName: 'obj_mon069', skinName: 'smallFront' } })
  assert.equal(spike.kind, 'model')
  assert.equal(spike.path, '/images/model-previews/obj_mon069__smallfront.webp')

  const stone = getMonsterVisualPath({ typeId: 'Mon055StoneMon', icon: 'avatar_obj_mon055' })
  assert.equal(stone.kind, 'model')
  assert.equal(stone.path, '/images/model-previews/obj_mon055.webp')

  const hand = getMonsterVisualPath({ typeId: '091_LeftHand', icon: 'avatar_Mon_091_LeftHand' })
  assert.equal(hand.kind, 'portrait')
  assert.equal(hand.path, '/images/PicHandBookPanel_Atlas/colect_mon_091_LeftHand.webp')

  // 042 安瑟恩单元在 mon.json 中改模为 Mon_092（default 皮肤），但 icon 仍残留旧编号 avatar_Mon_042
  const ansien = getMonsterVisualPath({
    typeId: '042',
    icon: 'avatar_Mon_042',
    viewData: { skeletonName: 'Mon_092', skinName: 'default' }
  })
  assert.equal(ansien.kind, 'portrait')
  assert.equal(ansien.path, '/images/PicHandBookPanel_Atlas/colect_mon_092.webp')

  // 同骨架换肤变体（非 default 皮肤）继续沿用各自的专属 icon（如 112 暗黑史莱姆剑兵共用 Mon_111+sword）
  const swordSlime = getMonsterVisualPath({
    typeId: '112',
    icon: 'avatar_Mon_112',
    viewData: { skeletonName: 'Mon_111', skinName: 'sword' }
  })
  assert.equal(swordSlime.kind, 'portrait')
  assert.equal(swordSlime.path, '/images/PicHandBookPanel_Atlas/colect_mon_112.webp')
})
