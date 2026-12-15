/**
 * 物品/装备核心数据预解析：public/data/parsed/items.json
 * 对应浏览器端 src/utils/itemParser.js 的 buildItemData（同一纯函数）
 */
import { existsSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildItemData, splitItemDataBundle } from '../../src/utils/itemParser.js'
import { buildRegularFacilityRecipes, indexRegularFacilityRecipes } from '../../src/utils/facilityData.js'
import { repoRoot, readJson } from './shared.mjs'
import { loadSkinModelImages } from './skin-models.mjs'

const itemIconDir = join(dirname(fileURLToPath(import.meta.url)), '../../public/images/Common_ItemIcon')

function listAvailableRoomObjFiles() {
  const dir = join(repoRoot, 'public', 'images', 'RoomObj')
  if (!existsSync(dir)) return new Map()
  const files = new Map()
  for (const name of readdirSync(dir)) {
    if (!name.toLowerCase().endsWith('.webp')) continue
    files.set(name.slice(0, -5).toLowerCase(), name)
  }
  return files
}

export function buildItemsFile() {
  const maps = {
    itemRes: readJson('item.json'),
    settingRes: readJson('gameSetting.json'),
    lanRes: readJson('lan.json'),
    avatarRes: readJson('avatars.json'),
    rewardRes: readJson('reward.json'),
    enchantRes: readJson('equip/equipEnchant.json'),
    triggerRes: readJson('skillTrigger.json'),
    equipGroupRes: readJson('equip/equipGroup.json'),
    equipSuitRes: readJson('equip/equipSuit.json'),
    itemAffixesRes: readJson('parsed/itemAffixes.json'),
    equipGlobalRes: readJson('equip/装备符石数据对应表equipGlobalConfig.json'),
    homeLevelRes: readJson('homeLevel.json'),
    heroRes: readJson('hero/hero.json'),
    heroStarRes: readJson('hero/heroStar.json'),
    skinRes: readJson('skin.json'),
    plantRes: readJson('plant.json'),
    petRes: readJson('pet.json'),
    campResearchRes: readJson('campResearch.json'),
    homeItemRes: readJson('homeItem.json'),
    roomObjRes: readJson('roomObj.json'),
    availableRoomObjFiles: listAvailableRoomObjFiles(),
    itemExchangeRandomRes: readJson('itemExchangeRandom.json'),
    exchangeTeamRes: readJson('exchangeTeam.json'),
    consumeRes: readJson('consume.json'),
    formulaRes: readJson('formula.json'),
    playerInitRes: readJson('playerInit.json'),
    equipQualityUpgradeRes: readJson('equipQualityUpgrade.json'),
    itemExchangeRes: readJson('itemExchange.json')
  }
  maps.skinModelImages = loadSkinModelImages(maps.skinRes)
  const data = buildItemData(maps)
  const facilityRecipes = indexRegularFacilityRecipes(buildRegularFacilityRecipes(maps))
  for (const item of data.items || []) {
    if (facilityRecipes[item.typeId]) item.facilityCrafting = facilityRecipes[item.typeId]
    if ((item.useAction === 'unlockHomeItem' || item.useAction === 'unlockHomeItemSkin')) {
      const hasItemIcon = Boolean(item.img) && existsSync(join(itemIconDir, `${item.img}.webp`))
      if (!hasItemIcon) item.blueprintUseBuildIcon = true
    }
  }
  const { metaData, equipsData, listData, extraData } = splitItemDataBundle(data)
  return {
    data,
    files: [
      { file: 'parsed/items.json', data },
      { file: 'parsed/items-meta.json', data: metaData },
      { file: 'parsed/equips.json', data: equipsData },
      { file: 'parsed/items-list.json', data: listData },
      { file: 'parsed/items-extra.json', data: extraData }
    ]
  }
}
