<template>
  <div class="page-view-container">

    <!-- 筛选区（羊皮纸面板，和物品图鉴风格一致的 UiSearchInput + UiFilterRow + UiFilterPill） -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput v-model="searchQuery" placeholder="搜索成就名称、描述或道具..." />
      </template>

      <!-- 分类筛选行 -->
      <UiFilterRow label="分类：">
        <UiFilterPill
          v-for="cat in categoryOptions"
          :key="cat.key"
          :active="filterCategory === cat.key"
          @click="filterCategory = cat.key"
        >
          {{ cat.label }}
        </UiFilterPill>
      </UiFilterRow>

      <!-- 状态筛选行（右侧展示典籍风收集进度条） -->
      <UiFilterRow label="状态：">
        <UiFilterPill
          v-for="st in statusOptions"
          :key="st.key"
          :active="filterStatus === st.key"
          @click="filterStatus = st.key"
        >
          {{ st.label }}
        </UiFilterPill>

        <template #right>
          <div v-if="isDataReady && !errorMessage" class="collection-progress-box">
            <div class="collection-counter">
              已收集 <span class="count-num">{{ collectedCount }}</span> / {{ achievements.length }}
              <span class="count-pct">({{ collectedPercent }}%)</span>
            </div>
            <div class="collection-progress-track" aria-hidden="true">
              <div class="collection-progress-fill" :style="{ width: collectedPercent + '%' }"></div>
            </div>
          </div>
        </template>
      </UiFilterRow>
    </UiFilterPanel>

    <!-- Async Data Loading State -->
    <UiEmptyState v-if="!isDataReady" type="loading" text="正在装配成就与奖励数据..." />
    <UiEmptyState v-else-if="errorMessage" type="error" :text="errorMessage" @retry="loadAchievements" />

    <!-- 列表区（虚拟滚动） -->
    <UiVirtualGrid
      v-else
      ref="achVirtualGrid"
      id="achGridScroll"
      class="ach-scroll-container"
      :items="filteredAchievements"
      item-key="id"
      :estimate-size="82"
      :overscan="2"
    >
      <template #default="{ item }">
        <UiListRow
          :id="'ach-card-' + item.id"
          class="ach-list-row"
          :class="[
            `is-cat-${item.category || 'adv'}`,
            { 'card-highlight-pulse': highlightedAchId === item.id, 'is-collected': isCollected(item.id) }
          ]"
          clickable
          @click="openDetail(item)"
        >
          <div class="ach-card-main">
            <div class="ach-card-icon-wrap">
              <img
                :src="getCategoryIcon(item.category)"
                :alt="getCategoryName(item.category)"
                class="ach-category-icon"
                loading="lazy"
                decoding="async"
                @error="handleImgError"
              />
            </div>
            <div class="ach-card-info">
              <div class="ach-card-name-row">
                <span class="ach-card-name">{{ item.name }}</span>
                <span class="ach-cat-pill" :class="`is-cat-${item.category || 'adv'}`">
                  {{ getCategoryName(item.category) }}
                </span>
                <span v-if="isCollected(item.id)" class="ach-done-pill">已达成</span>
              </div>
              <div class="ach-card-des">{{ item.requirementText || item.des || '（无达成条件）' }}</div>
            </div>
          </div>

          <template #right>
            <div class="ach-card-right">
              <div class="ach-card-top-actions">
                <UiCollectionToggle :active="isCollected(item.id)" @toggle="toggleCollected(item.id)" />
                <span class="ach-card-arrow" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="6 3.5 10.5 8 6 12.5" />
                  </svg>
                </span>
              </div>

              <!-- 奖励图标列表（暖纸小胶囊横排展示） -->
              <div v-if="item.rewards && item.rewards.length" class="ach-card-rewards">
                <div
                  v-for="(rw, rIdx) in item.rewards"
                  :key="rIdx"
                  class="ach-reward-pill"
                  :title="`${rw.name || '奖励'} × ${rw.count}`"
                >
                  <img
                    :src="rw.icon"
                    :alt="rw.name || '奖励'"
                    class="ach-reward-icon"
                    loading="lazy"
                    decoding="async"
                    @error="handleImgError"
                  />
                  <span class="ach-reward-count">×{{ rw.count }}</span>
                </div>
              </div>
            </div>
          </template>
        </UiListRow>
      </template>

      <template #empty>
        <UiEmptyState
          type="empty"
          text="未找到符合条件的成就"
          :hint="hasActiveAchFilter ? '可尝试更换关键词，或清空当前筛选条件' : ''"
        >
          <template v-if="hasActiveAchFilter" #action>
            <UiButton variant="secondary" size="sm" @click="resetAchFilters">清空筛选</UiButton>
          </template>
        </UiEmptyState>
      </template>
    </UiVirtualGrid>

    <UiBackToTop scroll-container="#achGridScroll" />

    <!-- 成就详情弹窗（全屏详情） -->
    <UiModal
      v-model:visible="detailModal.visible"
      :title="detailModal.item ? detailModal.item.name : '成就详情'"
      max-width="820px"
      scroll-id="achModalScroll"
      :z-index="3000"
    >
      <div v-if="detailModal.item" class="ach-modal-body">
        <!-- 顶部成就抬头卡：大图标 + 分类/达成状态 + 快捷收集开关 + 达成条件与描述 -->
        <div
          class="ach-hero-card"
          :class="[
            `is-cat-${detailModal.item.category || 'adv'}`,
            { 'is-collected': isCollected(detailModal.item.id) }
          ]"
        >
          <div class="ach-hero-head">
            <div class="ach-hero-icon-wrap">
              <img
                :src="getCategoryIcon(detailModal.item.category)"
                :alt="getCategoryName(detailModal.item.category)"
                class="ach-hero-icon"
                @error="handleImgError"
              />
            </div>

            <div class="ach-hero-meta">
              <div class="ach-hero-badges">
                <span class="ach-cat-pill" :class="`is-cat-${detailModal.item.category || 'adv'}`">
                  {{ getCategoryName(detailModal.item.category) }}成就
                </span>
                <span class="ach-status-pill" :class="{ 'is-done': isCollected(detailModal.item.id) }">
                  {{ isCollected(detailModal.item.id) ? '已收集' : '未收集' }}
                </span>
              </div>
            </div>

            <div class="ach-hero-toggle">
              <UiCollectionToggle
                :active="isCollected(detailModal.item.id)"
                @toggle="toggleCollected(detailModal.item.id)"
              />
            </div>
          </div>

          <div v-if="detailModal.item.requirementText" class="ach-condition-box">
            <span class="ach-box-label">达成条件</span>
            <p class="ach-condition-text">{{ detailModal.item.requirementText }}</p>
          </div>

          <!--
            官方 `des`（剧情向文案）。
            原先只在 requirementText 缺失时才在列表行显示，弹窗里完全没有位置 ——
            像 20102「向角布林报营地的仇…」这类描述在 requirementText 存在时无处可见。
            达成条件与官方描述是**两层信息**，都要展示。
          -->
          <div v-if="shouldShowDes(detailModal.item)" class="ach-desc-box">
            <span class="ach-box-label">游戏描述</span>
            <p class="ach-description-text">{{ detailModal.item.des }}</p>
          </div>
        </div>

        <UiSection
          v-if="detailModal.item.previousAchievements?.length || detailModal.item.nextAchievements?.length"
          title="成就阶段"
          class="ach-info-section"
        >
          <div class="ach-chain-flow">
            <template v-if="detailModal.item.previousAchievements?.length">
              <div class="ach-chain-group">
                <span class="ach-chain-group-label">解锁前置</span>
                <div class="chip-group">
                  <button
                    v-for="ach in detailModal.item.previousAchievements"
                    :key="ach.id"
                    type="button"
                    class="ach-link-chip is-prev"
                    :title="`查看《${ach.name}》`"
                    @click="openAchievementById(ach.id)"
                  ><span class="ach-link-dir" aria-hidden="true">‹</span>{{ ach.name }}</button>
                </div>
              </div>
              <span class="ach-chain-arrow" aria-hidden="true">→</span>
            </template>

            <div class="ach-chain-group is-current-group">
              <span class="ach-chain-group-label">当前阶段</span>
              <span class="ach-chain-current">{{ detailModal.item.name }}</span>
            </div>

            <template v-if="detailModal.item.nextAchievements?.length">
              <span class="ach-chain-arrow" aria-hidden="true">→</span>
              <div class="ach-chain-group">
                <span class="ach-chain-group-label">完成后解锁</span>
                <div class="chip-group">
                  <button
                    v-for="ach in detailModal.item.nextAchievements"
                    :key="ach.id"
                    type="button"
                    class="ach-link-chip is-next"
                    :title="`查看《${ach.name}》`"
                    @click="openAchievementById(ach.id)"
                  >{{ ach.name }}<span class="ach-link-dir" aria-hidden="true">›</span></button>
                </div>
              </div>
            </template>
          </div>
        </UiSection>

        <UiSection v-if="detailModal.item.rewards && detailModal.item.rewards.length" title="成就奖励">
          <div class="reward-list">
            <UiRewardCard
              v-for="(rw, rIdx) in detailModal.item.rewards"
              :key="rIdx"
              :clickable="!!rw.typeId"
              :rule="{
                targetName: rw.name || (rw.typeId ? '物品 ' + rw.typeId : '奖励'),
                targetImg: rw.icon,
                targetQuality: rw.quality,
                min: rw.count,
                max: rw.count,
                typeId: rw.typeId
              }"
              @click="handleRewardClick(rw)"
            />
          </div>
        </UiSection>
      </div>

      <UiBackToTop scroll-container="#achModalScroll" />
    </UiModal>
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAppStateStore } from '../stores/appState'
import {
  UiBackToTop,
  UiButton,
  UiCollectionToggle,
  UiEmptyState,
  UiFilterPill,
  UiFilterRow,
  UiListRow,
  UiModal,
  UiRewardCard,
  UiFilterPanel, UiSearchInput,
  UiSection
} from '../components/ui/index.js'
import UiVirtualGrid from '../components/ui/UiVirtualGrid.vue'
import { isBlacklisted } from '../config/blacklist.js'
import { fetchWithFallback } from '../utils/request.js'
import { getImageUrl } from '../utils/env.js'
import { alignElementInScrollTarget } from '../utils/scrollTarget.js'

