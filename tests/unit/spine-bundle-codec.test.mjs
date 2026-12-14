import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeSpineBundle, decodeSpineBundle } from '../../src/utils/spineBundleCodec.js'

test('spineBundleCodec 编解码往返一致且原始特征字节被混淆', () => {
  const atlas = 'Npc_049.webp\nsize:512,512\nformat:RGBA8888\n'
  const skeleton = new Uint8Array([0x07, 0x34, 0x2e, 0x30, 0x2e, 0x30, 0x39, 0xaa, 0xbb, 0xcc, 0x00, 0xff])
  const webpFake = new TextEncoder().encode('RIFF....WEBPVP8 fake-image-bytes')

  const packed = encodeSpineBundle({
    atlas,
    skeleton,
    binary: true,
    pages: [{ name: 'Npc_049.webp', mime: 'image/webp', data: webpFake }],
    salt: 0x12345678
  })

  // 混淆后包体内不应明文出现 atlas 文件名或 RIFF/WEBP 头
  const ascii = Buffer.from(packed).toString('latin1')
  assert.ok(!ascii.includes('Npc_049.webp'), '打包结果不应明文包含贴图名')
  assert.ok(!ascii.includes('WEBPVP8'), '打包结果不应明文包含 WEBP 头')
  assert.ok(!ascii.includes('4.0.09'), '打包结果不应明文包含 Spine 版本串')

  const decoded = decodeSpineBundle(packed)
  assert.equal(decoded.binary, true)
  assert.equal(decoded.atlasText, atlas)
  assert.deepEqual(decoded.skeletonBytes, skeleton)
  assert.equal(decoded.pages.size, 1)
  assert.equal(decoded.pages.get('Npc_049.webp').mime, 'image/webp')
  assert.deepEqual(decoded.pages.get('Npc_049.webp').bytes, webpFake)
})

test('spineBundleCodec 对非法文件头与截断数据抛错', () => {
  assert.throws(() => decodeSpineBundle(new Uint8Array([1, 2, 3])), /长度不足/)
  assert.throws(() => decodeSpineBundle(new Uint8Array(32)), /文件头不匹配/)
})
