<template>
  <div class="relic-simulator">
    <!-- 顶部控制面板：紧凑典籍工作台 -->
    <div class="sim-ctrl corner-nails">
      <!-- 1. 法盘格子设定（单行紧凑滑块 + 分段预设） -->
      <div class="sim-ctrl__section">
        <div class="sim-ctrl__header">
          <div class="sim-ctrl__title-wrap">
            <span class="sim-ctrl__title">法盘格子设定</span>
            <span class="sim-ctrl__badge">当前开启 <b>{{ openCells.size }}</b> / 52 格 · 点击棋盘格可自定义点亮或锁定</span>
          </div>
        </div>
        <div class="sim-level-row">
          <div class="sim-level-slider-wrap">
            <label class="sim-level-label" for="fapanLevelSlider">
              <span>法盘等级</span>
              <b class="sim-level-pill">Lv.{{ fapanLevel }}</b>
            </label>
            <input
              id="fapanLevelSlider"
              v-model.number="fapanLevel"
              type="range"
              min="1"
              max="30"
              step="1"
              class="sim-level-slider"
              @input="onLevelSliderChange"
            />
          </div>
          <div class="sim-btn-group sim-btn-group--track">
            <button type="button" class="sim-btn" :class="{ 'is-active': fapanLevel === 30 && openCells.size === 52 }" @click="setLevelQuick(30)">满级全开 (52格)</button>
            <button type="button" class="sim-btn" :class="{ 'is-active': fapanLevel === 1 && openCells.size === 22 }" @click="setLevelQuick(1)">初始中心 (22格)</button>
            <button type="button" class="sim-btn sim-btn--subtle" @click="clearAllGrids">清空全盘</button>
          </div>
        </div>
      </div>

      <!-- 2. 核心遗器选择 -->
      <div class="sim-ctrl__section">
        <div class="sim-ctrl__header">
          <span class="sim-ctrl__title">选择核心遗器（最多 4 种）</span>
          <span class="sim-ctrl__counter">已选 <b>{{ selectedCoreIds.length }}</b> / 4 种</span>
        </div>
        <div class="core-selector-grid">
          <div
            v-for="core in coreRelicOptions"
            :key="core.id"
            class="core-chip"
            :class="{ 'is-selected': selectedCoreIds.includes(core.id) }"
            role="button"
            tabindex="0"
            @click="toggleCoreRelic(core.id)"
            @keydown.enter.prevent="toggleCoreRelic(core.id)"
            @keydown.space.prevent="toggleCoreRelic(core.id)"
          >
            <div class="core-chip__slot">
              <img :src="getImageUrl(`/images/Common_ItemIcon/${core.icon}.webp`)" :alt="core.name" class="core-chip__icon" />
            </div>
            <div class="core-chip__info">
              <span class="core-chip__name">{{ core.name }}</span>
              <span class="core-chip__shape">{{ core.shape.width }}×{{ core.shape.height }} 格</span>
            </div>
            <span v-if="selectedCoreIds.includes(core.id)" class="core-chip__check" aria-hidden="true">✓</span>
          </div>
        </div>
      </div>

      <!-- 3. 限制与筛选紧凑工具条（合并数量限制与排除开关，释放首屏空间让棋盘前置） -->
      <div class="sim-ctrl__section sim-ctrl__section--compact">
        <div class="sim-rules-bar">
          <div class="inventory-quick-bar">
            <span class="inventory-quick-label">单品上限：</span>
            <div class="sim-btn-group sim-btn-group--track">
              <button
                type="button"
                class="sim-btn"
                :class="{ 'is-active': globalMaxCountPerRelic === 4 }"
                @click="setGlobalMaxCount(4)"
              >
                最多 4 件
              </button>
              <button
                type="button"
                class="sim-btn"
                :class="{ 'is-active': globalMaxCountPerRelic === 3 }"
                @click="setGlobalMaxCount(3)"
              >
                最多 3 件
              </button>
              <button
                type="button"
                class="sim-btn"
                :class="{ 'is-active': globalMaxCountPerRelic === null }"
                @click="setGlobalMaxCount(null)"
              >
                不限制
              </button>
            </div>
          </div>

          <div class="sim-expand-actions">
            <button
              type="button"
              class="sim-ctrl__toggle-btn"
              :class="{ 'is-open': showInventory, 'has-badge': hasCustomInventoryCount }"
              :aria-expanded="showInventory"
              @click="showInventory = !showInventory"
            >
              <span>
                自定义拥有量
                <template v-if="hasCustomInventoryCount">（{{ hasCustomInventoryCount }}）</template>
              </span>
              <svg class="sim-ctrl__toggle-chevron" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4.2 6.2a.75.75 0 0 1 1.06 0L8 8.94l2.74-2.74a.75.75 0 1 1 1.06 1.06l-3.27 3.27a.75.75 0 0 1-1.06 0L4.2 7.26a.75.75 0 0 1 0-1.06z" />
              </svg>
            </button>

            <button
              type="button"
              class="sim-ctrl__toggle-btn"
              :class="{ 'is-open': showFilters, 'has-badge': totalExcludedCount > 0 }"
              :aria-expanded="showFilters"
              @click="showFilters = !showFilters"
            >
              <span>
                排除属性 / 遗器
                <template v-if="totalExcludedCount > 0">（{{ totalExcludedCount }}）</template>
              </span>
              <svg class="sim-ctrl__toggle-chevron" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4.2 6.2a.75.75 0 0 1 1.06 0L8 8.94l2.74-2.74a.75.75 0 1 1 1.06 1.06l-3.27 3.27a.75.75 0 0 1-1.06 0L4.2 7.26a.75.75 0 0 1 0-1.06z" />
              </svg>
            </button>
          </div>
        </div>

        <!-- 展开的各遗器精细拥有量控制面板 -->
        <div v-show="showInventory" class="inventory-panel">
          <div class="inventory-toolbar">
            <div class="inventory-filter-tabs">
              <span
                class="inv-tab"
                :class="{ 'is-active': inventoryFilterCat === 'all' }"
                @click="inventoryFilterCat = 'all'"
              >
                全部 ({{ baseRelics.length }})
              </span>
              <span
                v-for="cat in allCategoryNames"
                :key="cat"
                class="inv-tab"
                :class="{ 'is-active': inventoryFilterCat === cat }"
                @click="inventoryFilterCat = cat"
              >
                <img :src="getElementIconUrl(cat)" :alt="cat" class="inline-element-icon" />
                {{ cat }}
              </span>
            </div>
            <div class="inventory-batch-actions">
              <button type="button" class="sim-btn sim-btn--xs" @click="batchSetMaxCount(4)">全部设为 4</button>
              <button type="button" class="sim-btn sim-btn--xs" @click="batchSetMaxCount(3)">全部设为 3</button>
              <button type="button" class="sim-btn sim-btn--xs" @click="batchSetMaxCount(1)">全部设为 1</button>
              <button type="button" class="sim-btn sim-btn--xs sim-btn--subtle" @click="resetAllMaxCounts">重置数量</button>
            </div>
          </div>

          <div class="inventory-grid">
            <div
              v-for="relic in filteredBaseRelics"
              :key="relic.id"
              class="inv-card"
              :class="{
                'is-zero': getRelicMaxCount(relic.id) === 0,
                'is-placed': getRelicUsedCount(relic.id) > 0,
                'is-full': getRelicUsedCount(relic.id) > 0 && getRelicUsedCount(relic.id) >= getRelicMaxCount(relic.id)
              }"
            >
              <div class="inv-card__top">
                <div class="inv-card__icon-slot" :class="`element-${getElementClass(relic.categoryName)}`">
                  <img
                    :src="getImageUrl(`/images/Common_ItemIcon/${relic.icon}.webp`)"
                    :alt="relic.name"
                    class="inv-card__icon"
                  />
                </div>
                <div class="inv-card__main">
                  <div class="inv-card__head">
                    <span class="inv-card__name" :title="relic.name">{{ relic.name }}</span>
                    <span class="inv-card__shape">{{ relic.shape.width }}×{{ relic.shape.height }} 格</span>
                  </div>
                  <div class="inv-card__tags">
                    <span class="inv-attr-badge" :class="`element-${getElementClass(relic.categoryName)}`">
                      {{ relic.attributeName }}
                    </span>
                    <span class="inv-cat-badge">
                      <img :src="getElementIconUrl(relic.categoryName)" :alt="relic.categoryName" class="inline-element-icon" />
                      {{ relic.categoryName }}
                    </span>
                  </div>
                  <div v-if="getRelicEffectText(relic, 1)" class="inv-card__lv1">
                    <span class="inv-card__lv1-tag">Lv.1</span>
                    <span class="inv-card__lv1-text" v-html="formatRelicEffect(getRelicEffectText(relic, 1))"></span>
                  </div>
                </div>
              </div>
              <div class="inv-card__bottom">
                <label
                  class="inv-required-check"
                  :class="{ 'is-checked': isRelicRequired(relic.id) }"
                  :title="isRelicRequired(relic.id) ? '已设为必选：自动搭配时必须包含该遗器' : '设为必选：自动搭配时必须包含该遗器'"
                >
                  <input
                    type="checkbox"
                    class="inv-required-input"
                    :checked="isRelicRequired(relic.id)"
                    @change="toggleRelicRequired(relic.id)"
                  />
                  <span class="inv-required-box" aria-hidden="true">
                    <svg v-if="isRelicRequired(relic.id)" viewBox="0 0 14 14" class="inv-check-icon">
                      <path d="M2.5 7.2L5.5 10.2L11.5 3.8" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                  </span>
                  <span class="inv-required-text">必选</span>
                </label>
                <div class="inv-card__ctrl-right">
                  <span class="inv-used-indicator">
                    已用 <b>{{ getRelicUsedCount(relic.id) }}</b>
                  </span>
                  <div class="stepper-ctrl" title="可用上限">
                    <button
                      type="button"
                      class="stepper-btn"
                      :disabled="getRelicMaxCount(relic.id) <= 0"
                      @click="stepRelicMaxCount(relic.id, -1)"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      max="99"
                      class="stepper-input"
                      :value="getRelicMaxCount(relic.id)"
                      @change="onStepperInputChange(relic.id, $event)"
                    />
                    <button
                      type="button"
                      class="stepper-btn"
                      @click="stepRelicMaxCount(relic.id, 1)"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 展开的属性与遗器过滤排除面板 -->
        <div v-show="showFilters" class="filter-options-wrap">
          <div class="filter-group">
            <span class="filter-group__label">排除属性：</span>
            <div class="filter-pills">
              <span
                v-for="stat in allStatNames"
                :key="stat"
                class="filter-pill"
                :class="{ 'is-excluded': excludedStats.includes(stat) }"
                @click="toggleExcludedStat(stat)"
              >
                {{ stat }}
              </span>
            </div>
          </div>
          <div v-if="excludedRelicIds.length" class="filter-group">
            <span class="filter-group__label">单件排除：</span>
            <div class="filter-pills">
              <span
                v-for="rid in excludedRelicIds"
                :key="rid"
                class="filter-pill is-excluded"
                @click="removeExcludedRelic(rid)"
              >
                {{ getRelicName(rid) }} ✕
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 4. 求解触发与状态反馈条 -->
      <div class="sim-action-row">
        <button type="button" class="sim-main-btn" @click="runAutoSolver">
          智能自动装配
        </button>
        <button type="button" class="sim-reset-btn" @click="resetPlacements">
          清空已放置
        </button>
        <div v-if="solutionNotice" class="sim-notice" :class="solutionNoticeType">
          {{ solutionNotice }}
        </div>
      </div>
    </div>

    <!-- 法盘主体展示区域（居中核心祭坛舞台） -->
    <div class="board-stage-wrap corner-nails">
      <div class="board-header">
        <div class="board-title-group">
          <span class="board-title">法盘 · 亚空回廊</span>
          <span class="board-desc">8 × 7 八角星盘 · 点击已放置遗器可查看效果或单独卸下</span>
        </div>
        <div class="board-stats-quick">
          <span class="quick-stat-chip">
            <span class="quick-stat-chip__label">占格</span>
            <b>{{ solution?.usedCellCount || 0 }} / {{ openCells.size }}</b>
          </span>
          <span class="quick-stat-chip">
            <span class="quick-stat-chip__label">利用率</span>
            <b>{{ solution ? Math.round(solution.fillRate * 100) : 0 }}%</b>
          </span>
          <span v-if="allResonanceStatus.length" class="quick-stat-chip quick-stat-chip--gold">
            <span class="quick-stat-chip__label">共鸣</span>
            <b>{{ allResonanceStatus.filter(r => r.isMet).length }} / {{ allResonanceStatus.length }}</b>
          </span>
        </div>
      </div>

      <!-- 8×7 法盘底板 + 跨格遗器 + SVG 共鸣光束 -->
      <div ref="boardRef" class="fapan-stage">
        <!-- 底层网格插槽（8×7，四角镂空，提供交互点击切换开/关） -->
        <div class="board-grid-slots" :style="{ '--cols': 8, '--rows': 7 }">
          <template v-for="y in 7" :key="`row-${y-1}`">
            <template v-for="x in 8" :key="`cell-${x-1}-${y-1}`">
              <div
                class="grid-slot"
                :class="{
                  'is-corner': isPermanentCorner(x - 1, y - 1),
                  'is-open': !isPermanentCorner(x - 1, y - 1) && openCells.has(`${x - 1},${y - 1}`),
                  'is-locked': !isPermanentCorner(x - 1, y - 1) && !openCells.has(`${x - 1},${y - 1}`),
                  'is-energy-range': activeEnergyRangeCells.has(`${x - 1},${y - 1}`)
                }"
                :title="getSlotTitle(x - 1, y - 1)"
                @click="onSlotClick(x - 1, y - 1)"
              >
                <span v-if="activeEnergyRangeCells.has(`${x - 1},${y - 1}`)" class="range-diamond-icon">✦</span>
              </div>
            </template>
          </template>
        </div>

        <!-- 上层遗器装配（跨格铺放） -->
        <div class="board-placed-layer" :style="{ '--cols': 8, '--rows': 7 }">
          <div
            v-for="(item, idx) in placedRelics"
            :key="`${item.relicId}-${idx}`"
            class="relic-block"
            :class="[
              `element-${getElementClass(item.relic?.categoryName, item.isCore)}`,
              { 'is-core': item.isCore, 'is-active-inspect': inspectingRelic?.relicId === item.relicId }
            ]"
            :style="{
              gridColumn: `${item.x + 1} / span ${item.width}`,
              gridRow: `${item.y + 1} / span ${item.height}`
            }"
            @click="inspectRelic(item)"
          >
            <span class="relic-block__roman">{{ getRomanLevel(item.level || 5) }}</span>
            <img
              :src="getBoardRelicImg(item.relic)"
              :alt="item.relic.name"
              class="relic-block__img"
              @error="handleBoardImgError($event, item.relic)"
            />
            <span class="relic-block__tag">{{ item.relic.name }}</span>
          </div>
        </div>

        <!-- SVG 炫彩共鸣发光光束层（轻盈通透微光） -->
        <svg v-if="resonanceBeams.length" class="board-beam-layer" viewBox="0 0 100 100" preserveAspectRatio="none">
          <defs>
            <filter id="beamSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="0.8" />
            </filter>
          </defs>
          <g v-for="(beam, bIdx) in resonanceBeams" :key="`beam-${bIdx}`">
            <!-- 柔和微光晕外层 -->
            <line
              :x1="beam.x1"
              :y1="beam.y1"
              :x2="beam.x2"
              :y2="beam.y2"
              :stroke="beam.color"
              stroke-width="1.8"
              stroke-linecap="round"
              opacity="0.28"
              filter="url(#beamSoftGlow)"
            />
            <!-- 核心细光束内层 -->
            <line
              :x1="beam.x1"
              :y1="beam.y1"
              :x2="beam.x2"
              :y2="beam.y2"
              :stroke="beam.color"
              stroke-width="0.75"
              stroke-linecap="round"
              opacity="0.45"
            />
          </g>
        </svg>
      </div>

      <!-- 选中遗器详情弹层/卡片 -->
      <div v-if="inspectingRelic" class="relic-inspect-bar">
        <div class="inspect-relic-left">
          <img :src="getImageUrl(`/images/Common_ItemIcon/${inspectingRelic.relic.icon}.webp`)" class="inspect-icon" />
          <div class="inspect-text">
            <div class="inspect-title-row">
              <span class="inspect-name">{{ inspectingRelic.relic.name }}</span>
              <span class="inspect-meta">（{{ inspectingRelic.width }}×{{ inspectingRelic.height }}格 · {{ inspectingRelic.relic.categoryName || '核心' }}）</span>
            </div>
            <p class="inspect-effect" v-html="formatRelicEffect(getRelicEffectText(inspectingRelic.relic, inspectingRelic.level || 5))"></p>
          </div>
        </div>
        <div class="inspect-actions">
          <button type="button" class="inspect-action-btn" @click="removePlacedRelic(inspectingRelic)">卸下此件</button>
          <button v-if="!inspectingRelic.isCore" type="button" class="inspect-action-btn inspect-action-btn--warn" @click="excludeThisRelic(inspectingRelic.relic.id)">排除此件</button>
          <button type="button" class="inspect-action-btn inspect-action-btn--close" @click="inspectingRelic = null">关闭 ✕</button>
        </div>
      </div>
    </div>

    <!-- 底部收益面板：全局属性总加成置顶 + 核心共鸣达成清单 -->
    <div class="sim-summary corner-nails">
      <!-- 全局加成汇总 -->
      <div class="summary-section">
        <h4 class="summary-title">全局属性收益汇总</h4>
        <div v-if="solution?.totalStats?.length" class="stats-cloud">
          <div v-for="stat in solution.totalStats" :key="stat.name" class="stat-badge">
            <span class="stat-badge__name">{{ stat.name }}</span>
            <span class="stat-badge__val">+{{ stat.value }}{{ stat.name.includes('率') || stat.name.includes('伤害') || stat.name.includes('加成') || stat.name.includes('缩减') || stat.name.includes('攻击') ? '%' : '' }}</span>
            <span class="stat-badge__count">{{ stat.count }}件</span>
          </div>
        </div>
        <p v-else class="summary-empty">法盘上暂未放置提供基础属性的遗器。</p>
      </div>

      <!-- 共鸣激活清单 -->
      <div class="summary-section">
        <h4 class="summary-title">核心共鸣达成情况</h4>
        <div v-if="allResonanceStatus.length" class="resonance-list">
          <div
            v-for="(res, rIdx) in allResonanceStatus"
            :key="`res-${rIdx}`"
            class="res-item"
            :class="{ 'is-met': res.isMet }"
          >
            <span class="res-item__status">{{ res.isMet ? '已激活' : '未达成' }}</span>
            <div class="res-item__content">
              <div class="res-item__head">
                <span class="res-item__core-name">{{ res.coreName }}</span>
                <div class="resonance-req-badges">
                  <span
                    v-for="part in (res.requirementParts || parseRequirementParts(res.requirement))"
                    :key="part.categoryName"
                    class="resonance-req-badge"
                  >
                    <img :src="getElementIconUrl(part.categoryName)" :alt="part.categoryName" class="resonance-req-icon" />
                    <span class="resonance-req-num">×{{ part.count }}</span>
                  </span>
                </div>
              </div>
              <span class="res-item__desc" v-html="formatRelicEffect(res.text)"></span>
            </div>
          </div>
        </div>
        <p v-else class="summary-empty">未选择核心遗器或暂无共鸣需求。</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, nextTick } from 'vue'
