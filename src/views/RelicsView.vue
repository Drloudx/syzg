<template>
  <div class="page-view-container relics-page">
    <UiFilterPanel class="filter-panel paper-panel relics-filter-panel" :collapsible="isList">
      <template v-if="isList" #search>
        <UiSearchInput :model-value="search" placeholder="搜索遗器、属性或效果..." @update:model-value="setFilter('q', $event)" />
      </template>

      <div class="relics-topbar">
        <UiTabs :model-value="tab" :options="tabs" @update:model-value="changeTab" />
        <div v-if="!isList && !loading" class="relics-topbar__meta">
          <span v-for="dungeon in dungeons" :key="dungeon.id" class="relics-meta-pill">{{ dungeon.name }}</span>
          <span class="relics-meta-pill relics-meta-pill--accent">共 {{ relics.length }} 件遗器</span>
        </div>
      </div>

      <template v-if="isList">
        <div class="relics-filter-rows">
          <UiFilterRow label="类型：">
            <UiFilterPill :active="!type" @click="setFilter('type', '')">全部</UiFilterPill>
            <UiFilterPill v-for="option in typeOptions" :key="option.value" :active="type === option.value" @click="setFilter('type', option.value)">{{ option.label }}</UiFilterPill>
          </UiFilterRow>
          <UiFilterRow label="分类：">
            <UiFilterPill :active="!cate" @click="setFilter('cate', '')">全部</UiFilterPill>
            <UiFilterPill v-for="value in categoryOptions" :key="value" :active="cate === String(value)" @click="setFilter('cate', String(value))">
              <img v-if="getElementIconUrl(categoryName(value))" :src="getElementIconUrl(categoryName(value))" :alt="categoryName(value)" class="filter-element-icon" />
              {{ categoryName(value) }}
            </UiFilterPill>
          </UiFilterRow>
          <UiFilterRow label="等级：">
            <UiFilterPill :active="!level" @click="setFilter('lv', '')">全部</UiFilterPill>
            <UiFilterPill v-for="value in levelOptions" :key="value" :active="level === String(value)" @click="setFilter('lv', String(value))">{{ value }} 级</UiFilterPill>
          </UiFilterRow>
        </div>
        <div class="collection-counter">
          共 <span class="count-num">{{ filteredRelics.length }}</span> 件遗器
          <span v-for="dungeon in dungeons" :key="dungeon.id" class="dungeon-note">· {{ dungeon.name }}</span>
        </div>
      </template>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在加载遗器图鉴..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />

    <!-- 法盘模拟器视图 -->
    <UiCardGrid v-else-if="isSim" id="relicsScroll" class="relics-content relics-content--sim paper-panel" :content-style="{ gridTemplateColumns: 'minmax(0, 1fr)' }">
      <RelicBoardSimulator :relics="relics" :fapan="fapan" :dungeons="dungeons" />
    </UiCardGrid>

    <!-- 规则视图（独立 tab，典籍图文速查卡） -->
    <UiCardGrid v-else-if="tab === 'rules'" id="relicsScroll" class="relics-content paper-panel" :content-style="{ gridTemplateColumns: 'minmax(0, 1fr)' }">
      <UiSection title="遗器与法盘玩法规则">
        <div class="rule-scope">
          <span class="rule-scope__badge">仅秘境生效</span>
          <p class="rule-scope__text">遗器 / 法盘的属性加成与技能效果，<b>只在对应秘境副本（如亚空回廊）的战斗内生效</b>，离开副本即失效，不影响主线、日常等其它玩法。</p>
        </div>
        <div class="rule-cards-grid">
          <article class="rule-card">
            <h4 class="rule-card__title">遗器分类</h4>
            <p>基础遗器归属 <b>火 / 水 / 地 / 风</b> 四种属性之一，提供全局属性加成；核心遗器附带技能效果与共鸣，无属性栏，另有「能量型」参数决定覆盖伙伴位置数量。</p>
          </article>
          <article class="rule-card">
            <h4 class="rule-card__title">法盘解锁</h4>
            <p>{{ fapanRuleText }}（四角永久切角，有效共 <b>52</b> 格）。开局中心开放 <b>{{ rules.initialOpenGrid || 22 }}</b> 格；法盘满级 <b>{{ rules.maxFapanLevel || 30 }}</b> 级，每升 1 级解锁 1 格，满级全盘开放。</p>
          </article>
          <article class="rule-card">
            <h4 class="rule-card__title">放置规范</h4>
            <p>遗器按矩形占格平铺入可用格，<b>不能旋转</b>、重叠或越界。基础遗器可放多个；核心遗器同名<b>最多 1 个</b>、同时在场<b>最多 {{ rules.maxCoreRelicNum }} 种</b>。</p>
          </article>
          <article class="rule-card">
            <h4 class="rule-card__title">共鸣机制</h4>
            <p>核心遗器的每条共鸣要求法盘中对应属性的遗器达到指定数量（如「火属性 ×2 + 地属性 ×1」），满足即自动激活强化效果。</p>
          </article>
          <article class="rule-card">
            <h4 class="rule-card__title">合成升级</h4>
            <p>消耗 <b>{{ rules.levelUpCost }}</b> 个同类遗器合成升级，遗器上限 5 级；每次升级同时累积法盘经验，推动法盘升至满级 <b>{{ rules.maxFapanLevel }}</b> 级。</p>
          </article>
          <article class="rule-card">
            <h4 class="rule-card__title">带出积分</h4>
            <p>遗器在副本结算时折算的评分积分（<b>不是法盘放置消耗</b>），点数越高结算价值越高。</p>
          </article>
        </div>
      </UiSection>

      <UiSection title="遗器形状一览">
        <p class="rule-hint">遗器只有「矩形占格」一种形状，下表涵盖全部出现过的尺寸；同尺寸遗器可直接在法盘上互换。</p>
        <div class="shape-catalog">
          <div v-for="shape in shapeCatalog" :key="shape.key" class="shape-catalog__item">
            <div class="shape-catalog__stage">
              <div class="shape-mini" :style="{ '--sw': shape.width, '--sh': shape.height }">
                <span v-for="(cell, i) in shape.cells" :key="i" class="shape-mini__cell"></span>
              </div>
            </div>
            <div class="shape-catalog__meta">
              <strong>{{ shape.width }}×{{ shape.height }}</strong>
              <span v-if="shape.count">{{ shape.count }} 件</span>
            </div>
          </div>
        </div>
      </UiSection>

      <UiSection v-if="fapan.length" title="法盘格子">
        <p class="rule-hint">法盘为 8×7 切角八边形（四角镂空不计入可用格）。初始开放中心 22 格，升级解锁 30 格，满级 30 级全盘 52 格可用。</p>
        <div class="fapan-grid">
          <div v-for="board in fapan" :key="board.id" class="fapan-card corner-nails">
            <div class="fapan-card__head">
              <div class="fapan-card__title-group">
                <span class="fapan-card__name">{{ board.name }}</span>
                <span class="fapan-card__meta">8 × 7 八角盘 · 满级 {{ board.maxLevel || 30 }} 级</span>
              </div>
              <div class="fapan-mode-toggle" role="group" aria-label="法盘等级预览模式">
                <button
                  type="button"
                  class="fapan-mode-btn"
                  :class="{ 'is-active': fapanViewMode === 'max' }"
                  @click="fapanViewMode = 'max'"
                >
                  满级全景 (52格)
                </button>
                <button
                  type="button"
                  class="fapan-mode-btn"
                  :class="{ 'is-active': fapanViewMode === 'initial' }"
                  @click="fapanViewMode = 'initial'"
                >
                  初始状态 (22格)
                </button>
              </div>
            </div>
            <div class="fapan-board-frame">
              <div class="fapan-board" :style="{ '--cols': board.width, '--rows': board.height }">
                <template v-for="(cell, index) in board.cells" :key="index">
                  <span
                    class="fapan-cell"
                    :class="{
                      'is-corner': isCornerCell(cell, board),
                      'is-open': isCellOpen(cell, board, fapanViewMode),
                      'is-locked': isCellLocked(cell, board, fapanViewMode)
                    }"
                    :title="isCornerCell(cell, board) ? '永久切角（不可用）' : (isCellOpen(cell, board, fapanViewMode) ? `可放置格（${cell.x}, ${cell.y}）` : `升级解锁格（${cell.x}, ${cell.y}）`)"
                  ></span>
                </template>
              </div>
            </div>
            <div class="fapan-legend">
              <template v-if="fapanViewMode === 'max'">
                <span class="fapan-legend__item"><i class="fapan-cell is-open"></i>满级已全解锁 {{ board.maxUsableCount || 52 }} 格</span>
                <span class="fapan-legend__item text-muted">（四角切角已镂空隐藏）</span>
              </template>
              <template v-else>
                <span class="fapan-legend__item"><i class="fapan-cell is-open"></i>初始开放 {{ board.initialCount || 22 }} 格</span>
                <span class="fapan-legend__item"><i class="fapan-cell is-locked"></i>升级解锁 {{ board.unlockableCount || 30 }} 格</span>
                <span class="fapan-legend__item text-muted">（满级 30 级全开共 52 格）</span>
              </template>
            </div>
          </div>
        </div>
      </UiSection>
    </UiCardGrid>

    <!-- 遗器列表视图 -->
    <UiCardGrid v-else id="relicsScroll" class="relics-content paper-panel" :content-style="{ gridTemplateColumns: 'minmax(0, 1fr)' }">
      <template v-if="filteredRelics.length">
        <div class="relics-grid">
          <article
            v-for="relic in displayedRelics"
            :key="relic.id"
            :data-relic="relic.id"
            class="relic-entry"
            :class="[
              { 'is-target': focus === relic.id },
              `relic-entry--${getRelicCategoryClass(relic)}`
            ]"
            role="button"
            tabindex="0"
            :aria-label="`查看 ${relic.name} 详情`"
            @click="openDetail(relic.id)"
            @keydown.enter.prevent="openDetail(relic.id)"
            @keydown.space.prevent="openDetail(relic.id)"
          >
            <!-- 左侧视觉锚点：属性槽位图标 + 微型占格积木铭牌 -->
            <div class="relic-entry__aside">
              <UiItemCard
                :name="relic.name"
                :img="getImageUrl(`/images/Common_ItemIcon/${relic.icon}.webp`)"
                :quality="0"
                :show-name="false"
                @img-error="handleImageFallback"
              >
                <template #extra>
                  <span class="relic-card-roman">{{ getRomanLevel(getRelicDisplayLevel(relic)) }}</span>
                </template>
              </UiItemCard>
              <div class="relic-entry__shape-pill" :title="`占格 ${relic.shape.width}×${relic.shape.height}`">
                <div class="shape-mini shape-mini--sm" :style="{ '--sw': relic.shape.width, '--sh': relic.shape.height }">
                  <span v-for="(cell, i) in relic.shapeCells" :key="i" class="shape-mini__cell"></span>
                </div>
                <span class="relic-entry__shape-dim">{{ relic.shape.width }}×{{ relic.shape.height }}</span>
              </div>
            </div>

            <div class="relic-entry__body">
              <div class="relic-entry__head">
                <h3 class="relic-entry__name">
                  <span class="relic-entry__title-text">{{ relic.name }}</span>
                  <UiTag :tone="relic.type === 'core' ? 'gold' : 'accent'">{{ relic.type === 'core' ? '核心' : '基础' }}</UiTag>
                  <UiTag v-if="relic.categoryName" class="relic-cat-tag">
                    <img v-if="getElementIconUrl(relic.categoryName)" :src="getElementIconUrl(relic.categoryName)" :alt="relic.categoryName" class="relic-tag-icon" />
                    {{ relic.categoryName }}
                  </UiTag>
                </h3>
                <span class="relic-entry__more" aria-hidden="true">详情 ›</span>
              </div>

              <div class="relic-entry__meta">
                <span v-if="relic.attributeName" class="relic-meta-chip relic-meta-chip--attr">{{ relic.attributeName }}</span>
                <span class="relic-meta-chip">积分 {{ relic.relicPoint }}</span>
                <span v-if="relic.energyPattern" class="relic-meta-chip">能量型 {{ relic.energyPattern }}</span>
              </div>

              <!-- 核心遗器共鸣条件概览 -->
              <div v-if="relic.type === 'core' && relic.resonances?.length" class="relic-entry__resonances">
                <span class="relic-entry__res-label">共鸣</span>
                <div class="relic-entry__res-list">
                  <div
                    v-for="(res, rIdx) in relic.resonances"
                    :key="rIdx"
                    class="relic-res-badges-wrap"
                  >
                    <span
                      v-for="part in (res.requirementParts || parseRequirementParts(res.requirement))"
                      :key="part.categoryName"
                      class="resonance-mini-badge"
                    >
                      <img :src="getElementIconUrl(part.categoryName)" :alt="part.categoryName" class="resonance-mini-icon" />
                      <span class="resonance-mini-num">×{{ part.count }}</span>
                    </span>
                  </div>
                </div>
              </div>

              <!-- 效果卷轴块 -->
              <div class="relic-entry__effect">
                <span class="relic-entry__effect-label">{{ getRelicDisplayLabel(relic) }}</span>
                <p class="relic-entry__effect-text" v-html="highlight(getRelicDisplayText(relic))"></p>
              </div>
            </div>
          </article>
        </div>
      </template>
      <UiEmptyState v-else text="没有符合条件的遗器" />
    </UiCardGrid>
    <UiBackToTop scroll-container="#relicsScroll" />

    <!--
      详情统一走「物品详情」弹层（ItemDetailModal）——与物品图鉴同一个组件。
      遗器在游戏里本来就以「物品详情」形态展示；该组件会读 relics.json 自动补
      遗器属性 / 1~5 级效果 / 共鸣。
    -->
    <ItemDetailModal
      v-model:visible="detailVisible"
      :item="detailItem"
      :category-tree="categoryTree"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchWithFallback } from '../utils/request.js'
