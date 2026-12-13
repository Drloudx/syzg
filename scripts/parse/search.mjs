/**
 * 搜索索引 + 物品来源 预解析（新风格，替代原 scripts/clean-data.js）
 * 产物：parsed/search-index.json（全局搜索，覆盖 角色/物品/装备/魔物/魔物蛋/成就/料理/怪物/任务/事件/探索/兑换/隐藏宝箱）、
 *       parsed/item-sources.json（物品来源）、src/types/data-types.d.ts
 * 依赖：pvp/hidden 来源表 + 隐藏宝箱列表（由 pvp.mjs / hidden-rewards.mjs 先行构建后传入；
 *       独立运行（node scripts/parse/search.mjs）时从磁盘已有产物读取）
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { buildSearchData } from '../../src/utils/searchData.js'
import { buildRunesFile } from './runes.mjs'
import { buildGachaFile } from './gacha.mjs'
import { buildDungeonsFiles } from './dungeons.mjs'
import { readJson, parsedDir } from './shared.mjs'

function readOptionalParsed(file, fallback = null) {
  const target = join(parsedDir, file)
  if (!existsSync(target)) return fallback
  try {
    return JSON.parse(readFileSync(target, 'utf8'))
  } catch {
    return fallback
  }
}

export function build(deps = {}) {
  const {
    pvpSources = {},
    hiddenSources = {},
    hiddenList = [],
    dungeonSources = buildDungeonsFiles().deps.dungeonSources,
    dungeonsJson = (deps.dungeonsJson || readJson('parsed/dungeons.json')),
    chaptersJson = (deps.chaptersJson || readJson('parsed/chapters.json')),
    glossaryJson = (deps.glossaryJson || readJson('parsed/glossary.json')),
    heroesJson = (deps.heroesJson || readOptionalParsed('heroes.json')),
    petsJson = (deps.petsJson || readOptionalParsed('pets.json')),
    relicsJson = (deps.relicsJson || readOptionalParsed('relics.json')),
    runesJson = (deps.runesJson || readOptionalParsed('runes.json')),
    towerJson = (deps.towerJson || readOptionalParsed('tower.json')),
    activityDungeonsJson = (deps.activityDungeonsJson || readOptionalParsed('activity-dungeons.json')),
    freightJson = (deps.freightJson || readOptionalParsed('freight.json')),
    dailyJson = (deps.dailyJson || readOptionalParsed('daily.json')),
    adventureDiaryJson = (deps.adventureDiaryJson || readOptionalParsed('adventure-diary.json')),
    activitiesJson = (deps.activitiesJson || readOptionalParsed('activities.json')),
    parsedExchangeJson = (deps.parsedExchangeJson || readOptionalParsed('parsed-exchange.json'))
  } = deps
  const result = buildSearchData({
    runeSources: buildRunesFile().data.sources,
    gachaData: buildGachaFile().data,
    consumeJson: readJson('consume.json'),
    conditionJson: readJson('condition.json'),
    equipGroupJson: readJson('equip/equipGroup.json'),
    dailyWorkJson: readJson('dailyWork.json'),
    towerJson: readJson('tower.json'),
    equipDecJson: readJson('equipDec.json'),
    equipQualityUpgradeJson: readJson('equipQualityUpgrade.json'),
    heroJson: readJson('hero/hero.json'),
    heroMailJson: readJson('heroMail.json'),
    itemJson: readJson('item.json'),
    monJson: readJson('mon.json'),
    fileMonJson: readJson('fileMon.json'),
    petJson: readJson('pet.json'),
    achievementJson: readJson('achievement.json'),
    rewardJson: readJson('reward.json'),
    menuJson: readJson('menu.json'),
    buffJson: readJson('buff.json'),
    gameSettingJson: readJson('gameSetting.json'),
    homeItemJson: readJson('homeItem.json'),
    taskJson: readJson('task.json'),
    randomEventInfoJson: readJson('randomEventInfo.json'),
    randomEventAreaJson: readJson('randomEventArea.json'),
    exploreAreaJson: readJson('exploreArea.json'),
    itemExchangeJson: readJson('itemExchange.json'),
    shopJson: readJson('shop.json'),
    generalJson: readJson('general.json'),
    packDisplayJson: readJson('packDisplay.json'),
    packChargeJson: readJson('packCharge.json'),
    packInfoJson: readJson('packInfo.json'),
    relicDungeonInfoJson: readJson('relicDungeonInfo.json'),
    relicDungeonEventsJson: readJson('relicDungeonEvents.json'),
    activityListJson: readJson('activityList.json'),
    activityDailyJson: readJson('activityDaily.json'),
    homeLevelJson: readJson('homeLevel.json'),
    campResearchJson: readJson('campResearch.json'),
    fileGatherJson: readJson('fileGather.json'),
    roomCollectJson: readJson('roomCollect.json'),
    roomCollectTypeJson: readJson('roomCollectType.json'),
    roomJson: readJson('room.json'),
    levelRoomJson: readJson('levelRoom.json'),
    areaJson: readJson('area.json'),
    plantJson: readJson('plant.json'),
    levelStageJson: readJson('levelStage.json'),
    battleJson: readJson('battle.json'),
    playerInitJson: readJson('playerInit.json'),
    dungeonsJson,
    chaptersJson,
    glossaryJson,
    heroesJson,
    petsJson,
    relicsJson,
    runesJson,
    parsedTowerJson: towerJson,
    activityDungeonsJson,
    freightJson,
    dailyJson,
    adventureDiaryJson,
    activitiesJson,
    parsedExchangeJson,
    pvpSources,
    hiddenSources,
    hiddenList,
    dungeonSources
  })
  return {
    files: [
      { file: 'parsed/search-index.json', data: result.searchIndex },
      { file: 'parsed/item-sources.json', data: result.itemSources }
    ]
  }
}

// ---------- 独立运行：npm run search:update（只重建搜索索引/来源文件） ----------

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  const out = build({
    pvpSources: readOptionalParsed('parsed-pvp-sources.json', {}),
    hiddenSources: readOptionalParsed('parsed-hidden-sources.json', {}),
    hiddenList: readOptionalParsed('parsed-hidden.json', [])
  })
  if (!existsSync(parsedDir)) mkdirSync(parsedDir, { recursive: true })
  for (const { file, data } of out.files) {
    writeFileSync(join(parsedDir, file.replace('parsed/', '')), JSON.stringify(data), 'utf8')
    console.log(`  ✓ ${file}（${Math.round(Buffer.byteLength(JSON.stringify(data)) / 1024)}KB）`)
  }
  console.log('✅ 全局搜索索引已更新（覆盖 角色/物品/家具/装备/魔物/魔物蛋/遗器/符石/神匠之塔/活动副本/货运站/日常计划/皮肤/成就/料理/怪物/任务/事件/探索/兑换/隐藏宝箱/属性研究/营地升级/词条）')
}