import { getImageUrl } from '../../utils/env.js'
import {
  isPermanentCorner,
  getCoreResonanceRangeCells,
  getDefaultOpenGridSet,
  solveFapanPlacement,
  evaluateResonances,
  parseRequirementParts,
  getElementSlug,
  formatRelicEffect
} from '../../utils/relicSolver.js'

const props = defineProps({
  relics: {
    type: Array,
    default: () => []
  },
  fapan: {
    type: Array,
    default: () => []
  },
  dungeons: {
    type: Array,
    default: () => []
  }
})

// 棋盘格位状态
const fapanLevel = ref(30)
const openCells = ref(new Set())
const boardRef = ref(null)

// 选定核心与过滤配置
const selectedCoreIds = ref(['core_107', 'core_102', 'core_104', 'core_103']) // 默认选雷鸣杖冠、涓流长卷、虚空圣杯、圣辉御盾
const excludedStats = ref([])
const excludedRelicIds = ref([])
const showFilters = ref(false)

// 基础遗器库存、必选与数量上限配置
const globalMaxCountPerRelic = ref(4) // 全局单品上限（默认每种最多 4 件）
const relicMaxCounts = ref({}) // 单个遗器限制 { [relicId]: number }
const requiredRelicIds = ref([]) // 勾选必选的基础遗器列表
const showInventory = ref(false)
const inventoryFilterCat = ref('all')

