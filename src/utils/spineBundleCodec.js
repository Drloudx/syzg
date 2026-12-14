/**
 * SYZG Spine Bundle Pack (.sbp) 编解码器（纯内存混淆，无外部依赖，Node 与浏览器通用）。
 *
 * 将单个角色骨架的 `.atlas` + `.skel/.json` + 贴图页打包为单个二进制 `.sbp`：
 *   [0..3]   Magic: "SYZP" (0x53 0x59 0x5A 0x50)
 *   [4]      Version: 1
 *   [5]      Flags: bit0 = 1 表示二进制 .skel，0 表示 JSON
 *   [6..9]   Salt: Uint32LE 随机盐（每个包独立，避免特征字节复现）
 *   [10..13] MetaLen: Uint32LE 元数据 JSON 字节长
 *   [14..]   滚动密钥流混淆后的 [metaJSON][atlasBytes][skelBytes][page0Bytes...]
 *
 * 目标：F12 Network 只见单个不透明 `.sbp` 二进制请求，无法直接另存为 `.skel/.atlas/.webp`
 * 拖入 Spine Viewer；前端加载后仅在内存解码并立即释放临时 ObjectURL。
 */

const MAGIC = [0x53, 0x59, 0x5a, 0x50] // "SYZP"
const FORMAT_VERSION = 1
const HEADER_SIZE = 14
const KEY_SEED = 0x9e3779b1

/** 基于 salt 生成轻量确定性字节流并对 buf 原地异或/位移混淆（对称可逆，~0.4ms / 500KB）。 */
function applyKeystream(bytes, salt, encode) {
  let state = ((salt ^ KEY_SEED) >>> 0) || 0x6d2b79f5
  for (let i = 0; i < bytes.length; i++) {
    // xorshift32
    state ^= (state << 13) >>> 0
    state ^= (state >>> 17) >>> 0
    state ^= (state << 5) >>> 0
    const mask = (state ^ ((i * 31) & 0xff)) & 0xff
    const rot = (state >>> 29) & 7
    if (encode) {
      const x = bytes[i] ^ mask
      bytes[i] = ((x << rot) | (x >>> (8 - rot))) & 0xff
    } else {
      const b = bytes[i]
      const unrot = ((b >>> rot) | (b << (8 - rot))) & 0xff
      bytes[i] = unrot ^ mask
    }
  }
}

/**
 * 打包为 `.sbp` 二进制。
 * @param {object} input
 * @param {string|Uint8Array} input.atlas
 * @param {Uint8Array} input.skeleton
 * @param {boolean} [input.binary=true]
 * @param {Array<{ name: string, mime: string, data: Uint8Array }>} input.pages
 * @param {number} [input.salt] 可选固定盐（用于测试可复现）
 * @returns {Uint8Array}
 */
export function encodeSpineBundle({ atlas, skeleton, binary = true, pages = [], salt }) {
  const encoder = new TextEncoder()
  const atlasBytes = typeof atlas === 'string' ? encoder.encode(atlas) : new Uint8Array(atlas)
  const skelBytes = new Uint8Array(skeleton)
  const pageList = pages.map(p => ({
    name: String(p.name),
    mime: String(p.mime || 'image/webp'),
    data: new Uint8Array(p.data)
  }))

  const meta = {
    atlasLen: atlasBytes.byteLength,
    skelLen: skelBytes.byteLength,
    pages: pageList.map(p => ({ name: p.name, mime: p.mime, len: p.data.byteLength }))
  }
  const metaBytes = encoder.encode(JSON.stringify(meta))

  let payloadLen = metaBytes.byteLength + atlasBytes.byteLength + skelBytes.byteLength
  for (const p of pageList) payloadLen += p.data.byteLength

  const out = new Uint8Array(HEADER_SIZE + payloadLen)
  out[0] = MAGIC[0]
  out[1] = MAGIC[1]
  out[2] = MAGIC[2]
  out[3] = MAGIC[3]
  out[4] = FORMAT_VERSION
  out[5] = binary ? 1 : 0

  const effectiveSalt = Number.isInteger(salt)
    ? (salt >>> 0)
    : (((Math.random() * 0xffffffff) >>> 0) ^ (payloadLen * 2654435761)) >>> 0
  const view = new DataView(out.buffer, out.byteOffset, out.byteLength)
  view.setUint32(6, effectiveSalt, true)
  view.setUint32(10, metaBytes.byteLength, true)

  const payload = out.subarray(HEADER_SIZE)
  let offset = 0
  payload.set(metaBytes, offset); offset += metaBytes.byteLength
  payload.set(atlasBytes, offset); offset += atlasBytes.byteLength
  payload.set(skelBytes, offset); offset += skelBytes.byteLength
  for (const p of pageList) {
    payload.set(p.data, offset)
    offset += p.data.byteLength
  }

  applyKeystream(payload, effectiveSalt, true)
  return out
}

/**
 * 内存解包 `.sbp` 二进制。
 * @param {ArrayBuffer|Uint8Array} raw
 * @returns {{ binary: boolean, atlasText: string, skeletonBytes: Uint8Array, pages: Map<string, { mime: string, bytes: Uint8Array }> }}
 */
export function decodeSpineBundle(raw) {
  const input = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
  if (input.byteLength < HEADER_SIZE) {
    throw new Error('无效的骨骼包：长度不足')
  }
  if (input[0] !== MAGIC[0] || input[1] !== MAGIC[1] || input[2] !== MAGIC[2] || input[3] !== MAGIC[3]) {
    throw new Error('无效的骨骼包：文件头不匹配')
  }
  const version = input[4]
  if (version !== FORMAT_VERSION) {
    throw new Error(`不支持的骨骼包版本：${version}`)
  }
  const binary = (input[5] & 1) === 1
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength)
  const salt = view.getUint32(6, true)
  const metaLen = view.getUint32(10, true)

  const payload = new Uint8Array(input.subarray(HEADER_SIZE))
  if (metaLen === 0 || metaLen > payload.byteLength) {
    throw new Error('无效的骨骼包：元数据长度越界')
  }
  applyKeystream(payload, salt, false)

  const decoder = new TextDecoder('utf-8')
  const meta = JSON.parse(decoder.decode(payload.subarray(0, metaLen)))
  let offset = metaLen
  const atlasText = decoder.decode(payload.subarray(offset, offset + meta.atlasLen))
  offset += meta.atlasLen
  const skeletonBytes = payload.slice(offset, offset + meta.skelLen)
  offset += meta.skelLen

  const pages = new Map()
  for (const p of meta.pages || []) {
    const pageBytes = payload.slice(offset, offset + p.len)
    offset += p.len
    pages.set(p.name, { mime: p.mime || 'image/webp', bytes: pageBytes })
  }

  return { binary, atlasText, skeletonBytes, pages }
}
