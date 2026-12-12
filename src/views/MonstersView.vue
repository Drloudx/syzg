<template>
  <div class="page-view-container">

    <!-- 筛选区：半透明羊皮纸面板 -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput v-model="searchQuery" placeholder="搜索怪物名称、描述、弱点..." />
      </template>

      <!-- 地区筛选放在种类上面（用户要求） -->
      <UiFilterRow v-if="allPlaces.length > 0" label="地区：">
        <UiFilterPill :active="selectedPlace === null" @click="selectedPlace = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="place in allPlaces"
          :key="place"
          :active="selectedPlace === place"
          @click="selectedPlace = place"
        >{{ place }}</UiFilterPill>
      </UiFilterRow>

      <UiFilterRow v-if="allLabels.length > 0" label="种类：">
        <UiFilterPill :active="selectedLabel === null" @click="selectedLabel = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="label in allLabels"
          :key="label"
          :active="selectedLabel === label"
          @click="selectedLabel = label"
        >{{ label }}</UiFilterPill>
      </UiFilterRow>

      <!-- 属性筛选（放最下面） -->
      <UiFilterRow label="属性：">
        <UiFilterPill :active="selectedElement === null" @click="selectedElement = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="(elementName, elementKey) in ELEMENT_NAMES"
          :key="elementKey"
          :active="selectedElement === Number(elementKey)"
          @click="selectedElement = Number(elementKey)"
        >{{ elementName }}</UiFilterPill>
      </UiFilterRow>
    </UiFilterPanel>

    <!-- 列表区（5列大幅面卡片展示，虚拟滚动） -->
    <UiVirtualGrid
      id="monstersGridScroll"
      v-if="isDataReady"
      class="monsters-card-grid"
      data-image-fallback="custom"
      :items="filteredMonsters"
      item-key="id"
      :estimate-size="155"
      :overscan="2"
    >
      <template #default="{ item: mon }">
        <UiItemCard
          :img="getImageUrl(`/images/PicHandBookPanel_Atlas/${mon.icon}.webp`)"
          :name="mon.name"
          :quality="mon.quality"
          @click="handleMonsterClick(mon)"
          @img-error="e => handleImgError(e, mon)"
        />
      </template>
      <template #empty>
        <UiEmptyState text="无匹配怪物" />
      </template>
    </UiVirtualGrid>
    <UiEmptyState v-else-if="errorMessage" type="error" :text="errorMessage" @retry="loadMonstersData" />
    <UiEmptyState v-else type="loading" text="数据加载中..." />

    <!--
      怪物详情弹层由 App.vue 统一挂载（一份），本页通过 `?id=` 触发。
      🔴 不要再在本页放第二份 `MonsterDetailModal`：同时可见会重复请求
      `/api/comments`、产生重复 `#monsterModalScroll` 与两个滚动回顶按钮。
    -->

    <UiBackToTop scroll-container="#monstersGridScroll" />
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, onMounted, watch } from 'vue'
import { fetchMonsterData } from '../utils/monsterParser'
import { getImageUrl, handleImageFallback } from '../utils/env'
import { useRoute, useRouter } from 'vue-router'
import { isBlacklisted } from '../config/blacklist.js'
import { ELEMENT_NAMES, REGION_PROGRESSION_ORDER } from '../utils/gameMappings'
import UiVirtualGrid from '../components/ui/UiVirtualGrid.vue'
import {
  UiBackToTop,
  UiEmptyState,
  UiFilterPill,
  UiFilterRow,
  UiItemCard,
  UiFilterPanel, UiSearchInput
} from '../components/ui/index.js'

const route = useRoute()
const router = useRouter()

const allMonsters = shallowRef([])
const allLabels = ref([])
const allPlaces = ref([])
const isDataReady = ref(false)
const errorMessage = ref('')

