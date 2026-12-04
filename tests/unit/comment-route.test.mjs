import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import test, { afterEach } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  clearPendingCommentLocate,
  consumePendingCommentLocate,
  hasPendingCommentLocate,
  pageNameOf,
  routeForPage,
  setPendingCommentLocate
} from '../../src/utils/commentRoute.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '../..')

/**
 * 从 commentApi.js 解析 COMMENT_PAGE_PREFIX 的值，避免导入 env.js（含 Vite import.meta.env）。
 * 这样只要日后往 COMMENT_PAGE_PREFIX 加了新页面但没在 commentRoute.js 配路由，本单测会直接失败。
 */
function readCommentPrefixes() {
  const src = readFileSync(resolve(ROOT, 'src/utils/commentApi.js'), 'utf8')
  const match = src.match(/export const COMMENT_PAGE_PREFIX\s*=\s*\{([\s\S]*?)\}/)
  assert.ok(match, '应在 commentApi.js 中找到 COMMENT_PAGE_PREFIX')
  const values = []
  for (const line of match[1].split('\n')) {
    const entry = line.match(/:\s*['"]([a-z_]+)['"]/)
    if (entry) values.push(entry[1])
  }
  assert.ok(values.length >= 10, `解析到的前缀数量异常: ${values.length}`)
  return values
}

afterEach(() => {
  clearPendingCommentLocate()
})

test('COMMENT_PAGE_PREFIX 的全部前缀都能映射到带实体参数的详情页路由', () => {
  const prefixes = readCommentPrefixes()
  for (const prefix of prefixes) {
    const url = routeForPage(`${prefix}:test_01`)
    assert.ok(
      url && url.includes('test_01') && url.includes('?'),
      `前缀 ${prefix} 应映射到带参数详情页路由，实际得到: "${url}"`
    )
  }
})

test('routeForPage 精确映射 site:general 与全部 10 种图鉴详情路由', () => {
  assert.equal(routeForPage('site:general'), '/discussions')
  assert.equal(routeForPage('site:general', 42), '/discussions?c=42')

  assert.equal(routeForPage('item:item_00010'), '/items?itemId=item_00010')
  assert.equal(routeForPage('hero:hero_019'), '/heroes?id=hero_019')
  assert.equal(routeForPage('pet:pet_005'), '/pets?id=pet_005')
  assert.equal(routeForPage('monster:mon_012_1'), '/monsters?id=mon_012_1')
  assert.equal(routeForPage('furniture:furn_008'), '/furniture?id=furn_008')
  assert.equal(routeForPage('task:task_101'), '/tasks?task=task_101')
  assert.equal(routeForPage('event:evt_03'), '/events?event=evt_03')
  assert.equal(routeForPage('explore:12'), '/events?tab=explore&explore=12')
  assert.equal(routeForPage('battle:b_0401'), '/dungeons?battle=b_0401')
  assert.equal(routeForPage('stage:s_01_03'), '/chapters?stage=s_01_03')
})

test('routeForPage 兜底：无实体 ID 退回列表页、特殊字符转义、未知前缀返回空串', () => {
  assert.equal(routeForPage('item:'), '/items')
  assert.equal(routeForPage('explore'), '/events?tab=explore')
  assert.equal(routeForPage('item:a&b=c'), '/items?itemId=a%26b%3Dc')
  assert.equal(routeForPage('unknown:123'), '')
  assert.equal(routeForPage(''), '')
  assert.equal(routeForPage(null), '')
})

test('pageNameOf 覆盖站内讨论区与全部 10 种图鉴前缀', () => {
  assert.equal(pageNameOf('site:general'), '站内讨论区')
  assert.equal(pageNameOf('item:item_00010'), '物品')
  assert.equal(pageNameOf('explore:12'), '探索')
  assert.equal(pageNameOf('battle:b_01'), '副本')
  assert.equal(pageNameOf('stage:s_01'), '关卡')
  assert.equal(pageNameOf('custom:1'), 'custom:1')
})

test('内存待定位状态：匹配消费、不误消费其它页面、过期自动失效', () => {
  setPendingCommentLocate('item:item_00010', 987, 5000, 1000)

  assert.equal(hasPendingCommentLocate('item:item_00010', 2000), true)
  assert.equal(hasPendingCommentLocate('hero:hero_019', 2000), false)

  // 其它页面不能误消费掉已有目标的定位态
  assert.equal(consumePendingCommentLocate('hero:hero_019', 2000), 0)
  assert.equal(hasPendingCommentLocate('item:item_00010', 2000), true)

  // 匹配后消费一次即清空
  assert.equal(consumePendingCommentLocate('item:item_00010', 3000), 987)
  assert.equal(consumePendingCommentLocate('item:item_00010', 3000), 0)
  assert.equal(hasPendingCommentLocate('item:item_00010', 3000), false)

  // 超过 TTL 自动过期
  setPendingCommentLocate('explore:12', 654, 1000, 10000)
  assert.equal(hasPendingCommentLocate('explore:12', 11001), false)
  assert.equal(consumePendingCommentLocate('explore:12', 11001), 0)
})
