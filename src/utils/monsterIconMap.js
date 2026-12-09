import { getImageUrl, handleImageFallback } from './env.js'
import { resolveModelPreviewPath } from './monsterModelMap.js'

/**
 * 怪物 ID 到头像资源名称映射表（全量 240 种怪物配置）
 * 头像文件统一保存在 public/images/HeadIconAtals/${icon}.webp
 */
export const MONSTER_ICON_MAP = {
  "013_eggs": "avatar_mon_013_eggs",
  "mon_072": "avatar_Mon_072",
  "3_2": "avatar_mon_003_2",
  "010": "avatar_Mon_010",
  "010crazy": "avatar_Mon_010",
  "011": "avatar_Mon_011",
  "011_tower1_40": "avatar_Mon_011",
  "011_1": "avatar_Mon_011",
  "011_2": "avatar_Mon_011",
  "012": "avatar_Mon_012",
  "012_elite": "avatar_Mon_012",
  "034": "avatar_Mon_034",
  "034_2": "avatar_Mon_034",
  "034_3": "avatar_Mon_034",
  "034_tower1_25": "avatar_Mon_034",
  "034_3s": "avatar_Mon_034",
  "034_4": "avatar_Mon_034",
  "034_5": "avatar_Mon_034",
  "002": "avatar_Mon_002",
  "013": "avatar_Mon_013",
  "013_crazy": "avatar_Mon_013",
  "013_elite": "avatar_Mon_013",
  "013_tower1_15": "avatar_Mon_013",
  "013_testStun": "avatar_Mon_013",
  "035": "avatar_Mon_035",
  "003": "avatar_mon_003",
  "003_tower1_40": "avatar_mon_003",
  "003_c00": "avatar_mon_003",
  "014": "avatar_Mon_014",
  "014_elite": "avatar_Mon_014",
  "036": "avatar_Mon_036",
  "036_fenLie": "avatar_Mon_036",
  "036_elite": "avatar_Mon_036",
  "037": "avatar_Mon_037",
  "037crazy": "avatar_Mon_037",
  "037_elite": "avatar_Mon_037",
  "038": "avatar_Mon_038",
  "039": "avatar_Mon_039",
  "004": "avatar_Mon_004",
  "016_s": "avatar_Mon_016",
  "006": "avatar_Mon_006",
  "006_s": "avatar_Mon_006",
  "003_egg": "avatar_mon_003_egg",
  "007": "avatar_Mon_007",
  "007crazy": "avatar_Mon_007",
  "007_elite": "avatar_Mon_007",
  "008": "avatar_Mon_008",
  "008crazy": "avatar_Mon_008",
  "008_elite": "avatar_Mon_008",
  "012_1": "avatar_Mon_012",
  "009": "avatar_Mon_009",
  "009crazy": "avatar_Mon_009",
  "009_fenLie": "avatar_Mon_009",
  "013_baby": "avatar_Mon_013_baby",
  "013_egg": "avatar_mon_013_egg",
  "040": "avatar_Mon_040",
  "040_elite": "avatar_Mon_040",
  "040_1": "avatar_Mon_040",
  "040_2": "avatar_Mon_040",
  "041": "avatar_Mon_041",
  "042": "avatar_Mon_042",
  "042_tower1_35": "avatar_Mon_042",
  "042_tower1_70": "avatar_Mon_042",
  "042_2": "avatar_Mon_042",
  "042_1": "avatar_Mon_042",
  "muzhuang": "avatar_Mon_007",
  "muzhuang2": "avatar_Mon_007",
  "muzhuang2_yuan": "avatar_Mon_007",
  "muzhuang3": "avatar_Mon_069",
  "daoCaoRen": "avatar_muzhuang",
  "049": "avatar_Mon_049",
  "049_elite": "avatar_Mon_049",
  "050": "avatar_Mon_050",
  "050_elite": "avatar_Mon_050",
  "046": "avatar_Mon_046",
  "046_elite": "avatar_Mon_046",
  "045": "avatar_Mon_045",
  "045_elite": "avatar_Mon_045",
  "047": "avatar_Mon_047",
  "047_tower1_60": "avatar_Mon_047",
  "055": "avatar_Mon_055",
  "055_tower1_50": "avatar_Mon_055",
  "055_tower1_75": "avatar_Mon_055",
  "hero029_1": "avatar_Mon_044",
  "hero029_2": "avatar_Mon_029_11",
  "051": "avatar_Mon_051",
  "051_tower1_55": "avatar_Mon_051",
  "051_1": "avatar_Mon_051",
  "052": "avatar_Mon_052",
  "052_tower1_30": "avatar_Mon_052",
  "052_1": "avatar_Mon_052",
  "052_2": "avatar_Mon_052",
  "053": "avatar_Mon_053",
  "053_elite": "avatar_Mon_053",
  "054": "avatar_Mon_054",
  "054_tower1_45": "avatar_Mon_054",
  "054_1": "avatar_Mon_054",
  "056_1": "avatar_Mon_056_1",
  "056_1_h": "avatar_Mon_056_1",
  "056_1_rf": "avatar_Mon_056_1",
  "056_1_srb": "avatar_Mon_056_1",
  "056_2": "avatar_Mon_056_2",
  "056_2_h": "avatar_Mon_056_2",
  "056_2_rf": "avatar_Mon_056_2",
  "056_2_srb": "avatar_Mon_056_2",
  "056_3": "avatar_Mon_056_3",
  "056_3_rf": "avatar_Mon_056_3",
  "056_3_srbBoos": "avatar_Mon_056_3",
  "056_4": "avatar_Mon_056_4",
  "056_4_h": "avatar_Mon_056_4",
  "056_4_rf": "avatar_Mon_056_4",
  "056_4_srb": "avatar_Mon_056_4",
  "056_5": "avatar_Mon_056_5",
  "056_5_shd": "avatar_Mon_056_5",
  "056_5_rfBoos": "avatar_Mon_056_5",
  "056_5_elite": "avatar_Mon_056_5",
  "056_marco": "avatar_Mon_056_5",
  "057_1": "avatar_Mon_057_1",
  "057_2": "avatar_Mon_057_2",
  "hero005_npc": "at005_0",
  "hero_045_npc": "at045_0",
  "hero015_npc": "at015_0",
  "hero050_npc": "at050_0",
  "hero023_npc": "at023_0",
  "hero026_1": "avatar_Mon_055",
  "zhalan001": "avatar_obj_000700_01",
  "scfx_hiddenMon": "avatar_obj_000700_01",
  "duncizhalan001": "avatar_obj_000700_07",
  "nujian001": "avatar_obj_000700_02",
  "yujiannujian001": "avatar_obj_000700_08",
  "scfx_towerMon": "avatar_obj_000700_08",
  "mofapaotai001": "avatar_obj_000700_09",
  "nianyebaotong001": "avatar_obj_000700_05",
  "hanbingbaotong001": "avatar_obj_000700_05",
  "moyanbaotong001": "avatar_obj_000700_06",
  "063": "avatar_Mon_063",
  "063_tower1_65": "avatar_Mon_063",
  "060": "avatar_Mon_060",
  "060_tower1_10": "avatar_Mon_060",
  "068": "avatar_Mon_068",
  "068_tower1_20": "avatar_Mon_068",
  "069": "avatar_Mon_069",
  "069_tower1_80": "avatar_Mon_069",
  "069_jianci": "avatar_obj_000700_07",
  "058": "avatar_Mon_058",
  "059": "avatar_Mon_059",
  "058_fenLie": "avatar_Mon_058",
  "059_fenLie": "avatar_Mon_059",
  "064": "avatar_Mon_064",
  "065": "avatar_Mon_065",
  "061": "avatar_Mon_061",
  "062": "avatar_Mon_062",
  "061_elite": "avatar_Mon_061",
  "061_elite_boss": "avatar_Mon_061",
  "062_elite": "avatar_Mon_062",
  "066": "avatar_Mon_066",
  "067": "avatar_Mon_067",
  "066_elite": "avatar_Mon_066",
  "067_elite": "avatar_Mon_067",
  "067_elite_boss": "avatar_Mon_067",
  "064_elite": "avatar_Mon_064",
  "064_elite_boss": "avatar_Mon_064",
  "064_elite_fb": "avatar_Mon_064",
  "059_elite": "avatar_Mon_059",
  "070_shishen01": "avatar_Mon_070_1",
  "070_shishen03": "avatar_Mon_070_1",
  "070_shishen05": "avatar_Mon_070_1",
  "070_1": "avatar_Mon_070_1",
  "070_1a": "avatar_Mon_070_1a",
  "070_2": "avatar_Mon_070_2",
  "070_2a": "avatar_Mon_070_2a",
  "hero041_npc": "at041_0",
  "car_back": "at023_0",
  "car_front": "at023_0",
  "car_idle": "at023_0",
  "hero019_npc_noAtk": "at023_0",
  "hero064_npc_noAtk": "at023_0",
  "hero034_mon": "avatar_Mon_hero029_2",
  "024": "avatar_Mon_024",
  "025": "avatar_Mon_025",
  "024_elite": "avatar_Mon_024",
  "017": "avatar_Mon_017",
  "016": "avatar_Mon_016",
  "020": "avatar_Mon_020",
  "021": "avatar_Mon_021",
  "020_elite": "avatar_Mon_020",
  "020_elite_boss": "avatar_Mon_020",
  "021_elite": "avatar_Mon_020",
  "hero022_npc": "at022_0",
  "022": "avatar_Mon_022",
  "022_boss": "avatar_Mon_022",
  "022_boss_02": "avatar_Mon_022",
  "031": "avatar_Mon_031",
  "032": "avatar_Mon_032",
  "031_elite": "avatar_Mon_031",
  "032_elite": "avatar_Mon_032",
  "033": "avatar_Mon_033",
  "033_boss": "avatar_Mon_033",
  "023": "avatar_Mon_023",
  "080": "avatar_Mon_080",
  "081_1": "avatar_Mon_081_1",
  "081_2": "avatar_Mon_081_2",
  "081_3": "avatar_Mon_081_3",
  "081_4": "avatar_Mon_081_4",
  "081_5": "avatar_Mon_081_5",
  "081_9": "avatar_Mon_081_9",
  "081_10": "avatar_Mon_081_10",
  "081_11": "avatar_Mon_081_11",
  "081_6": "avatar_Mon_081_6",
  "081_7": "avatar_Mon_081_7",
  "081_8": "avatar_Mon_081_8",
  "085": "avatar_Mon_085",
  "086": "avatar_Mon_086",
  "083": "avatar_Mon_083",
  "084": "avatar_Mon_084",
  "086_elite": "avatar_Mon_086",
  "086_elite_shedi": "avatar_Mon_086",
  "086_elite_ruotou": "avatar_Mon_086",
  "083_elite": "avatar_Mon_083",
  "087": "avatar_Mon_087",
  "088": "avatar_Mon_088",
  "087_elite": "avatar_Mon_087",
  "087_elite_boss": "avatar_Mon_087",
  "088_elite": "avatar_Mon_088",
  "089": "avatar_Mon_089",
  "089_c0": "avatar_Mon_089",
  "090": "avatar_Mon_090",
  "091": "avatar_Mon_091",
  "091_c00": "avatar_Mon_091",
  "091_LeftHand": "avatar_Mon_091_LeftHand",
  "091_RightHand": "avatar_Mon_091_RightHand",
  "066HeroMon": "avatar_obj_000700_07",
  "Mon055StoneMon": "avatar_obj_000700_07",
  "003SummonMon": "avatar_Mon_091_LeftHand",
  "tower1_protected": "avatar_obj_000700_01",
  "tower1_damaged": "avatar_obj_000700_02",
  "mon_094": "avatar_Mon_072",
  "065Summon1": "avatar_Mon_042",
  "065Summon2": "avatar_obj_000700_02",
  "023_egg": "023_egg",
  "102": "avatar_Mon_102",
  "103": "avatar_Mon_103",
  "108": "avatar_Mon_108",
  "109": "avatar_Mon_109",
  "110": "avatar_Mon_110",
  "111": "avatar_Mon_111",
  "112": "avatar_Mon_112",
  "113": "avatar_Mon_113",
  "114": "avatar_Mon_114",
  "115": "avatar_Mon_115",
  "pet_093": "avatar_pet_093",
  "pet_093_1": "avatar_pet_093",
  "056_8": "avatar_Mon_056_4",
  "mon_103Summon1": "avatar_Mon_104",
  "108crazy": "avatar_Mon_108",
  "pet_096_1": "avatar_pet_096",
  "056_13": "avatar_Mon_056_4",
  "056_11": "avatar_Mon_056_2",
  "056_7": "avatar_Mon_056_3",
  "056_9": "avatar_Mon_056_1",
  "109crazy": "avatar_Mon_109",
  "110crazy": "avatar_Mon_110",
  "056_6": "avatar_Mon_056_5",
  "pet_100": "avatar_Mon_100",
  "pet_099": "avatar_Mon_099",
  "pet_101": "avatar_Mon_101",
  "pet_100_1": "avatar_Mon_100",
  "056_10": "avatar_Mon_056_5",
  "072crazy": "avatar_Mon_072",
  "pet_096": "avatar_pet_096",
  "056_12": "avatar_Mon_056_3",
  "115Summon": "avatar_Mon_112",
  "056_14": "avatar_Mon_056_14",
  "060_1": "avatar_Mon_060_1",
  "060_2": "avatar_Mon_060_2",
  "060_1fenlie": "avatar_Mon_060_1",
  "060_2fenlie": "avatar_Mon_060_2",
  "060_1Talent": "avatar_Mon_060_1",
  "060_2Talent": "avatar_Mon_060_2",
  "060_1Skin": "avatar_Mon_060_1",
  "060_2Skin": "avatar_Mon_060_2",
  "060_1fenlieSkin": "avatar_Mon_060_1",
  "060_2fenlieSkin": "avatar_Mon_060_2",
  "060_1TalentSkin": "avatar_Mon_060_1",
  "060_2TalentSkin": "avatar_Mon_060_2",
  "hero060_npc": "at060_0",
  "hero061_npc": "at061_0",
  "hero071_1": "avatar_Mon_104",
  "hero055_npc": "at055_0",
  "108_elite": "avatar_Mon_108",
  "mon_072_elite": "avatar_Mon_072",
  "pet_106_summon": "avatar_pet_106",
  "pet_109_summon": "avatar_pet_109",
  "108_01": "avatar_Mon_108",
  "109_01": "avatar_Mon_109",
  "110_01": "avatar_Mon_110",
  "mon_094_01": "avatar_Mon_072",
  "mon_072_01": "avatar_Mon_072",
  "s_2_1_ks": "avatar_Mon_047",
  "s_2_1_ycc": "avatar_Mon_051"
}

