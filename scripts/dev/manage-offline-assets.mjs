#!/usr/bin/env node
/**
 * 暂下架素材（角色/魔物/怪物动态 Spine 与模拟招募专属素材）的外部备份与一键还原工具。
 *
 * 备份根目录遵循 `maintenance-paths.mjs` 的 `backupRoot`（项目同级 `../vue-myrzg备份-资源/`），
 * 位于 Git 仓库与 `dist/` 之外，避免误推送或线上外泄。
 *
 * 作用域划分（严格互斥，支持公测时按需分别恢复）：
 *   - `spine`：127 套动态动作 `.sbp`
 *       1) `public/images/gacha/spine/packs/`（50 套角色/男主/皮肤骨骼）
 *       2) `public/images/spine/creatures/`（77 套魔物/首领骨骼）
 *   - `gacha`：模拟招募专属素材（`public/images/gacha/` 下除 `spine/packs/` 外的全部文件：
 *       3 套抽卡演出 Spine、音频、卡池图、清单等）
 *   - `all`  ：以上全部
 *
 * 用法：
 *   node scripts/dev/manage-offline-assets.mjs --status
 *   node scripts/dev/manage-offline-assets.mjs --archive --scope=all
 *   node scripts/dev/manage-offline-assets.mjs --restore --scope=gacha
 *   node scripts/dev/manage-offline-assets.mjs --restore --scope=spine
 *   node scripts/dev/manage-offline-assets.mjs --restore --scope=all
 */
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  rmdirSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { backupRoot, projectRoot } from './maintenance-paths.mjs'

export const ARCHIVE_DIR_NAME = 'offline-assets-20261216'
export const archiveRoot = join(backupRoot, ARCHIVE_DIR_NAME)
const MANIFEST_PATH = join(archiveRoot, 'manifest.json')
const FEATURE_FLAGS_PATH = join(projectRoot, 'src/config/featureFlags.js')

const VALID_SCOPES = new Set(['all', 'spine', 'gacha'])

function toPosix(p) {
  return p.replaceAll('\\', '/')
}

function sha256File(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

function walkFiles(dir, baseRoot = projectRoot, out = []) {
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, baseRoot, out)
    else if (entry.isFile()) out.push(toPosix(relative(baseRoot, full)))
  }
  return out
}

function classifyRelPath(relPath) {
  const norm = toPosix(relPath)
  if (norm.startsWith('public/images/gacha/spine/packs/')) return 'spine'
  if (norm.startsWith('public/images/spine/creatures/')) return 'spine'
  if (norm.startsWith('public/images/gacha/')) return 'gacha'
  return null
}

function matchesScope(group, scope) {
  return scope === 'all' || group === scope
}

function listWorkspaceTargetFiles(scope) {
  const candidates = [
    ...walkFiles(join(projectRoot, 'public/images/gacha'), projectRoot),
    ...walkFiles(join(projectRoot, 'public/images/spine/creatures'), projectRoot)
  ]
  return candidates.filter((rel) => {
    const group = classifyRelPath(rel)
    return group && matchesScope(group, scope)
  })
}

function listArchiveTargetFiles(scope) {
  const candidates = walkFiles(join(archiveRoot, 'public'), archiveRoot)
  return candidates.filter((rel) => {
    const group = classifyRelPath(rel)
    return group && matchesScope(group, scope)
  })
}

function pruneEmptyDirsUpward(startDir, stopDir) {
  let cur = startDir
  const normalizedStop = toPosix(stopDir)
  while (existsSync(cur) && toPosix(cur) !== normalizedStop && toPosix(cur).startsWith(`${normalizedStop}/`)) {
    if (readdirSync(cur).length > 0) break
    rmdirSync(cur)
    cur = dirname(cur)
  }
}

function summarize(files, baseRoot) {
  let bytes = 0
  for (const rel of files) bytes += statSync(join(baseRoot, rel)).size
  return { count: files.length, mb: (bytes / (1024 * 1024)).toFixed(2) }
}

function readManifest() {
  if (!existsSync(MANIFEST_PATH)) return { version: 1, archiveRoot, files: {} }
  return JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
}

function writeManifest(manifest) {
  mkdirSync(archiveRoot, { recursive: true })
  const sortedFiles = Object.fromEntries(
    Object.entries(manifest.files).sort(([a], [b]) => a.localeCompare(b))
  )
  const payload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    projectRoot,
    archiveRoot,
    totalFiles: Object.keys(sortedFiles).length,
    files: sortedFiles
  }
  writeFileSync(MANIFEST_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
}