import { fetchItemMetaData } from '../utils/itemParser.js'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { useLazyList } from '../composables/useLazyList.js'
import { resolveScrollTarget } from '../utils/scrollTarget.js'
import {
  UiFilterPanel, UiSearchInput, UiFilterRow, UiFilterPill, UiCardGrid, UiItemCard,
  UiTag, UiEmptyState, UiBackToTop, UiSection, UiTabs
} from '../components/ui/index.js'
import ItemDetailModal from '../components/ItemDetailModal.vue'
import RelicBoardSimulator from '../components/relics/RelicBoardSimulator.vue'
import { parseRequirementParts, getElementSlug } from '../utils/relicSolver.js'

const getElementIconUrl = cat => {
  const slug = getElementSlug(cat)
  return slug ? getImageUrl(`/images/relics/relic_atr_${slug}.webp`) : ''
}

const route = useRoute()
const router = useRouter()

const data = ref(null)
const loading = ref(true)
const error = ref('')

const typeOptions = [
  { value: 'base', label: '基础' },
  { value: 'core', label: '核心' }
]

/** 顶部 Tab：法盘模拟 / 遗器列表 / 玩法规则 */
const tabs = [
  { value: 'sim', label: '法盘模拟' },
  { value: 'list', label: '遗器列表' },
  { value: 'rules', label: '玩法规则' }
]
const tab = computed(() => (tabs.some(entry => entry.value === route.query.tab) ? route.query.tab : 'sim'))
const isList = computed(() => tab.value === 'list')
const isSim = computed(() => tab.value === 'sim')
function changeTab(value) {
  router.push({ path: '/relics', query: { ...route.query, tab: value } })
}