const route = useRoute()
const router = useRouter()
const appStateStore = useAppStateStore()

// Filter Options
const statusOptions = [
  { key: 'all', label: '全部' },
  { key: 'collected', label: '已收集' },
  { key: 'uncollected', label: '未收集' }
]

const categoryOptions = [
  { key: 'all', label: '全部' },
  { key: 'adv', label: '冒险' },
  { key: 'exp', label: '探索' },
  { key: 'live', label: '生活' },
  { key: 'hide', label: '隐藏' }
]

// Filter States
const filterStatus = ref(route.query.status || 'all')
const filterCategory = ref(route.query.category || 'all')
const searchQuery = ref(route.query.q || '')
const highlightedAchId = ref('')

const achievements = ref([])
/**
 * **全量**成就（不含黑名单过滤）。
 *
 * 用途：成就链跳转与 `?id=` 深链要能识别「被黑名单隐藏的成就」并给出明确提示。
 * 原实现只查 `achievements`（已过滤），深链静默找不到 —— 用户看到的是「点了没反应」。
 */
const allAchievements = shallowRef([])
const isDataReady = ref(false)
const errorMessage = ref('')
let highlightTimer = 0

// 成就详情弹窗状态（按迁移契约第4条新增：卡面点击打开全屏详情）
const detailModal = ref({ visible: false, item: null })

