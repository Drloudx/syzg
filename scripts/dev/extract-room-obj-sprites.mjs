/**
 * 从游戏数据源提取家具在场景中的真实摆放贴图（RoomObj）及原生像素尺寸（用于对齐游戏等距网格），
 * 输出 WebP 与 `_metrics.json` 到 `public/images/RoomObj/`。
 *
 * 规则：
 * - 路径统一来自 `scripts/dev/maintenance-paths.mjs`，不硬编码本地路径。
 * - 仅提取 `raw/homeItem.json` 经 `raw/roomObj.json` 精确关联到的 `viewData[dir].img` 精灵，
 *   不猜测命名、不改变 `BuildItem/` 的既有图标口径。
 *
 * 用法：
 *   node scripts/dev/extract-room-obj-sprites.mjs [--force]
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { dataRoot, projectRoot, rawRoot } from './maintenance-paths.mjs'

const FORCE = process.argv.includes('--force')
const outDir = path.join(projectRoot, 'public/images/RoomObj')
fs.mkdirSync(outDir, { recursive: true })

// 清理不再使用的旧版拼贴底板目录，避免残留无用资源
const oldStageDir = path.join(outDir, '_stage')
if (fs.existsSync(oldStageDir)) {
  fs.rmSync(oldStageDir, { recursive: true, force: true })
}

const rawHomeItem = JSON.parse(fs.readFileSync(path.join(rawRoot, 'homeItem.json'), 'utf8'))
const homeItems = Object.values(rawHomeItem.furniture || rawHomeItem.datas || rawHomeItem)
const rawRoomObj = JSON.parse(fs.readFileSync(path.join(rawRoot, 'roomObj.json'), 'utf8'))
const roomObjMap = rawRoomObj.datas || rawRoomObj.roomObj || rawRoomObj

// 收集所有 homeItem 皮肤在 roomObj.viewData 中启用的贴图 stem
const needed = new Map() // lowerStem -> { stem, rel, atlas }
for (const item of homeItems) {
  for (const skin of (item.skin || [])) {
    const obj = skin?.roomObj ? roomObjMap[skin.roomObj] : null
    if (!obj?.viewData) continue
    for (const dir of ['1', '2', '3', '4']) {
      const view = obj.viewData[dir]
      if (!view?.enable || !view.img) continue
      const stem = path.basename(view.img, path.extname(view.img))
      const key = stem.toLowerCase()
      if (!needed.has(key)) {
        needed.set(key, { stem, rel: view.img, atlas: obj.atlas || '' })
      }
    }
  }
}

const payload = {
  dataRoot,
  outDir,
  force: FORCE,
  maxSide: 560,
  quality: 84,
  needed: [...needed.values()]
}

const pyScript = `
import sys, os, json
from PIL import Image
import UnityPy
import UnityPy.export.SpriteHelper as SpriteHelper

_orig_get_image = SpriteHelper.get_image
_tex_cache = {}
def _cached_get_image(sprite, texture, alpha_texture):
  key = (id(sprite.assets_file), getattr(texture, 'path_id', 0), getattr(alpha_texture, 'path_id', 0) if alpha_texture else 0)
  if key not in _tex_cache:
    _tex_cache[key] = _orig_get_image(sprite, texture, alpha_texture)
  return _tex_cache[key]
SpriteHelper.get_image = _cached_get_image

cfg = json.loads(sys.stdin.read())
data_root = cfg['dataRoot']
out_dir = cfg['outDir']
force = cfg['force']
max_side = cfg['maxSide']
quality = cfg['quality']

needed_by_lower = {entry['stem'].lower(): entry for entry in cfg['needed']}
pending_extract = set()
pending_metrics = set(needed_by_lower.keys())
metrics = {}
skipped = 0

for low, entry in needed_by_lower.items():
  target = os.path.join(out_dir, entry['stem'] + '.webp')
  if os.path.exists(target) and not force:
    skipped += 1
  else:
    pending_extract.add(low)

def save_webp(img, target, limit):
  if img.mode != 'RGBA':
    img = img.convert('RGBA')
  w, h = img.size
  longest = max(w, h)
  if longest > limit:
    scale = limit / float(longest)
    img = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
  img.save(target, 'WEBP', quality=quality, method=4)

extracted_ab = 0
extracted_png = 0

# 1. 从 AssetBundle 读取原生尺寸（无需解码纹理）并按需提取缺失 WebP
ab_root = os.path.join(data_root, 'APK资源', 'AssetBundle', 'texture', 'spriteimage')
if os.path.isdir(ab_root):
  bundle_paths = []
  for rel in [
    os.path.join('room_assets', 'room_assets_obj_0.asset'),
    os.path.join('room_assets', 'room_assets_obj_1.asset'),
    os.path.join('c001', 'obj', 'c001_obj_0.asset'),
  ]:
    fp = os.path.join(ab_root, rel)
    if os.path.exists(fp):
      bundle_paths.append(fp)
  seen = set(bundle_paths)
  for root, dirs, files in os.walk(ab_root):
    for f in files:
      fl = f.lower()
      if not fl.endswith('.asset') or 'mask' in fl:
        continue
      if 'obj_0' in fl or 'obj_1' in fl or '_mesh0' in fl:
        fp = os.path.join(root, f)
        if fp not in seen:
          seen.add(fp)
          bundle_paths.append(fp)

  for bp in bundle_paths:
    if not pending_metrics and not pending_extract:
      break
    try:
      env = UnityPy.load(bp)
    except Exception:
      continue
    for obj in env.objects:
      if obj.type.name != 'Sprite':
        continue
      data = obj.read()
      name_low = (data.m_Name or '').lower()
      candidates = [name_low]
      if name_low.endswith('_mesh0'):
        candidates.append(name_low[:-6])
      hit_key = next((c for c in candidates if c in pending_metrics or c in pending_extract), None)
      if not hit_key:
        continue
      entry = needed_by_lower[hit_key]
      if hit_key in pending_metrics:
        rect = data.m_Rect
        ppu = float(getattr(data, 'm_PixelsToUnits', 100.0) or 100.0)
        # 统一折算为 100 PPU 下的原生逻辑像素宽高，供等距网格 1:1 对齐
        scale_ppu = 100.0 / ppu
        metrics[hit_key] = [round(rect.width * scale_ppu, 1), round(rect.height * scale_ppu, 1)]
        pending_metrics.discard(hit_key)
      if hit_key in pending_extract:
        target = os.path.join(out_dir, entry['stem'] + '.webp')
        save_webp(data.image, target, max_side)
        pending_extract.discard(hit_key)
        extracted_ab += 1
    _tex_cache.clear()

# 2. 剩余条目从散图补齐尺寸与 WebP
sp_root = os.path.join(data_root, '图片资源', '单图', 'texture', 'spriteimage')
if (pending_metrics or pending_extract) and os.path.isdir(sp_root):
  png_index = {}
  for root, dirs, files in os.walk(sp_root):
    for f in files:
      if f.lower().endswith('.png'):
        png_index[os.path.splitext(f)[0].lower()] = os.path.join(root, f)
  for key in list(pending_metrics | pending_extract):
    src = png_index.get(key)
    if not src:
      continue
    entry = needed_by_lower[key]
    with Image.open(src) as im:
      if key in pending_metrics:
        metrics[key] = [im.width, im.height]
        pending_metrics.discard(key)
      if key in pending_extract:
        target = os.path.join(out_dir, entry['stem'] + '.webp')
        save_webp(im, target, max_side)
        pending_extract.discard(key)
        extracted_png += 1

# 3. 若仍有缺失（如 Addressables CDN/设备包中的 cyyd_obj_0），按 catalog 补充扫描 Addressables/*/Android/*.bundle
addr_root = os.path.join(data_root, 'APK资源', 'Addressables')
if (pending_metrics or pending_extract) and os.path.isdir(addr_root):
  for root, dirs, files in os.walk(addr_root):
    if not pending_metrics and not pending_extract:
      break
    for f in files:
      if not f.endswith('.bundle'):
        continue
      fp = os.path.join(root, f)
      try:
        env = UnityPy.load(fp)
      except Exception:
        continue
      for obj in env.objects:
        if obj.type.name != 'Sprite':
          continue
        data = obj.read()
        name_low = (data.m_Name or '').lower()
        if name_low not in pending_metrics and name_low not in pending_extract:
          continue
        entry = needed_by_lower[name_low]
        if name_low in pending_metrics:
          rect = data.m_Rect
          ppu = float(getattr(data, 'm_PixelsToUnits', 100.0) or 100.0)
          scale_ppu = 100.0 / ppu
          metrics[name_low] = [round(rect.width * scale_ppu, 1), round(rect.height * scale_ppu, 1)]
          pending_metrics.discard(name_low)
        if name_low in pending_extract:
          target = os.path.join(out_dir, entry['stem'] + '.webp')
          save_webp(data.image, target, max_side)
          pending_extract.discard(name_low)
          extracted_ab += 1
      _tex_cache.clear()

# 写入排序后的确定性 _metrics.json（仅构建期由 scripts/parse/furniture.mjs 读取）
sorted_metrics = {k: metrics[k] for k in sorted(metrics.keys())}
with open(os.path.join(out_dir, '_metrics.json'), 'w', encoding='utf-8') as f:
  json.dump(sorted_metrics, f, ensure_ascii=False, separators=(',', ':'))

print(json.dumps({
  'totalNeeded': len(needed_by_lower),
  'metricsCount': len(sorted_metrics),
  'skipped': skipped,
  'extractedFromAB': extracted_ab,
  'extractedFromPng': extracted_png,
  'missing': sorted([needed_by_lower[k]['stem'] for k in pending_extract])
}, ensure_ascii=False, indent=2))
`

const output = execFileSync('python', ['-c', pyScript], {
  input: JSON.stringify(payload),
  encoding: 'utf8',
  maxBuffer: 50 * 1024 * 1024
})

console.log(output)
