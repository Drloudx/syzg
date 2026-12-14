<template>
  <div class="page-view-container skins-page">
    <!-- 顶部筛选区（搜索 + 品质筛选 + 计数） -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput
          v-model="searchQuery"
          placeholder="搜索皮肤名称或所属角色…"
        />
      </template>

      <UiFilterRow v-if="qualityOptions.length > 1" label="品质：">
        <UiFilterPill :active="selectedQuality === null" @click="selectedQuality = null">全部</UiFilterPill>
        <UiFilterPill
          v-for="q in qualityOptions"
          :key="q"
          :quality="q"
          :active="selectedQuality === q"
          @click="selectedQuality = q"
        >
          {{ getRarityName(q) }}
        </UiFilterPill>
      </UiFilterRow>

      <div class="collection-counter">
        共 <span class="count-num">{{ filteredSkins.length }}</span> 套皮肤
      </div>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在加载角色皮肤..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />

    <div v-else id="skinsScroll" class="skins-scroll" data-main-scroll>
      <div
        v-if="filteredSkins.length"
        class="skins-grid holo-grid"
        :class="{ 'has-hovered-card': !!hoveredSkinId }"
      >
        <button
          v-for="skin in filteredSkins"
          :key="skin.id"
          type="button"
          class="skin-card holo-card"
          :class="skin.quality >= 5 ? 'is-holo-high' : skin.quality >= 4 ? 'is-holo-mid' : 'is-holo-low'"
          :aria-label="`查看皮肤详情：${skin.name}（${skin.heroName}）`"
          @pointerenter="handleSkinCardEnter($event, skin)"
          @pointermove="handleSkinCardMove($event, skin)"
          @pointerleave="handleSkinCardLeave($event, skin)"
          @click="openDetail(skin)"
        >
          <span class="skin-card__stage holo-card__stage" :class="`quality-border-${skin.quality || 1}`">
            <span class="skin-card__art">
              <img
                :src="getImageUrl(skin.cardImage)"
                :alt="skin.name"
                class="skin-card__img"
                loading="lazy"
                decoding="async"
                @error="handleImgError"
              />
              <span class="skin-card__holo holo-layer" aria-hidden="true">
                <span class="holo-layer__foil"></span>
                <span class="holo-layer__glare"></span>
              </span>
            </span>

            <span class="skin-card__meta">
              <span class="skin-card__name" :class="`quality-text-${skin.quality || 1}`" :title="skin.name">{{ skin.name }}</span>
              <span class="skin-card__hero" :title="skin.heroName">{{ skin.heroName }}</span>
            </span>
          </span>
        </button>
      </div>

      <UiEmptyState v-else text="没有符合条件的皮肤" />
    </div>

    <UiBackToTop scroll-container="#skinsScroll" />

    <!-- 专属皮肤详情弹窗 -->
    <UiModal
      v-model:visible="detailVisible"
      :title="selectedSkin ? selectedSkin.name : '皮肤详情'"
      max-width="820px"
      scroll-id="skinModalScroll"
      :z-index="2000"
      @close="closeDetail"
    >
      <template v-if="selectedSkin">
        <!-- 顶部：所属角色与跳转角色图鉴 -->
        <div class="skin-hero-bar paper-panel-solid">
          <div class="skin-hero-bar__left" @click="goToHero(selectedSkin.heroId)">
            <span
              v-if="selectedSkin.heroIcon"
              class="skin-hero-bar__avatar-wrap"
              :class="`quality-border-${selectedSkin.heroRare || 3}`"
            >
              <img
                :src="getImageUrl(selectedSkin.heroIcon)"
                :alt="selectedSkin.heroName"
                class="skin-hero-bar__avatar"
                @error="handleImgError"
              />
            </span>
            <div class="skin-hero-bar__info">
              <div class="skin-hero-bar__title-row">
                <strong class="skin-hero-bar__name">{{ selectedSkin.heroName }}</strong>
                <UiTag :quality="selectedSkin.quality || 3" size="sm">{{ selectedSkin.name }}</UiTag>
              </div>
              <div class="skin-hero-bar__tags">
                <UiTag v-if="selectedSkin.heroJobName" tone="default" class="skin-hero-badge">
                  <img
                    v-if="selectedSkin.heroJob"
                    :src="getImageUrl(`/images/HeroBagPanel/class_icon_s_${getJobSlug(selectedSkin.heroJob)}.webp`)"
                    class="badge-icon"
                    alt=""
                    @error="handleImgError"
                  />
                  {{ selectedSkin.heroJobName }}
                </UiTag>
                <UiTag v-if="selectedSkin.heroElementName" tone="accent" class="skin-hero-badge">
                  <img
                    v-if="selectedSkin.heroElement"
                    :src="getImageUrl(`/images/HeroGachaShowPanel_Atlas/spGachaTag${getSpGachaElementSlug(selectedSkin.heroElement)}03.webp`)"
                    class="badge-icon badge-icon--element"
                    alt=""
                    @error="handleImgError"
                  />
                  {{ selectedSkin.heroElementName }}属性
                </UiTag>
                <UiTag v-if="selectedSkin.heroRare" :quality="selectedSkin.heroRare" class="skin-hero-badge">
                  {{ selectedSkin.heroRare }}星
                </UiTag>
              </div>
            </div>
          </div>

          <UiButton size="sm" variant="secondary" @click="goToHero(selectedSkin.heroId)">
            查看角色详情 →
          </UiButton>
        </div>

        <!-- 皮肤立绘与模型舞台 -->
        <UiSection title="皮肤立绘与模型">
          <template v-if="selectedSkin.modelImage" #title-end>
            <UiSegmentedToggle
              v-model="stageTab"
              :options="stageTabOptions"
              aria-label="皮肤立绘与模型切换"
            />
          </template>

          <div class="skin-stage paper-panel-solid">
            <div
              v-if="stageTab === 'portrait' || !selectedSkin.modelImage"
              class="skin-stage__pane skin-stage__pane--portrait"
              title="点击查看大图"
              @click="openLightbox(selectedSkin)"
            >
              <PortraitAuraLayer :element="selectedSkin.heroElement" />
              <img
                :src="getImageUrl(selectedSkin.portraitImage || selectedSkin.cardImage)"
                :alt="`${selectedSkin.name}立绘`"
                class="skin-stage__portrait"
                loading="lazy"
                @error="handleImgError"
              />
              <span class="skin-zoom-badge" aria-hidden="true">点击查看大图</span>
            </div>

            <div
              v-else
              class="skin-stage__pane skin-stage__pane--model"
            >
              <HeroSpineStage
                v-if="selectedSkinSpineConfig && !spineComponentFailed"
                :bundle-url="selectedSkinSpineConfig.bundleUrl"
                :skin-name="selectedSkinSpineConfig.skinName"
                :fallback-image="selectedSkin.modelImage"
                :alt="`${selectedSkin.name}战斗模型`"
                @fallback-error="handleImgError"
              />
              <div v-else class="skin-model-figure">
                <img
                  :src="getImageUrl(selectedSkin.modelImage)"
                  :alt="`${selectedSkin.name}战斗模型`"
                  class="skin-model-img"
                  loading="lazy"
                  decoding="async"
                  @error="handleImgError"
                />
              </div>
            </div>
          </div>
        </UiSection>

        <!-- 属性加成 -->
        <UiSection title="属性加成">
          <div v-if="selectedSkin.attributes?.length" class="skin-attr-list">
            <UiTag
              v-for="attr in selectedSkin.attributes"
              :key="attr.key"
              tone="gold"
            >
              {{ attr.label }} {{ attr.valueText }}
            </UiTag>
          </div>
          <p v-else class="skin-muted-note">该皮肤暂无额外属性加成</p>
        </UiSection>

        <!-- 描述 -->
        <UiSection v-if="selectedSkin.des" title="皮肤介绍">
          <p class="skin-desc">{{ selectedSkin.des }}</p>
        </UiSection>

        <!-- 获取来源 -->
        <UiSection title="获取来源">
          <div class="skin-sources-box">
            <div v-if="selectedSkin.shopCosts?.length" class="skin-cost-row">
              <span class="skin-cost-label">兑换消耗：</span>
              <button
                v-for="cost in selectedSkin.shopCosts"
                :key="cost.typeId"
                type="button"
                class="skin-cost-pill"
                @click="openItem(cost.typeId)"
              >
                <img
                  v-if="cost.icon"
                  :src="getImageUrl(cost.icon)"
                  :alt="cost.name"
                  @error="handleImgError"
                />
                <span>{{ cost.name }} ×{{ cost.num }}</span>
              </button>
              <UiTag v-if="selectedSkin.limitText" tone="muted" size="sm">{{ selectedSkin.limitText }}</UiTag>
            </div>

            <div v-if="groupedSkinSources.length" class="source-list">
              <UiAccordion
                v-for="group in groupedSkinSources"
                :key="group.name"
                :model-value="expandedSourceGroups[group.name] !== false"
                @update:model-value="(v) => expandedSourceGroups[group.name] = v"
              >
                <template #title>
                  <span class="source-group-name">{{ group.name }}</span>
                </template>
                <div class="source-drawer-grid">
                  <div
                    v-for="(src, idx) in group.sources"
                    :key="`${group.name}-${idx}`"
                    class="drawer-chip"
                    :class="{ clickable: canNavigateToSource(src) }"
                    :role="canNavigateToSource(src) ? 'button' : undefined"
                    :tabindex="canNavigateToSource(src) ? 0 : undefined"
                    @click="handleSourceClick(src)"
                    @keydown.enter.prevent="handleSourceClick(src)"
                    @keydown.space.prevent="handleSourceClick(src)"
                  >
                    <div class="source-info">
                      <span class="source-name">{{ src.name }}</span>
                      <span v-if="src.des" class="source-des">{{ src.des }}</span>
                    </div>
                    <span v-if="canNavigateToSource(src)" class="source-action-text">前往 ▸</span>
                  </div>
                </div>
              </UiAccordion>
            </div>

            <div v-else class="origin-item ui-list-row">
              <span class="origin-val skin-unavailable">暂未开放获取</span>
            </div>
          </div>
        </UiSection>
      </template>
    </UiModal>

    <UiImageLightbox
      v-model:visible="lightboxVisible"
      :src="lightboxSrc"
      :alt="lightboxAlt"
    />
  </div>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  UiAccordion,
  UiBackToTop,
  UiButton,
  UiEmptyState,
  UiFilterPanel,
  UiFilterPill,
  UiFilterRow,
  UiImageLightbox,
  UiModal,
  UiSearchInput,
  UiSection,
  UiSegmentedToggle,
  UiTag
} from '../components/ui/index.js'
import { fetchWithFallback } from '../utils/request.js'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { ELEMENT_SLUGS, JOB_SLUGS, getRarityName } from '../utils/gameMappings.js'
import { isBlacklisted, isHiddenHero } from '../config/blacklist.js'
import { useHoloCard } from '../composables/useHoloCard.js'
import { getSkinSpineConfig } from '../utils/heroModels.js'
import PortraitAuraLayer from '../components/heroes/PortraitAuraLayer.vue'