const openDetail = (item) => {
  detailModal.value = { visible: true, item }
}

/**
 * 按 id 打开另一个成就（成就链导航）。
 *
 * 链上的成就可能被黑名单隐藏（黑森林/霜烬平原相关）——
 * 此时给出提示而不是静默失败。
 */
const openAchievementById = (id) => {
  if (!id) return
  const visible = achievements.value.find(a => String(a.id) === String(id))
  if (visible) {
    openDetail(visible)
    return
  }
  const hidden = allAchievements.value.find(a => String(a.id) === String(id))
  errorMessage.value = hidden
    ? `「${hidden.name}」属于隐藏内容（黑森林 / 霜烬平原），暂不展示`
    : '未找到该成就'
}

const getCategoryName = (cat) => {
  const found = categoryOptions.find(o => o.key === cat)
  return found ? found.label : (cat || '未知')
}

/**
 * 官方 `des` 是否值得单独展示。
 *
 * 实测 86 条里 75 条与 `requirementText` **完全相同**，另有 10 条仅「累积/累计」「5/5名」
 * 这类措辞差异 —— 单独再列一遍是噪声。
 *
 * 只在**实质不同**时展示：归一化（合并同义字、去标点空格）后仍不相等。
 * 典型差异：10502「厨房老手」`des` 写「累计制作 50 个料理」而 `req` 写「30 个」。
 */