const queryString = key => (typeof route.query[key] === 'string' ? route.query[key] : '')
const search = computed(() => queryString('q'))
const type = computed(() => queryString('type'))
const cate = computed(() => queryString('cate'))
const level = computed(() => queryString('lv'))
const focus = computed(() => queryString('relic'))

const relics = computed(() => data.value?.relics || [])
const fapan = computed(() => data.value?.fapan || [])
/** 法盘等级预览模式：'max'（满级 30 级全景，默认）/ 'initial'（初始 1 级） */
const fapanViewMode = ref('max')

function isCornerCell(cell, board) {
  if (cell.isCorner !== undefined) return Boolean(cell.isCorner)
  const w = board.width || 8
  const h = board.height || 7
  return (cell.x === 0 || cell.x === w - 1) && (cell.y === 0 || cell.y === h - 1)
}

function isCellOpen(cell, board, mode) {
  if (isCornerCell(cell, board)) return false
  if (mode === 'max') return true
  if (cell.isInitial !== undefined) return Boolean(cell.isInitial)
  return !cell.locked
}

function isCellLocked(cell, board, mode) {
  if (isCornerCell(cell, board)) return false
  if (mode === 'max') return false
  if (cell.isUnlockable !== undefined) return Boolean(cell.isUnlockable)
  return Boolean(cell.locked)
}
const dungeons = computed(() => data.value?.dungeons || [])
const rules = computed(() => data.value?.rules || {
  maxCoreRelicNum: 0, levelUpCost: 0, maxFapanLevel: 0, initialOpenGrid: 1
})
/** 法盘尺寸文案（两块法盘尺寸一致时才合并成一句）。 */
const fapanRuleText = computed(() => {
  const boards = fapan.value
  if (!boards.length) return '遗器放置的格子板'
  const sizes = [...new Set(boards.map(board => `${board.width}×${board.height}`))]
  return `${sizes.join(' / ')} 的格子板`
})