// 放置结果
const solution = ref(null)
const inspectingRelic = ref(null)
const solutionNotice = ref('')
const solutionNoticeType = ref('is-info')

// 基础选项提取
const coreRelicOptions = computed(() => {
  return props.relics.filter(r => r.type === 'core')
})

const baseRelics = computed(() => {
  return props.relics.filter(r => r.type === 'base')
})

const filteredBaseRelics = computed(() => {
  if (inventoryFilterCat.value === 'all') return baseRelics.value
  return baseRelics.value.filter(r => r.categoryName === inventoryFilterCat.value)
})

const hasCustomInventoryCount = computed(() => {
  return Object.keys(relicMaxCounts.value).length
})

const STAT_DISPLAY_ORDER = [
  '物理攻击',
  '魔法攻击',
  '物理穿透',
  '魔法穿透',
  '火属性伤害',
  '水属性伤害',
  '地属性伤害',
  '风属性伤害',
  '暴击率',
  '暴击伤害',
  '攻速加成',
  '冷却缩减',
  '生命值',
  '法力值',
  '物理防御',
  '魔法防御',
  '物理伤害减免',
  '魔法伤害减免',
  '暴击抗性',
  '移速加成',
]

const allStatNames = computed(() => {
  const set = new Set()
  for (const r of props.relics) {
    if (r.type === 'base' && r.attributeName) set.add(r.attributeName)
  }
  return Array.from(set).sort((a, b) => {
    const ia = STAT_DISPLAY_ORDER.indexOf(a)
    const ib = STAT_DISPLAY_ORDER.indexOf(b)
    if (ia !== -1 && ib !== -1) return ia - ib
    if (ia !== -1) return -1
    if (ib !== -1) return 1
    return a.localeCompare(b, 'zh-CN')
  })
})

const allCategoryNames = ['火属性', '水属性', '地属性', '风属性']

const totalExcludedCount = computed(() => {
  return excludedStats.value.length + excludedRelicIds.value.length
})

const placedRelics = computed(() => solution.value?.placedRelics || [])

// 所有选定核心的共鸣达标状态（同一核心的词条按核心聚合在一起展示）
const allResonanceStatus = computed(() => {
  if (!solution.value) {
    const selectedCores = coreRelicOptions.value.filter(c => selectedCoreIds.value.includes(c.id))
    return evaluateResonances([], selectedCores).all
  }
  return solution.value.allResonances || [...solution.value.activeResonances, ...solution.value.unmetResonances]
})

// 初始化与等级切换
function initBoardGrids() {
  const fCells = props.fapan[0]?.cells || []
  openCells.value = getDefaultOpenGridSet(fapanLevel.value, fCells)
}

function onLevelSliderChange() {
  initBoardGrids()
  runAutoSolver()
}

function setLevelQuick(lv) {
  fapanLevel.value = lv
  initBoardGrids()
  runAutoSolver()
}

function clearAllGrids() {
  openCells.value.clear()
  resetPlacements()
}

function onSlotClick(x, y) {
  if (isPermanentCorner(x, y)) return
  const key = `${x},${y}`
  if (openCells.value.has(key)) {
    openCells.value.delete(key)
    // 移除落在该格子上的遗器
    if (solution.value?.placedRelics) {
      solution.value.placedRelics = solution.value.placedRelics.filter(p => {
        const inX = x >= p.x && x < p.x + p.width
        const inY = y >= p.y && y < p.y + p.height
        return !(inX && inY)
      })
    }
  } else {
    openCells.value.add(key)
  }
}

function getSlotTitle(x, y) {
  if (isPermanentCorner(x, y)) return '永久隐藏切角（不可用）'
  const key = `${x},${y}`
  return openCells.value.has(key) ? `已开启可用 (${x}, ${y}) · 点击可锁定` : `未开启锁定 (${x}, ${y}) · 点击可开启`
}

// 核心遗器选择
function toggleCoreRelic(id) {
  const idx = selectedCoreIds.value.indexOf(id)
  if (idx >= 0) {
    selectedCoreIds.value.splice(idx, 1)
  } else {
    if (selectedCoreIds.value.length >= 4) {
      solutionNotice.value = '核心遗器同场最多只能放置 4 种！'
      solutionNoticeType.value = 'is-warn'
      return
    }
    selectedCoreIds.value.push(id)
  }
  runAutoSolver()
}

