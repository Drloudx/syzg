/**
 * 清理 `public/images/model-previews/` 内的逐字节重复 `.webp` 副本，
 * 并将规范文件名与别名映射同步写入 `src/utils/monsterModelMap.js`。
 *
 * 用法：
 *   node scripts/dev/dedupe-model-previews.mjs         # 仅预览，不删文件、不改代码
 *   node scripts/dev/dedupe-model-previews.mjs --apply # 先备份到 ../vue-myrzg备份-资源/ 并校验 SHA-256，再删副本并同步映射
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { imageBackupRoot, projectRoot, resolveChild } from './maintenance-paths.mjs'

const MODEL_PREVIEWS_DIR = path.join(projectRoot, 'public/images/model-previews')
const MODEL_MAP_FILE = path.join(projectRoot, 'src/utils/monsterModelMap.js')
const PINNED_CANONICAL_STEMS = new Set(['obj_mon055', 'obj_mon069', 'obj_mon069__smallfront'])

const sha256Of = file => createHash('sha256').update(readFileSync(file)).digest('hex')

/** 选择同一哈希组内唯一保留的主文件名：固定测试锚点优先，其次按导出规范优先保留 `skel__skin`。 */
function pickCanonicalStem(stems) {
  for (const s of stems) {
    if (PINNED_CANONICAL_STEMS.has(s)) return s
  }
  const rank = stem => {
    const hasSkin = stem.includes('__')
    if (hasSkin && stem.startsWith('mon_')) return 0
    if (hasSkin && stem.startsWith('npc_')) return 1
    if (hasSkin && stem.startsWith('obj_')) return 2
    if (hasSkin) return 3
    if (stem.startsWith('mon_')) return 4
    if (stem.startsWith('obj_')) return 5
    if (stem.startsWith('npc_')) return 6
    return 7
  }
  return [...stems].sort((a, b) => rank(a) - rank(b) || a.length - b.length || a.localeCompare(b))[0]
}

export function buildModelPreviewMapSource(knownStems, aliases) {
  const sortedKnown = [...new Set(knownStems)].sort((a, b) => a.localeCompare(b))
  const sortedAliases = Object.fromEntries(
    Object.entries(aliases)
      .filter(([alias, canonical]) => alias && canonical && alias !== canonical)
      .sort(([a], [b]) => a.localeCompare(b))
  )
  return `// 由 export-monster-skins 与 dedupe-model-previews 自动维护：主图路径 + 同图别名映射
export const MODEL_PREVIEW_ALIASES = ${JSON.stringify(sortedAliases, null, 2)}

export const KNOWN_MODEL_PREVIEWS = new Set(${JSON.stringify(sortedKnown)})

export function normalizeModelPreviewStem(stemOrId = '') {
  const raw = String(stemOrId || '').trim()
  if (!raw) return ''
  const key = raw.replace(/^.*\\/model-previews\\//i, '').replace(/\\.webp$/i, '').toLowerCase()
  return MODEL_PREVIEW_ALIASES[key] || key
}

export function resolveModelPreviewPath(stemOrId = '') {
  const stem = normalizeModelPreviewStem(stemOrId)
  return stem ? \`/images/model-previews/\${stem}.webp\` : ''
}
`
}

export function scanModelPreviews(dir = MODEL_PREVIEWS_DIR) {
  const files = readdirSync(dir).filter(f => f.endsWith('.webp')).sort()
  const groups = new Map()
  for (const file of files) {
    const full = path.join(dir, file)
    const buf = readFileSync(full)
    const hash = createHash('sha256').update(buf).digest('hex')
    if (!groups.has(hash)) groups.set(hash, [])
    groups.get(hash).push({
      file,
      stem: file.replace(/\.webp$/, '').toLowerCase(),
      size: buf.length,
      full,
      hash
    })
  }

  let existingAliases = {}
  let existingKnown = []
  if (existsSync(MODEL_MAP_FILE)) {
    const text = readFileSync(MODEL_MAP_FILE, 'utf8')
    const aliasMatch = text.match(/export const MODEL_PREVIEW_ALIASES = (\{[\s\S]*?\n\})/)
    if (aliasMatch) {
      try { existingAliases = JSON.parse(aliasMatch[1]) } catch { /* ignore */ }
    }
    const knownMatch = text.match(/export const KNOWN_MODEL_PREVIEWS = new Set\((\[[\s\S]*?\])\)/)
    if (knownMatch) {
      try { existingKnown = JSON.parse(knownMatch[1]) } catch { /* ignore */ }
    }
  }

  const stemToCanonical = {}
  const removals = []
  const canonicals = new Set()
  let savedBytes = 0

  for (const items of groups.values()) {
    const stems = items.map(x => x.stem)
    const canonical = pickCanonicalStem(stems)
    canonicals.add(canonical)
    for (const item of items) {
      if (item.stem === canonical) continue
      stemToCanonical[item.stem] = canonical
      removals.push({ ...item, canonical })
      savedBytes += item.size
    }
  }

  // 合并历史别名（若已有别名指向的文件本次也被并入更高主文件，跟随解析一次）
  const aliases = { ...existingAliases, ...stemToCanonical }
  for (const [alias, target] of Object.entries(aliases)) {
    let cur = target
    const seen = new Set([alias])
    while (aliases[cur] && !seen.has(cur)) {
      seen.add(cur)
      cur = aliases[cur]
    }
    if (cur === alias) delete aliases[alias]
    else aliases[alias] = cur
  }

  const knownStems = new Set([...existingKnown, ...canonicals, ...Object.keys(aliases)])
  return {
    totalFiles: files.length,
    uniqueCount: groups.size,
    removals,
    savedBytes,
    aliases,
    knownStems
  }
}

function main() {
  const { values } = parseArgs({
    options: { apply: { type: 'boolean', default: false } },
    strict: false
  })
  const plan = scanModelPreviews()
  const mb = (plan.savedBytes / 1048576).toFixed(2)
  console.log(`[dedupe-model-previews] 总文件 ${plan.totalFiles}（唯一图 ${plan.uniqueCount}），重复副本 ${plan.removals.length} 个（${mb} MB）`)

  if (!values.apply) {
    console.log('[dedupe-model-previews] 预览模式：未删除任何文件。加 --apply 执行归档清理并更新 monsterModelMap.js。')
    return
  }

  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const backupBase = resolveChild(path.dirname(imageBackupRoot), `model-previews-dedup-${stamp}`)
  mkdirSync(backupBase, { recursive: true })

  for (const item of plan.removals) {
    const dest = resolveChild(backupBase, item.file)
    copyFileSync(item.full, dest)
    if (sha256Of(dest) !== item.hash) {
      throw new Error(`Backup verification failed for ${item.file}`)
    }
  }
  console.log(`[dedupe-model-previews] 已备份 ${plan.removals.length} 个副本到 ${backupBase}（SHA-256 校验通过）`)

  for (const item of plan.removals) {
    unlinkSync(item.full)
  }

  writeFileSync(MODEL_MAP_FILE, buildModelPreviewMapSource(plan.knownStems, plan.aliases), 'utf8')
  console.log(`[dedupe-model-previews] 已删除 ${plan.removals.length} 个重复副本（释放 ${mb} MB），并同步 ${path.relative(projectRoot, MODEL_MAP_FILE)}`)
}

if (import.meta.url === `file:///${process.argv[1].replaceAll('\\', '/')}`) {
  main()
}