const searchQuery = ref(route.query.q || '')
const selectedLabel = ref(route.query.label || null)
const selectedPlace = ref(route.query.place || null)
const selectedElement = ref(route.query.element !== undefined ? route.query.element : null)
const loadMonstersData = async () => {
  isDataReady.value = false
  errorMessage.value = ''
  try {
    const data = await fetchMonsterData()
    allMonsters.value = data

    // Extract unique labels for official guide
    const labels = new Set()
    data.forEach(m => {
      if (m.label) labels.add(m.label)
    })
    allLabels.value = Array.from(labels).sort()

    // 地区清单按**游戏推进顺序**排（gameMappings.REGION_PROGRESSION_ORDER：
    // 求生者草原 → 秋日荒野 → 索利德山地 → 魔爪湖畔 → 黑森林 → 霜烬平原 → 幽夜古堡 → 黏滑溪谷）。
    // 不用字典序（地理名按拼音排会很乱），也不用数据出现顺序（那只是图鉴编号顺序）。
    //
    // **必须过黑名单**：否则被隐藏的地区（如黑森林）仍会出现在筛选栏里，
    // 点进去还是空的（怪物列表本身是过滤的）——按钮与列表不一致。
    const places = new Set()
    data.forEach(m => {
      for (const place of m.place || []) {
        if (isBlacklisted(place)) continue
        places.add(place)
      }
    })
    const REGION_ORDER = REGION_PROGRESSION_ORDER
    allPlaces.value = Array.from(places).sort((a, b) => {
      const ia = REGION_ORDER.indexOf(a)
      const ib = REGION_ORDER.indexOf(b)
      // 不在表里的地区排到最后，且保持彼此原有相对顺序
      if (ia === -1 && ib === -1) return 0
      if (ia === -1) return 1
      if (ib === -1) return -1
      return ia - ib
    })

    isDataReady.value = true
  } catch (err) {
    errorMessage.value = '怪物图鉴加载失败，请重试'
    console.error(err)
  }
}

onMounted(() => {
  loadMonstersData()
})

/**
 * 筛选状态同步到 URL。
 *
 * 原实现只有详情 `id` 进 query —— 刷新或分享后**地区/种类/属性/搜索词全丢**，
 * 而成就、副本、任务三页的 URL 契约都完整，怪物页是唯一的缺口。
 *
 * 🔴 必须保留本页不管理的键（如 `id` 详情、以及其它页面共享的参数）。
 */
watch([searchQuery, selectedLabel, selectedPlace, selectedElement], () => {
  const query = { ...route.query }
  const q = String(searchQuery.value || '').trim()
  if (q) query.q = q
  else delete query.q
  if (selectedLabel.value) query.label = selectedLabel.value
  else delete query.label
  if (selectedPlace.value) query.place = selectedPlace.value
  else delete query.place
  if (selectedElement.value !== null && selectedElement.value !== '') query.element = selectedElement.value
  else delete query.element
  router.replace({ query })
})

const filteredMonsters = computed(() => {
  if (!isDataReady.value) return []

  let result = allMonsters.value.filter(m => !isBlacklisted(m))
  if (selectedPlace.value) {
    // 一个怪物可出现在多个地区（如「角布林头领」= 求生者草原 + 秋日荒野），故用 includes 而非相等
    result = result.filter(m => (m.place || []).includes(selectedPlace.value))
  }
  if (selectedLabel.value) {
    result = result.filter(m => m.label === selectedLabel.value)
  }
  if (selectedElement.value !== null) {
    const targetElement = ELEMENT_NAMES[selectedElement.value]
    result = result.filter(m => (m.mark || []).some(k => k.includes(targetElement)))
  }
  if (searchQuery.value) {
    const q = searchQuery.value.toLowerCase().trim()
    result = result.filter(m => m.keywords.includes(q))
  }
  /*
   * 按「地区推进顺序」分组排序。
   *
   * 原实现直接沿用 monsters.json 的产物顺序 —— 那是**按骨架分组**的（同骨架的怪挨在一起），
   * 于是像 `056_1 哈萨琳之手`（秋日荒野）、`070_1 治安队员`（魔爪湖畔）这类
   * 「骨架变体」全被推到列表末尾，看起来像是没有按地区排。
   * 这里按每只怪的首个地区归组：求生者草原 → 秋日荒野 → … → 黏滑溪谷，
   * 同地区内保持产物原有相对顺序（稳定排序）。
   */
  const regionIndex = placeList => {
    let best = Number.POSITIVE_INFINITY
    for (const p of (placeList || [])) {
      const idx = REGION_PROGRESSION_ORDER.indexOf(p)
      if (idx !== -1 && idx < best) best = idx
    }
    return best
  }
  return result
    .map((m, i) => ({ m, i, r: regionIndex(m.place) }))
    .sort((a, b) => (a.r - b.r) || (a.i - b.i))
    .map(entry => entry.m)
})