const shouldShowDes = (item) => {
  const des = String(item?.des || '').trim()
  const req = String(item?.requirementText || '').trim()
  if (!des) return false
  if (!req) return true
  const norm = s => s.replace(/累积|累计/g, '累计').replace(/[。．.，,、\s]/g, '')
  return norm(des) !== norm(req)
}

// 奖励卡点击 → 通过全局 itemId 查询打开物品详情
const handleRewardClick = (rw) => {
  if (rw && rw.typeId) {
    router.push({ query: { ...route.query, itemId: rw.typeId } })
  }
}

// Map category to icons in /AchievementPanel/
const getCategoryIcon = (cat) => {
  const iconMap = {
    adv: getImageUrl('/AchievementPanel/achv_icon_adv.webp'),
    exp: getImageUrl('/AchievementPanel/achv_icon_exp.webp'),
    hide: getImageUrl('/AchievementPanel/achv_icon_hide.webp'),
    live: getImageUrl('/AchievementPanel/achv_icon_live.webp')
  }
  return iconMap[cat] || getImageUrl('/AchievementPanel/achv_icon_adv.webp')
}

const achVirtualGrid = ref(null)
const collectedIdSet = computed(() => new Set(appStateStore.collectedAchievementIds || []))
const isCollected = (id) => collectedIdSet.value.has(id)

const toggleCollected = (id) => {
  appStateStore.toggleAchievementCollected(id)
}

const collectedCount = computed(() => {
  return achievements.value.filter(a => isCollected(a.id)).length
})

const collectedPercent = computed(() => {
  if (!achievements.value.length) return 0
  return Math.round((collectedCount.value / achievements.value.length) * 100)
})

const hasActiveAchFilter = computed(() => (
  Boolean(searchQuery.value.trim()) || filterCategory.value !== 'all' || filterStatus.value !== 'all'
))

const resetAchFilters = () => {
  searchQuery.value = ''
  filterCategory.value = 'all'
  filterStatus.value = 'all'
}

const handleImgError = (e) => {
  e.target.style.opacity = '0.3'
}

const handleLocateAchievement = async (targetId, queryQ) => {
  if (!isDataReady.value || !achievements.value.length) return

  let match = null
  if (targetId) {
    match = achievements.value.find(a => String(a.id) === String(targetId))
    /*
     * 黑名单冲突：目标成就存在于全量但被黑名单隐藏。
     * 原实现只查已过滤数组 → 深链静默找不到，用户看到「点了没反应」。
     */
    if (!match) {
      const hidden = allAchievements.value.find(a => String(a.id) === String(targetId))
      if (hidden) {
        errorMessage.value = `「${hidden.name}」属于隐藏内容（黑森林 / 霜烬平原），暂不展示`
        return
      }
    }
  }
  if (!match && queryQ) {
    const qLower = queryQ.trim().toLowerCase()
    match = achievements.value.find(a => a.name.toLowerCase().includes(qLower))
  }

  if (match) {
    // Reset conflicting category/status filters to ensure card is visible
    if (filterCategory.value !== 'all' && filterCategory.value !== match.category) {
      filterCategory.value = 'all'
    }
    if (filterStatus.value !== 'all') {
      filterStatus.value = 'all'
    }

    const index = filteredAchievements.value.findIndex(item => String(item.id) === String(match.id))
    if (index < 0) return
    await nextTick()
    if (achVirtualGrid.value?.scrollToItem) {
      await achVirtualGrid.value.scrollToItem(index, { align: 'center' })
    }

    highlightedAchId.value = match.id

    let el = null
    let aligned = false
    for (const delay of [0, 120, 280, 520]) {
      if (delay) await new Promise(resolve => setTimeout(resolve, delay))
      await nextTick()
      el = document.getElementById(`ach-card-${match.id}`)
      if (!el || !el.isConnected || el.getBoundingClientRect().height <= 0) continue
      alignElementInScrollTarget(el, '#achGridScroll')
      aligned = true
    }
    if (!aligned) return

    if (highlightTimer) clearTimeout(highlightTimer)
    highlightTimer = window.setTimeout(() => {
      highlightedAchId.value = ''
      highlightTimer = 0
    }, 2800)

    // `id` is a one-time locate command; keep `q` as the user's search state.
    if (String(route.query.id || '') === String(targetId || '')) {
      const query = { ...route.query }
      delete query.id
      await router.replace({ query })
    }
  }
}

