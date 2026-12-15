/**
 * 提取并打包第一期宠物 + BOSS（monRank >= 3）Spine 4.3 骨骼为 `.sbp` 混淆二进制包：
 *   输出：`public/images/spine/creatures/<SkeletonName>.sbp`
 *
 * 路径全部从 `scripts/dev/maintenance-paths.mjs` 解析，按 Addressables 目录优先级
 * （cdn_20261124 → device_20261113 → APK 1.7.15）提取 `.skel / .atlas / .png`，
 * 跳过已在 `public/images/gacha/spine/packs/` 存在的 `Npc/*` 人形 BOSS 骨骼（直接复用）。
 *
 * 用法：
 *   node scripts/dev/pack-creature-spines.mjs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'
import sharp from 'sharp'
import { dataRoot, projectRoot, rawRoot, publicDataRoot } from './maintenance-paths.mjs'
import { encodeSpineBundle, decodeSpineBundle } from '../../src/utils/spineBundleCodec.js'

const heroPacksRoot = path.join(projectRoot, 'public', 'images', 'gacha', 'spine', 'packs')
const outRoot = path.join(projectRoot, 'public', 'images', 'spine', 'creatures')

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'))
}

function collectPhase1Skeletons() {
  const monPet = readJson(path.join(rawRoot, 'mon_pet.json')).datas || {}
  const petsRaw = readJson(path.join(rawRoot, 'pet.json')).datas || {}
  const monsRaw = readJson(path.join(rawRoot, 'mon.json')).datas || {}
  const parsedPets = readJson(path.join(publicDataRoot, 'parsed', 'pets.json'))
  const parsedMons = readJson(path.join(publicDataRoot, 'parsed', 'monsters.json'))

  const petList = Array.isArray(parsedPets) ? parsedPets : (parsedPets.pets || [])
  const heroPacks = new Set(
    fs.existsSync(heroPacksRoot)
      ? fs.readdirSync(heroPacksRoot).filter(f => f.endsWith('.sbp')).map(f => f.slice(0, -4).toLowerCase())
      : []
  )

  const needed = new Map()
  const reusedHero = new Set()

  const register = (rawSkel) => {
    const sk = String(rawSkel || '').trim()
    if (!sk) return
    // Npc/Npc_015 类人形 BOSS 已在角色包存在，直接复用不重复打包
    const base = sk.includes('/') ? sk.split('/').pop() : sk
    if (sk.toLowerCase().startsWith('npc/') && heroPacks.has(base.toLowerCase())) {
      reusedHero.add(base)
      return
    }
    needed.set(sk.toLowerCase(), sk)
  }

  // 1. 全部可见宠物（本体 + 变异皮肤）
  for (const p of petList) {
    const rp = petsRaw[p.id]
    if (!rp) continue
    const pm = monPet[rp.monId] || monsRaw[rp.monId]
    if (pm?.viewData?.skeletonName) register(pm.viewData.skeletonName)
    for (const v of (rp.variants || [])) {
      if (v?.spine) register(v.spine)
    }
  }

  // 2. 全部可见魔物中的首领/BOSS（monRank >= 3，涵盖 monsters 与 extraMonsters 及 forms）
  for (const key of ['monsters', 'extraMonsters']) {
    const col = parsedMons[key]
    const items = Array.isArray(col) ? col : Object.values(col || {})
    for (const m of items) {
      if (!m || typeof m !== 'object') continue
      const ids = [m.id, ...(m.forms || []).map(f => f?.id)].filter(Boolean)
      for (const mid of ids) {
        const rm = monsRaw[mid]
        if (Number(rm?.monRank || 0) >= 3 && rm?.viewData?.skeletonName) {
          register(rm.viewData.skeletonName)
        }
      }
    }
  }

  return {
    skeletons: [...needed.values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    reusedHero: [...reusedHero].sort()
  }
}

function parseAtlasPages(atlasText) {
  const lines = atlasText.split(/\r?\n/)
  const pages = []
  let prevBlank = true
  for (const raw of lines) {
    const trimmed = raw.trim()
    if (!trimmed) { prevBlank = true; continue }
    if (prevBlank && !trimmed.includes(':') && /\.(?:webp|png|jpe?g)$/i.test(trimmed)) {
      pages.push(trimmed)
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

function extractRawSpinesWithPython(skeletons, stageDir) {
  const pyCode = `
import os, sys, json, base64, struct, zipfile, UnityPy

data_root = sys.argv[1]
stage_dir = sys.argv[2]
targets = json.loads(sys.argv[3])

addr_root = os.path.join(data_root, 'APK资源', 'Addressables')
apk_dir = os.path.join(data_root, 'APK')
apks = sorted([f for f in os.listdir(apk_dir) if f.endswith('.apk')], reverse=True)
apk_path = os.path.join(apk_dir, apks[0])

catalog_files = [
    os.path.join(addr_root, 'catalog.cdn_20261126.json'),
    os.path.join(addr_root, 'catalog.cdn_20261120.json'),
    os.path.join(addr_root, 'catalog.device_20261120.json'),
    os.path.join(addr_root, 'catalog.device_20261119.json'),
    os.path.join(addr_root, 'catalog.device_20261113.json'),
    os.path.join(addr_root, 'catalog.json'),
]
disk_dirs = [
    os.path.join(addr_root, 'cdn_20261124', 'Android'),
    os.path.join(addr_root, 'device_20261113', 'Android'),
]

z = zipfile.ZipFile(apk_path)
apk_set = set(z.namelist())

def bundle_exists(bname):
    for d in disk_dirs:
        if os.path.exists(os.path.join(d, bname)):
            return True
    return ('assets/Android/Addressables/Android/' + bname) in apk_set

def read_bundle(bname):
    for d in disk_dirs:
        p = os.path.join(d, bname)
        if os.path.exists(p):
            return open(p, 'rb').read()
    zp = 'assets/Android/Addressables/Android/' + bname
    if zp in apk_set:
        return z.read(zp)
    return None

def parse_catalog_all(cat_path):
    cat = json.load(open(cat_path, encoding='utf8'))
    kd = base64.b64decode(cat['m_KeyDataString'])
    bk = base64.b64decode(cat['m_BucketDataString'])
    en = base64.b64decode(cat['m_EntryDataString'])
    ids = cat['m_InternalIds']

    def read_key(off):
        o = off; t = kd[o]; o += 1
        if t == 0:
            n = struct.unpack_from('<i', kd, o)[0]; o += 4
            return kd[o:o+n].decode('utf-8', 'replace')
        if t == 1: return struct.unpack_from('<i', kd, o)[0]
        if t == 2: return struct.unpack_from('<H', kd, o)[0]
        if t == 3: return kd[o]
        return None

    bo = 0
    nb = struct.unpack_from('<i', bk, bo)[0]; bo += 4
    buckets = []
    for _ in range(nb):
        keyoff = struct.unpack_from('<i', bk, bo)[0]; bo += 4
        cnt = struct.unpack_from('<i', bk, bo)[0]; bo += 4
        ents = list(struct.unpack_from('<%di' % cnt, bk, bo)); bo += 4 * cnt
        buckets.append((keyoff, ents))

    eo = 0
    ne = struct.unpack_from('<i', en, eo)[0]; eo += 4
    entries = [struct.unpack_from('<7i', en, eo + i*28) for i in range(ne)]

    by_skel = {}
    for keyoff, ents in buckets:
        k = read_key(keyoff)
        if not isinstance(k, str): continue
        lk = k.lower()
        if 'spine/model/mon/' not in lk: continue
        # extract folder segment after spine/model/mon/
        rest = lk.split('spine/model/mon/', 1)[1]
        sk_folder = rest.split('/', 1)[0]
        if not sk_folder: continue
        bset = set()
        for ei in ents:
            dep = entries[ei][2]
            if 0 <= dep < len(buckets):
                bk_key = read_key(buckets[dep][0])
                if isinstance(bk_key, str) and bk_key.endswith('.bundle'):
                    bset.add(bk_key.rsplit('/', 1)[-1])
                else:
                    for dei in buckets[dep][1]:
                        de = entries[dei]
                        if 0 <= de[0] < len(ids):
                            bid = ids[de[0]]
                            if isinstance(bid, str) and bid.endswith('.bundle'):
                                bset.add(bid.rsplit('/', 1)[-1])
        if bset:
            by_skel.setdefault(sk_folder, set()).update(bset)
    return by_skel

parsed_cats = []
for cf in catalog_files:
    if os.path.exists(cf):
        parsed_cats.append((os.path.basename(cf), parse_catalog_all(cf)))

ok_list = []
miss_list = []

for sk in targets:
    kl = sk.lower()
    chosen_bundles = None
    for cname, cmap in parsed_cats:
        cand = cmap.get(kl)
        if not cand: continue
        avail = [b for b in cand if bundle_exists(b)]
        if avail:
            chosen_bundles = avail
            break
    if not chosen_bundles:
        miss_list.append(sk)
        continue

    out_dir = os.path.join(stage_dir, sk)
    os.makedirs(out_dir, exist_ok=True)
    skels = {}
    atlases = {}
    got_tex = 0

    for bname in sorted(chosen_bundles):
        raw = read_bundle(bname)
        if not raw: continue
        env = UnityPy.load(raw)
        for o in env.objects:
            if o.type.name == 'TextAsset':
                d = o.read()
                nm = d.m_Name
                nml = nm.lower()
                sb = d.m_Script.encode('utf-8', 'surrogateescape') if isinstance(d.m_Script, str) else bytes(d.m_Script)
                if nml.endswith('.skel'):
                    skels[nml] = sb
                elif nml.endswith('.atlas'):
                    atlases[nml] = sb
            elif o.type.name == 'Texture2D':
                d = o.read()
                nm = d.m_Name
                img = d.image
                img.save(os.path.join(out_dir, nm + '.png'))
                got_tex += 1

    # 同目录可能混有召唤物/道具骨架（如 Mon_103 目录下同时存在 obj_mon103.atlas 与 Mon_103.atlas），
    # 必须按目标骨架名精确匹配，禁止盲目覆盖；无精确命中时才退回体积最大的候选。
    exact_skel = skels.get(f'{kl}.skel')
    if exact_skel is None and skels:
        exact_skel = max(skels.values(), key=len)
    exact_atlas = atlases.get(f'{kl}.atlas')
    if exact_atlas is None and atlases:
        exact_atlas = max(atlases.values(), key=len)

    got_skel = exact_skel is not None
    got_atlas = exact_atlas is not None
    if got_skel:
        open(os.path.join(out_dir, sk + '.skel'), 'wb').write(exact_skel)
    if got_atlas:
        open(os.path.join(out_dir, sk + '.atlas'), 'wb').write(exact_atlas)

    if got_skel and got_atlas and got_tex > 0:
        ok_list.append(sk)
    else:
        miss_list.append(f'{sk}(skel={got_skel},atlas={got_atlas},tex={got_tex})')

z.close()
print(json.dumps({'ok': ok_list, 'missing': miss_list}, ensure_ascii=False))
`
  const pyPath = path.join(stageDir, '_extract.py')
  fs.writeFileSync(pyPath, pyCode, 'utf8')
  const res = spawnSync('python', [pyPath, dataRoot, stageDir, JSON.stringify(skeletons)], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  })
  if (res.status !== 0) {
    throw new Error(`Python extraction failed:\n${res.stderr || res.stdout}`)
  }
  const lines = res.stdout.trim().split(/\r?\n/)
  return JSON.parse(lines[lines.length - 1])
}

async function main() {
  const { skeletons, reusedHero } = collectPhase1Skeletons()
  console.log(`🎯 第一期目标骨骼：需打包 ${skeletons.length} 套 + 复用角色包 ${reusedHero.length} 套 (${reusedHero.join(', ')})`)

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'syzg-creature-spines-'))
  try {
    const extracted = extractRawSpinesWithPython(skeletons, stageDir)
    console.log(`📦 提取完成：成功 ${extracted.ok.length} 套，缺失 ${extracted.missing.length} 套`)
    if (extracted.missing.length) {
      console.warn('   缺失清单:', extracted.missing.join(', '))
    }

    fs.mkdirSync(outRoot, { recursive: true })
    let totalRawBytes = 0
    let totalPackBytes = 0
    let packedCount = 0
    const skipped = []

    for (const skeletonName of extracted.ok) {
      const dir = path.join(stageDir, skeletonName)
      const files = fs.readdirSync(dir)
      const findFile = name => files.find(f => f.toLowerCase() === name.toLowerCase())
      const atlasFile = findFile(`${skeletonName}.atlas`)
      const skelFile = findFile(`${skeletonName}.skel`)
      if (!atlasFile || !skelFile) {
        skipped.push(`${skeletonName}:missing-atlas-or-skel`)
        continue
      }

      const rawAtlasText = fs.readFileSync(path.join(dir, atlasFile), 'utf8')
      const skelBytes = fs.readFileSync(path.join(dir, skelFile))
      // 校验 Spine 4.3 版本头
      const headStr = skelBytes.subarray(0, 32).toString('latin1')
      if (!headStr.includes('4.3.')) {
        skipped.push(`${skeletonName}:non-4.3(${headStr.replace(/[^\x20-\x7e]/g, '.')})`)
        continue
      }

      const origPages = parseAtlasPages(rawAtlasText)
      const pageMap = new Map()
      const pages = []
      let pageMissing = false
      for (const origName of origPages) {
        const matched = findFile(origName)
        if (!matched) {
          skipped.push(`${skeletonName}:missing-page-${origName}`)
          pageMissing = true
          break
        }
        const full = path.join(dir, matched)
        if (/\.png$/i.test(origName)) {
          const webpName = origName.replace(/\.png$/i, '.webp')
          const webpBuf = await sharp(full).webp({ quality: 90, alphaQuality: 100 }).toBuffer()
          pageMap.set(origName, webpName)
          pages.push({ name: webpName, mime: 'image/webp', data: webpBuf })
        } else {
          pages.push({ name: origName, mime: 'application/octet-stream', data: fs.readFileSync(full) })
        }
      }
      if (pageMissing) continue

      const atlasText = rewriteAtlasPages(rawAtlasText, pageMap)
      const hash = crypto.createHash('sha256').update(skeletonName).update(skelBytes).digest()
      const salt = hash.readUInt32LE(0)
      const packed = encodeSpineBundle({ atlas: atlasText, skeleton: skelBytes, binary: true, pages, salt })
      const decoded = decodeSpineBundle(packed)
      if (
        decoded.atlasText !== atlasText ||
        decoded.skeletonBytes.byteLength !== skelBytes.byteLength ||
        decoded.pages.size !== pages.length
      ) {
        throw new Error(`Round-trip verification failed for ${skeletonName}`)
      }

      fs.writeFileSync(path.join(outRoot, `${skeletonName}.sbp`), packed)
      totalRawBytes += Buffer.byteLength(atlasText, 'utf8') + skelBytes.byteLength + pages.reduce((s, p) => s + p.data.byteLength, 0)
      totalPackBytes += packed.byteLength
      packedCount++
    }

    console.log(`✅ 打包完成：${packedCount} 套生物 4.3 骨骼 → ${path.relative(projectRoot, outRoot)}`)
    console.log(`   原始(含WebP): ${(totalRawBytes / 1024 / 1024).toFixed(2)} MB → 打包后: ${(totalPackBytes / 1024 / 1024).toFixed(2)} MB`)
    if (skipped.length) console.warn('   跳过:', skipped.join(', '))
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true })
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
