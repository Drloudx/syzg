/**
 * 清理 `public/images/model-previews/` 中既未被当前解析数据引用、也无需作为头像缺失兜底的冗余 `.webp` 文件，
 * 并同步精简 `src/utils/monsterModelMap.js`（仅保留现存文件与指向它们的别名）。
 *
 * 用法：
 *   node scripts/dev/prune-unused-model-previews.mjs         # 仅预览，不删文件、不改代码
 *   node scripts/dev/prune-unused-model-previews.mjs --apply # 先备份到 ../vue-myrzg备份-资源/ 并校验 SHA-256，再清理并同步映射
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { MODEL_PREVIEW_ALIASES } from '../../src/utils/monsterModelMap.js'
import { buildModelPreviewMapSource } from './dedupe-model-previews.mjs'
import { imageBackupRoot, projectRoot, resolveChild } from './maintenance-paths.mjs'

const PREVIEWS_DIR = path.join(projectRoot, 'public/images/model-previews')
const HEAD_DIR = path.join(projectRoot, 'public/images/HeadIconAtals')
const MAP_FILE = path.join(projectRoot, 'src/utils/monsterModelMap.js')
const PARSED_DIR = path.join(projectRoot, 'public/data/parsed')

const sha256Of = file => createHash('sha256').update(readFileSync(file)).digest('hex')

function collectReferencedModelFiles() {
  const monsters = JSON.parse(readFileSync(path.join(PARSED_DIR, 'monsters.json'), 'utf8'))
  const tower = JSON.parse(readFileSync(path.join(PARSED_DIR, 'tower.json'), 'utf8'))
  const actDungeons = JSON.parse(readFileSync(path.join(PARSED_DIR, 'activity-dungeons.json'), 'utf8'))
  const headFiles = new Set(readdirSync(HEAD_DIR).filter(f => f.endsWith('.webp')).map(f => f.toLowerCase()))

  const resolveCanonical = stem => MODEL_PREVIEW_ALIASES[stem.toLowerCase()] || stem.toLowerCase()
  const used = new Set()

  const walkForModel = val => {
    if (!val) return
    if (typeof val === 'string') {
      if (val.includes('/images/model-previews/')) used.add(val.split('/').pop().toLowerCase())
      return
    }
    if (Array.isArray(val)) val.forEach(walkForModel)
    else if (typeof val === 'object') Object.values(val).forEach(walkForModel)
  }
  walkForModel(monsters)
  walkForModel(tower)
  walkForModel(actDungeons)

  const checkWaveFallback = mon => {
    if (!mon?.typeId) return
    const iconFile = `${String(mon.icon || 'avatar_Mon_001').toLowerCase()}.webp`
    if (!headFiles.has(iconFile)) {
      used.add(`${resolveCanonical(`mon_${String(mon.typeId).toLowerCase()}`)}.webp`)
    }
  }

  for (const layer of tower.layers || []) {
    for (const wave of layer.waves || []) checkWaveFallback(wave)
    if (layer.showMon?.modelUrl) {
      const artOk = layer.showMon.artUrl && existsSync(path.join(projectRoot, 'public', layer.showMon.artUrl.slice(1)))
      if (!artOk) used.add(layer.showMon.modelUrl.split('/').pop().toLowerCase())
    }
  }
  for (const dungeon of actDungeons.dungeons || []) {
    for (const layer of dungeon.layers || []) {
      for (const wave of layer.waves || []) checkWaveFallback(wave)
    }
  }
  return used
}

export function scanUnusedModelPreviews() {
  const used = collectReferencedModelFiles()
  const files = readdirSync(PREVIEWS_DIR).filter(f => f.endsWith('.webp')).sort()
  const keepFiles = []
  const removals = []
  let savedBytes = 0

  for (const file of files) {
    const full = path.join(PREVIEWS_DIR, file)
    const size = statSync(full).size
    if (used.has(file.toLowerCase())) {
      keepFiles.push({ file, stem: file.replace(/\.webp$/, '').toLowerCase(), size, full })
    } else {
      removals.push({ file, stem: file.replace(/\.webp$/, '').toLowerCase(), size, full, hash: sha256Of(full) })
      savedBytes += size
    }
  }

  const keepStemSet = new Set(keepFiles.map(x => x.stem))
  const keptAliases = {}
  for (const [alias, canonical] of Object.entries(MODEL_PREVIEW_ALIASES)) {
    if (keepStemSet.has(canonical)) keptAliases[alias] = canonical
  }
  const keptKnown = new Set([...keepStemSet, ...Object.keys(keptAliases)])

  return {
    totalFiles: files.length,
    keepFiles,
    removals,
    savedBytes,
    keptAliases,
    keptKnown
  }
}

function main() {
  const { values } = parseArgs({
    options: { apply: { type: 'boolean', default: false } },
    strict: false
  })
  const plan = scanUnusedModelPreviews()
  const mb = (plan.savedBytes / 1048576).toFixed(2)
  console.log(`[prune-unused-model-previews] 现有 ${plan.totalFiles} 个文件，实际引用 ${plan.keepFiles.length} 个，待清理 ${plan.removals.length} 个（${mb} MB）`)

  if (!values.apply) {
    console.log('[prune-unused-model-previews] 预览模式：未删除任何文件。加 --apply 执行备份归档并同步 monsterModelMap.js。')
    return
  }

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const backupBase = resolveChild(path.dirname(imageBackupRoot), `model-previews-unused-${stamp}`)
  mkdirSync(backupBase, { recursive: true })

  for (const item of plan.removals) {
    const dest = resolveChild(backupBase, item.file)
    copyFileSync(item.full, dest)
    if (sha256Of(dest) !== item.hash) {
      throw new Error(`Backup verification failed for ${item.file}`)
    }
  }
  console.log(`[prune-unused-model-previews] 已备份 ${plan.removals.length} 个文件到 ${backupBase}（SHA-256 校验通过）`)

  for (const item of plan.removals) {
    unlinkSync(item.full)
  }

  writeFileSync(MAP_FILE, buildModelPreviewMapSource(plan.keptKnown, plan.keptAliases), 'utf8')
  console.log(`[prune-unused-model-previews] 已删除 ${plan.removals.length} 个冗余文件（释放 ${mb} MB），保留 ${plan.keepFiles.length} 个，并同步 ${path.relative(projectRoot, MAP_FILE)}`)
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/')}`) {
  main()
}