const loadAchievements = async () => {
  isDataReady.value = false
  errorMessage.value = ''
  try {
    const { achievements: assembled } = await fetchWithFallback('data/parsed/achievements.json')

    // 黑名单过滤（与原组装后行为一致）
    allAchievements.value = assembled || []
    achievements.value = (assembled || []).filter(a => !isBlacklisted(a))
    isDataReady.value = true

    // Check if mounted with target ID or query
    if (route.query.id || route.query.q) {
      handleLocateAchievement(route.query.id, route.query.q)
    }
  } catch (err) {
    console.error('Fetch parsed achievements data error:', err)
    errorMessage.value = '成就数据加载失败，请重试'
    isDataReady.value = true
  }
}

onMounted(() => {
  loadAchievements()
})

// Bidirectional URL Query State Sync
watch([filterStatus, filterCategory, searchQuery], () => {
  const query = {}
  if (filterStatus.value !== 'all') query.status = filterStatus.value
  if (filterCategory.value !== 'all') query.category = filterCategory.value
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()
  if (route.query.id) query.id = route.query.id
  router.replace({ query })
})

// Search remains persistent state; only a new `id` is a locate command.
watch(() => route.query.q, newQuery => {
  if (newQuery !== undefined && newQuery !== searchQuery.value) {
    searchQuery.value = newQuery || ''
  }
})
watch(() => route.query.id, (newId, oldId) => {
  if (newId && newId !== oldId) handleLocateAchievement(newId, route.query.q)
})

const filteredAchievements = computed(() => {
  return achievements.value.filter(item => {
    // Collection status filter
    if (filterStatus.value === 'collected' && !isCollected(item.id)) return false
    if (filterStatus.value === 'uncollected' && isCollected(item.id)) return false

    // Category filter
    if (filterCategory.value !== 'all' && item.category !== filterCategory.value) {
      return false
    }

    // Search query filter (matches name, des, or hidden rewardItemNames)
    if (searchQuery.value.trim()) {
      const q = searchQuery.value.trim().toLowerCase()
      const matchName = item.name.toLowerCase().includes(q)
      const matchDes = item.des.toLowerCase().includes(q)
      const matchRewardNames = item.rewardItemNames.some(n => n.toLowerCase().includes(q))
      if (!matchName && !matchDes && !matchRewardNames) return false
    }

    return true
  })
})

// 虚拟列表直接绑定 filteredAchievements
</script>

<style scoped>
/* ===== 页面特有布局（筛选面板继承全局 / 单列卡片流） ===== */
/* .filter-panel 全局定义于 theme.css（padding 12px 14px），页面不重复覆盖 */

.collection-progress-box {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(143, 115, 81, 0.11);
  border: 1px solid rgba(143, 115, 81, 0.24);
}
.dark-mode .collection-progress-box,
.dark-theme .collection-progress-box {
  background: rgba(212, 174, 108, 0.1);
  border-color: rgba(212, 174, 108, 0.24);
}
.collection-counter {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.collection-counter .count-num {
  color: var(--text-main);
  font-weight: 800;
}
.collection-counter .count-pct {
  margin-left: 2px;
  font-size: 11.5px;
  color: #8a5a18;
  font-weight: 700;
}
.dark-mode .collection-counter .count-pct,
.dark-theme .collection-counter .count-pct {
  color: #e9c279;
}
.collection-progress-track {
  width: 84px;
  height: 7px;
  border-radius: 999px;
  background: rgba(114, 86, 52, 0.2);
  overflow: hidden;
  flex-shrink: 0;
}
.dark-mode .collection-progress-track,
.dark-theme .collection-progress-track {
  background: rgba(255, 240, 212, 0.12);
}
.collection-progress-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #b87e28 0%, #dca84e 100%);
  transition: width 0.25s ease;
}

/* ===== 成就列表行卡片（羊皮纸实体卡片 + 暖金达成态） ===== */
.ach-scroll-container :deep(.ui-card-grid) {
  grid-template-columns: 1fr;
  gap: 8px;
}