/**
 * 遗器形状一览：按 w×h 去重，统计各尺寸有几件。
 * 官方 shape 只有矩形（RelicInfoSizeTempConf = w/h），所以这里就是全部出现过的尺寸。
 */
const shapeCatalog = computed(() => {
  const groups = new Map()
  for (const relic of relics.value) {
    const { width, height } = relic.shape
    if (!width || !height) continue
    const key = `${width}x${height}`
    if (!groups.has(key)) {
      groups.set(key, { key, width, height, count: 0, cells: relic.shapeCells })
    }
    groups.get(key).count += 1
  }
  return [...groups.values()].sort((a, b) => (a.width * a.height) - (b.width * b.height) || a.width - b.width)
})

const categoryName = value => data.value?.categoryNames?.[value] || `分类${value}`
const getRelicCategoryClass = relic => {
  if (!relic) return ''
  if (relic.type === 'core') return 'core'
  const map = {
    '火属性': 'fire',
    '水属性': 'water',
    '地属性': 'earth',
    '风属性': 'wind'
  }
  return map[relic.categoryName] || ''
}
const categoryOptions = computed(() => [...new Set(relics.value.map(r => r.relicCategory).filter(c => c > 0))].sort((a, b) => a - b))
const levelOptions = computed(() => {
  const set = new Set()
  for (const relic of relics.value) for (const lv of relic.levels) set.add(lv.level)
  return [...set].sort((a, b) => a - b)
})

