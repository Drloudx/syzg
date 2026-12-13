/**
 * 一键数据预处理入口（新风格，全部模块化，无历史脚本残留）：
 *   1) 迁移后的遗留表：pvp → 场景宝箱 → 搜索索引+物品来源 → 装备词缀 → 兑换
 *   2) 页面级预解析：任务/角色/魔物/怪物/物品/料理/成就/事件/魔物蛋
 * 产物统一写入 public/data/parsed/（纯函数与浏览器端共用，展示结果一致）。
 *
 * 用法：
 *   node scripts/parse/index.mjs   （或 npm run data:build）
 * 随构建自动执行：npm run build = data:build + vite build
 */
import { mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parsedDir, rawDir, publicDataDir, sizeOf } from './shared.mjs'
import * as pvp from './pvp.mjs'
import * as hiddenRewards from './hidden-rewards.mjs'
import * as search from './search.mjs'
import * as affixes from './affixes.mjs'
import * as exchange from './exchange.mjs'
import { buildItemsFile } from './items.mjs'
import { buildRunesFile } from './runes.mjs'
import { buildFurnitureFile } from './furniture.mjs'
import { buildFacilitiesFile } from './facilities.mjs'
import { buildDialogSearchFile, buildTasksFile } from './tasks.mjs'
import { buildHeroesFile } from './heroes.mjs'
import { buildPetsFile } from './pets.mjs'
import { buildMonstersFile } from './monsters.mjs'
import { buildRecipesFile } from './recipes.mjs'
import { buildAchievementsFile } from './achievements.mjs'
import { buildEventsFile } from './events.mjs'
import { buildPetEggsFile } from './pet-eggs.mjs'
import { buildGlossaryFile } from './glossary.mjs'
import { buildGachaFile } from './gacha.mjs'
import { buildDungeonsFiles } from './dungeons.mjs'
import { buildChaptersFiles } from './chapters.mjs'
import { buildRelationsFile } from './relations.mjs'
import { buildFreightFile } from './freight.mjs'
import { buildDailyFile } from './daily.mjs'
import { buildTowerFile } from './tower.mjs'
import { buildRelicsFile } from './relics.mjs'
import { buildActivityDungeonsFile } from './activityDungeons.mjs'
import { buildChapterLockFile } from './chapter-lock-file.mjs'
import { buildSkinsFile } from './skins.mjs'
import { buildDiaryFile } from './diary.mjs'
import { buildActivitiesFile } from './activities.mjs'
import * as runtimeTables from './runtime-tables.mjs'

if (!existsSync(parsedDir)) {
  mkdirSync(parsedDir, { recursive: true })
}

// CI / 线上构建环境自适应：
// 若未包含 raw/ 原始表或原始表不完整，且 parsed 预解析数据已就绪，直接跳过构建
const hasRawData = (existsSync(rawDir) && existsSync(join(rawDir, 'reward.json'))) ||
  existsSync(join(publicDataDir, 'reward.json'))