.ach-list-row {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  background: linear-gradient(180deg, #efe3ca 0%, #e7d8b9 100%);
  border: 1px solid rgba(143, 115, 81, 0.36);
  border-bottom-color: rgba(119, 91, 58, 0.5);
  border-radius: 9px;
  padding: 12px 15px;
  min-height: 76px;
  box-sizing: border-box;
  box-shadow: 0 2px 6px rgba(62, 42, 20, 0.08);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.dark-mode .ach-list-row,
.dark-theme .ach-list-row {
  background: linear-gradient(180deg, #3a2c1e 0%, #312418 100%);
  border-color: rgba(164, 130, 86, 0.32);
  border-bottom-color: rgba(164, 130, 86, 0.48);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
}

.ach-list-row.is-clickable:hover,
.ach-list-row:hover {
  transform: translateY(-1px);
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 5px 14px rgba(62, 42, 20, 0.14);
}
.dark-mode .ach-list-row.is-clickable:hover,
.dark-theme .ach-list-row.is-clickable:hover,
.dark-mode .ach-list-row:hover,
.dark-theme .ach-list-row:hover {
  border-color: rgba(218, 178, 106, 0.72);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.36);
}

.ach-list-row.is-collected {
  border-color: rgba(186, 138, 48, 0.72);
  background: linear-gradient(180deg, #f6ead0 0%, #eedfb9 100%);
}
.dark-mode .ach-list-row.is-collected,
.dark-theme .ach-list-row.is-collected {
  background: linear-gradient(180deg, #453420 0%, #392a1a 100%);
  border-color: rgba(218, 175, 92, 0.6);
}

/* 左侧主体内容 */
.ach-card-main {
  display: flex;
  align-items: center;
  gap: 13px;
  flex: 1;
  min-width: 0;
}

.ach-card-icon-wrap {
  width: 54px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ach-category-icon {
  width: 52px;
  height: 52px;
  object-fit: contain;
  filter: drop-shadow(0 2px 4px rgba(42, 26, 10, 0.28));
}

.ach-card-info {
  display: flex;
  flex-direction: column;
  gap: 5px;
  flex: 1;
  min-width: 0;
  text-align: left;
}

.ach-card-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.ach-card-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  font-family: var(--font-ui);
  letter-spacing: 0.3px;
  line-height: 1.3;
}

/* 分类轻胶囊与已达成印记 */
.ach-cat-pill,
.ach-done-pill,
.ach-status-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.55;
  white-space: nowrap;
}
.ach-cat-pill.is-cat-adv {
  color: #773a1f;
  background: rgba(168, 91, 58, 0.14);
  border: 1px solid rgba(168, 91, 58, 0.34);
}
.ach-cat-pill.is-cat-exp {
  color: #295955;
  background: rgba(74, 125, 120, 0.14);
  border: 1px solid rgba(74, 125, 120, 0.34);
}
.ach-cat-pill.is-cat-live {
  color: #425a21;
  background: rgba(108, 131, 67, 0.14);
  border: 1px solid rgba(108, 131, 67, 0.34);
}
.ach-cat-pill.is-cat-hide {
  color: #5b3869;
  background: rgba(125, 86, 138, 0.14);
  border: 1px solid rgba(125, 86, 138, 0.34);
}
.dark-mode .ach-cat-pill.is-cat-adv,
.dark-theme .ach-cat-pill.is-cat-adv {
  color: #efb292;
  background: rgba(196, 118, 82, 0.16);
  border-color: rgba(196, 118, 82, 0.36);
}
.dark-mode .ach-cat-pill.is-cat-exp,
.dark-theme .ach-cat-pill.is-cat-exp {
  color: #a3d7d1;
  background: rgba(94, 160, 154, 0.16);
  border-color: rgba(94, 160, 154, 0.36);
}
.dark-mode .ach-cat-pill.is-cat-live,
.dark-theme .ach-cat-pill.is-cat-live {
  color: #c2da96;
  background: rgba(132, 162, 82, 0.16);
  border-color: rgba(132, 162, 82, 0.36);
}
.dark-mode .ach-cat-pill.is-cat-hide,
.dark-theme .ach-cat-pill.is-cat-hide {
  color: #dab8e6;
  background: rgba(154, 110, 170, 0.18);
  border-color: rgba(154, 110, 170, 0.38);
}

.ach-done-pill,
.ach-status-pill.is-done {
  color: #6b4310;
  background: rgba(197, 143, 50, 0.2);
  border: 1px solid rgba(186, 132, 38, 0.45);
}
.dark-mode .ach-done-pill,
.dark-theme .ach-done-pill,
.dark-mode .ach-status-pill.is-done,
.dark-theme .ach-status-pill.is-done {
  color: #f4d08c;
  background: rgba(218, 170, 78, 0.22);
  border-color: rgba(218, 170, 78, 0.44);
}
.ach-status-pill {
  color: var(--text-muted);
  background: rgba(114, 86, 52, 0.11);
  border: 1px solid rgba(143, 115, 81, 0.28);
}

.ach-card-des {
  font-size: 13px;
  color: var(--text-muted, #6b5134);
  line-height: 1.52;
  word-break: break-word;
}

/* 右侧：开关 + 箭头 与 奖励胶囊流 */
.ach-card-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
  min-height: 52px;
}
.ach-card-top-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.ach-card-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: var(--text-muted);
  flex-shrink: 0;
  transition: transform 0.16s ease, color 0.16s ease, background-color 0.16s ease;
}
.ach-card-arrow svg {
  display: block;
}
.ach-list-row:hover .ach-card-arrow {
  transform: translateX(2px);
  color: #7c4f13;
  background: rgba(185, 122, 38, 0.14);
}
.dark-mode .ach-list-row:hover .ach-card-arrow,
.dark-theme .ach-list-row:hover .ach-card-arrow {
  color: #f2cb86;
  background: rgba(218, 178, 106, 0.16);
}

/* 奖励图标胶囊流 */
.ach-card-rewards {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.ach-reward-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px 3px 5px;
  border-radius: 999px;
  background: rgba(250, 243, 228, 0.74);
  border: 1px solid rgba(143, 115, 81, 0.26);
}
.dark-mode .ach-reward-pill,
.dark-theme .ach-reward-pill {
  background: rgba(26, 18, 12, 0.5);
  border-color: rgba(164, 130, 86, 0.26);
}

.ach-reward-icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.2));
}