let spineStagePreload = null
function loadHeroSpineStage() {
  if (!spineStagePreload) {
    spineStagePreload = import('../components/heroes/HeroSpineStage.vue').catch(err => {
      spineStagePreload = null
      throw err
    })
  }
  return spineStagePreload
}

const spineComponentFailed = ref(false)
const HeroSpineStage = defineAsyncComponent({
  loader: loadHeroSpineStage,
  onError(error, _retry, fail) {
    console.warn('[SkinsView] 动态模型组件加载失败，自动回退静态模型图:', error)
    spineComponentFailed.value = true
    fail()
  }
})

const route = useRoute()
const router = useRouter()
const { onHoloEnter, onHoloMove, onHoloLeave } = useHoloCard({ maxTilt: 9.5 })
const hoveredSkinId = ref(null)

const getSkinTilt = (skin) => (skin?.quality >= 5 ? 9.5 : skin?.quality >= 4 ? 8 : 6.5)
const handleSkinCardEnter = (event, skin) => {
  if (event?.pointerType === 'touch') return
  hoveredSkinId.value = skin?.id ?? null
  onHoloEnter(event, getSkinTilt(skin))
}
const handleSkinCardMove = (event, skin) => {
  if (event?.pointerType === 'touch') return
  onHoloMove(event, getSkinTilt(skin))
}
const handleSkinCardLeave = (event, skin) => {
  if (hoveredSkinId.value === skin?.id) {
    hoveredSkinId.value = null
  }
  onHoloLeave(event)
}

