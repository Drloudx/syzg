/**
 * 将角色 4.3 骨骼目录（含 .atlas / .skel / 贴图）打包为单个混淆二进制包
 * `public/images/gacha/spine/packs/<skeleton>.sbp`。
 *
 * 自动把 PNG 贴图转为 WebP（quality=90, alphaQuality=100）并改写 atlas 页名，
 * 使用基于内容哈希的确定性盐，重复打包不产生无意义二进制 diff。
 *
 * 用法：
 *   node scripts/dev/pack-hero-spines.mjs
 *   node scripts/dev/pack-hero-spines.mjs --source <dir>
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { encodeSpineBundle, decodeSpineBundle } from '../../src/utils/spineBundleCodec.js'

const root = fileURLToPath(new URL('../../', import.meta.url))
const defaultArchiveSource = 'E:/Desktop/html/myrzg/vue-myrzg备份-资源/spine-4.3-source/heroes'
const argIdx = process.argv.indexOf('--source')
const srcRoot = argIdx !== -1 && process.argv[argIdx + 1]
  ? path.resolve(process.argv[argIdx + 1])
  : (fs.existsSync(defaultArchiveSource) ? defaultArchiveSource : path.join(root, 'public/images/gacha/spine/heroes'))
const outRoot = path.join(root, 'public/images/gacha/spine/packs')

function mimeOf(filename) {
  const lower = filename.toLowerCase()
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg'
  return 'application/octet-stream'
}

function parseAtlasPages(atlasText) {
  const lines = atlasText.split(/\r?\n/)
  const pages = []
  let prevBlank = true
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) { prevBlank = true; continue }
    if (prevBlank && !line.includes(':') && /\.(?:webp|png|jpe?g)$/i.test(line)) {
      pages.push(line)
    }
    prevBlank = false
  }
  return [...new Set(pages)]
}

function rewriteAtlasPages(atlasText, pageMap) {
  return atlasText.split(/\r?\n/).map(raw => {
    const trimmed = raw.trim()
    return pageMap.has(trimmed) ? pageMap.get(trimmed) : raw
  }).join('\n')
}

fs.mkdirSync(outRoot, { recursive: true })

const dirs = fs.readdirSync(srcRoot, { withFileTypes: true })
  .filter(d => d.isDirectory())
  .map(d => d.name)
  .sort()

let totalRawBytes = 0
let totalPackBytes = 0
let ok = 0

for (const skeletonName of dirs) {
  const dir = path.join(srcRoot, skeletonName)
  const files = fs.readdirSync(dir)
  const findFile = (name) => files.find(f => f.toLowerCase() === name.toLowerCase())
  const atlasFile = findFile(`${skeletonName}.atlas`)
  const skelFile = findFile(`${skeletonName}.skel`)
  if (!atlasFile || !skelFile) {
    console.warn(`  [SKIP] ${skeletonName}: missing .atlas or .skel`)
    continue
  }

  const rawAtlasText = fs.readFileSync(path.join(dir, atlasFile), 'utf8')
  const skelBytes = fs.readFileSync(path.join(dir, skelFile))
  const origPages = parseAtlasPages(rawAtlasText)
  if (!origPages.length) {
    throw new Error(`No atlas pages found in ${path.join(dir, atlasFile)}`)
  }

  const pageMap = new Map()
  const pages = []
  let missing = false
  for (const origName of origPages) {
    const matched = findFile(origName)
    if (!matched) {
      console.warn(`  [SKIP] ${skeletonName}: missing atlas page ${origName}`)
      missing = true
      break
    }
    const full = path.join(dir, matched)
    if (/\.png$/i.test(origName)) {
      const webpName = origName.replace(/\.png$/i, '.webp')
      const webpBuf = await sharp(full).webp({ quality: 90, alphaQuality: 100 }).toBuffer()
      pageMap.set(origName, webpName)
      pages.push({ name: webpName, mime: 'image/webp', data: webpBuf })
    } else {
      pages.push({ name: origName, mime: mimeOf(origName), data: fs.readFileSync(full) })
    }
  }
  if (missing) continue

  const atlasText = rewriteAtlasPages(rawAtlasText, pageMap)
  const hash = crypto.createHash('sha256').update(skeletonName).update(skelBytes).digest()
  const salt = hash.readUInt32LE(0)

  const packed = encodeSpineBundle({ atlas: atlasText, skeleton: skelBytes, binary: true, pages, salt })
  const decoded = decodeSpineBundle(packed)
  if (decoded.atlasText !== atlasText || decoded.skeletonBytes.byteLength !== skelBytes.byteLength || decoded.pages.size !== pages.length) {
    throw new Error(`Round-trip verification failed for ${skeletonName}`)
  }

  fs.writeFileSync(path.join(outRoot, `${skeletonName}.sbp`), packed)
  totalRawBytes += Buffer.byteLength(atlasText, 'utf8') + skelBytes.byteLength + pages.reduce((s, p) => s + p.data.byteLength, 0)
  totalPackBytes += packed.byteLength
  ok++
}

console.log(`✅ 打包完成：${ok} 套角色 4.3 骨骼 → ${path.relative(root, outRoot)}`)
console.log(`   原始总计: ${(totalRawBytes / 1024 / 1024).toFixed(2)} MB → 打包后: ${(totalPackBytes / 1024 / 1024).toFixed(2)} MB`)