.ach-reward-count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  font-family: var(--font-ui);
  font-variant-numeric: tabular-nums;
}

/* 全局搜索定位高亮脉冲（典籍暖金描边） */
.card-highlight-pulse {
  border-color: #c58f32 !important;
  box-shadow: 0 0 16px rgba(197, 143, 50, 0.45) !important;
  animation: cardPulse 0.8s ease-in-out 3;
}

@keyframes cardPulse {
  0%, 100% {
    border-color: #c58f32;
    box-shadow: 0 0 14px rgba(197, 143, 50, 0.38);
  }
  50% {
    border-color: #9e6a19;
    box-shadow: 0 0 22px rgba(197, 143, 50, 0.7);
  }
}

/* ===== 成就详情弹窗 ===== */
.ach-modal-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* 顶部成就抬头卡 */
.ach-hero-card {
  position: relative;
  overflow: hidden;
  padding: 16px 18px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(247, 238, 220, 0.88) 0%, rgba(235, 221, 194, 0.9) 100%);
  border: 1px solid rgba(143, 115, 81, 0.36);
  box-shadow: 0 2px 8px rgba(62, 42, 20, 0.06);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dark-mode .ach-hero-card,
.dark-theme .ach-hero-card {
  background: linear-gradient(180deg, rgba(58, 44, 30, 0.92) 0%, rgba(46, 35, 24, 0.94) 100%);
  border-color: rgba(164, 130, 86, 0.32);
}

