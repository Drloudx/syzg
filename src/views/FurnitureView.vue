<template>
  <div class="page-view-container" data-view="furniture" data-image-fallback="custom">
    <UiFilterPanel
      ref="filterPanelRef"
      class="filter-panel paper-panel"
      :class="{ 'is-more-open': showMoreFilters }"
    >
      <template #search>
        <UiSearchInput v-model="searchQuery" placeholder="搜索家具名称、描述、风格、材料..." />
      </template>

      <UiFilterRow label="一级分类：">
        <UiFilterPill :active="selectedMain === null" @click="selectMain(null)">全部</UiFilterPill>
        <UiFilterPill
          v-for="category in visibleCategories"
          :key="category.type"
          :active="sameValue(selectedMain, category.type)"
          @click="selectMain(category.type)"
        >
          {{ category.name }}
        </UiFilterPill>

        <template #right>
          <span class="furniture-count">共 {{ filteredFurniture.length }} 件家具</span>
        </template>
      </UiFilterRow>

      <UiFilterRow v-if="visibleSubCategories.length" label="二级分类：">
        <UiFilterPill :active="selectedSub === null" @click="selectedSub = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="category in visibleSubCategories"
          :key="category.type"
          :active="sameValue(selectedSub, category.type)"
          @click="selectedSub = category.type"
        >
          {{ category.name }}
        </UiFilterPill>
      </UiFilterRow>

      <UiFilterRow class="furniture-quality-row" label="品质：">
        <UiFilterPill :active="selectedQuality === null" @click="selectedQuality = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="quality in qualityOptions"
          :key="quality"
          :quality="quality"
          :active="selectedQuality === quality"
          @click="selectedQuality = quality"
        >
          {{ getRarityName(quality) }}
        </UiFilterPill>

        <template #right>
          <div class="filter-right-controls">
            <div class="sort-pill-group" role="group" aria-label="排序方式">
              <span class="sort-pill-label">排序</span>
              <div class="sort-pill-options">
                <UiFilterPill
                  :active="sortMode === 'default'"
                  title="按一级、二级分类排列，分类内同系列归组"
                  @click="sortMode = 'default'"
                >
                  默认
                </UiFilterPill>
                <UiFilterPill
                  :active="sortMode === 'series'"
                  title="跨分类把同一系列的全部家具集中排在一起"
                  @click="sortMode = 'series'"
                >
                  按系列
                </UiFilterPill>
              </div>
            </div>

            <UiFilterPill
              class="more-filters-pill"
              :class="{ 'is-open': showMoreFilters }"
              :active="showMoreFilters || advancedFilterCount > 0"
              :aria-expanded="showMoreFilters"
              @click="showMoreFilters = !showMoreFilters"
            >
              <span>更多筛选</span>
              <span v-if="advancedFilterCount > 0" class="more-filters-badge">{{ advancedFilterCount }}</span>
              <svg class="more-filters-chevron" viewBox="0 0 12 12" aria-hidden="true">
                <path d="M2.5 4.2L6 7.8L9.5 4.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
            </UiFilterPill>
          </div>
        </template>
      </UiFilterRow>

      <div v-if="showMoreFilters" class="advanced-filters-drawer">
        <UiFilterRow label="放置区域：">
          <UiFilterPill :active="selectedPlace === null" @click="selectedPlace = null">全部</UiFilterPill>
          <UiFilterPill
            v-for="place in placeOptions"
            :key="place.value"
            :active="selectedPlace === place.value"
            @click="selectedPlace = place.value"
          >
            {{ place.label }}
          </UiFilterPill>
        </UiFilterRow>

        <UiFilterRow label="摆放特性：">
          <UiFilterPill :active="selectedTrait === null" @click="selectedTrait = null">全部</UiFilterPill>
          <UiFilterPill
            v-for="trait in traitOptions"
            :key="trait.value"
            :active="selectedTrait === trait.value"
            @click="selectedTrait = trait.value"
          >
            {{ trait.label }}
          </UiFilterPill>
        </UiFilterRow>

        <UiFilterRow v-if="styleOptions.length" label="风格系列：">
          <UiFilterPill :active="selectedStyle === null" @click="selectedStyle = null">全部</UiFilterPill>
          <UiFilterPill
            v-for="style in styleOptions"
            :key="style.value"
            :active="selectedStyle === style.value"
            @click="selectedStyle = style.value"
          >
            {{ style.label }}
          </UiFilterPill>
        </UiFilterRow>

        <UiFilterRow label="家具图纸：">
          <UiFilterPill :active="blueprintFilter === 'all'" @click="blueprintFilter = 'all'">全部</UiFilterPill>
          <UiFilterPill :active="blueprintFilter === 'with'" @click="blueprintFilter = 'with'">有图纸</UiFilterPill>
          <UiFilterPill :active="blueprintFilter === 'without'" @click="blueprintFilter = 'without'">无图纸</UiFilterPill>
          <template v-if="hasAnyFilter" #right>
            <UiFilterPill class="reset-filters-pill" @click="resetFilters">清空筛选</UiFilterPill>
          </template>
        </UiFilterRow>
      </div>

      <template v-if="hasHiddenFilterOverflow" #footer>
        <div class="filter-scroll-hint" aria-hidden="true">向下滑动查看更多筛选 ↓</div>
      </template>
    </UiFilterPanel>

    <UiVirtualGrid
      v-if="isDataReady"
      ref="furnitureGrid"
      id="furnitureGridScroll"
      class="furniture-grid"
      :items="filteredFurniture"
      item-key="id"
      :estimate-size="248"
    >
      <template #default="{ item }">
        <FurnitureCard
          :data-furniture-id="item.id"
          :furniture="item"
          @click="openDetail(item)"
        />
      </template>
      <template #empty>
        <UiEmptyState text="未找到符合条件的家具" hint="试试清空关键词或放宽摆放特性/风格筛选">
          <template v-if="hasAnyFilter" #action>
            <UiButton variant="secondary" size="sm" @click="resetFilters">清空筛选</UiButton>
          </template>
        </UiEmptyState>
      </template>
    </UiVirtualGrid>

    <UiEmptyState v-else-if="errorMessage" type="error" :text="errorMessage">
      <template #action>
        <UiButton @click="loadFurniture">重试</UiButton>
      </template>
    </UiEmptyState>
    <UiEmptyState v-else type="loading" text="家具数据加载中..." />

    <UiBackToTop scroll-container="#furnitureGridScroll" />

    <UiModal
      :visible="detailVisible"
      :title="selectedFurniture?.name || '家具详情'"
      max-width="820px"
      scroll-id="furnitureModalScroll"
      :z-index="3000"
      @update:visible="handleDetailVisibility"
    >
      <template v-if="selectedFurniture">
        <!-- 像素级对齐实景网格展台 -->
        <FurnitureShowcase
          :furniture="selectedFurniture"
          v-model:active-skin-type="activeSkinType"
          @zoom="openLightbox"
        />

        <!-- 品质、分类、风格标签条 -->
        <div class="furniture-badges-row">
          <!-- 家具 ID 按用户要求隐藏（保留数据与标记，便于以后恢复） -->
          <!-- <UiTag>ID: {{ selectedFurniture.id }}</UiTag> -->
          <span class="furniture-type-badge" :class="`is-main-${selectedFurniture.mainType || '3'}`">
            <span class="furniture-type-gem" aria-hidden="true" />
            <span>{{ categoryText(selectedFurniture) }}</span>
          </span>
          <UiTag :quality="Number(selectedFurniture.quality)">
            {{ getRarityName(selectedFurniture.quality) }}
          </UiTag>
          <span v-if="selectedFurniture.blueprints?.length" class="furniture-meta-pill">有家具图纸</span>
          <span
            v-for="tag in selectedFurniture.placement?.styleTags || []"
            :key="tag"
            class="furniture-meta-pill"
          >
            {{ tag }}
          </span>
        </div>

        <!-- 核心摆放规格三宫格（统一纯色 var(--paper-soft) 实卡；装饰值按源码为摆放负荷占用） -->
        <div class="furniture-specs-grid">
          <div class="spec-tile">
            <span class="spec-tile__label">占地尺寸</span>
            <strong class="spec-tile__value">
              {{ selectedFurniture.placement ? `${selectedFurniture.placement.w}×${selectedFurniture.placement.h} 格` : '未标注' }}
            </strong>
            <span v-if="selectedFurniture.placement" class="spec-tile__sub">
              共 {{ selectedFurniture.placement.area }} 格
            </span>
          </div>
          <div class="spec-tile">
            <span class="spec-tile__label">装饰值</span>
            <strong class="spec-tile__value">
              {{ Number(selectedFurniture.dec) || 0 }}
            </strong>
            <span class="spec-tile__sub">
              {{ (Number(selectedFurniture.dec) || 0) > 0 ? '占营地 / 室内上限' : '不占摆放上限' }}
            </span>
          </div>
          <div class="spec-tile">
            <span class="spec-tile__label">基础库存上限</span>
            <strong class="spec-tile__value">
              {{ Number(selectedFurniture.cntMax) || 0 }} 件
            </strong>
            <span class="spec-tile__sub">
              {{ Number(selectedFurniture.initialNum) > 0 ? `初始拥有 ${Number(selectedFurniture.initialNum)} 件` : '需制作或获取' }}
            </span>
          </div>
        </div>

        <!-- 摆放特性标签条 -->
        <div v-if="detailPlacementTraits.length" class="placement-traits-row">
          <span
            v-for="trait in detailPlacementTraits"
            :key="trait"
            class="placement-trait-chip"
          >
            {{ trait }}
          </span>
        </div>

        <!-- 功能建筑说明与直达 -->
        <div v-if="selectedFurniture.action" class="facility-action-banner">
          <div class="facility-action-banner__info">
            <span class="facility-action-banner__tag">功能设施</span>
            <span class="facility-action-banner__text">
              {{ selectedFurniture.action.label || selectedFurniture.action.type }}
            </span>
          </div>
          <button
            v-if="selectedFurniture.action.route"
            type="button"
            class="furniture-inline-link"
            @click="navigateActionRoute(selectedFurniture.action.route)"
          >
            {{ selectedFurniture.action.routeLabel || '前往查看' }} →
          </button>
        </div>

        <UiSection title="来源与信息">
          <UiInfoRow label="放置范围" :value="selectedFurniture.placeName || selectedFurniture.place || '未标注'" />
          <UiInfoRow
            v-if="selectedFurniture.sourceLabels?.length || selectedFurniture.sourceTags?.length"
            label="来源标记"
            :value="disguiseSourceText((selectedFurniture.sourceLabels || selectedFurniture.sourceTags).join(' / '))"
          />
          <UiInfoRow
            v-if="selectedFurniture.condition?.summary"
            class="furniture-condition-row"
            :label="selectedFurniture.condition.label || '开放条件'"
            :value="selectedFurniture.condition.summary"
          />
          <UiInfoRow
            v-if="Number(selectedFurniture.sellMoney) > 0"
            label="出售价格"
            :value="`${Number(selectedFurniture.sellMoney)} 银币`"
          />
        </UiSection>

        <UiSection v-if="selectedFurniture.desc || activeSkinDistinctDesc" title="描述">
          <p v-if="selectedFurniture.desc" class="furniture-description">{{ selectedFurniture.desc }}</p>
          <div v-if="activeSkinDistinctDesc" class="furniture-skin-desc-box">
            <span class="furniture-skin-desc-box__label">当前外观 · {{ activeDetailSkin?.name || '外观描述' }}</span>
            <p class="furniture-skin-desc-box__text">{{ activeSkinDistinctDesc }}</p>
          </div>
        </UiSection>

        <UiSection :title="craftMaterials.length ? `制作材料（${craftMaterials.length} 种）` : '制作材料'">
          <div v-if="selectedFurniture.crafting?.available !== false && craftMaterials.length" class="material-grid">
            <UiRewardCard
              v-for="material in craftMaterials"
              :key="materialKey(material)"
              :data-item-id="material.typeId || undefined"
              :clickable="!!material.typeId"
              :rule="{
                targetName: material.name || material.typeId || material.id,
                targetImg: material.img ? getImageUrl(material.img) : '',
                targetQuality: Number(material.quality) || 0,
                min: Number(material.num) || 0,
                max: Number(material.num) || 0,
                typeId: material.typeId
              }"
              @click="openItem(material.typeId)"
            />
          </div>
          <p v-else class="empty-detail-text">
            {{ selectedFurniture.crafting?.note || '无制作材料配置' }}
          </p>
        </UiSection>

        <UiSection
          v-if="selectedFurniture.skins?.length"
          :title="selectedFurniture.skins.length > 1 ? `外观列表（${selectedFurniture.skins.length} 款 · 点击切换展示）` : '外观列表'"
        >
          <div class="skin-grid">
            <div
              v-for="skin in selectedFurniture.skins"
              :key="skin.type"
              class="skin-entry"
              :class="{ 'is-active': skin.type === activeSkinType }"
              :data-skin-id="skin.type"
              @click="selectDetailSkin(skin)"
            >
              <div class="skin-entry__preview" :class="{ 'is-zoomable': hasSkinZoomImage(skin) }">
                <img
                  :class="{ 'is-placeholder': !(skin.image || buildItemImage(skin.icon)) }"
                  :src="skin.image ? getImageUrl(skin.image) : (buildItemImage(skin.icon) || missingImageUrl)"
                  :alt="skin.name"
                  loading="lazy"
                  @error="handlePreviewFallback"
                  @load="handlePreviewLoad"
                  @click.stop="openSkinPreview(skin)"
                />
              </div>
              <div class="skin-entry__content">
                <strong class="skin-entry__name">{{ skin.name || '未命名外观' }}</strong>
                <div class="skin-entry__status-row">
                  <span v-if="skin.type === activeSkinType && selectedFurniture.skins.length > 1" class="skin-active-badge">展示中</span>
                  <UiTag v-else-if="skin.configDefault" tone="accent">配置默认</UiTag>
                  <span v-if="skin.homeLevel" class="skin-entry__requirement">设施等级 {{ skin.homeLevel }}</span>
                </div>
                <span v-if="skin.desc && skin.desc !== selectedFurniture.desc" class="skin-entry__desc">{{ skin.desc }}</span>
              </div>
            </div>
          </div>
        </UiSection>

        <UiSection title="家具图纸">
          <div v-if="selectedFurniture.blueprints?.length" class="blueprint-list">
            <button
              v-for="blueprint in selectedFurniture.blueprints"
              :key="blueprint.typeId"
              type="button"
              class="blueprint-entry"
              :data-item-id="blueprint.typeId"
              @click="openItem(blueprint.typeId)"
            >
              <span class="blueprint-entry__preview" :class="`quality-bg-${Number(blueprint.quality) || 1}`">
                <img
                  :class="{ 'is-placeholder': !blueprintImage(blueprint) }"
                  :src="blueprintImage(blueprint) || missingImageUrl"
                  :alt="blueprint.name"
                  loading="lazy"
                  @error="handlePreviewFallback"
                  @load="handlePreviewLoad"
                />
              </span>
              <span class="blueprint-entry__content">
                <strong :class="`quality-text-${Number(blueprint.quality) || 1}`">{{ blueprint.name }}</strong>
                <!-- 制作图 ID（item_500xx）按用户要求隐藏（保留数据与标记，便于以后恢复） -->
                <!-- <small>{{ blueprint.typeId }}</small> -->
                <span v-if="blueprint.skinNames?.length">包含外观：{{ blueprint.skinNames.join('、') }}</span>
              </span>
              <span class="blueprint-entry__action">查看物品 →</span>
            </button>
          </div>
          <p v-else class="empty-detail-text">该家具没有对应的家具图纸</p>
        </UiSection>

        <CommentsPanel
          v-if="furnitureCommentPageKey"
          :page-key="furnitureCommentPageKey"
          :page-label="selectedFurniture?.name || ''"
        />

        <UiBackToTop scroll-container="#furnitureModalScroll" />
      </template>
    </UiModal>

    <!-- 家具模型 / 外观大图查看（限制小贴图最大放大倍率，避免 1×1 小件被过度拉伸发糊） -->
    <UiImageLightbox
      v-model:visible="skinPreview.visible"
      :src="skinPreview.url"
      :alt="skinPreview.title"
      :max-upscale="2.2"
      @close="closeSkinPreview"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import FurnitureCard from '../components/FurnitureCard.vue'