// 预编译 JSON 与原表里部分头像存在大小写差异，在 Linux 区分大小写环境下会 404，这里统一归一到实际文件名
const ICON_FILENAME_FIXES = {
  avatar_mon_006: 'avatar_Mon_006',
  avatar_mon_011: 'avatar_Mon_011',
  avatar_mon_012: 'avatar_Mon_012',
  Mon_003_egg: 'avatar_mon_003_egg'
}

const normalizeMonsterIconName = name => ICON_FILENAME_FIXES[name] || name

/**
 * 根据 monster 对象或 typeId 安全解析头像名称
 */
export function getMonsterIconName(monsterOrId, explicitIcon = '') {
  if (explicitIcon) return normalizeMonsterIconName(explicitIcon)
  if (!monsterOrId) return ''
  const typeId = typeof monsterOrId === 'object' ? (monsterOrId.typeId || monsterOrId.id) : String(monsterOrId)
  if (typeof monsterOrId === 'object' && monsterOrId.icon) return normalizeMonsterIconName(monsterOrId.icon)
  if (!typeId) return ''
  
  if (MONSTER_ICON_MAP[typeId]) return MONSTER_ICON_MAP[typeId]
  
  // 兼容变种与分身（如 036_fenLie -> 036, pet_093_1 -> pet_093）
  const cleanId = typeId.replace(/_(?:rf|h|srb|elite|boss|fenLie|crazy|main_03|main_02|\d+)$/i, '')
  if (MONSTER_ICON_MAP[cleanId]) return MONSTER_ICON_MAP[cleanId]

  const baseId = typeId.split('_')[0]
  if (MONSTER_ICON_MAP[baseId]) return MONSTER_ICON_MAP[baseId]

  // pet_xxx 前缀处理
  if (typeId.startsWith('pet_')) {
    const petNum = typeId.slice(4).split('_')[0]
    if (MONSTER_ICON_MAP[`pet_${petNum}`]) return MONSTER_ICON_MAP[`pet_${petNum}`]
    if (MONSTER_ICON_MAP[petNum]) return MONSTER_ICON_MAP[petNum]
    return `avatar_pet_${petNum}`
  }
  
  // 命名规律回退
  return `avatar_Mon_${baseId}`
}

