/** Furniture encyclopedia data: public/data/parsed/furniture.json. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildFurnitureData } from '../../src/utils/furnitureData.js'
import { repoRoot, readJson } from './shared.mjs'

function listAvailableRoomObjFiles() {
  const dir = join(repoRoot, 'public', 'images', 'RoomObj')
  if (!existsSync(dir)) return new Map()
  const files = new Map()
  for (const name of readdirSync(dir)) {
    if (!name.toLowerCase().endsWith('.webp')) continue
    const stem = name.slice(0, -5)
    files.set(stem.toLowerCase(), name)
  }
  return files
}

function readRoomObjMetrics() {
  const fp = join(repoRoot, 'public', 'images', 'RoomObj', '_metrics.json')
  if (!existsSync(fp)) return {}
  try {
    return JSON.parse(readFileSync(fp, 'utf8'))
  } catch {
    return {}
  }
}

export function buildFurnitureFile() {
  const data = buildFurnitureData({
    homeItemRes: readJson('homeItem.json'),
    itemRes: readJson('item.json'),
    settingRes: readJson('gameSetting.json'),
    consumeRes: readJson('consume.json'),
    playerInitRes: readJson('playerInit.json'),
    conditionRes: readJson('condition.json'),
    taskRes: readJson('task.json'),
    // 用于把「获取方式」里的 market*、房间场景、成就 ID 解析成可读名称
    rewardRes: readJson('reward.json'),
    levelRoomRes: readJson('levelRoom.json'),
    areaRes: readJson('area.json'),
    achievementRes: readJson('achievement.json'),
    // 场景摆放元数据（占地尺寸、朝向、挂墙/桌摆/桌面/碰撞、风格与实景贴图）
    roomObjRes: readJson('roomObj.json'),
    availableRoomObjFiles: listAvailableRoomObjFiles(),
    roomObjMetrics: readRoomObjMetrics()
  })
  return { file: 'parsed/furniture.json', data }
}