import FurnitureShowcase from '../components/FurnitureShowcase.vue'
import UiVirtualGrid from '../components/ui/UiVirtualGrid.vue'
import {
  UiBackToTop,
  UiButton,
  UiEmptyState,
  UiFilterPill,
  UiFilterRow,
  UiInfoRow,
  UiModal,
  UiRewardCard,
  UiFilterPanel,
  UiSearchInput,
  UiImageLightbox,
  UiSection,
  UiTag
} from '../components/ui/index.js'
import { fetchFurnitureData, disguiseSourceText } from '../utils/furnitureData.js'
import { getItemImageUrl } from '../utils/itemParser.js'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { getRarityName } from '../utils/gameMappings.js'
import { isBlacklisted } from '../config/blacklist.js'
import CommentsPanel from '../components/CommentsPanel.vue'
import { buildPageKey, COMMENT_PAGE_PREFIX } from '../utils/commentApi.js'

const route = useRoute()
const router = useRouter()

const allFurniture = shallowRef([])
const categories = ref([])
const isDataReady = ref(false)
const errorMessage = ref('')
const furnitureGrid = ref(null)
const filterPanelRef = ref(null)
const hasHiddenFilterOverflow = ref(false)
const selectedFurniture = ref(null)
const detailVisible = ref(false)
const activeSkinType = ref('')