const getRelicDisplayLevel = (relic) => {
  const targetLv = Number(level.value)
  if (!targetLv) return 1
  return targetLv
}

const getRelicDisplayText = (relic) => {
  const lv = getRelicDisplayLevel(relic)
  const item = relic.levels?.find(l => l.level === lv) || relic.levels?.[0]
  return item?.text || ''
}

const getRelicDisplayLabel = (relic) => {
  const lv = getRelicDisplayLevel(relic)
  return relic.type === 'core' ? `${lv} 级技能` : `${lv} 级加成`
}

const getRomanLevel = lv => {
  const map = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV', 5: 'V' }
  return map[lv] || 'I'
}

/** 高亮 `{…}` 包裹的数值，与游戏内一致。 */
const highlight = text => String(text || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/\{([^}]+)\}/g, '<span class="relic-hl">$1</span>')

const matches = relic => {
  const needle = search.value.trim().toLowerCase()
  if (!needle) return true
  const haystack = [
    relic.id, relic.name, relic.attributeName, relic.categoryName, relic.tip,
    ...relic.levels.map(lv => lv.text),
    ...relic.resonances.map(res => res.text)
  ].filter(Boolean).join(' ').toLowerCase()
  return haystack.includes(needle)
}

const filteredRelics = computed(() => {
  const result = relics.value.filter(relic => matches(relic)
    && (!type.value || relic.type === type.value)
    && (!cate.value || relic.relicCategory === Number(cate.value))
    && (!level.value || relic.levels.some(lv => lv.level === Number(level.value))))
  const target = result.find(relic => relic.id === focus.value)
  return target ? [target, ...result.filter(relic => relic !== target)] : result
})

const { displayedItems: displayedRelics } = useLazyList(filteredRelics, 20, '#relicsScroll')

/* ---- 详情：复用物品详情弹层（ItemDetailModal）---- */
const categoryTree = ref([])
const detailId = ref('')
const detailItem = computed(() => relics.value.find(r => r.id === detailId.value) || null)
const detailVisible = computed({
  get: () => !!detailItem.value,
  set: value => { if (!value) closeDetail() }
})
function openDetail(id) {
  detailId.value = id
  const query = { ...route.query, relic: id }
  router.replace({ query })
}
function closeDetail() {
  detailId.value = ''
  const query = { ...route.query }
  delete query.relic
  router.replace({ query })
}
// 直接带 ?relic= 冷链接进来时，自动打开对应详情
watch(focus, id => { detailId.value = id || '' }, { immediate: true })

function setFilter(key, value) {
  const query = { ...route.query }
  delete query.relic
  if (value) query[key] = value
  else delete query[key]
  router.replace({ query })
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    data.value = await fetchWithFallback('data/parsed/relics.json')
    /*
     * ItemDetailModal 用 categoryTree 解析 `item.category`（数字分类路径）。
     * 仅加载 ~2 KB 的 items-meta.json，不再为了分类树拖入整张 items.json。
     */
    try {
      const itemsMeta = await fetchItemMetaData()
      categoryTree.value = itemsMeta?.categoryTree || []
    } catch { /* 分类树失败不影响遗器列表 */ }
  } catch (cause) {
    error.value = '遗器图鉴加载失败，请重试。'
    console.error('Failed to load relic catalog:', cause)
  } finally {
    loading.value = false
  }
}

watch([() => route.query.relic, type, cate, level, tab], async () => {
  await nextTick()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('syzg:sticky-clip-sync'))
  }
  resolveScrollTarget('#relicsScroll').scrollTo({ top: 0, behavior: 'auto' })
})

onMounted(loadData)
</script>