const handleMonsterClick = (mon) => {
  // 详情弹层由 App.vue 的全局实例按 `?id=` 打开，本页只负责改 URL
  const targetId = mon.forms?.[0]?.id || mon.summons?.[0]?.id || mon.id
  router.push({ query: { ...route.query, id: targetId } })
}

const handleImgError = (e, mon) => {
  const names = [mon.icon, mon.rawIcon].filter(Boolean)
    .flatMap(name => [name, name.replace('colect_mon_', 'colectr_mon_')])
  handleImageFallback(e, {
    source: getImageUrl(`/images/PicHandBookPanel_Atlas/${mon.icon}.webp`),
    candidates: names.map(name => getImageUrl(`/images/PicHandBookPanel_Atlas/${name}.webp`))
  })
}
</script>

<style scoped>
/* 怪物卡片网格：与物品图鉴统一的羊皮纸面板承载底板 */
.monsters-card-grid {
  background: var(--surface-panel-bg);
  backdrop-filter: blur(10px) saturate(1.06);
  -webkit-backdrop-filter: blur(10px) saturate(1.06);
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--surface-radius, 6px);
  box-shadow: var(--surface-panel-shadow);
  padding: 12px;
}

.monsters-card-grid :deep(.ui-card-grid) {
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
  padding: 0;
}

.monsters-card-grid :deep(.ui-item-card) {
  max-width: 135px;
  width: 100%;
}

.monsters-card-grid :deep(.ui-item-card__name) {
  width: calc(100% - 10px);
  margin-top: 4px;
  font-size: 12px;
  padding: 2.5px 4px;
}

/*
 * 列数按「卡片实宽」而非「屏宽档位」来分 —— 卡片是 `max-width: 135px` 的方形立绘，
 * 一列给到 241px 也只有 135px 被用掉，其余是留白。
 *
 * 各档每列实宽（页面内边距按 28px 估）：
 *   768px  5 列 → 142px（卡片吃满 135，几乎无留白）
 *   600px  5 列 → 108px（正好）
 *   481px  5 列 →  84px（太挤，故 600 以下降为 4 列）
 *   375px  4 列 →  85px（与魔物图鉴 `PetsView` 一致）
 */
@media (max-width: 1100px) {
  .monsters-card-grid :deep(.ui-card-grid) {
    grid-template-columns: repeat(5, 1fr);
    gap: 10px;
  }
}

/* 平板竖屏：5 列会压到 108px 以下，退到 4 列 */
@media (max-width: 600px) {
  .monsters-card-grid {
    padding: 8px;
  }
  .monsters-card-grid :deep(.ui-card-grid) {
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }
}

/*
 * 480px 及以下保持 4 列，与同级的魔物图鉴（`PetsView`）一致。
 *
 * 曾经的 `repeat(2)` 是按「窄屏应收窄列数」推导出来的，但本页卡片是
 * `max-width: 135px` 的方形立绘，不是文字卡片 —— 降到 2 列后每列 ~220px 却仍被
 * 135px 封顶，两侧留白比卡片还宽，一屏只见两张，滚动距离翻倍。
 * 实测 375px 屏：4 列时每列 (375-28-18)/4 ≈ 82px，仍在可读范围。
 */
@media (max-width: 480px) {
  .monsters-card-grid :deep(.ui-card-grid) {
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
}
</style>