/** 讨论区归属键：`furniture:<id>` */
const furnitureCommentPageKey = computed(() =>
  buildPageKey(COMMENT_PAGE_PREFIX.furniture, selectedFurniture.value?.id)
)

const searchQuery = ref('')
const selectedMain = ref(null)
const selectedSub = ref(null)
const selectedQuality = ref(null)
const selectedPlace = ref(null)
const selectedTrait = ref(null)
const selectedStyle = ref(null)
const blueprintFilter = ref('all')
const sortMode = ref('default')
const showMoreFilters = ref(false)

let loadOperation = 0
let initialDetailId = normalizeQueryValue(route.query.id)

function normalizeQueryValue(value) {
  const normalized = Array.isArray(value) ? value[0] : value
  return normalized == null ? '' : String(normalized)
}

const sameValue = (left, right) => String(left) === String(right)

const buildItemImage = icon => {
  if (!icon) return ''
  return getImageUrl(`/BuildItem/${String(icon).replace(/\.(?:png|jpe?g|webp)$/i, '')}.webp`)
}

const missingImageUrl = getImageUrl('/ui/visibility-off.svg')
const blueprintImage = blueprint => {
  if (!blueprint) return ''
  const path = getItemImageUrl({
    img: blueprint.img,
    useAction: blueprint.action,
    homeItemUnlocks: [{ icon: blueprint.icon }]
  })
  return path && path !== '/ui/visibility-off.svg' ? getImageUrl(path) : ''
}

