/**
 * 冒险日记汇总预解析：public/data/parsed/adventure-diary.json
 * 整合 `diary.json`（主线章节 / 支线章节 / 词条 / 书籍）、`fileCg.json`（剧情 CG）
 * 与 `tipBoard.json`（区域告示板，关联 `task.json` 委托任务名称）。
 *
 * 防剧透边界（仅开放序章~第三章）：
 *   - 主线：保留 RJC0~RJC3（序章~第三章），排除 第四章：黑森林（RJC4*）与 第五章：霜烬平原（RJC5*）；
 *   - 支线：保留 RJS0~RJS3（共 32 条），排除 RJS4* / RJS5*；
 *   - 词条（47 条）与书籍（14 本）均为序章~第三章开放内容，完整保留；
 *   - 剧情 CG：保留前 13 组（EVCG001~EVCG012 + EVCG017），排除 EVCG013~EVCG016；
 *   - 告示板：3 块区域告示板（驿站住民区 / 巴诺姆村 / 魔爪湖，共 32 条）。
 *
 * 注意：原有 `scripts/parse/runtime-tables.mjs` 透传的 `parsed/diary.json` 保持原样不变。
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { publicDataDir, readJson } from './shared.mjs'

const CHAPTER_LABELS = {
  0: '序章：求生者草原',
  1: '第一章：秋日荒野',
  2: '第二章：索利德山地',
  3: '第三章：魔爪湖畔'
}

const BOARD_CHAPTER_META = {
  c1_tipBoard: { chapterCode: 'c1', chapterLabel: '第一章：秋日荒野' },
  c2_tipBoard: { chapterCode: 'c2', chapterLabel: '第二章：索利德山地' },
  c3_tipBoard: { chapterCode: 'c3', chapterLabel: '第三章：魔爪湖畔' }
}

const SPOILER_CG_PREFIXES = ['EVCG013', 'EVCG014', 'EVCG015', 'EVCG016']

function publicAssetExists(relPath) {
  if (!relPath) return false
  return existsSync(join(publicDataDir, '..', relPath.replace(/^\//, '')))
}

function cleanExcerpt(text, maxLen = 78) {
  const flat = String(text || '')
    .replace(/[\u3000\s]+/g, ' ')
    .trim()
  if (flat.length <= maxLen) return flat
  return `${flat.slice(0, maxLen).trim()}…`
}

function normalizeParts(content = []) {
  return (Array.isArray(content) ? content : [])
    .map((part, idx) => ({
      index: idx + 1,
      unlockCondition: String(part?.unlockCondition || '').trim(),
      text: String(part?.text || '').replace(/^\u3000+/, '').replace(/\n\u3000+/g, '\n').trim()
    }))
    .filter(part => part.text)
}

function isSpoilerCg(entry) {
  const cond = String(entry?.unlockCondition || '')
  const imgs = Array.isArray(entry?.unlockImg) ? entry.unlockImg.map(String) : []
  return SPOILER_CG_PREFIXES.some(prefix => cond.startsWith(prefix) || imgs.some(img => img.startsWith(prefix)))
}

function deriveCgId(entry, fallbackOrder) {
  const firstImg = String(entry?.unlockImg?.[0] || '').trim()
  const match = /^([A-Za-z]+\d+)/.exec(firstImg)
  if (match) return match[1].toLowerCase()
  const condMatch = /^([A-Za-z]+\d+)/.exec(String(entry?.unlockCondition || ''))
  if (condMatch) return condMatch[1].toLowerCase()
  return `cg_${fallbackOrder}`
}

export function buildDiaryFile(deps = {}) {
  const diaryJson = deps.diaryJson || readJson('diary.json')
  const fileCgJson = deps.fileCgJson || readJson('fileCg.json')
  const tipBoardJson = deps.tipBoardJson || readJson('tipBoard.json')
  const taskJson = deps.taskJson || readJson('task.json')
  const taskMap = taskJson?.datas || taskJson || {}
  const checkExists = typeof deps.assetExists === 'function' ? deps.assetExists : publicAssetExists

  // 1. 主线章节（仅开放 RJC0~RJC3）
  const mainChapters = []
  for (const item of diaryJson?.taskMain || []) {
    const firstCond = String(item?.content?.[0]?.unlockCondition || '').trim()
    const match = /^RJC([0-3])/.exec(firstCond)
    if (!match) continue
    const chapterIndex = Number(match[1])
    mainChapters.push({
      id: `main_c${chapterIndex}`,
      chapterIndex,
      chapterCode: `c${chapterIndex}`,
      title: String(item.title || '').trim(),
      parts: normalizeParts(item.content)
    })
  }
  mainChapters.sort((a, b) => a.chapterIndex - b.chapterIndex)

  // 2. 支线章节（仅开放 RJS0~RJS3）
  const subStories = []
  for (const item of diaryJson?.taskSub || []) {
    const firstCond = String(item?.content?.[0]?.unlockCondition || '').trim()
    const match = /^RJS([0-3])/.exec(firstCond)
    if (!match) continue
    const chapterIndex = Number(match[1])
    const parts = normalizeParts(item.content)
    subStories.push({
      id: `sub_${firstCond.slice(0, 6).toLowerCase()}`,
      condKey: firstCond.slice(0, 6).toUpperCase(),
      chapterIndex,
      chapterCode: `c${chapterIndex}`,
      chapterLabel: CHAPTER_LABELS[chapterIndex] || '',
      title: String(item.title || '').trim(),
      parts,
      excerpt: cleanExcerpt(parts[0]?.text || '')
    })
  }
  subStories.sort((a, b) => (a.chapterIndex - b.chapterIndex) || a.condKey.localeCompare(b.condKey))

  // 3. 世界词条（全部 47 条）
  const words = (diaryJson?.word || []).map((item, idx) => {
    const parts = normalizeParts(item.content)
    return {
      id: `word_${String(idx + 1).padStart(2, '0')}`,
      title: String(item?.title || '').trim(),
      unlockCondition: parts[0]?.unlockCondition || '',
      text: parts.map(p => p.text).join('\n\n')
    }
  }).filter(w => w.title)

  // 4. 典籍书籍（全部 14 本）
  const books = (diaryJson?.book || []).map((item, idx) => {
    const parts = normalizeParts(item.content)
    return {
      id: `book_${String(idx + 1).padStart(2, '0')}`,
      title: String(item?.title || '').trim(),
      parts,
      excerpt: cleanExcerpt(parts[0]?.text || '', 90)
    }
  }).filter(b => b.title)

  // 5. 剧情 CG（仅开放前 13 组）
  const cgs = []
  let cgOrder = 0
  for (const entry of fileCgJson?.cgFile || []) {
    if (isSpoilerCg(entry)) continue
    cgOrder += 1
    const id = deriveCgId(entry, cgOrder)
    const titles = Array.isArray(entry.text) ? entry.text.map(t => String(t || '').trim()) : []
    const mainTitle = titles[0] || id
    const titleImgLower = String(entry.titleImg || '').trim().toLowerCase()
    const thumbPath = titleImgLower ? `/images/cg/${titleImgLower}.webp` : ''
    const thumb = checkExists(thumbPath) ? thumbPath : ''

    const frames = (Array.isArray(entry.unlockImg) ? entry.unlockImg : []).map((imgName, fIdx) => {
      const lower = String(imgName || '').trim().toLowerCase()
      const imagePath = `/images/cg/${lower}.webp`
      return {
        id: lower,
        label: titles[fIdx] && titles[fIdx] !== mainTitle ? titles[fIdx] : `画面 ${fIdx + 1}`,
        image: checkExists(imagePath) ? imagePath : ''
      }
    }).filter(frame => frame.image)

    const cgItem = {
      id,
      order: cgOrder,
      title: mainTitle,
      unlockCondition: String(entry.unlockCondition || '').trim(),
      thumb: thumb || frames[0]?.image || '',
      frames
    }

    // 针对存在男女主差分（_girl / _boy）的 CG 自动挂载切换视角
    if (titleImgLower.endsWith('_girl')) {
      const boyThumbPath = `/images/cg/${titleImgLower.replace(/_girl$/, '_boy')}.webp`
      const boyFrames = (Array.isArray(entry.unlockImg) ? entry.unlockImg : []).map((imgName, fIdx) => {
        const lower = String(imgName || '').trim().toLowerCase().replace(/_girl$/, '_boy')
        const imagePath = `/images/cg/${lower}.webp`
        return {
          id: lower,
          label: `画面 ${fIdx + 1}`,
          image: checkExists(imagePath) ? imagePath : ''
        }
      }).filter(frame => frame.image)

      if (boyFrames.length > 0) {
        cgItem.altGender = {
          primaryLabel: '女主视角',
          label: '男主视角',
          thumb: checkExists(boyThumbPath) ? boyThumbPath : boyFrames[0].image,
          frames: boyFrames
        }
      }
    }

    cgs.push(cgItem)
  }

  // 6. 告示板（3 块开放地区告示板）
  const boardDatas = tipBoardJson?.datas || tipBoardJson || {}
  const tipBoards = Object.values(boardDatas).map(board => {
    const id = String(board?.typeId || '').trim()
    const chapterMeta = BOARD_CHAPTER_META[id] || { chapterCode: '', chapterLabel: '' }
    const tips = (Array.isArray(board?.tips) ? board.tips : []).map((tip, idx) => {
      const taskId = String(tip?.beforeTask || '').trim()
      const linkedTask = taskId ? taskMap[taskId] : null
      return {
        id: `${id}_${idx + 1}`,
        title: String(tip?.title || '').trim(),
        content: String(tip?.content || '').trim(),
        sign: String(tip?.sign || '').trim(),
        taskId,
        taskName: String(linkedTask?.name || '').trim()
      }
    }).filter(tip => tip.title)

    return {
      id,
      name: String(board?.name || id).trim(),
      chapterCode: chapterMeta.chapterCode,
      chapterLabel: chapterMeta.chapterLabel,
      tips
    }
  }).filter(board => board.tips.length > 0)

  return {
    file: 'parsed/adventure-diary.json',
    data: {
      schemaVersion: 1,
      mainChapters,
      subStories,
      words,
      books,
      cgs,
      tipBoards
    }
  }
}
