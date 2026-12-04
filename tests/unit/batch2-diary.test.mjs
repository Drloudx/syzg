import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV_ROUTES, getGroupedNavRoutes } from '../../src/config/navRoutes.js'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

test('冒险日记导航紧跟成就查询之后，图标与路由配置完整', () => {
  const groups = getGroupedNavRoutes()
  const encyclopedia = groups.find(g => g.key === 'encyclopedia')
  assert.ok(encyclopedia, '应存在图鉴资料分组')

  const paths = encyclopedia.items.map(i => i.path)
  const achIdx = paths.indexOf('/achievement')
  const diaryIdx = paths.indexOf('/diary')
  assert.ok(achIdx >= 0 && diaryIdx === achIdx + 1, '冒险日记应紧跟在成就查询之后')

  const entry = NAV_ROUTES.find(r => r.path === '/diary')
  assert.ok(entry && entry.name === '冒险日记', 'NAV_ROUTES 应包含冒险日记')
  assert.ok(existsSync(join(repoRoot, 'public', entry.icon.replace(/^\//, ''))), `图标应存在: ${entry.icon}`)

  const routerFile = readFileSync(join(repoRoot, 'src/router/index.js'), 'utf8')
  assert.match(routerFile, /path:\s*'\/diary'/, 'router 应注册 /diary 路由')
})

test('adventure-diary.json 严格遵守序章~第三章防剧透边界且保留开放内容与 CG 资产', () => {
  // 确保既有透传产物 public/data/parsed/diary.json 未受破坏
  const rawPassThrough = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/diary.json'), 'utf8'))
  assert.ok(Array.isArray(rawPassThrough.taskMain) && rawPassThrough.taskMain.length >= 4, '原透传 diary.json 应完好保留')

  const data = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/adventure-diary.json'), 'utf8'))

  // 主线 4 章（序章~第三章），不含黑森林/霜烬平原
  assert.equal(data.mainChapters.length, 4, '主线应开放序章~第三章共 4 章')
  for (const ch of data.mainChapters) {
    assert.doesNotMatch(ch.title, /黑森林|霜烬平原/, '主线章节不得泄露第四/五章剧透')
  }

  // 支线 32 条（RJS0~RJS3），不含 RJS4*/RJS5*
  assert.equal(data.subStories.length, 32, '支线应开放序章~第三章共 32 篇')
  for (const sub of data.subStories) {
    assert.match(sub.condKey, /^RJS[0-3]/, `支线 ${sub.title} 必须属于序章~第三章`)
  }

  // 词条 47 条、书籍 14 本
  assert.equal(data.words.length, 47, '世界词条应完整保留 47 条')
  assert.ok(data.words.some(w => w.title === '深渊'), '不得误删开放词条「深渊」')
  assert.ok(data.words.some(w => w.title === '大书院'), '不得误删开放词条「大书院」')
  assert.equal(data.books.length, 14, '书籍应完整保留 14 本')

  // 剧情 CG 13 组，不含 EVCG013~016，全部图片真实存在且为 .webp
  assert.equal(data.cgs.length, 13, 'CG 应开放前 13 组')
  for (const cg of data.cgs) {
    assert.doesNotMatch(cg.id, /^evcg01[3-6]$/i, `不得包含未开放剧透 CG: ${cg.id}`)
    assert.match(cg.thumb, /^\/images\/cg\/.+\.webp$/, `CG 缩略图应为 webp: ${cg.thumb}`)
    assert.ok(existsSync(join(repoRoot, 'public', cg.thumb.replace(/^\//, ''))), `CG 缩略图文件应存在: ${cg.thumb}`)
    assert.ok(Array.isArray(cg.frames) && cg.frames.length > 0, `CG ${cg.title} 应有画面帧`)
    for (const frame of cg.frames) {
      assert.match(frame.image, /^\/images\/cg\/.+\.webp$/, `CG 大图应为 webp: ${frame.image}`)
      assert.ok(existsSync(join(repoRoot, 'public', frame.image.replace(/^\//, ''))), `CG 大图文件应存在: ${frame.image}`)
    }
    if (cg.altGender) {
      assert.ok(existsSync(join(repoRoot, 'public', cg.altGender.thumb.replace(/^\//, ''))), '双视角缩略图应存在')
      for (const frame of cg.altGender.frames) {
        assert.ok(existsSync(join(repoRoot, 'public', frame.image.replace(/^\//, ''))), `双视角大图应存在: ${frame.image}`)
      }
    }
  }

  // 告示板 3 块共 32 条
  assert.equal(data.tipBoards.length, 3, '应有 3 块开放地区告示板')
  const totalTips = data.tipBoards.reduce((sum, b) => sum + b.tips.length, 0)
  assert.equal(totalTips, 32, '3 块告示板应共 32 条告示')
})

test('search-index.json 包含冒险日记词条/章节/CG 索引', () => {
  const index = JSON.parse(readFileSync(join(repoRoot, 'public/data/parsed/search-index.json'), 'utf8'))
  const diaryEntries = index.filter(item => item.type === 'diary')
  assert.ok(diaryEntries.length >= 140, `search-index 应包含冒险日记各栏目条目，当前: ${diaryEntries.length}`)
  assert.ok(diaryEntries.some(e => e.diaryTab === 'cg' && e.name === '故事从坠落开始'), '应可搜到剧情 CG')
  assert.ok(diaryEntries.some(e => e.diaryTab === 'word' && e.name === '大书院'), '应可搜到世界词条')
})