<style scoped>
.relics-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px 12px;
}
.relics-topbar__meta {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.relics-meta-pill {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  background: rgba(126, 98, 62, 0.1);
  border: 1px solid rgba(138, 108, 68, 0.24);
}
.relics-meta-pill--accent {
  color: var(--accent-ink);
  background: rgba(85, 117, 116, 0.12);
  border-color: rgba(85, 117, 116, 0.28);
}
.relics-filter-rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.collection-counter {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}
.dungeon-note { margin-left: 6px; color: var(--text-muted); font-weight: 500; }
.filter-panel :deep(.ui-filter-pill.is-active) { color: var(--on-wood-text); }

.relics-content {
  background: var(--surface-panel-bg, var(--paper));
  padding: 14px 16px calc(88px + var(--safe-bottom, 0px));
}
.relics-content--sim {
  padding-top: 12px;
}

/* 遗器列表卡片网格 */
.relics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  align-items: stretch;
}
.relic-entry {
  --relic-accent: #8c6a3e;
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 14px;
  min-width: 0;
  cursor: pointer;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.34);
  border-top: 2.5px solid var(--relic-accent);
  border-radius: 7px;
  box-shadow:
    0 2px 8px rgba(42, 28, 14, 0.07),
    inset 0 1px 0 rgba(255, 249, 236, 0.55);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
}
.relic-entry--fire { --relic-accent: #c84b36; }
.relic-entry--water { --relic-accent: #3882b8; }
.relic-entry--earth { --relic-accent: #bd7c2a; }
.relic-entry--wind { --relic-accent: #3c9c64; }
.relic-entry--core { --relic-accent: #c99728; }

.relic-entry:hover {
  transform: translateY(-2px);
  border-color: var(--relic-accent);
  box-shadow:
    0 8px 18px rgba(42, 28, 14, 0.13),
    inset 0 1px 0 rgba(255, 250, 238, 0.65);
}
.relic-entry.is-target {
  outline: 2px solid var(--accent-ink);
  outline-offset: -2px;
}

.relic-entry__aside {
  flex: 0 0 74px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
}
.relic-entry :deep(.ui-item-card) {
  width: 74px;
  flex: 0 0 auto;
  margin: 0;
}
.relic-entry :deep(.ui-item-card__badge) {
  top: 3px;
  left: 6px;
  right: auto;
  bottom: auto;
  font-family: 'Times New Roman', Times, serif, system-ui;
  font-size: 13px;
  font-weight: 700;
  color: #fce6a2;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 3px rgba(0, 0, 0, 0.9);
  pointer-events: none;
  line-height: 1;
}

.relic-entry__shape-pill {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  width: 100%;
  padding: 5px 4px;
  border-radius: 5px;
  background: rgba(114, 88, 56, 0.08);
  border: 1px solid rgba(138, 108, 68, 0.22);
}
.relic-entry__shape-dim {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--text-muted);
  line-height: 1;
  letter-spacing: 0.3px;
}

/* 属性图标槽位（对标法盘棋盘样式：平滑渐变、高亮边框） */
.relic-entry--fire :deep(.ui-item-card__slot) {
  background: linear-gradient(135deg, rgba(140, 30, 20, 0.9), rgba(65, 12, 10, 0.96)) !important;
  border: 1.5px solid #d8523e !important;
  border-radius: 6px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.32), inset 0 0 5px rgba(255, 220, 190, 0.2);
}
.relic-entry--water :deep(.ui-item-card__slot) {
  background: linear-gradient(135deg, rgba(20, 80, 140, 0.9), rgba(10, 40, 75, 0.96)) !important;
  border: 1.5px solid #4598d4 !important;
  border-radius: 6px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.32), inset 0 0 5px rgba(200, 236, 255, 0.22);
}
.relic-entry--earth :deep(.ui-item-card__slot) {
  background: linear-gradient(135deg, rgba(130, 85, 35, 0.9), rgba(65, 42, 18, 0.96)) !important;
  border: 1.5px solid #d38b28 !important;
  border-radius: 6px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.32), inset 0 0 5px rgba(255, 236, 188, 0.22);
}
.relic-entry--wind :deep(.ui-item-card__slot) {
  background: linear-gradient(135deg, rgba(30, 110, 55, 0.9), rgba(15, 55, 28, 0.96)) !important;
  border: 1.5px solid #39b872 !important;
  border-radius: 6px;
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.32), inset 0 0 5px rgba(210, 255, 224, 0.22);
}
.relic-entry--core :deep(.ui-item-card__slot) {
  background: linear-gradient(135deg, rgba(162, 116, 26, 0.94), rgba(75, 50, 10, 0.98)) !important;
  border: 2px solid #ecc446 !important;
  border-radius: 6px;
  box-shadow: 0 0 10px rgba(236, 196, 70, 0.36), inset 0 0 8px rgba(255, 232, 148, 0.28);
}