// 排除过滤
function toggleExcludedStat(stat) {
  const idx = excludedStats.value.indexOf(stat)
  if (idx >= 0) excludedStats.value.splice(idx, 1)
  else excludedStats.value.push(stat)
  runAutoSolver()
}

function removeExcludedRelic(rid) {
  excludedRelicIds.value = excludedRelicIds.value.filter(id => id !== rid)
  runAutoSolver()
}

function getRelicName(rid) {
  return props.relics.find(r => r.id === rid)?.name || rid
}

// 基础遗器库存、必选与数量上限方法
function isRelicRequired(id) {
  return requiredRelicIds.value.includes(id)
}

function toggleRelicRequired(id) {
  const idx = requiredRelicIds.value.indexOf(id)
  if (idx >= 0) {
    requiredRelicIds.value.splice(idx, 1)
  } else {
    requiredRelicIds.value.push(id)
    // 设为必选时，若当前可用上限为 0，自动提升为至少 1
    if (getRelicMaxCount(id) <= 0) {
      relicMaxCounts.value = { ...relicMaxCounts.value, [id]: 1 }
    }
  }
  runAutoSolver()
}

function getRelicMaxCount(id) {
  if (relicMaxCounts.value[id] !== undefined) {
    return relicMaxCounts.value[id]
  }
  if (typeof globalMaxCountPerRelic.value === 'number') {
    return globalMaxCountPerRelic.value
  }
  return 99
}

function setGlobalMaxCount(val) {
  globalMaxCountPerRelic.value = val
  relicMaxCounts.value = {}
  runAutoSolver()
}

function stepRelicMaxCount(id, delta) {
  const current = getRelicMaxCount(id)
  const next = Math.max(0, Math.min(99, current + delta))
  relicMaxCounts.value = { ...relicMaxCounts.value, [id]: next }
  // 上限设为 0 时自动取消必选
  if (next <= 0 && isRelicRequired(id)) {
    requiredRelicIds.value = requiredRelicIds.value.filter(rid => rid !== id)
  }
  runAutoSolver()
}

function onStepperInputChange(id, event) {
  const val = parseInt(event.target.value, 10)
  const validVal = isNaN(val) ? 0 : Math.max(0, Math.min(99, val))
  relicMaxCounts.value = { ...relicMaxCounts.value, [id]: validVal }
  // 上限设为 0 时自动取消必选
  if (validVal <= 0 && isRelicRequired(id)) {
    requiredRelicIds.value = requiredRelicIds.value.filter(rid => rid !== id)
  }
  runAutoSolver()
}

function batchSetMaxCount(val) {
  const next = {}
  for (const r of baseRelics.value) {
    next[r.id] = val
  }
  relicMaxCounts.value = next
  globalMaxCountPerRelic.value = val
  if (val <= 0) {
    requiredRelicIds.value = []
  }
  runAutoSolver()
}

function resetAllMaxCounts() {
  relicMaxCounts.value = {}
  globalMaxCountPerRelic.value = 4
  requiredRelicIds.value = []
  runAutoSolver()
}

function getRelicUsedCount(id) {
  if (!solution.value?.placedRelics) return 0
  return solution.value.placedRelics.filter(p => p.relicId === id).length
}

// 求解器驱动
function runAutoSolver() {
  if (!openCells.value.size) {
    solutionNotice.value = '当前未开启任何法盘格子，请先点击开启格子！'
    solutionNoticeType.value = 'is-warn'
    solution.value = null
    return
  }

  const res = solveFapanPlacement({
    openCells: openCells.value,
    selectedCoreIds: selectedCoreIds.value,
    excludedStats: excludedStats.value,
    excludedCategories: [],
    excludedRelicIds: excludedRelicIds.value,
    requiredRelicIds: requiredRelicIds.value,
    relicMaxCounts: relicMaxCounts.value,
    globalMaxCountPerRelic: globalMaxCountPerRelic.value,
    allRelics: props.relics
  })

  solution.value = res
  if (res.placedRelics.length === 0) {
    solutionNotice.value = '在当前开启格子与过滤条件下，未能放置任何遗器。'
    solutionNoticeType.value = 'is-warn'
  } else {
    const isLimited = globalMaxCountPerRelic.value !== null || hasCustomInventoryCount.value > 0
    const limitTip = (isLimited && res.fillRate < 0.98) ? '（受单品数量上限约束未填满空余格）' : ''
    const reqTip = (res.missingRequiredRelicIds && res.missingRequiredRelicIds.length)
      ? '，部分必选遗器因空间不足未能放置'
      : (requiredRelicIds.value.length ? '，已满足所有勾选必选' : '')
    solutionNotice.value = `装配完成！共放置 ${res.placedRelics.length} 件遗器，激活 ${res.activeResonances.length} 条共鸣，格子利用率 ${Math.round(res.fillRate * 100)}%${limitTip}${reqTip}`
    solutionNoticeType.value = 'is-success'
  }
}

function resetPlacements() {
  if (solution.value) {
    solution.value.placedRelics = []
    solution.value.usedCellCount = 0
    solution.value.fillRate = 0
    solution.value.activeResonances = []
    solution.value.totalStats = []
  }
  inspectingRelic.value = null
  solutionNotice.value = '已清空法盘装配。'
  solutionNoticeType.value = 'is-info'
}

// 遗器检视与单件操作
function inspectRelic(item) {
  inspectingRelic.value = item
}

function removePlacedRelic(target) {
  if (!solution.value) return
  solution.value.placedRelics = solution.value.placedRelics.filter(p => p !== target)
  inspectingRelic.value = null
}

function excludeThisRelic(relicId) {
  if (!excludedRelicIds.value.includes(relicId)) {
    excludedRelicIds.value.push(relicId)
  }
  inspectingRelic.value = null
  runAutoSolver()
}

function getRelicEffectText(relic, lv = 5) {
  return relic.levels?.[lv - 1]?.text || relic.desc || relic.tip || ''
}

// 视觉样式辅助
function getElementIconUrl(catName) {
  const slug = getElementSlug(catName)
  return slug ? getImageUrl(`/images/relics/relic_atr_${slug}.webp`) : ''
}

function getElementClass(catName, isCore = false) {
  if (isCore) return 'core'
  switch (catName) {
    case '火属性': return 'fire'
    case '水属性': return 'water'
    case '地属性': return 'earth'
    case '风属性': return 'wind'
    default: return 'core'
  }
}

const getBoardRelicImg = (relic) => {
  if (!relic?.id) return ''
  return getImageUrl(`/images/relics/board/${relic.id}.webp`)
}

const handleBoardImgError = (event, relic) => {
  if (!relic || !event?.target) return
  const fallback = getImageUrl(`/images/Common_ItemIcon/${relic.icon}.webp`)
  if (event.target.src !== fallback) {
    event.target.src = fallback
  }
}

function getRomanLevel(lv) {
  const roman = ['I', 'II', 'III', 'IV', 'V']
  return roman[lv - 1] || 'I'
}

// 当前生效的核心十字共鸣能量范围 (Set<"x,y">)
const activeEnergyRangeCells = computed(() => {
  const set = new Set()
  const cores = placedRelics.value.filter(p => p.isCore)
  const targetCores = inspectingRelic.value?.isCore ? [inspectingRelic.value] : cores
  for (const c of targetCores) {
    const range = getCoreResonanceRangeCells(c)
    for (const k of range) {
      if (openCells.value.has(k)) {
        set.add(k)
      }
    }
  }
  return set
})