const handlePreviewFallback = event => {
  event?.currentTarget?.classList.add('is-placeholder')
  handleImageFallback(event)
}

const handlePreviewLoad = event => {
  const image = event?.currentTarget
  if (image && !String(image.getAttribute('src') || '').includes('/ui/visibility-off.svg')) {
    image.classList.remove('is-placeholder')
  }
}

/*
 * 外观 / 实景大图查看：优先使用该皮肤精确对应的高清 RoomObj 模型图，无模型图时再回退其 BuildItem 图标。
 * 无图/占位图（visibility-off.svg）不响应点击，避免弹出无意义的大图。
 */
const skinPreview = ref({ visible: false, url: '', title: '' })

const resolveSkinZoomUrl = skin => {
  const modelImg = skin?.sceneViews?.find(v => v.img)?.img
  if (modelImg) return getImageUrl(modelImg)
  if (skin?.image) return getImageUrl(skin.image)
  return buildItemImage(skin?.icon)
}

const hasSkinZoomImage = skin => {
  const url = resolveSkinZoomUrl(skin)
  return Boolean(url && !String(url).includes('/ui/visibility-off.svg'))
}

const openLightbox = ({ url, title }) => {
  if (!url || String(url).includes('/ui/visibility-off.svg')) return
  skinPreview.value = { visible: true, url, title: title || '家具预览' }
}

const openSkinPreview = skin => {
  const url = resolveSkinZoomUrl(skin)
  if (!url || String(url).includes('/ui/visibility-off.svg')) return
  skinPreview.value = { visible: true, url, title: skin?.name || '外观预览' }
}

const closeSkinPreview = () => {
  skinPreview.value.visible = false
}

const selectDetailSkin = skin => {
  if (!skin?.type) return
  activeSkinType.value = skin.type
}

const activeDetailSkin = computed(() => {
  const skins = selectedFurniture.value?.skins || []
  if (!skins.length) return null
  if (activeSkinType.value) {
    const matched = skins.find(skin => skin.type === activeSkinType.value)
    if (matched) return matched
  }
  return skins.find(skin => skin.isDefault) || skins[0]
})

const activeSkinDistinctDesc = computed(() => {
  const skinDesc = String(activeDetailSkin.value?.desc || '').trim()
  const baseDesc = String(selectedFurniture.value?.desc || '').trim()
  if (!skinDesc || skinDesc === baseDesc) return ''
  return skinDesc
})

const categoryText = furniture => {
  const labels = [furniture?.mainName, furniture?.subName].filter(Boolean)
  return labels.length ? labels.join(' · ') : '未分类'
}

const isFurnitureVisible = furniture => {
  if (!furniture) return false
  if (isBlacklisted({ id: furniture.id, name: furniture.name, place: furniture.place })) return false
  return !(Array.isArray(furniture.sourceTags) && furniture.sourceTags.some(tag => /^sp2$/i.test(String(tag).trim())))
}

const visibleFurniture = computed(() => allFurniture.value.filter(isFurnitureVisible))

const visibleCategories = computed(() =>
  categories.value
    .map(cat => ({
      ...cat,
      count: visibleFurniture.value.filter(f => sameValue(f.mainType, cat.type)).length
    }))
    .filter(cat => cat.count > 0)
)

const visibleSubCategories = computed(() => {
  if (selectedMain.value === null) return []
  const main = categories.value.find(category => sameValue(category.type, selectedMain.value))
  if (!main?.info?.length) return []
  return main.info
    .map(sub => ({
      ...sub,
      count: visibleFurniture.value.filter(
        f => sameValue(f.mainType, selectedMain.value) && sameValue(f.subType, sub.type)
      ).length
    }))
    // 自动隐藏 0 件空分类（如当前版本无条目的「地毯」）
    .filter(sub => sub.count > 0)
})

const selectMain = value => {
  selectedMain.value = value
  selectedSub.value = null
}

const qualityOptions = computed(() => [...new Set(visibleFurniture.value
  .map(furniture => Number(furniture.quality))
  .filter(quality => Number.isInteger(quality) && quality > 0))]
  .sort((left, right) => left - right))

const placeOptions = computed(() => {
  const seen = new Set()
  const options = []
  visibleFurniture.value.forEach(furniture => {
    const value = String(furniture.place || '')
    if (!value || seen.has(value)) return
    seen.add(value)
    options.push({ value, label: furniture.placeName || value })
  })
  return options
})

const TRAIT_DEFS = [
  { value: 'wall', label: '可挂墙', match: f => f.placement?.isOnWall === true },
  { value: 'onTable', label: '可摆桌面', match: f => f.placement?.isOnTable === true },
  { value: 'isTable', label: '可作桌面', match: f => f.placement?.isTable === true },
  { value: 'passable', label: '可穿过', match: f => f.placement?.isCollider === false },
  { value: 'effect', label: '带光效', match: f => f.placement?.hasEffect === true },
  { value: 'fourDir', label: '4向可转', match: f => f.placement?.hasBackView === true },
  { value: 'multiSkin', label: '多外观', match: f => (f.skins || []).length > 1 }
]

const traitOptions = computed(() =>
  TRAIT_DEFS
    .map(def => ({
      value: def.value,
      label: def.label,
      count: visibleFurniture.value.filter(def.match).length
    }))
    .filter(def => def.count > 0)
)