const loading = ref(true)
const error = ref('')
const skins = ref([])
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')
const selectedQuality = ref(null)

const selectedSkin = ref(null)
const selectedSkinSpineConfig = computed(() => getSkinSpineConfig(selectedSkin.value?.id))
const detailVisible = ref(false)
const stageTab = ref('portrait')
const stageTabOptions = [
  { value: 'portrait', label: '完整立绘' },
  { value: 'model', label: '战斗模型' }
]

const lightboxVisible = ref(false)
const lightboxSrc = ref('')
const lightboxAlt = ref('')
const expandedSourceGroups = ref({})

const SKIN_SOURCE_GROUP_LABELS = {
  exchange: '兑换',
  shop: '商城购买',
  pack: '商城礼包',
  activity: '活动奖励',
  signIn: '签到奖励',
  task: '任务',
  achievement: '成就',
  other: '其他'
}

const handleImgError = handleImageFallback

function getJobSlug(job) {
  return JOB_SLUGS[job] || 'zs'
}

function getSpGachaElementSlug(element) {
  return ELEMENT_SLUGS[element] || 'Water'
}

const groupedSkinSources = computed(() => {
  const items = selectedSkin.value?.sourceItems
  if (!Array.isArray(items) || items.length === 0) return []
  const groups = {}
  for (const src of items) {
    const key = SKIN_SOURCE_GROUP_LABELS[src?.type] ? src.type : 'other'
    const name = SKIN_SOURCE_GROUP_LABELS[key]
    if (!groups[key]) groups[key] = { name, sources: [] }
    groups[key].sources.push(src)
  }
  return Object.values(groups)
})