// 计算共鸣发光光束坐标 (0..100 SVG 百分比坐标，柔和淡雅连线，严格仅限十字能量范围内)
const resonanceBeams = computed(() => {
  if (!solution.value || !solution.value.placedRelics) return []
  const beams = []
  const placed = solution.value.placedRelics
  const cores = placed.filter(p => p.isCore)
  const bases = placed.filter(p => !p.isCore)

  for (const core of cores) {
    const cx1 = ((core.x + core.width / 2) / 8) * 100
    const cy1 = ((core.y + core.height / 2) / 7) * 100

    // 计算当前核心的十字能量范围
    const coreRangeCells = getCoreResonanceRangeCells(core)

    // 统计各元素所需满足的最大配额
    const neededCounts = {}
    for (const res of (core.relic.resonances || [])) {
      for (const part of (res.requirementParts || [])) {
        neededCounts[part.categoryName] = Math.max(neededCounts[part.categoryName] || 0, part.count || 0)
      }
    }

    // 针对每个需要共鸣的元素，严格仅连接落在当前核心十字能量范围内的基础遗器
    const connectedBases = new Set()
    for (const [elementName, neededCount] of Object.entries(neededCounts)) {
      if (neededCount <= 0) continue

      const inRangeBases = bases.filter(b => {
        if (b.relic?.categoryName !== elementName || connectedBases.has(b)) return false
        for (let dy = 0; dy < b.height; dy += 1) {
          for (let dx = 0; dx < b.width; dx += 1) {
            if (coreRangeCells.has(`${b.x + dx},${b.y + dy}`)) return true
          }
        }
        return false
      })

      const candidates = inRangeBases
        .map(b => {
          const bx = ((b.x + b.width / 2) / 8) * 100
          const by = ((b.y + b.height / 2) / 7) * 100
          const dist = Math.hypot(bx - cx1, by - cy1)
          return { base: b, dist, bx, by }
        })
        .sort((a, b) => a.dist - b.dist)
        .slice(0, neededCount)

      let color = '#ffd666'
      if (elementName === '火属性') color = '#ff7875'
      else if (elementName === '水属性') color = '#69c0ff'
      else if (elementName === '地属性') color = '#ffd666'
      else if (elementName === '风属性') color = '#95de64'

      for (const item of candidates) {
        connectedBases.add(item.base)
        beams.push({
          x1: cx1,
          y1: cy1,
          x2: item.bx,
          y2: item.by,
          color
        })
      }
    }
  }
  return beams
})

onMounted(() => {
  initBoardGrids()
  runAutoSolver()
})
</script>

<style scoped>
.relic-simulator {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
}