.ach-hero-head {
  display: flex;
  align-items: center;
  gap: 14px;
}
.ach-hero-icon-wrap {
  width: 62px;
  height: 62px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ach-hero-icon {
  width: 60px;
  height: 60px;
  object-fit: contain;
  filter: drop-shadow(0 3px 5px rgba(42, 26, 10, 0.3));
}
.ach-hero-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.ach-hero-badges {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.ach-hero-subtitle {
  font-size: 12px;
  color: var(--text-muted);
}
.ach-hero-toggle {
  flex-shrink: 0;
}

/* 达成条件与游戏描述：干净典籍羊皮纸内卡（无灰绿底、无左竖线） */
.ach-condition-box,
.ach-desc-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 11px 13px;
  border-radius: 8px;
  background: rgba(251, 245, 232, 0.72);
  border: 1px solid rgba(143, 115, 81, 0.28);
}
.ach-desc-box {
  background: rgba(143, 115, 81, 0.07);
  border-style: dashed;
}
.dark-mode .ach-condition-box,
.dark-theme .ach-condition-box {
  background: rgba(34, 25, 17, 0.72);
  border-color: rgba(164, 130, 86, 0.26);
}
.dark-mode .ach-desc-box,
.dark-theme .ach-desc-box {
  background: rgba(255, 240, 212, 0.04);
  border-color: rgba(164, 130, 86, 0.24);
}
.ach-box-label {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.5px;
  color: #7c5216;
}
.dark-mode .ach-box-label,
.dark-theme .ach-box-label {
  color: #e6be74;
}
.ach-condition-text {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.7;
  color: var(--text-main);
  white-space: pre-wrap;
  word-break: break-word;
}
.ach-description-text {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted, #6b5134);
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-word;
}

/* 横向成就阶段链 */
.ach-chain-flow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 9px;
  background: rgba(246, 237, 219, 0.68);
  border: 1px solid rgba(143, 115, 81, 0.3);
}
.dark-mode .ach-chain-flow,
.dark-theme .ach-chain-flow {
  background: rgba(54, 41, 28, 0.72);
  border-color: rgba(164, 130, 86, 0.28);
}
.ach-chain-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}
.ach-chain-group-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}
.ach-chain-arrow {
  font-size: 16px;
  font-weight: 700;
  color: #9e7430;
  margin-top: 14px;
}
.dark-mode .ach-chain-arrow,
.dark-theme .ach-chain-arrow {
  color: #dab36b;
}
.ach-chain-current {
  display: inline-flex;
  align-items: center;
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 800;
  color: #f6e7c8;
  background: #4d3621;
  border: 1px solid #4d3621;
}
.dark-mode .ach-chain-current,
.dark-theme .ach-chain-current {
  color: #2b1d10;
  background: #d8ae66;
  border-color: #d8ae66;
}
.chip-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

/* 成就链跳转按钮（解锁前置 / 完成后解锁） */
.ach-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 11px;
  border: 1px solid rgba(143, 115, 81, 0.42);
  border-radius: 999px;
  background: rgba(250, 243, 228, 0.88);
  color: var(--text-main, #3e2a14);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.45;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.ach-link-chip:hover {
  background: #f5e6c8;
  border-color: #a6782e;
  color: #5b380b;
  transform: translateY(-1px);
}
.dark-mode .ach-link-chip,
.dark-theme .ach-link-chip {
  background: rgba(68, 52, 35, 0.9);
  border-color: rgba(186, 149, 96, 0.36);
  color: #f3e6cc;
}
.dark-mode .ach-link-chip:hover,
.dark-theme .ach-link-chip:hover {
  background: rgba(88, 66, 42, 0.96);
  border-color: #dab36b;
  color: #fde8be;
}
.ach-link-chip:focus-visible {
  outline: 2px solid var(--gold, #8a6a1f);
  outline-offset: 2px;
}
.ach-link-dir {
  font-size: 14px;
  line-height: 1;
  color: #9b6c24;
  font-weight: 800;
}
.dark-mode .ach-link-dir,
.dark-theme .ach-link-dir {
  color: #e4bc72;
}

.reward-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

@media (max-width: 640px) {
  .collection-progress-box {
    width: 100%;
    justify-content: space-between;
    box-sizing: border-box;
  }
  .ach-list-row {
    flex-wrap: wrap;
    padding: 11px 12px 10px;
    gap: 8px;
  }
  .ach-list-row :deep(.ui-list-row__main) {
    width: 100%;
  }
  .ach-list-row :deep(.ui-list-row__right) {
    width: 100%;
    border-top: 1px dashed rgba(143, 115, 81, 0.34);
    padding-top: 8px;
  }
  .ach-card-right {
    width: 100%;
    min-height: 0;
    flex-direction: row-reverse;
    align-items: center;
    justify-content: space-between;
  }
  .ach-card-rewards {
    justify-content: flex-start;
  }
  .ach-hero-card {
    padding: 13px;
  }
  .ach-card-icon-wrap {
    width: 48px;
    height: 48px;
  }
  .ach-category-icon {
    width: 46px;
    height: 46px;
  }
  .ach-hero-icon-wrap {
    width: 54px;
    height: 54px;
  }
  .ach-hero-icon {
    width: 52px;
    height: 52px;
  }
  .ach-chain-arrow {
    margin-top: 0;
  }
}
</style>