/**
 * 获取怪物的完整头像 URL
 */
export function getMonsterAvatarUrl(monsterOrId, explicitIcon = '') {
  const iconName = getMonsterIconName(monsterOrId, explicitIcon)
  if (!iconName) return ''
  return getImageUrl(`/images/HeadIconAtals/${iconName}.webp`)
}

/**
 * 怪物小头像加载失败时的多级兜底（图鉴图标 → 补零图鉴图标 → 模型预览 → 统一占位图）
 */
export function handleMonsterIconError(event, mon) {
  const img = event?.target
  if (!img) return
  const typeId = String(mon?.typeId || '')
  const clean = typeId.replace(/^(?:mon_|pet_)/i, '').replace(/_(?:rf|h|srb|elite|boss|fenLie|crazy|main_03|main_02|\d+)$/i, '')
  const padded = clean.padStart(3, '0')
  const step = Number(img.dataset.fallbackStep || 0)

  if (step === 0) {
    img.dataset.fallbackStep = '1'
    img.src = getImageUrl(`/images/PicHandBookPanel_Atlas/colect_mon_${clean}.webp`)
  } else if (step === 1) {
    img.dataset.fallbackStep = '2'
    img.src = getImageUrl(`/images/PicHandBookPanel_Atlas/colect_mon_${padded}.webp`)
  } else if (step === 2) {
    img.dataset.fallbackStep = '3'
    img.src = getImageUrl(resolveModelPreviewPath(`mon_${padded}`))
  } else {
    handleImageFallback(event)
  }
}
