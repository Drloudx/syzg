import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitTextWithLinks } from '../../src/utils/commentLinks.js'

test('自动识别 http / https 链接并保留前后纯文本', () => {
  const parts = splitTextWithLinks('攻略见 https://syzgwiki.top/#/damage 与 http://example.com/a?b=1 谢谢')
  assert.deepEqual(parts, [
    { type: 'text', text: '攻略见 ' },
    { type: 'link', text: 'https://syzgwiki.top/#/damage', href: 'https://syzgwiki.top/#/damage' },
    { type: 'text', text: ' 与 ' },
    { type: 'link', text: 'http://example.com/a?b=1', href: 'http://example.com/a?b=1' },
    { type: 'text', text: ' 谢谢' }
  ])
})

test('剥离网址末尾的中英文标点，但不破坏成对括号', () => {
  const cn = splitTextWithLinks('看这里（https://syzgwiki.top/guide）。')
  assert.deepEqual(cn, [
    { type: 'text', text: '看这里（' },
    { type: 'link', text: 'https://syzgwiki.top/guide', href: 'https://syzgwiki.top/guide' },
    { type: 'text', text: '）。' }
  ])

  const wiki = splitTextWithLinks('参考 (https://en.wikipedia.org/wiki/Song_(game))!')
  assert.deepEqual(wiki, [
    { type: 'text', text: '参考 (' },
    { type: 'link', text: 'https://en.wikipedia.org/wiki/Song_(game)', href: 'https://en.wikipedia.org/wiki/Song_(game)' },
    { type: 'text', text: ')!' }
  ])
})

test('绝不识别非 http/https 危险协议（javascript:/data:）', () => {
  const parts = splitTextWithLinks('不要点 javascript:alert(1) 或 data:text/html,hi')
  assert.deepEqual(parts, [
    { type: 'text', text: '不要点 javascript:alert(1) 或 data:text/html,hi' }
  ])
})

test('无链接或空字符串安全返回', () => {
  assert.deepEqual(splitTextWithLinks(''), [])
  assert.deepEqual(splitTextWithLinks('纯文本评论'), [{ type: 'text', text: '纯文本评论' }])
})