function canNavigateToSource(src) {
  return src?.type === 'exchange' || (src?.type === 'shop' && Boolean(src.category || src.sub))
}

function handleSourceClick(src) {
  if (!canNavigateToSource(src)) return
  router.push({
    path: '/exchange',
    query: {
      cat: src.category || 'shop',
      sub: src.sub || 'fuZhuang'
    }
  }).finally(() => {
    detailVisible.value = false
  })
}

const qualityOptions = computed(() => {
  const set = new Set()
  for (const skin of skins.value) {
    if (isHiddenHero(skin.heroId) || isBlacklisted({ id: skin.heroId, name: skin.heroName })) continue
    if (skin.quality) set.add(Number(skin.quality))
  }
  return [...set].sort((a, b) => b - a)
})

const filteredSkins = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return skins.value.filter(skin => {
    if (isHiddenHero(skin.heroId) || isBlacklisted({ id: skin.heroId, name: skin.heroName })) return false
    if (selectedQuality.value !== null && Number(skin.quality) !== selectedQuality.value) return false
    if (!q) return true
    const hay = [
      skin.name,
      skin.heroName,
      skin.sourceText,
      skin.from,
      skin.des,
      ...(skin.attributes || []).map(a => `${a.label} ${a.shortText}`)
    ].filter(Boolean).join(' ').toLowerCase()
    return q.split(/\s+/).every(part => hay.includes(part))
  })
})

function openDetail(skin, syncQuery = true) {
  if (!skin) return
  hoveredSkinId.value = null
  selectedSkin.value = skin
  stageTab.value = 'portrait'
  const initialExpanded = {}
  for (const group of groupedSkinSources.value) {
    initialExpanded[group.name] = true
  }
  expandedSourceGroups.value = initialExpanded
  detailVisible.value = true
  if (getSkinSpineConfig(skin.id)) {
    loadHeroSpineStage().catch(() => {})
  }
  if (syncQuery && route.query.skin !== skin.id) {
    router.push({ query: { ...route.query, skin: skin.id } })
  }
}