/* 控制面板：紧凑典籍沙盘工作台 */
.sim-ctrl {
  position: relative;
  padding: 14px 16px;
  border-radius: 7px;
  display: flex;
  flex-direction: column;
  gap: 11px;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.34);
  box-shadow:
    0 3px 10px rgba(34, 21, 9, 0.08),
    inset 0 1px 0 rgba(255, 249, 236, 0.55);
}
.sim-ctrl__section {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-bottom: 11px;
  border-bottom: 1px dashed rgba(138, 108, 68, 0.28);
}
.sim-ctrl__section--compact {
  gap: 8px;
}
.sim-ctrl__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
}
.sim-ctrl__title {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text-main, #3e2a14);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.sim-ctrl__title::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 1px;
  transform: rotate(45deg);
  background: #b5843c;
  flex-shrink: 0;
}
.sim-ctrl__badge {
  font-size: 11.5px;
  color: var(--text-muted, #735a3d);
}
.sim-ctrl__badge b {
  color: var(--text-main, #3e2a14);
}
.sim-ctrl__counter {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
  background: rgba(188, 146, 58, 0.12);
  border: 1px solid rgba(188, 146, 58, 0.3);
}
.sim-ctrl__counter b {
  color: #9e6b14;
}
.sim-rules-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.sim-expand-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}
.sim-ctrl__toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--rb-toggle-border, rgba(138, 108, 68, 0.38));
  background: var(--rb-toggle-bg, rgba(246, 238, 222, 0.72));
  color: var(--rb-toggle-color, var(--text-main, #46311c));
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.35;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.sim-ctrl__toggle-btn:hover {
  background: var(--rb-toggle-hover-bg, rgba(236, 222, 196, 0.92));
  border-color: var(--rb-toggle-hover-border, rgba(138, 102, 58, 0.62));
}
.sim-ctrl__toggle-btn.is-open {
  background: var(--rb-active-bg, #46311f);
  color: var(--rb-active-color, #f6e7c8);
  border-color: var(--rb-active-border, #6b4e32);
  box-shadow: 0 2px 5px rgba(34, 21, 9, 0.22);
}
.sim-ctrl__toggle-btn.has-badge:not(.is-open) {
  background: var(--rb-toggle-hover-bg, rgba(196, 152, 64, 0.16));
  border-color: var(--rb-toggle-hover-border, rgba(186, 136, 46, 0.6));
}
.sim-ctrl__toggle-chevron {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  transition: transform 0.18s ease;
}
.sim-ctrl__toggle-btn.is-open .sim-ctrl__toggle-chevron {
  transform: rotate(180deg);
}

/* 等级滑块与胡桃木分段条 */
.sim-level-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}
.sim-level-slider-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 260px;
}
.sim-level-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--text-muted);
  white-space: nowrap;
}
.sim-level-pill {
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 800;
  color: #f6e7c8;
  background: linear-gradient(180deg, #563e28 0%, #3c2a1a 100%);
  box-shadow: inset 0 1px 0 rgba(255, 232, 192, 0.2);
}
.sim-level-slider {
  flex: 1;
  background: transparent;
  accent-color: var(--rb-slider-accent, #5c4028);
  cursor: pointer;
}
.sim-btn-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.sim-btn-group--track {
  gap: 2px;
  padding: 2px;
  border-radius: 6px;
  background: var(--toggle-track-bg, rgba(112, 84, 52, 0.11));
  border: 1px solid var(--toggle-track-border, rgba(128, 98, 62, 0.34));
  box-shadow: var(--toggle-track-shadow, inset 0 1px 2px rgba(43, 31, 21, 0.08));
}
.sim-btn {
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  border-radius: 4px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-muted, #6b5134);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.sim-btn:not(.sim-btn-group--track .sim-btn) {
  border-color: var(--border-soft, rgba(138, 108, 68, 0.35));
  background: var(--paper-solid, #f4ebda);
  color: var(--text-main, #3e2a14);
}
.sim-btn:hover:not(.is-active) {
  color: var(--text-main, #3e2a14);
  background: var(--toggle-hover-bg, rgba(248, 240, 224, 0.65));
}
.sim-btn.is-active {
  background: var(--rb-active-bg, #46311f);
  color: var(--rb-active-color, #f6e7c8);
  border-color: var(--rb-active-border, #6b4e32);
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(34, 21, 9, 0.26), inset 0 1px 0 rgba(255, 232, 192, 0.16);
}
.sim-btn--subtle {
  color: var(--text-muted, #7d6447);
}

/* 核心遗器选择卡片网格（4列紧凑典籍徽章卡） */
.core-selector-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.core-chip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 9px 6px 7px;
  background: rgba(114, 86, 52, 0.055);
  border: 1px solid rgba(138, 108, 68, 0.28);
  border-radius: 6px;
  cursor: pointer;
  user-select: none;
  transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.core-chip:hover {
  transform: translateY(-1px);
  background: rgba(188, 146, 58, 0.11);
  border-color: rgba(182, 136, 52, 0.52);
}
.core-chip.is-selected {
  background: linear-gradient(135deg, rgba(212, 166, 62, 0.22) 0%, rgba(164, 118, 36, 0.12) 100%);
  border-color: #c9942a;
  box-shadow: 0 2px 8px rgba(176, 128, 34, 0.2), inset 0 0 0 1px rgba(232, 192, 86, 0.45);
}
.core-chip__slot {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(84, 62, 36, 0.72), rgba(44, 31, 18, 0.88));
  border: 1px solid rgba(176, 138, 76, 0.45);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.35);
}
.core-chip.is-selected .core-chip__slot {
  background: linear-gradient(135deg, rgba(162, 116, 26, 0.92), rgba(75, 50, 10, 0.96));
  border-color: #ecc446;
  box-shadow: 0 0 6px rgba(236, 196, 70, 0.4);
}
.core-chip__icon {
  width: 28px;
  height: 28px;
  object-fit: contain;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
}
.core-chip__info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
  flex: 1;
}
.core-chip__name {
  font-size: 12.2px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.core-chip__shape {
  font-size: 10.5px;
  color: var(--text-muted, #735a3d);
}
.core-chip__check {
  position: absolute;
  top: 4px;
  right: 5px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 800;
  color: #fff8e6;
  background: linear-gradient(180deg, #c99024 0%, #986712 100%);
  box-shadow: 0 1px 3px rgba(56, 34, 8, 0.35);
}

.sim-ctrl__title-wrap {
  display: flex;
  align-items: baseline;
  gap: 8px;
  flex-wrap: wrap;
}
.sim-ctrl__subtitle {
  font-size: 12px;
  font-weight: normal;
  color: var(--text-muted, #777);
}

/* 基础遗器库存快捷与详情面板 */
.inventory-quick-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.inventory-quick-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--rb-label-color, var(--text-muted, #5c462d));
  white-space: nowrap;
}
.inventory-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 8px;
  padding: 12px;
  background: rgba(114, 86, 52, 0.055);
  border-radius: 6px;
  border: 1px solid rgba(138, 108, 68, 0.28);
}
.inventory-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  flex-wrap: wrap;
}
.inventory-filter-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
  padding: 2px;
  border-radius: 6px;
  background: var(--toggle-track-bg, rgba(112, 84, 52, 0.11));
  border: 1px solid var(--toggle-track-border, rgba(128, 98, 62, 0.34));
}
.inv-tab {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 4px;
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-muted, #6b5134);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}
.inv-tab:hover:not(.is-active) {
  color: var(--text-main, #3e2a14);
  background: var(--toggle-hover-bg, rgba(248, 240, 224, 0.65));
}
.inv-tab.is-active {
  background: var(--rb-active-bg, #46311f);
  color: var(--rb-active-color, #f6e7c8);
  border-color: var(--rb-active-border, #6b4e32);
  font-weight: 700;
  box-shadow: 0 1px 3px rgba(34, 21, 9, 0.26), inset 0 1px 0 rgba(255, 232, 192, 0.16);
}
.inventory-batch-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.sim-btn--xs {
  font-size: 11.5px;
  padding: 3px 8px;
}
.inventory-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(255px, 1fr));
  gap: 9px;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 4px;
}
.inv-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 11px;
  background: var(--paper-solid, #f5ecdc);
  border: 1px solid rgba(138, 108, 68, 0.3);
  border-radius: 6px;
  box-shadow: 0 1px 4px rgba(34, 21, 9, 0.06), inset 0 1px 0 rgba(255, 249, 236, 0.5);
  transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease;
}
.inv-card.is-placed {
  border-color: #c9942a;
  background: rgba(212, 166, 62, 0.09);
}
.inv-card.is-full {
  border-color: #b57e16;
  box-shadow: 0 0 0 1px rgba(212, 166, 62, 0.32);
}
.inv-card.is-zero {
  opacity: 0.56;
  filter: grayscale(0.55);
  background: rgba(0, 0, 0, 0.02);
}
.inv-card__top {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.inv-card__icon-slot {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, rgba(84, 62, 36, 0.78), rgba(44, 31, 18, 0.9));
  border: 1.5px solid rgba(168, 132, 76, 0.5);
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.22), inset 0 0 4px rgba(255, 255, 255, 0.14);
}
.inv-card__icon-slot.element-fire {
  background: linear-gradient(135deg, rgba(140, 30, 20, 0.9), rgba(65, 12, 10, 0.95));
  border-color: #d8523e;
}
.inv-card__icon-slot.element-water {
  background: linear-gradient(135deg, rgba(20, 80, 140, 0.9), rgba(10, 40, 75, 0.95));
  border-color: #4598d4;
}
.inv-card__icon-slot.element-earth {
  background: linear-gradient(135deg, rgba(130, 85, 35, 0.9), rgba(65, 42, 18, 0.95));
  border-color: #d38b28;
}
.inv-card__icon-slot.element-wind {
  background: linear-gradient(135deg, rgba(30, 110, 55, 0.9), rgba(15, 55, 28, 0.95));
  border-color: #39b872;
}
.inv-card__icon {
  width: 32px;
  height: 32px;
  object-fit: contain;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
}
.inv-card__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.inv-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.inv-card__name {
  font-size: 13px;
  font-weight: 800;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--text-main, #3e2a14);
}
.inv-card__shape {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  background: rgba(122, 96, 62, 0.1);
  white-space: nowrap;
}
.inv-card__tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.inv-attr-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 1.5px 6px;
  border-radius: 4px;
  white-space: nowrap;
  background: rgba(0, 0, 0, 0.05);
}
.inv-attr-badge.element-fire {
  color: #b93626;
  background: rgba(201, 59, 43, 0.11);
}
.inv-attr-badge.element-water {
  color: #1968b3;
  background: rgba(25, 118, 210, 0.11);
}
.inv-attr-badge.element-earth {
  color: #9e6b14;
  background: rgba(184, 134, 11, 0.13);
}
.inv-attr-badge.element-wind {
  color: #25733a;
  background: rgba(46, 125, 50, 0.11);
}
.inv-cat-badge {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
  white-space: nowrap;
}
.inv-card__lv1 {
  display: flex;
  align-items: baseline;
  gap: 5px;
  margin-top: 1px;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--text-main, #3e2a14);
}
.inv-card__lv1-tag {
  flex-shrink: 0;
  padding: 0 4px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  background: rgba(122, 96, 62, 0.12);
}
.inv-card__lv1-text {
  min-width: 0;
  overflow-wrap: anywhere;
}
.inv-card__bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 7px;
  border-top: 1px dashed rgba(138, 108, 68, 0.24);
}
.inv-card__ctrl-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.inv-used-indicator {
  font-size: 11px;
  color: var(--text-muted, #735a3d);
  white-space: nowrap;
}
.inv-used-indicator b {
  color: #9e5210;
  font-weight: 800;
}
.inv-card.is-full .inv-used-indicator b {
  color: #b57e16;
}
.inv-required-check {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  user-select: none;
  padding: 3px 6px;
  border-radius: 4px;
  border: 1px solid transparent;
  transition: all 0.15s ease;
}
.inv-required-check:hover {
  background: rgba(143, 115, 81, 0.12);
}
.inv-required-check.is-checked {
  background: rgba(188, 146, 58, 0.14);
  border-color: rgba(182, 134, 46, 0.42);
}
.inv-required-input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
  pointer-events: none;
}
.inv-required-box {
  width: 17px;
  height: 17px;
  border: 1.6px solid var(--border-color, #8f7351);
  border-radius: 4px;
  background: rgba(255, 252, 245, 0.92);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.08);
  flex-shrink: 0;
}
.inv-required-check:hover .inv-required-box {
  border-color: #6b4e32;
}
.inv-required-check.is-checked .inv-required-box {
  background: #46311f;
  border-color: #6b4e32;
  box-shadow: 0 1px 3px rgba(34, 21, 9, 0.32);
}
.inv-check-icon {
  width: 11px;
  height: 11px;
  display: block;
}
.inv-required-text {
  font-size: 12px;
  line-height: 1;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
  letter-spacing: 0.4px;
  transition: color 0.15s ease, font-weight 0.15s ease;
}
.inv-required-check.is-checked .inv-required-text {
  color: #46311f;
  font-weight: 700;
}
.dark-mode .inv-card,
.dark-theme .inv-card {
  background: rgba(255, 232, 196, 0.05);
  border-color: rgba(168, 134, 88, 0.24);
  box-shadow: inset 0 1px 0 rgba(255, 232, 188, 0.05);
}
.dark-mode .inv-card.is-placed,
.dark-theme .inv-card.is-placed {
  border-color: #d6a24c;
  background: rgba(212, 166, 62, 0.1);
}
.dark-mode .inv-attr-badge.element-fire { color: #ff9c8c; background: rgba(216, 82, 62, 0.2); }
.dark-mode .inv-attr-badge.element-water { color: #8ec9f5; background: rgba(69, 152, 212, 0.2); }
.dark-mode .inv-attr-badge.element-earth { color: #f3c66c; background: rgba(211, 139, 40, 0.2); }
.dark-mode .inv-attr-badge.element-wind { color: #8ee0a8; background: rgba(57, 184, 114, 0.2); }
.dark-mode .inv-used-indicator b { color: #f3c462; }
.dark-mode .inv-required-check:hover,
.dark-theme .inv-required-check:hover {
  background: rgba(212, 163, 89, 0.12);
}
.dark-mode .inv-required-check.is-checked,
.dark-theme .inv-required-check.is-checked {
  background: rgba(212, 166, 62, 0.16);
  border-color: rgba(212, 166, 62, 0.44);
}
.dark-mode .inv-required-box,
.dark-theme .inv-required-box {
  background: rgba(30, 22, 14, 0.9);
  border-color: #8c6a46;
}
.dark-mode .inv-required-check.is-checked .inv-required-box,
.dark-theme .inv-required-check.is-checked .inv-required-box {
  background: #8c6328;
  border-color: #d6a24c;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
}
.dark-mode .inv-required-text,
.dark-theme .inv-required-text {
  color: #c4ab89;
}
.dark-mode .inv-required-check.is-checked .inv-required-text,
.dark-theme .inv-required-check.is-checked .inv-required-text {
  color: #ffd78c;
}
.stepper-ctrl {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--border-color, #8f7351);
  border-radius: 4px;
  overflow: hidden;
  background: var(--paper-soft, #e9dcc3);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
.stepper-btn {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: linear-gradient(180deg, var(--paper-soft, #f0e3c6), var(--paper-dark, #bba282));
  color: var(--text-main, #3e2a14);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  user-select: none;
  transition: all 0.15s ease;
}
.stepper-btn:hover:not(:disabled) {
  background: #46311f;
  color: #f6e7c8;
}
.stepper-btn:active:not(:disabled) {
  transform: scale(0.92);
}
.stepper-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
  filter: grayscale(1);
}
.stepper-input {
  width: 34px;
  height: 24px;
  padding: 0;
  margin: 0;
  border: none;
  border-left: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  border-right: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  background: var(--paper-solid, #f3ead5);
  color: var(--text-main, #3e2a14);
  text-align: center;
  font-size: 13px;
  font-weight: 700;
  outline: none;
  box-sizing: border-box;
  -moz-appearance: textfield;
  appearance: textfield;
}
.stepper-input::-webkit-outer-spin-button,
.stepper-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

/* 过滤选项 */
.filter-options-wrap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 6px;
}
.filter-group {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.filter-group__label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted, #666);
  white-space: nowrap;
  flex: 0 0 65px;
}
.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.filter-pill {
  padding: 2px 8px;
  font-size: 11.5px;
  border-radius: 4px;
  border: 1px solid var(--border-soft, #ddd);
  background: var(--paper-solid, #fff);
  color: var(--text-main, #333);
  cursor: pointer;
  user-select: none;
  transition: all 0.15s ease;
}
.filter-pill.is-excluded {
  background: rgba(180, 40, 40, 0.12);
  color: #b32d2e;
  border-color: rgba(180, 40, 40, 0.4);
  text-decoration: line-through;
}

/* 操作行 */
.sim-action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
}
.sim-main-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 18px;
  font-size: 13.5px;
  font-weight: 700;
  background: var(--rb-active-bg, #46311f);
  color: var(--rb-active-color, #f6e7c8);
  border: 1px solid var(--rb-active-border, #7c5c38);
  border-radius: 6px;
  cursor: pointer;
  box-shadow: 0 2px 6px rgba(34, 21, 9, 0.24), inset 0 1px 0 rgba(255, 232, 192, 0.2);
  transition: transform 0.14s ease, filter 0.14s ease, box-shadow 0.14s ease;
}
.sim-main-btn:hover {
  filter: brightness(1.08);
  transform: translateY(-1px);
  box-shadow: 0 4px 10px rgba(34, 21, 9, 0.28), inset 0 1px 0 rgba(255, 232, 192, 0.24);
}
.sim-reset-btn {
  padding: 7px 13px;
  font-size: 12.5px;
  font-weight: 600;
  border: 1px solid rgba(138, 108, 68, 0.36);
  background: var(--paper-solid, #f4ebda);
  color: var(--text-muted, #6b5134);
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}
.sim-reset-btn:hover {
  color: var(--text-main);
  border-color: rgba(138, 102, 58, 0.58);
}
.sim-notice {
  padding: 5px 11px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
  background: rgba(122, 96, 62, 0.08);
  border: 1px solid rgba(138, 108, 68, 0.2);
}
.sim-notice.is-success {
  color: var(--rb-success-color, #276930);
  background: rgba(46, 125, 50, 0.1);
  border-color: rgba(46, 125, 50, 0.28);
}
.sim-notice.is-warn {
  color: var(--rb-warn-color, #b32d2e);
  background: rgba(180, 40, 40, 0.09);
  border-color: rgba(180, 40, 40, 0.26);
}
.sim-notice.is-info { color: var(--text-muted, #6b5134); }

/* 法盘主舞台：秘境星盘祭坛质感 */
.board-stage-wrap {
  position: relative;
  padding: 18px 20px;
  border-radius: 7px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  background:
    radial-gradient(ellipse 75% 70% at 50% 52%, rgba(186, 146, 76, 0.12) 0%, transparent 72%),
    var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.36);
  box-shadow:
    0 4px 14px rgba(34, 21, 9, 0.09),
    inset 0 1px 0 rgba(255, 249, 236, 0.55);
}
.board-header {
  width: 100%;
  max-width: 580px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 12px;
}
.board-title {
  font-size: 15.5px;
  font-weight: 800;
  color: var(--text-main, #3e2a14);
}
.board-desc {
  font-size: 11.5px;
  color: var(--text-muted, #735a3d);
  display: block;
  margin-top: 2px;
}
.board-stats-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.quick-stat-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 5px;
  font-size: 11.5px;
  color: var(--text-muted);
  background: rgba(122, 96, 62, 0.09);
  border: 1px solid rgba(138, 108, 68, 0.24);
}
.quick-stat-chip__label {
  font-size: 11px;
}
.quick-stat-chip b {
  font-size: 12.5px;
  font-weight: 800;
  color: var(--text-main);
}
.quick-stat-chip--gold {
  background: rgba(196, 152, 56, 0.14);
  border-color: rgba(196, 152, 56, 0.36);
}
.quick-stat-chip--gold b {
  color: #9e6b14;
}

/* 棋盘容器（8×7 比例，深胡桃木镶古铜星盘外框） */
.fapan-stage {
  position: relative;
  width: 100%;
  max-width: 536px;
  aspect-ratio: 8 / 7;
  background: radial-gradient(circle at 50% 45%, #2e2319 0%, #1d150e 100%);
  border: 5px solid #594129;
  border-radius: 12px;
  box-shadow:
    0 8px 22px rgba(24, 14, 6, 0.3),
    inset 0 0 0 1px rgba(226, 186, 114, 0.32),
    inset 0 0 18px rgba(0, 0, 0, 0.65);
  overflow: hidden;
  user-select: none;
}

/* 底层槽位 */
.board-grid-slots {
  position: absolute;
  inset: 6px;
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  grid-template-rows: repeat(var(--rows), 1fr);
  gap: 4px;
}
.grid-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  transition: all 0.15s ease;
  cursor: pointer;
}
.grid-slot.is-corner {
  visibility: hidden !important;
  pointer-events: none !important;
}
.grid-slot.is-open {
  background: rgba(255, 255, 255, 0.04);
  border: 1px dashed rgba(255, 255, 255, 0.18);
}
.grid-slot.is-open:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.35);
}
.grid-slot.is-locked {
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(0, 0, 0, 0.7);
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.5);
}
.grid-slot.is-locked:hover {
  background: rgba(0, 0, 0, 0.35);
}
.grid-slot.is-energy-range {
  border: 1.5px solid rgba(240, 145, 30, 0.75) !important;
  background: rgba(230, 120, 20, 0.12) !important;
  box-shadow: inset 0 0 6px rgba(240, 140, 20, 0.25);
}
.range-diamond-icon {
  font-size: 13px;
  color: #ffaa33;
  opacity: 0.9;
  text-shadow: 0 0 6px rgba(255, 170, 50, 0.9);
  pointer-events: none;
  line-height: 1;
}
.lock-icon {
  font-size: 10px;
  opacity: 0.35;
}

/* 上层遗器装配网格 */
.board-placed-layer {
  position: absolute;
  inset: 6px;
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  grid-template-rows: repeat(var(--rows), 1fr);
  gap: 4px;
  pointer-events: none; /* 让空隙点击穿透到底层 slot */
}

/* 单个放置的遗器块 */
.relic-block {
  pointer-events: auto;
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4), inset 0 0 4px rgba(255, 255, 255, 0.2);
  cursor: pointer;
  overflow: hidden;
  transition: transform 0.1s ease, box-shadow 0.1s ease;
}
.relic-block:hover {
  transform: scale(0.98);
  box-shadow: 0 0 10px rgba(255, 255, 255, 0.5);
}
.relic-block.is-active-inspect {
  outline: 2px solid #fff;
  transform: scale(0.98);
}

/* 元素主题颜色 */
.relic-block.element-fire {
  background: linear-gradient(135deg, rgba(140, 30, 20, 0.88), rgba(65, 12, 10, 0.95));
  border: 1.5px solid #e74c3c;
}
.relic-block.element-water {
  background: linear-gradient(135deg, rgba(20, 80, 140, 0.88), rgba(10, 40, 75, 0.95));
  border: 1.5px solid #3498db;
}
.relic-block.element-earth {
  background: linear-gradient(135deg, rgba(130, 85, 35, 0.88), rgba(65, 42, 18, 0.95));
  border: 1.5px solid #d38b28;
}
.relic-block.element-wind {
  background: linear-gradient(135deg, rgba(30, 110, 55, 0.88), rgba(15, 55, 28, 0.95));
  border: 1.5px solid #2ecc71;
}
.relic-block.is-core {
  background: linear-gradient(135deg, rgba(160, 115, 25, 0.92), rgba(75, 50, 10, 0.98)) !important;
  border: 2px solid #ffd700 !important;
  box-shadow: 0 0 10px rgba(255, 215, 0, 0.4), inset 0 0 8px rgba(255, 215, 0, 0.3);
}

/* 遗器图片与标识 */
.relic-block__img {
  width: auto;
  height: auto;
  max-width: 88%;
  max-height: 86%;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.65));
  pointer-events: none;
}
.relic-block__roman {
  position: absolute;
  top: 2px;
  left: 5px;
  font-family: 'Times New Roman', Times, serif, system-ui;
  font-size: 13px;
  font-weight: 700;
  color: #fce6a2;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.95), 0 0 3px rgba(0, 0, 0, 0.9);
  pointer-events: none;
  z-index: 2;
  line-height: 1;
}
.relic-block__tag {
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 9px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.88);
  text-shadow: 0 1px 2px #000, 0 0 3px #000;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 90%;
  pointer-events: none;
  z-index: 2;
}

/* SVG 光束连线层 */
.board-beam-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 10;
  mix-blend-mode: screen;
  opacity: 0.8;
}

/* 检视条 */
.relic-inspect-bar {
  width: 100%;
  max-width: 540px;
  padding: 10px 14px;
  background: var(--paper-solid, #fff);
  border: 1px solid var(--border-soft, #ddd);
  border-radius: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.08);
}
.inspect-relic-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 280px;
}
.inspect-icon {
  width: 36px;
  height: 36px;
  object-fit: contain;
}
.inspect-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.inspect-title-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.inspect-name {
  font-size: 13.5px;
  font-weight: 700;
}
.inspect-meta {
  font-size: 11.5px;
  color: var(--text-muted, #777);
}
.inspect-effect {
  margin: 0;
  font-size: 12px;
  color: var(--text-main, #333);
}
.inspect-actions {
  display: flex;
  gap: 6px;
}
.inspect-action-btn {
  padding: 4px 10px;
  font-size: 12px;
  border-radius: 4px;
  border: 1px solid var(--border-soft, #ddd);
  background: var(--paper-solid, #fff);
  cursor: pointer;
}
.inspect-action-btn--warn {
  color: #b32d2e;
  border-color: rgba(179, 45, 46, 0.4);
}
.inspect-action-btn--close {
  color: var(--text-muted, #888);
}

/* 底部收益面板 */
.sim-summary {
  position: relative;
  padding: 16px 18px;
  border-radius: 7px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  background: var(--paper-soft);
  border: 1px solid rgba(138, 108, 68, 0.34);
  box-shadow: 0 3px 10px rgba(34, 21, 9, 0.07), inset 0 1px 0 rgba(255, 249, 236, 0.5);
}
.summary-title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 800;
  color: var(--text-main, #3e2a14);
  display: flex;
  align-items: center;
  gap: 7px;
}
.summary-title::before {
  content: '';
  width: 5px;
  height: 5px;
  border-radius: 1px;
  transform: rotate(45deg);
  background: #b5843c;
  flex-shrink: 0;
}
.summary-empty {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted, #888);
}

/* 共鸣条目 */
.resonance-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 310px), 1fr));
  gap: 9px;
}
.res-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 6px;
  background: rgba(114, 86, 52, 0.055);
  border: 1px solid rgba(138, 108, 68, 0.22);
  border-left: 3px solid rgba(140, 118, 92, 0.45);
}
.res-item.is-met {
  background: rgba(46, 125, 50, 0.075);
  border-color: rgba(46, 125, 50, 0.24);
  border-left-color: #2e7d32;
}
.res-item__status {
  flex-shrink: 0;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  color: var(--text-muted, #7a6650);
  background: rgba(122, 96, 62, 0.12);
}
.res-item.is-met .res-item__status {
  color: var(--rb-success-color, #1f6a29);
  background: rgba(46, 125, 50, 0.15);
}
.res-item__content {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.res-item__head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  font-size: 12.5px;
  color: var(--text-main, #3e2a14);
}
.res-item__core-name {
  font-weight: 800;
}
.resonance-req-badges {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(122, 96, 62, 0.08);
}
.resonance-req-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: none;
  border: none;
  padding: 0;
  line-height: 1;
}
.resonance-req-icon {
  width: 18px;
  height: 18px;
  object-fit: contain;
  vertical-align: middle;
}
.resonance-req-num {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
}
.inline-element-icon {
  width: 17px;
  height: 17px;
  object-fit: contain;
  vertical-align: -3px;
  margin-right: 3px;
}
.relic-num-hl {
  color: #b85808;
  font-weight: 700;
}
:root[data-theme='dark'] .relic-num-hl,
.dark-mode .relic-num-hl {
  color: #ffb14a;
}
.res-item__desc {
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-muted, #665038);
}

/* 词条属性云：典籍数值卡 */
.stats-cloud {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.stat-badge {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  padding: 6px 11px;
  border-radius: 6px;
  background: var(--paper-solid, #f6eedc);
  border: 1px solid rgba(138, 108, 68, 0.28);
  border-left: 3px solid #b5843c;
  box-shadow: 0 1px 3px rgba(34, 21, 9, 0.06);
}
.stat-badge__name {
  font-size: 12.2px;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
}
.stat-badge__val {
  font-size: 14px;
  font-weight: 800;
  color: #9e5210;
}
.stat-badge__count {
  padding: 1px 5px;
  border-radius: 3px;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-muted, #7a6246);
  background: rgba(122, 96, 62, 0.1);
}

.dark-mode .sim-ctrl,
.dark-mode .board-stage-wrap,
.dark-mode .sim-summary {
  border-color: rgba(168, 134, 88, 0.24);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 232, 188, 0.06);
}
.dark-mode .core-chip {
  background: rgba(255, 232, 196, 0.04);
  border-color: rgba(168, 134, 88, 0.22);
}
.dark-mode .core-chip.is-selected {
  background: linear-gradient(135deg, rgba(212, 166, 62, 0.2) 0%, rgba(164, 118, 36, 0.1) 100%);
  border-color: #dfae46;
}
.dark-mode .stat-badge {
  background: rgba(255, 232, 196, 0.06);
  border-color: rgba(168, 134, 88, 0.24);
  border-left-color: #d6a24c;
}
.dark-mode .stat-badge__val {
  color: #f6c46a;
}
.dark-mode .quick-stat-chip--gold b,
.dark-mode .sim-ctrl__counter b {
  color: #f3c462;
}
.dark-mode .resonance-req-num {
  color: #eee;
}

@media (max-width: 760px) {
  .core-selector-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .sim-ctrl, .board-stage-wrap, .sim-summary {
    padding: 12px;
  }
  .sim-rules-bar {
    flex-direction: column;
    align-items: stretch;
  }
  .sim-expand-actions {
    width: 100%;
  }
  .sim-ctrl__toggle-btn {
    flex: 1 1 auto;
    justify-content: space-between;
    padding: 7px 11px;
    font-size: 12.5px;
  }
  .fapan-stage {
    max-width: 100%;
  }
  .relic-block__roman {
    font-size: 9px;
  }
  .relic-block__tag {
    display: none;
  }
}
</style>

<style>
.dark-mode,
.dark-theme {
  --rb-active-bg: #3d2b1b;
  --rb-active-color: #f8ebd0;
  --rb-active-border: #8c6a44;
  --rb-label-color: #d6c3a5;
  --rb-toggle-bg: rgba(176, 138, 84, 0.12);
  --rb-toggle-border: rgba(176, 138, 84, 0.36);
  --rb-toggle-color: #e6d5b8;
  --rb-toggle-hover-bg: rgba(176, 138, 84, 0.22);
  --rb-toggle-hover-border: rgba(212, 170, 102, 0.58);
  --rb-slider-accent: #c99a52;
  --rb-success-color: #8ee095;
  --rb-warn-color: #f48b8b;
}
</style>