.relic-entry__body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.relic-entry__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}
.relic-entry__name {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin: 0;
  font-size: 14.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.relic-entry__title-text {
  font-weight: 800;
  color: var(--text-main);
}
.relic-entry__more {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
  background: rgba(126, 98, 62, 0.1);
  border: 1px solid rgba(138, 108, 68, 0.24);
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.relic-entry:hover .relic-entry__more {
  background: linear-gradient(180deg, #523b26 0%, #3a2819 100%);
  color: #f6e7c8;
  border-color: rgba(168, 132, 82, 0.55);
}

.relic-entry__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}
.relic-meta-chip {
  display: inline-flex;
  align-items: center;
  padding: 1.5px 7px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  background: rgba(122, 96, 62, 0.08);
  border: 1px solid rgba(138, 108, 68, 0.18);
}
.relic-meta-chip--attr {
  color: var(--accent-ink);
  font-weight: 700;
  background: rgba(85, 117, 116, 0.11);
  border-color: rgba(85, 117, 116, 0.24);
}

/* 微型占格积木 */
.shape-mini {
  display: grid;
  grid-template-columns: repeat(var(--sw), 1fr);
  grid-template-rows: repeat(var(--sh), 1fr);
  gap: 2px;
  width: calc(var(--sw) * 14px);
  height: calc(var(--sh) * 14px);
  flex: 0 0 auto;
}
.shape-mini--sm {
  gap: 1.5px;
  width: calc(var(--sw) * 10px);
  height: calc(var(--sh) * 10px);
}
.shape-mini__cell {
  background: linear-gradient(180deg, rgba(246, 236, 214, 0.96) 0%, rgba(224, 206, 174, 0.96) 100%);
  border: 1px solid rgba(132, 98, 56, 0.65);
  border-radius: 2px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.relic-entry .shape-mini__cell {
  border-color: var(--relic-accent);
  background: linear-gradient(180deg, rgba(248, 240, 224, 0.95), rgba(224, 208, 178, 0.92));
}

/* 核心遗器共鸣条件托盘 */
.relic-entry__resonances {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  padding: 5px 8px;
  border-radius: 5px;
  background: rgba(188, 146, 58, 0.09);
  border: 1px solid rgba(188, 146, 58, 0.24);
}
.relic-entry__res-label {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: #8f651c;
}
.relic-entry__res-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
}
.relic-res-badges-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.resonance-mini-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  line-height: 1;
}
.resonance-mini-icon {
  width: 17px;
  height: 17px;
  object-fit: contain;
  vertical-align: middle;
}
.resonance-mini-num {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
}

/* 效果卷轴块 */
.relic-entry__effect {
  margin-top: auto;
  padding: 8px 10px;
  border-radius: 5px;
  background: rgba(114, 86, 52, 0.065);
  border: 1px solid rgba(138, 108, 68, 0.2);
}
.relic-entry__effect-label {
  display: block;
  margin-bottom: 3px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
  letter-spacing: 0.3px;
}
.relic-entry__effect-text {
  margin: 0;
  font-size: 12.8px;
  line-height: 1.65;
  color: var(--text-main);
  overflow-wrap: anywhere;
}

.filter-element-icon {
  width: 16px;
  height: 16px;
  object-fit: contain;
  vertical-align: -3px;
  margin-right: 3px;
}
.relic-cat-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.relic-tag-icon {
  width: 15px;
  height: 15px;
  object-fit: contain;
  vertical-align: -2px;
}
.relics-content :deep(.relic-hl) {
  color: #b85808;
  font-weight: 700;
}

/* 玩法规则：典籍图文速查卡 */
.rule-scope {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 6px;
  background: rgba(186, 114, 24, 0.1);
  border: 1px solid rgba(186, 114, 24, 0.32);
  border-left: 3.5px solid #c27816;
}
.rule-scope__badge {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #fff6e5;
  background: linear-gradient(180deg, #b86c18 0%, #8f4f0e 100%);
}
.rule-scope__text {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-main);
}
.rule-cards-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.rule-card {
  padding: 11px 13px;
  border-radius: 6px;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.28);
  box-shadow: inset 0 1px 0 rgba(255, 248, 234, 0.45);
}
.rule-card__title {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 800;
  color: var(--text-main);
  display: flex;
  align-items: center;
  gap: 6px;
}
.rule-card__title::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 1.5px;
  transform: rotate(45deg);
  background: #b5843c;
  flex-shrink: 0;
}
.rule-card p {
  margin: 0;
  font-size: 12.6px;
  line-height: 1.7;
  color: var(--text-muted);
}
.rule-card b {
  color: var(--text-main);
  font-weight: 700;
}
.rule-hint {
  margin: 0 0 12px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-muted);
}