function closeDetail() {
  detailVisible.value = false
  selectedSkin.value = null
  if (route.query.skin) {
    const next = { ...route.query }
    delete next.skin
    router.replace({ query: next })
  }
}

function syncFromRoute() {
  const targetId = typeof route.query.skin === 'string' ? route.query.skin.trim() : ''
  if (!targetId) {
    detailVisible.value = false
    selectedSkin.value = null
    return
  }
  const found = skins.value.find(s => s.id === targetId)
  if (found) {
    openDetail(found, false)
  }
}

watch(() => route.query.skin, () => {
  if (skins.value.length) syncFromRoute()
})

function openLightbox(skin) {
  const src = skin?.portraitImage || skin?.cardImage
  if (!src) return
  lightboxSrc.value = getImageUrl(src)
  lightboxAlt.value = `${skin.name}立绘`
  lightboxVisible.value = true
}

function goToHero(heroId) {
  if (!heroId) return
  router.push({ path: '/heroes', query: { id: heroId } }).finally(() => {
    detailVisible.value = false
  })
}

function openItem(typeId) {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetchWithFallback('data/parsed/skins.json')
    skins.value = Array.isArray(res?.skins) ? res.skins : []
    syncFromRoute()
  } catch (err) {
    console.error('Failed to load skins:', err)
    error.value = '角色皮肤数据加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.skins-page {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.filter-panel {
  flex-shrink: 0;
  margin-bottom: 10px;
}

.collection-counter {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.skins-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  background: var(--surface-panel-bg);
  border: 1px solid var(--surface-panel-border);
  border-radius: var(--surface-radius, 6px);
  box-shadow: var(--surface-panel-shadow);
  padding: 12px;
}

/* 桌面端 6 列、手机端 4 列（对齐角色图鉴） */
.skins-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
  align-items: stretch;
}

@media (max-width: 767px) {
  .skins-scroll {
    padding: 8px;
  }
  .skins-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }
}

.skin-card {
  width: 100%;
  height: 100%;
  min-width: 0;
  padding: 0;
  border: none;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.skin-card:focus-visible {
  outline: 2px solid var(--accent-bright);
  outline-offset: 2px;
  border-radius: 6px;
}

.skin-card__stage {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  box-sizing: border-box;
  padding: 4px 4px 6px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.34));
  border-radius: 6px;
  background: #e8dac1;
}

.dark-mode .skin-card__stage,
.dark-theme .skin-card__stage {
  background: #34271b;
  border-color: var(--border-soft, rgba(164, 126, 78, 0.34));
}

.skin-card__art {
  position: relative;
  display: block;
  width: 100%;
  border-radius: 5px;
  overflow: hidden;
  flex-shrink: 0;
}

/* 保留 skincard*.webp 完整雕花四角与自带阴影，不做放大裁切 */
.skin-card__img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 172 / 256;
  object-fit: contain;
  transition: filter 0.22s ease;
}

.skin-card.is-holo-active .skin-card__img {
  filter: var(--holo-art-filter, contrast(1.05) saturate(1.08) brightness(1.03));
}

.skin-card__holo {
  border-radius: 5px;
}

.skin-card__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 3px 0;
  min-width: 0;
}

.skin-card__name {
  display: block;
  font-size: 13px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text-main, #3e2816);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skin-card__hero {
  display: block;
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.3;
  color: var(--text-muted, #786048);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 767px) {
  .skin-card__stage {
    padding: 3px 3px 5px;
    border-radius: 6px;
  }

  .skin-card__meta {
    padding: 4px 2px 0;
    gap: 1px;
  }

  .skin-card__name {
    font-size: 11px;
  }

  .skin-card__hero {
    font-size: 10px;
  }
}

/* ====== 详情弹窗 ====== */
.skin-hero-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 12px 14px;
  margin-bottom: 14px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.skin-hero-bar__left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  cursor: pointer;
}