if (!hasRawData) {
  if (existsSync(join(parsedDir, 'items.json'))) {
    console.log('\n[data:build] 检测到当前环境未包含 raw/ 原始表（CI/线上部署环境），且 public/data/parsed/ 预解析数据已就绪，跳过数据预处理，直接使用已有数据。\n')
    process.exit(0)
  } else {
    throw new Error('[data:build] 既未找到 raw/ 原始数据，public/data/parsed/ 也无预解析数据，无法完成构建。')
  }
}

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')
const TRANSIENT_WRITE_ERRORS = new Set(['EBUSY', 'EPERM', 'EACCES', 'UNKNOWN'])
const sleepSync = delay => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, delay)
const writeFileWithRetry = (target, content) => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      writeFileSync(target, content, 'utf8')
      return
    } catch (error) {
      if (attempt >= 7 || !TRANSIENT_WRITE_ERRORS.has(error?.code)) throw error
      sleepSync(80 * (attempt + 1))
    }
  }
}
const writeOutput = ({ file, data }) => {
  const relativeFile = file.replace(/\\/g, '/').replace(/^parsed\//, '')
  const target = join(parsedDir, ...relativeFile.split('/'))
  mkdirSync(dirname(target), { recursive: true })
  writeFileWithRetry(target, JSON.stringify(data))
  console.log(`  ✓ ${String(file).padEnd(34)} ${String(sizeOf(data)).padStart(6)} KB`)
}

// ---------- 1. 遗留表（已迁移为新风格模块；顺序敏感：pvp/宝箱来源先出，供 search 合并） ----------
console.log('\n── [legacy→new] pvp 奖励 ──')
const pvpOut = pvp.build()
pvpOut.files.forEach(writeOutput)

console.log('\n── [legacy→new] 场景宝箱（隐藏奖励） ──')
const hiddenOut = hiddenRewards.build()
hiddenOut.files.forEach(writeOutput)

console.log('\n── [legacy→new] 副本数据与来源 ──')
const dungeonOut = buildDungeonsFiles()
rmSync(join(parsedDir, 'dungeons'), { recursive: true, force: true })
dungeonOut.files.forEach(writeOutput)



console.log('\n── [legacy→new] 装备词缀 ──')
affixes.build().files.forEach(writeOutput)

console.log('\n── [legacy→new] 兑换数据 ──')
const exchangeOut = exchange.build()
exchangeOut.files.forEach(writeOutput)

console.log('\n── [runtime-tables] 运行时小表透传（raw → parsed） ──')
runtimeTables.build().files.forEach(writeOutput)

// ---------- 2. 页面级预解析（items 是 heroes/monsters 依赖表，必须先构建） ----------
const jobs = [
  { name: 'chapter-lock', build: () => buildChapterLockFile(), dependsOnItems: false },
  { name: 'items', build: () => buildItemsFile(), dependsOnItems: false },
  { name: 'runes', build: () => buildRunesFile(), dependsOnItems: false },
  { name: 'furniture', build: () => buildFurnitureFile(), dependsOnItems: false },
  { name: 'facilities', build: () => buildFacilitiesFile(), dependsOnItems: false },
  { name: 'tasks', build: () => buildTasksFile(), dependsOnItems: false },
  /*
   * 剧情全文搜索索引：依赖 tasks 产物（要知道每个任务引用了哪些 dialog）
   * 与 `public/data/taskDialogs/`（已裁剪的剧本副本，由 check-task-data.mjs 维护）。
   * 紧随 tasks 之后单独一步，方便在日志里看到它的大小。
   */
  { name: 'dialog-search', build: () => buildDialogSearchFile(taskData), dependsOnItems: false },
  { name: 'recipes', build: () => buildRecipesFile(), dependsOnItems: false },
  { name: 'achievements', build: () => buildAchievementsFile(), dependsOnItems: false },
  { name: 'events', build: () => buildEventsFile(), dependsOnItems: false },
  { name: 'pet-eggs', build: () => buildPetEggsFile(), dependsOnItems: false },
  { name: 'gacha', build: () => buildGachaFile(), dependsOnItems: false },
  { name: 'chapters', build: () => buildChaptersFiles(), dependsOnItems: false },
  { name: 'pets', build: () => buildPetsFile(), dependsOnItems: false },
  { name: 'heroes', build: () => buildHeroesFile(itemData), dependsOnItems: true },
  { name: 'monsters', build: () => buildMonstersFile(itemData), dependsOnItems: true },
  { name: 'glossary', build: () => buildGlossaryFile(monsterData, { heroes: heroData?.heroes, pets: petData?.pets }), dependsOnItems: false },
  { name: 'freight', build: () => buildFreightFile(), dependsOnItems: false },
  { name: 'daily', build: () => buildDailyFile(), dependsOnItems: false },
  { name: 'tower', build: () => buildTowerFile(), dependsOnItems: false },
  { name: 'relics', build: () => buildRelicsFile(), dependsOnItems: false },
  { name: 'activity-dungeons', build: () => buildActivityDungeonsFile(), dependsOnItems: false },
  { name: 'adventure-diary', build: () => buildDiaryFile(), dependsOnItems: false },
  { name: 'activities', build: () => buildActivitiesFile(activityDungeonsData), dependsOnItems: false }
]

console.log('\n── [page] 页面级预解析 ──')
let itemData = null
let taskData = null
let monsterData = null
let recipeData = null
let heroData = null
let petData = null
let adventureDiaryData = null
let activityDungeonsData = null
let activitiesData = null
for (const job of jobs) {
  if (job.dependsOnItems && !itemData) {
    throw new Error(`[scripts/parse] ${job.name} 依赖 items 产物，但 items 尚未构建`)
  }
  const startedAt = Date.now()
  const output = job.build()
  if (job.name === 'dungeons') rmSync(join(parsedDir, 'dungeons'), { recursive: true, force: true })
  if (job.name === 'chapters') rmSync(join(parsedDir, 'stages'), { recursive: true, force: true })
  if (job.name === 'monsters') {
    rmSync(join(parsedDir, 'monster-encounters'), { recursive: true, force: true })
    monsterData = output.files?.[0]?.data?.monsters || output.data?.monsters
  }
  if (job.name === 'items') itemData = output.data
  if (job.name === 'tasks') {
    rmSync(join(parsedDir, 'tasks'), { recursive: true, force: true })
    taskData = output.files?.[0]?.data || output.data
  }
  if (job.name === 'dialog-search') {
    rmSync(join(parsedDir, 'dialog-search'), { recursive: true, force: true })
  }
  if (job.name === 'recipes') recipeData = output.data
  // heroes 现在产出全量 + 拆分列表/邮件/单角色详情文件，写盘前先清旧目录避免孤立文件残留
  if (job.name === 'heroes') {
    rmSync(join(parsedDir, 'heroes'), { recursive: true, force: true })
    heroData = output.files?.[0]?.data || output.data
  }
  if (job.name === 'pets') petData = output.data
  if (job.name === 'adventure-diary') adventureDiaryData = output.data
  if (job.name === 'activity-dungeons') activityDungeonsData = output.data
  if (job.name === 'activities') activitiesData = output.data
  const files = output.files || [output]
  files.forEach(writeOutput)
  console.log(`                              (${Date.now() - startedAt}ms)`)
}

console.log('\n── [relations] 物品关联信息预解析 ──')
const relStartedAt = Date.now()
const relationsOut = buildRelationsFile({ itemData, recipeData, heroData, petData, monsterData })
writeOutput(relationsOut)
console.log(`                              (${Date.now() - relStartedAt}ms)`)

console.log('\n── [search] 搜索索引 + 物品来源 ──')
const searchStartedAt = Date.now()
const searchOut = search.build({
  pvpSources: pvpOut.deps.pvpSources,
  hiddenSources: hiddenOut.deps.hiddenSources,
  hiddenList: hiddenOut.deps.hiddenList,
  dungeonSources: dungeonOut.deps.dungeonSources,
  adventureDiaryJson: adventureDiaryData,
  activitiesJson: activitiesData,
  parsedExchangeJson: exchangeOut.files?.[0]?.data
})
searchOut.files.forEach(writeOutput)
console.log(`                              (${Date.now() - searchStartedAt}ms)`)

console.log('\n── [skins] 角色皮肤汇总 ──')
const skinsStartedAt = Date.now()
const skinsOut = buildSkinsFile({
  exchangeCategories: exchangeOut.files?.[0]?.data,
  itemSources: searchOut.files?.[1]?.data
})
writeOutput(skinsOut)
console.log(`                              (${Date.now() - skinsStartedAt}ms)`)

console.log('\n✅ 数据预处理完成，全部产物在 public/data/parsed/，可直接进行 vite build 发布。')