const styleOptions = computed(() => {
  const counts = new Map()
  for (const f of visibleFurniture.value) {
    for (const tag of (f.placement?.styleTags || [])) {
      counts.set(tag, (counts.get(tag) || 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([value, count]) => ({ value, label: value, count }))
})

const advancedFilterCount = computed(() => {
  let count = 0
  if (selectedPlace.value !== null) count++
  if (selectedTrait.value !== null) count++
  if (selectedStyle.value !== null) count++
  if (blueprintFilter.value !== 'all') count++
  return count
})

const hasAnyFilter = computed(() =>
  Boolean(searchQuery.value.trim())
  || selectedMain.value !== null
  || selectedSub.value !== null
  || selectedQuality.value !== null
  || advancedFilterCount.value > 0
)

const resetFilters = () => {
  searchQuery.value = ''
  selectedMain.value = null
  selectedSub.value = null
  selectedQuality.value = null
  selectedPlace.value = null
  selectedTrait.value = null
  selectedStyle.value = null
  blueprintFilter.value = 'all'
  sortMode.value = 'default'
}

const compareSourceOrder = (left, right) => {
  const leftNumber = Number(left)
  const rightNumber = Number(right)
  if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) return leftNumber - rightNumber
  return String(left || '').localeCompare(String(right || ''), undefined, { numeric: true, sensitivity: 'base' })
}

const ROOM_SUB_STYLE_ORDER = {
  xca: '01_xca',
  yma: '02_yma',
  sca: '03_sca',
  swa: '04_swa',
  wqa: '05_wqa'
}

/**
 * 依据原表 ID 的客观命名规律计算系列归组键（不虚构任何显示名称）：
 * - 功能设施（mainType=1）归为 0 组，维持原表顺序
 * - room* 基础木制/营地/庭院按中间段子码（xca/yma/sca/swa/wqa）归组
 * - mzh_（商会）、mzhsn_（古堡室内）、mzhyg_/mzhdl_（古堡庭院）、slm_（史莱姆甜点）各自独立归组
 * - 未来新增前缀自动按首段字符串自然归组
 */
const getSeriesCluster = furniture => {
  const fid = String(furniture?.id || '')
  if (sameValue(furniture?.mainType, '1')) {
    return { tier: 0, key: 'sys', normId: fid }
  }
  const norm = fid.replace(/^room_/, '')
  if (/^room[A-Z]|^(?:zhalan|jiaju)/.test(fid)) {
    const match = fid.match(/_([a-z]{3})\d/)
    const sub = match ? match[1] : 'zzz'
    return {
      tier: 1,
      key: ROOM_SUB_STYLE_ORDER[sub] || `09_${sub}`,
      normId: fid
    }
  }
  if (norm.startsWith('mzh_')) return { tier: 2, key: 'mzh', normId: norm }
  if (norm.startsWith('mzhsn_')) return { tier: 3, key: 'mzhsn', normId: norm }
  if (norm.startsWith('mzhyg_') || norm.startsWith('mzhdl_')) return { tier: 4, key: 'mzhyg', normId: norm }
  if (norm.startsWith('slm_')) return { tier: 5, key: 'slm', normId: norm }
  return { tier: 6, key: norm.split('_')[0] || norm, normId: norm }
}

const compareSeriesCluster = (left, right) => {
  const a = getSeriesCluster(left)
  const b = getSeriesCluster(right)
  if (a.tier !== b.tier) return a.tier - b.tier
  if (a.key !== b.key) return a.key.localeCompare(b.key, undefined, { numeric: true, sensitivity: 'base' })
  return 0
}

const compareNaturalId = (left, right) => {
  const a = getSeriesCluster(left).normId
  const b = getSeriesCluster(right).normId
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

const furnitureSearchText = furniture => [
  furniture.name,
  furniture.id,
  furniture.desc,
  furniture.mainName,
  furniture.subName,
  ...(furniture.categoryNames || []),
  ...(furniture.sourceTags || []),
  ...(furniture.sourceLabels || []),
  ...(furniture.placement?.styleTags || []),
  furniture.action?.label,
  furniture.placeName,
  furniture.condition?.summary,
  ...(furniture.skins || []).flatMap(skin => [skin.name, skin.desc]),
  ...(furniture.blueprints || []).map(blueprint => blueprint.name),
  ...(furniture.crafting?.available === false ? [] : (furniture.consume?.items || []).map(item => item.name)),
  ...(furniture.crafting?.available === false ? [] : (furniture.consume?.currencies || []).map(item => item.name))
].filter(Boolean).join(' ').toLowerCase()

const filteredFurniture = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  const activeTraitDef = selectedTrait.value
    ? TRAIT_DEFS.find(def => def.value === selectedTrait.value)
    : null

  const list = visibleFurniture.value.filter(furniture => {
    if (selectedMain.value !== null && !sameValue(furniture.mainType, selectedMain.value)) return false
    if (selectedSub.value !== null && !sameValue(furniture.subType, selectedSub.value)) return false
    if (selectedQuality.value !== null && Number(furniture.quality) !== selectedQuality.value) return false
    if (selectedPlace.value !== null && String(furniture.place || '') !== selectedPlace.value) return false
    if (activeTraitDef && !activeTraitDef.match(furniture)) return false
    if (selectedStyle.value !== null && !(furniture.placement?.styleTags || []).includes(selectedStyle.value)) return false

    const hasBlueprint = (furniture.blueprints || []).length > 0
    if (blueprintFilter.value === 'with' && !hasBlueprint) return false
    if (blueprintFilter.value === 'without' && hasBlueprint) return false
    if (query && !furnitureSearchText(furniture).includes(query)) return false
    return true
  })

  return list.sort((left, right) => {
    if (sortMode.value === 'series') {
      const clusterDiff = compareSeriesCluster(left, right)
      if (clusterDiff) return clusterDiff
      if (sameValue(left.mainType, '1') && sameValue(right.mainType, '1')) {
        return compareSourceOrder(left.configOrder, right.configOrder)
      }
      const mainDiff = compareSourceOrder(left.mainType, right.mainType)
      if (mainDiff) return mainDiff
      const subDiff = compareSourceOrder(left.subType, right.subType)
      if (subDiff) return subDiff
      return compareNaturalId(left, right)
    }

    const mainDifference = compareSourceOrder(left.mainType, right.mainType)
    if (mainDifference) return mainDifference
    const subDifference = compareSourceOrder(left.subType, right.subType)
    if (subDifference) return subDifference
    if (sameValue(left.mainType, '1') && sameValue(right.mainType, '1')) {
      return compareSourceOrder(left.configOrder, right.configOrder)
    }
    const clusterDiff = compareSeriesCluster(left, right)
    if (clusterDiff) return clusterDiff
    return compareNaturalId(left, right)
  })
})

const detailPlacementTraits = computed(() => {
  const p = selectedFurniture.value?.placement
  if (!p) return []
  const parts = []
  if (p.isOnFloor) parts.push('可放地面')
  if (p.isOnWall) parts.push('可挂墙面')
  if (p.isOnTable) parts.push('可摆桌面')
  if (p.isTable) parts.push('可作桌面承载小物')
  parts.push(p.isCollider ? '阻挡通行' : '可穿过不挡路')
  if (p.hasBackView) parts.push('4向旋转（含背面）')
  else if (p.dirs >= 2) parts.push('支持左右翻转')
  if (p.hasEffect) parts.push('带场景光效')
  return parts
})

const craftMaterials = computed(() => {
  if (!selectedFurniture.value?.consume || selectedFurniture.value?.crafting?.available === false) return []
  return [
    ...(selectedFurniture.value.consume.items || []),
    ...(selectedFurniture.value.consume.currencies || [])
  ]
})

const materialKey = material => `${material.typeId || material.id || material.name}-${material.num || 0}`

const resolveDefaultSkinType = furniture => {
  const skins = furniture?.skins || []
  if (!skins.length) return ''
  return (skins.find(s => s.isDefault) || skins[0])?.type || ''
}

const syncDetailFromRoute = async rawId => {
  if (!isDataReady.value) return
  const id = normalizeQueryValue(rawId)
  if (!id) {
    detailVisible.value = false
    selectedFurniture.value = null
    activeSkinType.value = ''
    return
  }

  const furniture = allFurniture.value.find(entry => String(entry.id) === id && isFurnitureVisible(entry))
  if (!furniture) {
    detailVisible.value = false
    selectedFurniture.value = null
    activeSkinType.value = ''
    const query = { ...route.query }
    delete query.id
    await router.replace({ query })
    return
  }

  selectedFurniture.value = furniture
  activeSkinType.value = resolveDefaultSkinType(furniture)
  detailVisible.value = true
}

const loadFurniture = async () => {
  const operation = ++loadOperation
  isDataReady.value = false
  errorMessage.value = ''
  try {
    const data = await fetchFurnitureData()
    if (operation !== loadOperation) return
    allFurniture.value = data.furniture || []
    categories.value = data.categories || []
    isDataReady.value = true
    await syncDetailFromRoute(route.query.id)
  } catch (error) {
    if (operation !== loadOperation) return
    errorMessage.value = '家具数据加载失败，请重试'
    console.error('Failed to load furniture data:', error)
  }
}

const openDetail = furniture => {
  initialDetailId = ''
  router.push({ query: { ...route.query, id: furniture.id } })
}

const closeDetail = async () => {
  const closedId = selectedFurniture.value?.id || normalizeQueryValue(route.query.id)
  detailVisible.value = false
  selectedFurniture.value = null
  activeSkinType.value = ''
  if (route.query.id == null) return

  const query = { ...route.query }
  delete query.id
  await router.replace({ query })

  if (!initialDetailId || initialDetailId !== String(closedId)) return
  initialDetailId = ''
  await nextTick()
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  await furnitureGrid.value?.scrollToItem(closedId)
}

const handleDetailVisibility = visible => {
  if (!visible) closeDetail()
}

const openItem = typeId => {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

const navigateActionRoute = targetRoute => {
  if (!targetRoute) return
  router.push(targetRoute)
}

let filterResizeObserver = null
let observedFilterEl = null

const updateFilterOverflowHint = () => {
  const el = filterPanelRef.value?.$el
  if (!el) {
    hasHiddenFilterOverflow.value = false
    return
  }
  const remaining = el.scrollHeight - el.clientHeight - el.scrollTop
  hasHiddenFilterOverflow.value = remaining > 10
}

const bindFilterOverflowWatcher = () => {
  const el = filterPanelRef.value?.$el
  if (!el || el === observedFilterEl) return
  if (observedFilterEl) {
    observedFilterEl.removeEventListener('scroll', updateFilterOverflowHint)
  }
  filterResizeObserver?.disconnect()
  observedFilterEl = el
  el.addEventListener('scroll', updateFilterOverflowHint, { passive: true })
  if (typeof ResizeObserver !== 'undefined') {
    filterResizeObserver = new ResizeObserver(updateFilterOverflowHint)
    filterResizeObserver.observe(el)
  }
  updateFilterOverflowHint()
}

watch(() => [showMoreFilters.value, selectedMain.value, isDataReady.value], async () => {
  await nextTick()
  updateFilterOverflowHint()
  window.dispatchEvent(new CustomEvent('syzg:sticky-clip-sync'))
})

watch(() => route.query.id, newId => {
  syncDetailFromRoute(newId)
})

onMounted(() => {
  loadFurniture()
  bindFilterOverflowWatcher()
  window.addEventListener('resize', updateFilterOverflowHint, { passive: true })
})
onBeforeUnmount(() => {
  loadOperation += 1
  if (observedFilterEl) {
    observedFilterEl.removeEventListener('scroll', updateFilterOverflowHint)
    observedFilterEl = null
  }
  filterResizeObserver?.disconnect()
  filterResizeObserver = null
  window.removeEventListener('resize', updateFilterOverflowHint)
})
</script>

<style scoped>
.furniture-grid :deep(.ui-card-grid) {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}

/* 筛选栏增强 */
.filter-right-controls {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.sort-pill-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding-right: 8px;
  border-right: 1px solid rgba(143, 115, 81, 0.28);
}

.sort-pill-label {
  color: var(--text-muted, #6b5134);
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
}

.sort-pill-options {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.more-filters-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.more-filters-badge {
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(248, 235, 210, 0.22);
  color: #fff6e4;
  font-size: 10.5px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.more-filters-chevron {
  width: 11px;
  height: 11px;
  transition: transform 0.18s ease;
}

.more-filters-pill.is-open .more-filters-chevron {
  transform: rotate(180deg);
}

.advanced-filters-drawer {
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px dashed rgba(143, 115, 81, 0.34);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.reset-filters-pill {
  border-style: dashed;
  color: #8a4b1f;
  border-color: rgba(168, 108, 48, 0.5);
}

.reset-filters-pill:hover {
  border-style: solid;
  border-color: rgba(168, 108, 48, 0.78);
  color: #6f3914;
}

.filter-scroll-hint {
  position: sticky;
  bottom: -10px;
  margin: -4px -14px -10px;
  padding: 12px 14px 5px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  background: linear-gradient(180deg, rgba(242, 231, 208, 0) 0%, var(--surface-panel-bg, #f2e7d0) 58%);
  pointer-events: none;
}

.furniture-count {
  color: var(--text-muted, #6b5134);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
}

/* 详情标签、规格卡与功能条（统一纯色 var(--paper-soft) 实卡，与材料/外观/图纸卡完全一致，零泛白渐变） */
.furniture-badges-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-bottom: 12px;
}

.furniture-type-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px 2px 8px;
  border-radius: 999px;
  background: #3b2d21;
  border: 1px solid rgba(196, 160, 102, 0.34);
  color: #efe0bf;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.5;
  white-space: nowrap;
}

.furniture-type-gem {
  width: 7px;
  height: 7px;
  border-radius: 1.5px;
  transform: rotate(45deg);
  flex-shrink: 0;
  background: #d7ab66;
}

.furniture-type-badge.is-main-1 .furniture-type-gem {
  background: #eaa340;
}

.furniture-type-badge.is-main-2 .furniture-type-gem {
  background: #9bc448;
}

.furniture-meta-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text-muted, #6b5134);
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
}

.furniture-specs-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}

.spec-tile {
  padding: 9px 10px;
  border-radius: 5px;
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 2px;
}

.spec-tile__label {
  color: var(--text-muted, #6b5134);
  font-size: 11px;
  font-weight: 600;
}

.spec-tile__value {
  color: var(--text-main, #3e2a14);
  font-size: 15.5px;
  font-weight: 800;
  line-height: 1.3;
}

.spec-tile__sub {
  color: var(--text-faint, #8a6d4d);
  font-size: 10.5px;
  line-height: 1.3;
}

.placement-traits-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
}

.placement-trait-chip {
  padding: 3px 9px;
  border-radius: 4px;
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-faint, rgba(143, 115, 81, 0.34));
  color: var(--text-muted, #6b5134);
  font-size: 11.5px;
  font-weight: 600;
}

.facility-action-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 9px 11px;
  margin-bottom: 14px;
  border-radius: 5px;
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
}

.facility-action-banner__info {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.facility-action-banner__tag {
  padding: 2px 7px;
  border-radius: 4px;
  background: #3b2d21;
  color: #efe0bf;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.facility-action-banner__text {
  color: var(--text-main, #3e2a14);
  font-size: 13px;
  font-weight: 700;
}

.furniture-inline-link {
  padding: 3px 9px;
  border-radius: 4px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.5));
  background: rgba(114, 86, 52, 0.1);
  color: var(--text-main, #3e2a14);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.furniture-inline-link:hover {
  border-color: rgba(168, 125, 52, 0.78);
  background: rgba(168, 125, 52, 0.16);
}

.furniture-description {
  margin: 0;
  color: var(--text-main, #3e2a14);
  font-size: 14px;
  line-height: 1.75;
  white-space: pre-wrap;
}

.furniture-skin-desc-box {
  margin-top: 10px;
  padding: 9px 12px;
  border-radius: 5px;
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.42));
  border-left: 3px solid #6b4e2e;
}

.furniture-skin-desc-box__label {
  display: inline-block;
  margin-bottom: 4px;
  color: var(--text-muted, #6b5134);
  font-size: 11.5px;
  font-weight: 700;
}

.furniture-skin-desc-box__text {
  margin: 0;
  color: var(--text-main, #3e2a14);
  font-size: 13.5px;
  line-height: 1.7;
  white-space: pre-wrap;
}

.material-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.skin-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(225px, 1fr));
  gap: 10px;
}

.skin-entry {
  min-width: 0;
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  gap: 10px;
  padding: 9px;
  border: 1px solid var(--border-faint, rgba(143, 115, 81, 0.3));
  border-radius: 6px;
  background: var(--paper-soft, #eadcc3);
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.skin-entry:hover {
  border-color: rgba(168, 125, 52, 0.72);
}

.skin-entry.is-active {
  border-color: rgba(168, 125, 52, 0.85);
  box-shadow: 0 2px 8px rgba(62, 42, 20, 0.12);
}

.skin-entry__preview {
  width: 92px;
  aspect-ratio: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: rgba(143, 115, 81, 0.08);
  border-radius: 4px;
}

.skin-entry__preview img {
  width: 92%;
  height: 92%;
  object-fit: contain;
}

.skin-entry__preview img.is-placeholder,
.blueprint-entry__preview img.is-placeholder {
  width: 42px;
  height: 42px;
  padding: 11px;
  border-radius: 4px;
  background: var(--wood-soft, #463424);
  opacity: 0.72;
  filter: none;
}

.skin-entry__preview.is-zoomable img {
  cursor: zoom-in;
}

.skin-entry__content {
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 5px;
}

.skin-entry__name {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 14px;
  line-height: 1.35;
  color: var(--text-main, #3e2a14);
}

/* 展示中 / 配置默认 / 设施等级放在名称正下方 */
.skin-entry__status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.skin-active-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  background: #423326;
  color: #efe0bf;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.5;
}

.skin-entry__requirement {
  color: var(--text-faint, #8a6d4d);
  font-size: 11px;
}

.skin-entry__desc {
  color: var(--text-muted, #6b5134);
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.blueprint-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.blueprint-entry {
  width: 100%;
  min-width: 0;
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr) auto;
  align-items: center;
  gap: 11px;
  padding: 8px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  border-radius: 6px;
  background: var(--paper-soft, #eadcc3);
  color: var(--text-main, #3e2a14);
  cursor: pointer;
  font: inherit;
  letter-spacing: 0;
  text-align: left;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}

.blueprint-entry:hover {
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 3px 10px rgba(62, 42, 20, 0.12);
}

.blueprint-entry__preview {
  width: 70px;
  aspect-ratio: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
}

.blueprint-entry__preview img {
  width: 90%;
  height: 90%;
  object-fit: contain;
}

.blueprint-entry__content {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.blueprint-entry__content strong,
.blueprint-entry__content small,
.blueprint-entry__content span {
  min-width: 0;
  overflow-wrap: anywhere;
}

.blueprint-entry__content strong {
  font-size: 14px;
}

.blueprint-entry__content small,
.blueprint-entry__content span {
  color: var(--text-muted, #6b5134);
  font-size: 11.5px;
  line-height: 1.45;
}

.blueprint-entry__action {
  margin-right: 8px;
  color: #7c4f13;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.empty-detail-text {
  margin: 0;
  color: var(--text-faint, #8a6d4d);
  font-size: 13px;
  font-style: italic;
  line-height: 1.6;
}

/* 暗色主题（对齐 TasksView 暗木配色） */
.dark-mode .sort-pill-group,
.dark-theme .sort-pill-group {
  border-right-color: rgba(182, 146, 98, 0.28);
}

.dark-mode .more-filters-badge,
.dark-theme .more-filters-badge {
  background: rgba(255, 242, 219, 0.24);
  color: #fff6e4;
}

.dark-mode .reset-filters-pill,
.dark-theme .reset-filters-pill {
  color: #f0c27d;
  border-color: rgba(218, 178, 106, 0.45);
}

.dark-mode .filter-scroll-hint,
.dark-theme .filter-scroll-hint {
  color: #d6be96;
  background: linear-gradient(180deg, rgba(44, 33, 22, 0) 0%, var(--surface-panel-bg, #2c2116) 58%);
}

.dark-mode .furniture-skin-desc-box,
.dark-theme .furniture-skin-desc-box {
  background: var(--paper-soft);
  border-color: rgba(164, 130, 86, 0.32);
  border-left-color: #c79a53;
}

.dark-mode .spec-tile,
.dark-theme .spec-tile,
.dark-mode .placement-trait-chip,
.dark-theme .placement-trait-chip,
.dark-mode .facility-action-banner,
.dark-theme .facility-action-banner,
.dark-mode .furniture-meta-pill,
.dark-theme .furniture-meta-pill {
  background: var(--paper-soft);
  border-color: rgba(164, 130, 86, 0.32);
}

.dark-mode .furniture-type-badge,
.dark-theme .furniture-type-badge,
.dark-mode .facility-action-banner__tag,
.dark-theme .facility-action-banner__tag {
  background: #231911;
  border-color: rgba(214, 178, 114, 0.36);
  color: #f3e4c3;
}

.dark-mode .furniture-inline-link,
.dark-theme .furniture-inline-link {
  background: rgba(218, 178, 106, 0.12);
  border-color: rgba(218, 178, 106, 0.36);
  color: #f2cb86;
}

.dark-mode .skin-entry,
.dark-theme .skin-entry,
.dark-mode .blueprint-entry,
.dark-theme .blueprint-entry {
  background: var(--paper-soft);
  border-color: rgba(164, 130, 86, 0.32);
}

.dark-mode .skin-entry:hover,
.dark-theme .skin-entry:hover,
.dark-mode .skin-entry.is-active,
.dark-theme .skin-entry.is-active,
.dark-mode .blueprint-entry:hover,
.dark-theme .blueprint-entry:hover {
  border-color: rgba(218, 178, 106, 0.72);
}

.dark-mode .skin-active-badge,
.dark-theme .skin-active-badge {
  background: #efe0bf;
  color: #261b12;
}

.dark-mode .blueprint-entry__action,
.dark-theme .blueprint-entry__action {
  color: #f2cb86;
}

@media (max-width: 1100px) {
  .furniture-grid :deep(.ui-card-grid) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .filter-panel.is-more-open {
    max-height: 72vh;
  }

  .furniture-grid :deep(.ui-card-grid) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .furniture-specs-grid {
    gap: 6px;
  }

  .spec-tile {
    padding: 8px 6px;
  }

  .spec-tile__value {
    font-size: 14px;
  }
}

@media (max-width: 640px) {
  .furniture-quality-row :deep(.ui-filter-row__right) {
    flex: 0 0 100%;
    justify-content: space-between;
    padding-top: 2px;
  }

  .filter-right-controls {
    width: 100%;
    justify-content: space-between;
    gap: 6px;
  }

  .sort-pill-group {
    padding-right: 0;
    border-right: none;
    gap: 8px;
  }

  .sort-pill-label {
    width: 52px;
    min-width: 52px;
    flex-shrink: 0;
    text-align: left;
  }
}

@media (max-width: 1024px) {
  .furniture-grid.ui-virtual-grid {
    padding-bottom: calc(24px + var(--safe-bottom, 0px));
  }
}

@media (max-width: 1024px) and (max-height: 520px) {
  .filter-panel {
    max-height: clamp(72px, calc(var(--vh100) * 0.3), 132px);
  }

  .furniture-grid {
    padding-bottom: calc(10px + var(--safe-bottom, 0px));
  }
}

@media (max-width: 1024px) {
  :global(.app-container:has([data-view="furniture"] > .ui-modal-host.ui-modal-open) > .nav-fab-btn) {
    display: none !important;
  }
}

@media (max-width: 480px) {
  .furniture-condition-row,
  .furniture-action-row {
    align-items: flex-start;
    flex-direction: column;
    gap: 3px;
  }

  .furniture-condition-row :deep(.ui-info-row__value),
  .furniture-action-row__value {
    width: 100%;
    text-align: left;
    justify-content: flex-start;
    word-break: normal;
    overflow-wrap: break-word;
  }

  .material-grid,
  .skin-grid {
    grid-template-columns: 1fr;
  }

  .skin-entry {
    grid-template-columns: 82px minmax(0, 1fr);
  }

  .skin-entry__preview {
    width: 82px;
  }

  .blueprint-entry {
    grid-template-columns: 62px minmax(0, 1fr);
  }

  .blueprint-entry__preview {
    width: 62px;
  }

  .blueprint-entry__action {
    grid-column: 2;
    justify-self: start;
    margin-right: 0;
  }
}
</style>
