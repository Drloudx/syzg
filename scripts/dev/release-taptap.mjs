import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { TAPTAP_TOP_DIR } from './pack-taptap.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const DEFAULT_TAPTAP_RELEASE_REPO = 'Drloudx/syzg-taptap'
const DEFAULT_LOCAL_PROXY = 'http://127.0.0.1:7890'

function normalizeVersion(raw, fallback = '1.0.0') {
  const cleaned = String(raw || fallback)
    .trim()
    .replace(/^(?:taptap-v|v)/i, '')
    .replace(/[^0-9A-Za-z._-]/g, '-')
  return cleaned || fallback
}

/**
 * 解析 TapTap 发版命令行参数。
 * @param {string[]} argv
 * @param {string} [fallbackVersion]
 * @param {string} [defaultRepo]
 */
export function parseReleaseArgs(argv, fallbackVersion = '1.0.0', defaultRepo = DEFAULT_TAPTAP_RELEASE_REPO) {
  let rawVersion = ''
  let repo = defaultRepo
  let dryRun = false
  let skipBuild = false

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i] || '').trim()
    if (!arg) continue
    if (arg === '--dry-run') {
      dryRun = true
    } else if (arg === '--skip-build') {
      skipBuild = true
    } else if (arg === '--version' && argv[i + 1]) {
      rawVersion = argv[++i]
    } else if (arg.startsWith('--version=')) {
      rawVersion = arg.slice('--version='.length)
    } else if (arg === '--repo' && argv[i + 1]) {
      repo = String(argv[++i]).trim()
    } else if (arg.startsWith('--repo=')) {
      repo = arg.slice('--repo='.length).trim()
    } else if (!arg.startsWith('-') && !rawVersion) {
      rawVersion = arg
    }
  }

  const version = normalizeVersion(rawVersion, normalizeVersion(fallbackVersion, '1.0.0'))
  return {
    version,
    tag: `taptap-v${version}`,
    repo: repo || DEFAULT_TAPTAP_RELEASE_REPO,
    dryRun,
    skipBuild
  }
}

function isLocalPortOpen(host, port, timeoutMs = 300) {
  return new Promise(resolve => {
    const socket = net.connect({ host, port })
    let settled = false
    const finish = ok => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

async function resolveGhEnv() {
  const env = { ...process.env }
  if (!env.HTTPS_PROXY && !env.https_proxy) {
    if (await isLocalPortOpen('127.0.0.1', 7890, 300)) {
      env.HTTPS_PROXY = DEFAULT_LOCAL_PROXY
    }
  }
  return env
}

function runCmd(cmd, args, { env = process.env, capture = false } = {}) {
  const res = spawnSync(cmd, args, {
    cwd: repoRoot,
    env,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
  })
  return res
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'))
  const opts = parseReleaseArgs(
    process.argv.slice(2),
    pkg.version || '1.0.0',
    process.env.TAPTAP_RELEASE_REPO || DEFAULT_TAPTAP_RELEASE_REPO
  )

  const zipPath = path.join(repoRoot, 'dist-taptap', `${TAPTAP_TOP_DIR}-${opts.version}.zip`)

  if (!opts.skipBuild) {
    console.log(`[release-taptap] 1/3 构建并校验 ${TAPTAP_TOP_DIR}-${opts.version}.zip...`)
    const packScript = path.join(repoRoot, 'scripts', 'dev', 'pack-taptap.mjs')
    const buildRes = runCmd(process.execPath, [packScript, '--version', opts.version])
    if (buildRes.status !== 0) process.exit(buildRes.status || 1)
  } else {
    console.log(`[release-taptap] 1/3 跳过构建 (--skip-build)，复用 ${zipPath}`)
  }

  if (!fs.existsSync(zipPath)) {
    console.error(`[release-taptap] 未找到目标 ZIP：${zipPath}`)
    process.exit(1)
  }

  const zipBuf = fs.readFileSync(zipPath)
  const sha256 = createHash('sha256').update(zipBuf).digest('hex')
  const mib = (zipBuf.length / (1024 * 1024)).toFixed(2)

  console.log(`[release-taptap] 2/3 检查 GitHub CLI 登录态与代理...`)
  const ghEnv = await resolveGhEnv()
  const authRes = runCmd('gh', ['auth', 'status'], { env: ghEnv, capture: true })
  if (authRes.status !== 0) {
    console.error('[release-taptap] gh 未登录或凭证不可用，请先执行 gh auth login。')
    if (authRes.stderr) console.error(authRes.stderr.trim())
    process.exit(authRes.status || 1)
  }

  console.log(`[release-taptap] 目标仓库 : ${opts.repo}`)
  console.log(`[release-taptap] Release  : ${opts.tag}`)
  console.log(`[release-taptap] ZIP 附件 : ${zipPath} (${mib} MiB, sha256:${sha256})`)
  console.log(`[release-taptap] 代理配置 : ${ghEnv.HTTPS_PROXY || ghEnv.https_proxy || '(直连)'}`)

  if (opts.dryRun) {
    console.log('[release-taptap] 3/3 --dry-run 演练完成，未向 GitHub 上传或创建 Release。')
    return
  }

  console.log(`[release-taptap] 3/3 上传并发布 Release ${opts.tag} 到 ${opts.repo}...`)
  const existsRes = runCmd('gh', ['release', 'view', opts.tag, '--repo', opts.repo], { env: ghEnv, capture: true })
  let publishRes
  if (existsRes.status === 0) {
    publishRes = runCmd('gh', ['release', 'upload', opts.tag, zipPath, '--repo', opts.repo, '--clobber'], { env: ghEnv })
  } else {
    const notes = `TapTap 游戏工具箱构建产物（唯一顶层目录 ${TAPTAP_TOP_DIR}/，SHA-256: ${sha256}）。`
    publishRes = runCmd(
      'gh',
      ['release', 'create', opts.tag, zipPath, '--repo', opts.repo, '--title', `深渊之歌wiki ${opts.tag}`, '--notes', notes],
      { env: ghEnv }
    )
  }
  if (publishRes.status !== 0) process.exit(publishRes.status || 1)
  console.log(`[release-taptap] 发布完成：https://github.com/${opts.repo}/releases/tag/${opts.tag}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main()
}