.skin-hero-bar__avatar-wrap {
  width: 50px;
  height: 50px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid var(--border-color);
  background: var(--paper-solid, #d9c6a6);
  filter: drop-shadow(0 2px 4px rgba(60, 42, 22, 0.18));
  flex-shrink: 0;
  box-sizing: border-box;
}

.skin-hero-bar__avatar {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
  transform: scale(1.12);
  display: block;
}

.skin-hero-bar__info {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.skin-hero-bar__title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.skin-hero-bar__name {
  font-size: 16px;
  color: var(--text-main);
}

.skin-hero-bar__tags {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.skin-hero-badge {
  display: inline-flex;
  align-items: center;
}

.badge-icon {
  width: 16px;
  height: 16px;
  object-fit: contain;
  margin-right: 2px;
}

.badge-icon--element {
  width: 26px;
  height: 26px;
  margin: -5px -2px -5px -4px;
}

.skin-stage {
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
  background: rgba(122, 154, 153, 0.06);
}

.skin-stage__pane {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: 420px;
}

.skin-stage__pane--portrait {
  cursor: zoom-in;
  user-select: none;
}

.skin-stage__portrait {
  position: relative;
  z-index: 1;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center bottom;
  filter: drop-shadow(0 4px 10px rgba(43, 31, 21, 0.3));
  transition: transform 0.2s ease;
}

.skin-stage__pane--portrait:hover .skin-stage__portrait {
  transform: scale(1.015);
}

.skin-zoom-badge {
  position: absolute;
  z-index: 2;
  right: 12px;
  bottom: 12px;
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, rgba(244, 237, 224, 0.9));
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

.dark-mode .skin-zoom-badge {
  background: rgba(35, 26, 17, 0.85);
}

.skin-stage__pane--model {
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 12px 16px;
}

.skin-stage__pane--model :deep(.hero-spine-stage) {
  height: 340px;
}

.skin-model-figure {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.skin-model-img {
  display: block;
  width: auto;
  max-width: min(100%, 280px);
  height: 300px;
  object-fit: contain;
  object-position: center bottom;
}

.skin-attr-list {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.skin-desc,
.skin-muted-note {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-main);
}

.skin-muted-note {
  color: var(--text-muted);
}

.skin-sources-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skin-cost-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.skin-cost-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}

.skin-cost-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(139, 90, 43, 0.25);
  background: rgba(139, 90, 43, 0.12);
  color: var(--text-main);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}

.skin-cost-pill:hover {
  border-color: var(--accent-bright);
  background: var(--hover-bg, rgba(85, 117, 116, 0.14));
}

.skin-cost-pill img {
  width: 16px;
  height: 16px;
  object-fit: contain;
}

/* 获取途径：对齐 ItemDetailModal 分组卡片样式 */
.source-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.source-group-name {
  display: inline-flex;
  align-items: center;
}

.source-drawer-grid {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.drawer-chip {
  display: flex;
  align-items: center;
  background: rgba(233, 220, 195, 0.75);
  border: 1px solid var(--border-faint, rgba(143, 115, 81, 0.25));
  border-radius: 4px;
  padding: 8px 12px;
  transition: all 0.15s;
}

.dark-mode .drawer-chip {
  background: rgba(63, 48, 32, 0.55);
}

.drawer-chip.clickable {
  cursor: pointer;
}

.drawer-chip.clickable:hover {
  border-color: var(--accent-bright, #7a9a99);
  transform: translateY(-1px);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.22);
}

.source-info {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.source-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-des {
  font-size: 12px;
  color: var(--text-muted, #6b5134);
  margin-top: 1px;
}

.source-action-text {
  font-size: 12px;
  color: var(--accent-ink, #557574);
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
}

.dark-mode .source-action-text {
  color: var(--accent-bright, #93b3b2);
}

.origin-item {
  margin-bottom: 4px;
}

.origin-val {
  font-size: 14px;
  color: var(--text-main, #3e2a14);
}

.skin-unavailable {
  color: var(--text-muted, #786048);
}

@media (max-width: 560px) {
  .skin-stage__pane {
    height: 330px;
  }

  .skin-model-img {
    height: 240px;
  }
}
</style>
