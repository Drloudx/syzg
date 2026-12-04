/**
 * 角色皮肤汇总预解析：public/data/parsed/skins.json
 * 整合 `skin.json` 属性加成与立绘/模型、`hero.json` 归属角色、`parsed-exchange.json`（fuZhuang 时装商店售价）
 * 与 `item-sources.json`（新人礼包 / 荒野通行手册等获取途径）。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isBlacklisted, isHiddenHero } from '../../src/config/blacklist.js'
import { ELEMENT_NAMES, JOB_NAMES, translateStatName } from '../../src/utils/gameMappings.js'
import { getItemImageUrl } from '../../src/utils/itemParser.js'
import { loadSkinModelImages } from './skin-models.mjs'
import { parsedDir, publicDataDir, readJson } from './shared.mjs'

const STAT_SHORT_LABELS = {
  phyAtk: '物攻',
  magicAtk: '魔攻',
  maxHp: '生命',
  phyDef: '物防',
  magicDef: '魔防',
  crit: '暴击',
  critDam: '爆伤',
  moveSpeed: '移速',
  atkSpeed: '攻速'
}

function readOptionalParsed(file, fallback = null) {
  const target = join(parsedDir, file)
  if (!existsSync(target)) return fallback
  try {
    return JSON.parse(readFileSync(target, 'utf8'))
  } catch {
    return fallback
  }
}

function publicFileExists(relPath) {
  if (!relPath) return false
  return existsSync(join(publicDataDir, '..', relPath.replace(/^\//, '')))
}

function formatSkinAttributes(attrAdd = {}) {
  const out = []
  for (const [key, val] of Object.entries(attrAdd || {})) {
    const baseValue = Number(val?.baseValue) || 0
    const percent = Number(val?.percent) || 0
    if (!baseValue && !percent) continue
    const label = translateStatName(key) || key
    const shortLabel = STAT_SHORT_LABELS[key] || label
    const parts = []
    if (baseValue) parts.push(`+${baseValue}`)
    if (percent) parts.push(`+${Math.round(percent * 100)}%`)
    out.push({
      key,
      label,
      shortLabel,
      baseValue,
      percent,
      valueText: parts.join(' '),
      text: `${label} ${parts.join(' ')}`,
      shortText: `${shortLabel} ${parts.join(' ')}`
    })
  }
  return out
}

export function buildSkinsFile(deps = {}) {
  const skinRes = readJson('skin.json')
  const heroRes = readJson('hero/hero.json')
  const itemRes = readJson('item.json')

  const skinDatas = skinRes?.datas || skinRes || {}
  const heroDatas = heroRes?.datas || heroRes || {}
  const itemDatas = itemRes?.datas || itemRes || {}
  const skinModelImages = loadSkinModelImages(skinRes)

  const exchangeCats = deps.exchangeCategories || readOptionalParsed('parsed-exchange.json', [])
  const itemSources = deps.itemSources || readOptionalParsed('item-sources.json', {})

  const shopCat = (Array.isArray(exchangeCats) ? exchangeCats : []).find(c => c.key === 'shop')
  const fuZhuangList = shopCat?.subs?.find(s => s.key === 'fuZhuang')?.list || []
  const shopBySkinId = new Map(
    fuZhuangList.filter(entry => entry?.skin?.id).map(entry => [entry.skin.id, entry])
  )

  const itemByName = new Map()
  for (const it of Object.values(itemDatas)) {
    if (it?.name && String(it.typeId || '').startsWith('skin')) {
      itemByName.set(it.name.trim(), it)
    }
  }

  const skins = []
  for (const skin of Object.values(skinDatas)) {
    const id = String(skin?.typeId || '').trim()
    if (!id || id === 'default' || !skin?.show || !skin?.name) continue
    const heroId = String(skin.heroTypeId || '').trim()
    const hero = heroDatas[heroId]
    if (!hero || hero.hide === true || isHiddenHero(heroId) || isBlacklisted({ id: heroId, name: hero.name })) {
      continue
    }

    const cardRel = skin.skinCard ? `/images/chara/skincard/${skin.skinCard}.webp` : ''
    const portraitRel = skin.img ? `/images/chara/l/${skin.img}.webp` : ''
    const cardImage = publicFileExists(cardRel)
      ? cardRel
      : (publicFileExists(portraitRel) ? portraitRel : '')
    const portraitImage = publicFileExists(portraitRel) ? portraitRel : cardImage
    const modelImage = skinModelImages[id] || ''

    const heroIconRel = hero.icon ? `/images/HeadIconAtals/${hero.icon}.webp` : ''
    const heroIcon = publicFileExists(heroIconRel) ? heroIconRel : ''

    const shopEntry = shopBySkinId.get(id) || null
    const linkedItem = itemByName.get(String(skin.name).trim()) || null
    const itemId = linkedItem?.typeId || shopEntry?.rewardItems?.[0]?.typeId || ''
    const rawSources = (itemId && itemSources?.[itemId]) || []

    const shopCosts = (shopEntry?.consumeItems || []).map(c => ({
      typeId: c.typeId,
      name: c.name,
      num: Number(c.num) || 0,
      icon: c.icon || '',
      quality: Number(c.quality) || 1
    }))

    const sourceItems = rawSources.map(src => {
      const entry = {
        type: String(src?.type || 'other').trim(),
        id: String(src?.id || '').trim(),
        name: String(src?.name || '').trim(),
        des: String(src?.des || '').trim()
      }
      if (src?.category !== undefined) entry.category = src.category
      if (src?.sub !== undefined) entry.sub = src.sub
      return entry
    })

    const sourceList = []
    const pushSource = text => {
      const clean = String(text || '').trim()
      if (clean && !sourceList.includes(clean)) sourceList.push(clean)
    }

    if (sourceItems.length > 0) {
      for (const src of sourceItems) {
        if (src.type === 'pack') {
          pushSource(src.des || `商城礼包 · ${src.name || ''}`)
        } else if (src.type === 'activity') {
          pushSource([src.name, src.des].filter(Boolean).join(' · '))
        } else if (src.type === 'shop') {
          pushSource(src.name || src.des || '')
        } else if (src.type === 'exchange') {
          pushSource([src.name, src.des].filter(Boolean).join(' · '))
        } else {
          pushSource(src.des || src.name || '')
        }
      }
    } else {
      pushSource('暂未开放获取')
    }

    skins.push({
      id,
      name: skin.name,
      des: String(linkedItem?.desc || '').trim(),
      img: String(skin.img || '').trim(),
      heroId,
      heroName: hero.name || heroId,
      heroIcon,
      heroRare: Number(hero.rare) || 3,
      heroJob: String(hero.job || '').trim(),
      heroJobName: JOB_NAMES[hero.job] || '',
      heroElement: String(hero.element || '').trim(),
      heroElementName: ELEMENT_NAMES[hero.element] || '',
      quality: Number(skin.quality) || Number(hero.rare) || 3,
      cardImage,
      portraitImage,
      modelImage,
      icon: linkedItem ? getItemImageUrl(linkedItem) : (skin.icon ? `/images/HeadIconAtals/${skin.icon}.webp` : ''),
      itemId,
      from: String(skin.from || '').trim(),
      sourceText: sourceList[0],
      sources: sourceList,
      sourceItems,
      inShop: Boolean(shopEntry),
      limitText: shopEntry?.limitText || '',
      shopCosts,
      attributes: formatSkinAttributes(skin.attrAdd)
    })
  }

  skins.sort((a, b) => (b.quality - a.quality) || a.heroId.localeCompare(b.heroId) || a.id.localeCompare(b.id))

  return {
    file: 'parsed/skins.json',
    data: {
      schemaVersion: 1,
      skins
    }
  }
}