/* 形状一览展台 */
.shape-catalog {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 10px;
}
.shape-catalog__item {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 8px 10px;
  border-radius: 6px;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.28);
  box-shadow: inset 0 1px 0 rgba(255, 248, 232, 0.45);
}
.shape-catalog__stage {
  min-height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.shape-catalog__meta {
  display: flex;
  align-items: baseline;
  gap: 5px;
  font-size: 12px;
  color: var(--text-muted);
}
.shape-catalog__meta strong {
  color: var(--text-main);
  font-weight: 800;
}

/* 规则页法盘预览 */
.fapan-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr));
  gap: 12px;
}
.fapan-card {
  position: relative;
  padding: 14px 16px;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.34);
  border-radius: 7px;
  box-shadow: 0 3px 10px rgba(34, 21, 9, 0.08), inset 0 1px 0 rgba(255, 248, 234, 0.5);
}
.fapan-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 14px;
}
.fapan-card__title-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.fapan-card__name { font-size: 15px; font-weight: 800; color: var(--text-main); }
.fapan-card__meta { font-size: 12px; color: var(--text-muted); }
.fapan-mode-toggle {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  background: var(--toggle-track-bg, rgba(112, 84, 52, 0.11));
  border: 1px solid var(--toggle-track-border, rgba(128, 98, 62, 0.34));
  box-shadow: var(--toggle-track-shadow, inset 0 1px 2px rgba(43, 31, 21, 0.08));
  border-radius: 6px;
  padding: 2px;
}
.fapan-mode-btn {
  border: none;
  background: transparent;
  padding: 4px 10px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  border-radius: 4px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.fapan-mode-btn:hover:not(.is-active) {
  color: var(--text-main);
  background: var(--toggle-hover-bg, rgba(248, 240, 224, 0.56));
}
.fapan-mode-btn.is-active {
  background: var(--toggle-active-bg, linear-gradient(180deg, #523b26 0%, #3a2819 100%));
  color: var(--toggle-active-color, #f6e7c8);
  font-weight: 700;
  box-shadow: var(--toggle-active-shadow, 0 1px 3px rgba(34, 21, 9, 0.28), inset 0 1px 0 rgba(255, 232, 192, 0.18));
}
.fapan-board-frame {
  width: fit-content;
  max-width: 100%;
  margin: 0 auto;
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(160deg, #3c2b1c 0%, #271b11 100%);
  border: 1.5px solid rgba(182, 142, 78, 0.45);
  box-shadow: 0 6px 16px rgba(24, 14, 6, 0.25), inset 0 1px 0 rgba(255, 232, 184, 0.15);
}
.fapan-board {
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  grid-template-rows: repeat(var(--rows), 1fr);
  gap: 3px;
  width: 248px;
  max-width: 100%;
  aspect-ratio: var(--cols) / var(--rows);
}
.fapan-cell {
  display: block;
  border-radius: 3px;
  min-width: 0;
  min-height: 0;
}
.fapan-cell.is-corner {
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
}
.fapan-cell.is-locked {
  background: rgba(24, 17, 11, 0.72);
  border: 1px solid rgba(112, 86, 56, 0.32);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.35);
}
.fapan-cell.is-open {
  background: linear-gradient(180deg, rgba(240, 224, 188, 0.94) 0%, rgba(216, 194, 152, 0.94) 100%);
  border: 1px solid rgba(168, 128, 68, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 250, 238, 0.55);
}
.fapan-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  justify-content: center;
  margin-top: 12px;
  font-size: 12px;
  color: var(--text-muted);
}
.fapan-legend__item { display: inline-flex; align-items: center; gap: 6px; }
.fapan-legend__item .fapan-cell { width: 13px; height: 13px; flex: 0 0 auto; }

/* 夜间模式适配 */
.dark-mode .relic-entry {
  border-color: rgba(168, 134, 88, 0.24);
  border-top-color: var(--relic-accent);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.34), inset 0 1px 0 rgba(255, 232, 188, 0.06);
}
.dark-mode .relic-entry__shape-pill,
.dark-mode .relic-meta-chip,
.dark-mode .relic-entry__effect,
.dark-mode .relics-meta-pill {
  background: rgba(255, 232, 196, 0.06);
  border-color: rgba(176, 140, 92, 0.22);
}
.dark-mode .relic-meta-chip--attr,
.dark-mode .relics-meta-pill--accent {
  background: rgba(107, 165, 160, 0.16);
  border-color: rgba(107, 165, 160, 0.34);
  color: #a8dbd6;
}
.dark-mode .relic-entry__resonances {
  background: rgba(224, 178, 76, 0.12);
  border-color: rgba(224, 178, 76, 0.28);
}
.dark-mode .relic-entry__res-label {
  color: #efc464;
}
.dark-mode .shape-mini__cell {
  background: rgba(228, 206, 166, 0.22);
  border-color: rgba(212, 176, 114, 0.58);
  box-shadow: none;
}
.dark-mode .relics-content :deep(.relic-hl) {
  color: #ffb14a;
}
.dark-mode .rule-card,
.dark-mode .shape-catalog__item,
.dark-mode .fapan-card {
  border-color: rgba(168, 134, 88, 0.24);
  box-shadow: inset 0 1px 0 rgba(255, 232, 188, 0.06);
}

@media (max-width: 720px) {
  .rule-cards-grid { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 640px) {
  .relics-topbar__meta { display: none; }
  .relics-content { padding-inline: 10px; }
  .relics-grid { grid-template-columns: minmax(0, 1fr); gap: 9px; }
  .relic-entry { padding: 11px; gap: 11px; }
  .relic-entry__aside { flex-basis: 64px; }
  .relic-entry :deep(.ui-item-card) { width: 64px; }
}
</style>