function cmdStatus() {
  const wsSpine = listWorkspaceTargetFiles('spine')
  const wsGacha = listWorkspaceTargetFiles('gacha')
  const bkSpine = listArchiveTargetFiles('spine')
  const bkGacha = listArchiveTargetFiles('gacha')
  const sWs = summarize(wsSpine, projectRoot)
  const gWs = summarize(wsGacha, projectRoot)
  const sBk = summarize(bkSpine, archiveRoot)
  const gBk = summarize(bkGacha, archiveRoot)

  console.log(`[offline-assets] 备份目录: ${archiveRoot}`)
  console.log(`  工作区 public/: spine ${sWs.count} 文件 (${sWs.mb} MB) | gacha ${gWs.count} 文件 (${gWs.mb} MB)`)
  console.log(`  外部备份目录  : spine ${sBk.count} 文件 (${sBk.mb} MB) | gacha ${gBk.count} 文件 (${gBk.mb} MB)`)
  if (existsSync(FEATURE_FLAGS_PATH)) {
    const flagsText = readFileSync(FEATURE_FLAGS_PATH, 'utf8')
    const entityMatch = flagsText.match(/ENABLE_ENTITY_SPINE\s*=\s*(true|false)/)
    const gachaMatch = flagsText.match(/ENABLE_GACHA_SIMULATOR\s*=\s*(true|false)/)
    console.log(`  特性开关状态  : ENABLE_ENTITY_SPINE=${entityMatch?.[1] ?? 'unknown'} | ENABLE_GACHA_SIMULATOR=${gachaMatch?.[1] ?? 'unknown'}`)
  }
}

function cmdArchive(scope) {
  const files = listWorkspaceTargetFiles(scope)
  if (!files.length) {
    console.log(`[offline-assets] 工作区 public/ 中无可归档的 ${scope} 文件。`)
    return
  }

  const manifest = readManifest()
  let copiedBytes = 0

  // 阶段 1：复制并校验 SHA-256
  for (const rel of files) {
    const src = join(projectRoot, rel)
    const dst = join(archiveRoot, rel)
    const srcHash = sha256File(src)
    const size = statSync(src).size
    mkdirSync(dirname(dst), { recursive: true })
    copyFileSync(src, dst)
    const dstHash = sha256File(dst)
    if (srcHash !== dstHash) {
      throw new Error(`备份校验失败（SHA-256 不一致）: ${rel}`)
    }
    manifest.files[rel] = { group: classifyRelPath(rel), size, sha256: srcHash }
    copiedBytes += size
  }

  writeManifest(manifest)

  // 阶段 2：校验全部落盘后再从 public/ 移除并清理空目录
  const publicImagesRoot = join(projectRoot, 'public/images')
  for (const rel of files) {
    const src = join(projectRoot, rel)
    rmSync(src, { force: true })
    pruneEmptyDirsUpward(dirname(src), publicImagesRoot)
  }

  console.log(`[offline-assets] 已备份并移出 ${files.length} 个文件（${(copiedBytes / (1024 * 1024)).toFixed(2)} MB，scope=${scope}）`)
  console.log(`  备份位置: ${archiveRoot}`)
  console.log(`  校验清单: ${MANIFEST_PATH}`)
}

function cmdRestore(scope) {
  if (!existsSync(archiveRoot)) {
    throw new Error(`备份目录不存在: ${archiveRoot}`)
  }
  const manifest = readManifest()
  const files = listArchiveTargetFiles(scope)
  if (!files.length) {
    console.log(`[offline-assets] 备份目录中无可还原的 ${scope} 文件。`)
    return
  }

  let restoredBytes = 0
  for (const rel of files) {
    const src = join(archiveRoot, rel)
    const dst = join(projectRoot, rel)
    const srcHash = sha256File(src)
    const expected = manifest.files?.[rel]?.sha256
    if (expected && expected !== srcHash) {
      throw new Error(`备份文件损坏（与 manifest SHA-256 不一致）: ${rel}`)
    }
    mkdirSync(dirname(dst), { recursive: true })
    copyFileSync(src, dst)
    const dstHash = sha256File(dst)
    if (srcHash !== dstHash) {
      throw new Error(`还原校验失败（SHA-256 不一致）: ${rel}`)
    }
    restoredBytes += statSync(dst).size
  }

  console.log(`[offline-assets] 已还原 ${files.length} 个文件（${(restoredBytes / (1024 * 1024)).toFixed(2)} MB，scope=${scope}）至 public/`)
  console.log('  后续步骤：')
  if (scope === 'all' || scope === 'spine') {
    console.log('    1. 将 src/config/featureFlags.js 的 ENABLE_ENTITY_SPINE 设为 true')
    console.log('    2. 运行 npm run data:build 重建 pets.json 与 monsters.json 的生物 Spine 绑定')
  }
  if (scope === 'all' || scope === 'gacha') {
    console.log('    3. 将 src/config/featureFlags.js 的 ENABLE_GACHA_SIMULATOR 设为 true')
  }
  console.log('    4. 运行 npm run test:unit && npx vite build 验证')
}

function parseArgs(argv) {
  let mode = 'status'
  let scope = 'all'
  for (const arg of argv) {
    if (arg === '--status') mode = 'status'
    else if (arg === '--archive' || arg === '--off') mode = 'archive'
    else if (arg === '--restore' || arg === '--on') mode = 'restore'
    else if (arg.startsWith('--scope=')) scope = arg.slice('--scope='.length).trim()
    else throw new Error(`未知参数: ${arg}`)
  }
  if (!VALID_SCOPES.has(scope)) {
    throw new Error(`无效 scope: ${scope}（允许 all | spine | gacha）`)
  }
  return { mode, scope }
}

const { mode, scope } = parseArgs(process.argv.slice(2))
if (mode === 'status') cmdStatus()
else if (mode === 'archive') cmdArchive(scope)
else if (mode === 'restore') cmdRestore(scope)
