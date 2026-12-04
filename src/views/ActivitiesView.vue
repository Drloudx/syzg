<template>
  <div class="page-view-container activities-page">
    <!-- 顶部筛选栏：搜索 + 分类筛选胶囊 + 计数 -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput
          v-model="searchQuery"
          placeholder="搜索活动名称、奖励物品或玩法说明…"
        />
      </template>

      <UiFilterRow label="分类：">
        <UiFilterPill :active="selectedCategory === 'all'" @click="selectedCategory = 'all'">
          全部 ({{ activities.length }})
        </UiFilterPill>
        <UiFilterPill
          v-for="cat in categoryOptions"
          :key="cat.value"
          :active="selectedCategory === cat.value"
          @click="selectedCategory = cat.value"
        >
          {{ cat.label }} ({{ cat.count }})
        </UiFilterPill>

        <template #right>
          <div class="collection-counter">
            共 <span class="count-num">{{ filteredActivities.length }}</span> 个活动
          </div>
        </template>
      </UiFilterRow>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在加载活动汇总..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />

    <!-- 不透明羊皮纸主展板：一行一个活动封面横幅卡 -->
    <div v-else id="activitiesScroll" class="activities-scroll paper-panel" data-main-scroll>
      <div v-if="filteredActivities.length" class="activities-list">
        <button
          v-for="act in filteredActivities"
          :key="act.id"
          type="button"
          class="activity-card"
          :class="`is-cat-${act.category}`"
          :aria-label="`查看活动详情：${act.name}`"
          @click="openDetail(act)"
        >
          <div class="activity-card__thumb">
            <img
              :src="getImageUrl(act.coverImage || act.bannerImage || act.icon)"
              :alt="act.name"
              loading="lazy"
              decoding="async"
              @error="handleImgError"
            />
            <span class="activity-card__cat-pill" :class="`is-${act.category}`">
              {{ act.categoryLabel }}
            </span>
          </div>

          <div class="activity-card__content">
            <div class="activity-card__head">
              <div class="activity-card__title-group">
                <strong class="activity-card__name">{{ act.name }}</strong>
                <UiTag v-if="act.timeText" tone="muted" size="sm">{{ act.timeText }}</UiTag>
              </div>
              <span class="activity-card__enter" aria-hidden="true">详情 ›</span>
            </div>

            <p class="activity-card__summary">{{ act.summary }}</p>

            <div v-if="act.previewRewards?.length" class="activity-card__rewards">
              <span
                v-for="(rew, rIdx) in act.previewRewards"
                :key="`${act.id}-rew-${rIdx}`"
                class="reward-chip"
                :class="`quality-border-${rew.quality || 1}`"
                :title="rew.name"
              >
                <img
                  v-if="rew.icon"
                  :src="getImageUrl(rew.icon)"
                  :alt="rew.name"
                  loading="lazy"
                  @error="handleImgError"
                />
                <span class="reward-chip__name">{{ rew.name }}</span>
                <span v-if="rew.min" class="reward-chip__qty">×{{ formatQty(rew) }}</span>
                <span v-else-if="rew.detail" class="reward-chip__qty">{{ rew.detail }}</span>
              </span>
            </div>
          </div>
        </button>
      </div>

      <UiEmptyState v-else text="没有符合条件的活动" />
    </div>

    <UiBackToTop scroll-container="#activitiesScroll" />

    <!-- 活动详情弹窗 -->
    <UiModal
      v-model:visible="detailVisible"
      :title="selectedActivity ? selectedActivity.name : '活动详情'"
      max-width="860px"
      scroll-id="activityModalScroll"
      :z-index="2000"
      @close="closeDetail"
    >
      <div v-if="selectedActivity" class="activity-modal-body">
        <!-- 紧凑双栏 Hero 头部：实机截图 + 标签/摘要/直达链接 -->
        <div
          class="activity-hero paper-panel-solid"
          :class="{ 'is-no-media': !selectedActivity.bannerImage }"
        >
          <button
            v-if="selectedActivity.bannerImage"
            type="button"
            class="activity-hero__media"
            title="点击查看大图"
            @click="openBannerLightbox(selectedActivity)"
          >
            <img
              :src="getImageUrl(selectedActivity.bannerImage)"
              :alt="selectedActivity.name"
              loading="lazy"
              @error="handleImgError"
            />
            <span class="banner-zoom-tip" aria-hidden="true">查看大图</span>
          </button>

          <div class="activity-hero__info">
            <div class="activity-modal-badges">
              <UiTag :tone="categoryTone(selectedActivity.category)">{{ selectedActivity.categoryLabel }}</UiTag>
              <UiTag tone="muted">{{ selectedActivity.timeText }}</UiTag>
              <UiTag v-if="selectedActivity.purchaseInfo" tone="gold">
                售价 {{ selectedActivity.purchaseInfo.priceText }}
              </UiTag>
              <UiTag v-for="stat in heroStats" :key="stat" tone="default">{{ stat }}</UiTag>
            </div>
            <p v-if="selectedActivity.detailText || selectedActivity.summary" class="activity-modal-desc">
              {{ selectedActivity.detailText || selectedActivity.summary }}
            </p>
            <div v-if="selectedActivity.links?.length" class="activity-modal-links">
              <UiButton
                v-for="link in selectedActivity.links"
                :key="`${selectedActivity.id}-${link.path}`"
                size="sm"
                variant="secondary"
                @click="navigateTo(link)"
              >
                {{ link.label }} →
              </UiButton>
            </div>
          </div>
        </div>

        <!-- 1. 荒野通行手册专属视图 -->
        <template v-if="selectedActivity.battlePass">
          <div v-if="selectedActivity.battlePass.skin" class="bp-skin-banner paper-panel-solid">
            <div class="bp-skin-banner__info">
              <UiTag tone="gold">付费 {{ selectedActivity.battlePass.skin.unlockLevel }} 级限定皮肤</UiTag>
              <strong class="bp-skin-banner__name">
                {{ selectedActivity.battlePass.skin.heroName }} · 「{{ selectedActivity.battlePass.skin.name }}」
              </strong>
            </div>
            <UiButton
              size="sm"
              variant="secondary"
              @click="navigateTo({ path: '/skins', query: { skin: selectedActivity.battlePass.skin.skinId } })"
            >
              查看皮肤详情 →
            </UiButton>
          </div>

          <UiSection title="满级累计总奖励">
            <template #title-end>
              <UiSegmentedToggle
                v-model="bpSummaryTrack"
                :options="bpSummaryOptions"
                aria-label="切换通行证累计奖励档位"
              />
            </template>
            <div class="act-item-grid">
              <button
                v-for="r in activeBpSummary"
                :key="`bp-${bpSummaryTrack}-${r.typeId}`"
                type="button"
                class="act-item-tile"
                :class="`is-q-${r.quality || 1}`"
                :disabled="!r.typeId"
                :title="formatTileTitle(r)"
                @click="openItem(r.typeId)"
              >
                <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                </span>
                <span class="act-item-tile__body">
                  <span class="act-item-tile__name">{{ r.name }}</span>
                  <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                </span>
              </button>
            </div>
          </UiSection>

          <UiSection :title="`等级奖励明细（1 ~ ${selectedActivity.battlePass.maxLevel} 级）`">
            <div class="bp-table-wrap paper-panel-solid">
              <div class="bp-row bp-row--head">
                <span class="bp-col-lv">等级</span>
                <span class="bp-col-track">免费档</span>
                <span class="bp-col-track">付费档</span>
              </div>
              <div
                v-for="lv in selectedActivity.battlePass.levels"
                :key="lv.level"
                class="bp-row"
                :class="{ 'is-highlight': lv.isHighValue }"
              >
                <span class="bp-col-lv">Lv.{{ lv.level }}</span>
                <div class="bp-col-track">
                  <button
                    v-for="r in lv.freeRewards"
                    :key="`lv-${lv.level}-f-${r.typeId}`"
                    type="button"
                    class="mini-reward-pill"
                    :class="`quality-border-${r.quality || 1}`"
                    @click="openItem(r.typeId)"
                  >
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                    <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                  </button>
                </div>
                <div class="bp-col-track">
                  <button
                    v-for="r in lv.payRewards"
                    :key="`lv-${lv.level}-p-${r.typeId}`"
                    type="button"
                    class="mini-reward-pill"
                    :class="`quality-border-${r.quality || 1}`"
                    @click="openItem(r.typeId)"
                  >
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                    <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                  </button>
                </div>
              </div>
            </div>
          </UiSection>
        </template>

        <!-- 2. 购买即得 + 累计/首通总奖励 -->
        <UiSection v-if="selectedActivity.purchaseInfo?.instantRewards?.length" title="购买即得奖励">
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.purchaseInfo.instantRewards"
              :key="`inst-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
              </span>
            </button>
          </div>
        </UiSection>

        <UiSection
          v-if="selectedActivity.totalRewards?.length && !selectedActivity.battlePass"
          :title="totalRewardsTitle"
        >
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.totalRewards"
              :key="`tot-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span v-if="r.hideCountProb && r.detail" class="act-item-tile__sub">
                  <template v-if="r.min > 1 || r.max > 1">×{{ formatQty(r) }} · </template>{{ r.detail }}
                </span>
                <span v-else class="act-item-tile__qty">
                  ×{{ formatQty(r) }}<em v-if="r.detail" class="act-item-tile__note"> · {{ r.detail }}</em>
                </span>
              </span>
            </button>
          </div>
        </UiSection>

        <!-- 2.5 活动商店限时兑换核心好礼（幽夜古堡等） -->
        <UiSection v-if="selectedActivity.exchangeHighlights?.length" title="限时兑换核心好礼">
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.exchangeHighlights"
              :key="`ex-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span v-if="r.detail" class="act-item-tile__sub">
                  <template v-if="r.min > 1 || r.max > 1">×{{ formatQty(r) }} · </template>{{ r.detail }}
                </span>
                <span v-else class="act-item-tile__qty">×{{ formatQty(r) }}</span>
              </span>
            </button>
          </div>
        </UiSection>

        <!-- 3. 大额订单明细 -->
        <UiSection
          v-if="selectedActivity.bonusMilestone?.rewards?.length"
          :title="`累计完成 ${selectedActivity.bonusMilestone.daysRequired} 日额外总奖`"
        >
          <div class="bonus-strip paper-panel-solid">
            <div class="act-item-grid">
              <button
                v-for="r in selectedActivity.bonusMilestone.rewards"
                :key="`bonus-${r.typeId}`"
                type="button"
                class="act-item-tile"
                :class="`is-q-${r.quality || 1}`"
                :disabled="!r.typeId"
                :title="formatTileTitle(r)"
                @click="openItem(r.typeId)"
              >
                <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                </span>
                <span class="act-item-tile__body">
                  <span class="act-item-tile__name">{{ r.name }}</span>
                  <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                </span>
              </button>
            </div>
          </div>
        </UiSection>

        <UiSection v-if="selectedActivity.orders?.length" title="订单提交明细">
          <div class="order-list">
            <div v-for="order in selectedActivity.orders" :key="order.index" class="order-card paper-panel-solid">
              <div class="order-card__head">
                <span class="order-badge">{{ order.label }}</span>
              </div>
              <div class="order-card__flow">
                <div class="order-side">
                  <span class="order-side__label">提交消耗</span>
                  <div class="act-item-grid is-compact">
                    <button
                      v-for="c in order.consumes"
                      :key="`ord-${order.index}-c-${c.typeId}`"
                      type="button"
                      class="act-item-tile is-sm"
                      :class="`is-q-${c.quality || 1}`"
                      :disabled="!c.typeId"
                      :title="formatTileTitle(c)"
                      @click="openItem(c.typeId)"
                    >
                      <span class="act-item-tile__icon" :class="`quality-bg-${c.quality || 1} quality-border-${c.quality || 1}`">
                        <img :src="getImageUrl(c.icon)" :alt="c.name" loading="lazy" @error="handleImgError" />
                      </span>
                      <span class="act-item-tile__body">
                        <span class="act-item-tile__name">{{ c.name }}</span>
                        <span class="act-item-tile__qty">×{{ formatQty(c) }}</span>
                      </span>
                    </button>
                  </div>
                </div>
                <span class="order-arrow" aria-hidden="true">→</span>
                <div class="order-side">
                  <span class="order-side__label">获得奖励</span>
                  <div class="act-item-grid is-compact">
                    <button
                      v-for="r in order.rewards"
                      :key="`ord-${order.index}-r-${r.typeId}`"
                      type="button"
                      class="act-item-tile is-sm"
                      :class="`is-q-${r.quality || 1}`"
                      :disabled="!r.typeId"
                      :title="formatTileTitle(r)"
                      @click="openItem(r.typeId)"
                    >
                      <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                        <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                      </span>
                      <span class="act-item-tile__body">
                        <span class="act-item-tile__name">{{ r.name }}</span>
                        <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </UiSection>

        <!-- 4. 分类型自适应步骤列表（签到多列 / 探险 24 关紧凑双列 / 社媒双栏 / 补给并排） -->
        <UiSection v-if="selectedActivity.steps?.length" :title="stepsSectionTitle">
          <!-- 4a. 世界探险等高频小条目：2列紧凑关卡行 -->
          <div v-if="stepLayoutMode === 'compact'" class="compact-step-grid">
            <div v-for="step in selectedActivity.steps" :key="step.index" class="compact-step-row paper-panel-solid">
              <span class="compact-step-row__label">{{ step.label }}</span>
              <div class="compact-step-row__rewards">
                <button
                  v-for="(r, idx) in step.rewards"
                  :key="`st-${step.index}-${r.typeId}-${idx}`"
                  type="button"
                  class="mini-reward-pill"
                  :class="`quality-border-${r.quality || 1}`"
                  :disabled="!r.typeId"
                  @click="openItem(r.typeId)"
                >
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                  <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 4b. 签到 / 累抽 / 补给 / 社媒：多列里程碑卡片网格 -->
          <div
            v-else
            class="milestone-grid"
            :class="{ 'is-dual': stepLayoutMode === 'dual' }"
          >
            <div v-for="step in selectedActivity.steps" :key="step.index" class="milestone-card paper-panel-solid">
              <div class="milestone-card__head">
                <strong class="milestone-card__title">{{ step.label }}</strong>
                <a
                  v-if="step.url"
                  :href="step.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="step-ext-link"
                >
                  前往 ↗
                </a>
              </div>
              <div class="act-item-stack">
                <button
                  v-for="(r, idx) in step.rewards"
                  :key="`st-${step.index}-${r.typeId}-${idx}`"
                  type="button"
                  class="act-item-tile is-sm"
                  :class="`is-q-${r.quality || 1}`"
                  :disabled="!r.typeId"
                  :title="formatTileTitle(r)"
                  @click="openItem(r.typeId)"
                >
                  <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                  </span>
                  <span class="act-item-tile__body">
                    <span class="act-item-tile__name">{{ r.name }}</span>
                    <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </UiSection>

        <!-- 5. 充值返利长规则分组说明 -->
        <template v-if="selectedActivity.ruleSections?.length">
          <UiSection
            v-for="sec in selectedActivity.ruleSections"
            :key="sec.title"
            :title="sec.title"
          >
            <div class="rule-card paper-panel-solid">
              <p
                v-for="(line, lIdx) in sec.lines"
                :key="lIdx"
                class="rule-line"
                v-html="formatRebateLine(line)"
              ></p>
            </div>
          </UiSection>
        </template>
      </div>
    </UiModal>

    <UiImageLightbox
      v-model:visible="lightboxVisible"
      :src="lightboxSrc"
      :alt="lightboxAlt"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { fetchWithFallback } from '../utils/request.js'
import UiBackToTop from '../components/ui/UiBackToTop.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiEmptyState from '../components/ui/UiEmptyState.vue'
import UiFilterPanel from '../components/ui/UiFilterPanel.vue'
import UiFilterPill from '../components/ui/UiFilterPill.vue'
import UiFilterRow from '../components/ui/UiFilterRow.vue'
import UiImageLightbox from '../components/ui/UiImageLightbox.vue'
import UiModal from '../components/ui/UiModal.vue'
import UiSearchInput from '../components/ui/UiSearchInput.vue'
import UiSection from '../components/ui/UiSection.vue'
import UiSegmentedToggle from '../components/ui/UiSegmentedToggle.vue'
import UiTag from '../components/ui/UiTag.vue'

const handleImgError = handleImageFallback

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const error = ref('')
const activities = ref([])
const searchQuery = ref('')
const selectedCategory = ref(typeof route.query.cat === 'string' && route.query.cat ? route.query.cat : 'all')

const detailVisible = ref(false)
const selectedActivity = ref(null)
const bpSummaryTrack = ref('free')

const lightboxVisible = ref(false)
const lightboxSrc = ref('')
const lightboxAlt = ref('')

const CATEGORY_ORDER = [
  { value: 'limited', label: '限时版本' },
  { value: 'pass', label: '通行手册' },
  { value: 'journey', label: '契约者旅途' },
  { value: 'permanent', label: '常驻周期' }
]

const categoryOptions = computed(() => {
  const counts = new Map()
  for (const act of activities.value) {
    counts.set(act.category, (counts.get(act.category) || 0) + 1)
  }
  return CATEGORY_ORDER
    .map(c => ({ ...c, count: counts.get(c.value) || 0 }))
    .filter(c => c.count > 0)
})

const filteredActivities = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return activities.value.filter(act => {
    if (selectedCategory.value !== 'all' && act.category !== selectedCategory.value) return false
    if (!q) return true
    const rewardNames = [
      ...(act.previewRewards || []).map(r => r.name),
      ...(act.totalRewards || []).map(r => r.name),
      ...(act.exchangeHighlights || []).map(r => r.name),
      ...(act.battlePass?.freeSummary || []).map(r => r.name),
      ...(act.battlePass?.paySummary || []).map(r => r.name)
    ]
    const hay = [
      act.name,
      act.categoryLabel,
      act.timeText,
      act.summary,
      act.detailText,
      ...rewardNames
    ].filter(Boolean).join(' ').toLowerCase()
    return q.split(/\s+/).every(part => hay.includes(part))
  })
})

const bpSummaryOptions = computed(() => {
  const bp = selectedActivity.value?.battlePass
  if (!bp) return []
  return [
    { value: 'free', label: `免费档 (${bp.freeSummary?.length || 0})` },
    { value: 'pay', label: `付费档 (${bp.paySummary?.length || 0})` }
  ]
})

const activeBpSummary = computed(() => {
  const bp = selectedActivity.value?.battlePass
  if (!bp) return []
  return bpSummaryTrack.value === 'pay' ? (bp.paySummary || []) : (bp.freeSummary || [])
})

const totalRewardsTitle = computed(() => {
  const act = selectedActivity.value
  if (!act) return '全部累计可获奖励'
  if (act.trialHero) return '首通奖励'
  if (act.steps?.length > 1 || act.orders?.length) return '全部累计可获奖励'
  return '活动首通与通货产出'
})

const stepLayoutMode = computed(() => {
  const id = selectedActivity.value?.id
  if (id === 'battleRewardList') return 'compact'
  if (id === 'dailySupply') return 'dual'
  if (id === 'socialMedia') return 'social'
  return 'grid'
})

const stepsSectionTitle = computed(() => {
  const id = selectedActivity.value?.id
  if (id === 'battleRewardList') return `关卡通关奖励（共 ${selectedActivity.value?.steps?.length || 0} 关）`
  if (id === 'dailySupply') return '每日领取时段'
  if (id === 'socialMedia') return '关注渠道与奖励'
  return '档位与奖励明细'
})

const heroStats = computed(() => {
  const act = selectedActivity.value
  if (!act) return []
  const stats = []
  if (act.battlePass?.maxLevel) stats.push(`满级 ${act.battlePass.maxLevel} 级`)
  if (act.orders?.length) stats.push(`共 ${act.orders.length} 笔订单`)
  if (act.id === 'battleRewardList' && act.steps?.length) stats.push(`共 ${act.steps.length} 关`)
  else if (act.steps?.length > 1) stats.push(`共 ${act.steps.length} 档`)
  if (act.exchangeHighlights?.length) stats.push(`限时兑换 ${act.exchangeHighlights.length} 项`)
  return stats
})

function categoryTone(category) {
  if (category === 'limited') return 'gold'
  if (category === 'pass') return 'accent'
  if (category === 'journey') return 'default'
  return 'muted'
}

function formatQty(r) {
  return r.min === r.max ? r.min : `${r.min}~${r.max}`
}

function formatTileTitle(r) {
  if (!r) return ''
  const parts = [r.name]
  if (r.min !== undefined && r.max !== undefined) parts.push(`×${formatQty(r)}`)
  if (r.detail) parts.push(r.detail)
  return parts.filter(Boolean).join(' · ')
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatRebateLine(line) {
  const safe = escapeHtml(line)
  return safe
    .replace(/(【[^】]+】)/g, '<strong class="rule-em">$1</strong>')
    .replace(/(\d+(?:\.\d+)?%)/g, '<strong class="rule-em">$1</strong>')
    .replace(/(\d+\s*(?:天|元))/g, '<strong class="rule-em">$1</strong>')
}

function openDetail(act, syncQuery = true) {
  if (!act) return
  selectedActivity.value = act
  bpSummaryTrack.value = 'free'
  detailVisible.value = true
  if (syncQuery && route.query.id !== act.id) {
    router.push({ query: { ...route.query, id: act.id } })
  }
}

function closeDetail() {
  detailVisible.value = false
  selectedActivity.value = null
  if (route.path === '/activities' && route.query.id) {
    const next = { ...route.query }
    delete next.id
    router.replace({ query: next })
  }
}

function openItem(typeId) {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

function navigateTo(link) {
  if (!link?.path) return
  router.push({ path: link.path, query: link.query || {} }).finally(() => {
    detailVisible.value = false
  })
}

function openBannerLightbox(act) {
  const src = act?.coverImage || act?.bannerImage
  if (!src) return
  lightboxSrc.value = getImageUrl(src)
  lightboxAlt.value = act.name
  lightboxVisible.value = true
}

function syncFromRoute() {
  if (route.path !== '/activities') return
  const targetId = typeof route.query.id === 'string' ? route.query.id.trim() : ''
  if (!targetId) {
    detailVisible.value = false
    selectedActivity.value = null
    return
  }
  const found = activities.value.find(a => a.id === targetId)
  if (found) openDetail(found, false)
}

watch(() => route.query.id, () => {
  if (activities.value.length) syncFromRoute()
})

watch(() => route.query.cat, val => {
  const next = typeof val === 'string' && val ? val : 'all'
  if (next !== selectedCategory.value) selectedCategory.value = next
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetchWithFallback('data/parsed/activities.json')
    activities.value = Array.isArray(res?.activities) ? res.activities : []
    syncFromRoute()
  } catch (err) {
    console.error('Failed to load activities:', err)
    error.value = '活动汇总数据加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.activities-page {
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

/* ====== 不透明羊皮纸主展板 ====== */
.activities-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px calc(20px + var(--safe-bottom, 0px));
}

@media (min-width: 1025px) {
  .activities-scroll {
    padding: 14px 16px;
  }
}

.activities-list {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ====== 单行活动海报横幅卡 ====== */
.activity-card {
  width: 100%;
  display: flex;
  align-items: stretch;
  gap: 14px;
  padding: 10px 12px 10px 10px;
  border-radius: 10px;
  border: 1px solid var(--border-soft);
  border-left: 4px solid var(--border-color);
  background: var(--paper-soft, #e9dcc3);
  box-shadow: 0 2px 6px rgba(43, 31, 21, 0.1), inset 0 1px 0 rgba(255, 250, 236, 0.55);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
}

.activity-card:hover {
  transform: translateY(-1px);
  background: #f2e8d4;
  border-color: var(--accent-bright, #7a9a99);
  box-shadow: 0 5px 14px rgba(43, 31, 21, 0.16), inset 0 1px 0 rgba(255, 252, 240, 0.7);
}

.activity-card.is-cat-limited {
  border-left-color: #c78a2b;
}

.activity-card.is-cat-pass {
  border-left-color: #6b539e;
}

.activity-card.is-cat-journey {
  border-left-color: #557574;
}

.activity-card.is-cat-permanent {
  border-left-color: #8f7351;
}

.dark-mode .activity-card,
.dark-theme .activity-card {
  background: #33261a;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 230, 190, 0.08);
}

.dark-mode .activity-card:hover,
.dark-theme .activity-card:hover {
  background: #3d2e20;
}

.activity-card__thumb {
  position: relative;
  width: 192px;
  aspect-ratio: 16 / 10;
  flex-shrink: 0;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid rgba(110, 82, 48, 0.45);
  background: #231911;
  box-shadow: inset 0 0 0 1px rgba(255, 244, 214, 0.12);
}

.activity-card__thumb img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  transition: transform 0.25s ease;
}

.activity-card:hover .activity-card__thumb img {
  transform: scale(1.03);
}

.activity-card__cat-pill {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.02em;
  color: #fff6e0;
  background: rgba(34, 24, 15, 0.86);
  border: 1px solid rgba(223, 195, 134, 0.55);
  backdrop-filter: blur(2px);
}

.activity-card__cat-pill.is-limited {
  background: rgba(143, 86, 18, 0.9);
  border-color: rgba(255, 210, 118, 0.72);
}

.activity-card__cat-pill.is-pass {
  background: rgba(77, 57, 118, 0.9);
  border-color: rgba(203, 178, 248, 0.68);
}

.activity-card__cat-pill.is-journey {
  background: rgba(45, 92, 91, 0.9);
  border-color: rgba(154, 212, 208, 0.66);
}

.activity-card__content {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 0;
}

.activity-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.activity-card__title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.activity-card__name {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-main);
}

.activity-card__enter {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-solid, #d9c6a6);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
  transition: background-color 0.16s ease, color 0.16s ease;
}

.dark-mode .activity-card__enter,
.dark-theme .activity-card__enter {
  background: #281d13;
  color: var(--accent-bright, #93b3b2);
}

.activity-card:hover .activity-card__enter {
  background: var(--accent-ink, #557574);
  border-color: var(--accent-ink, #557574);
  color: #fff8eb;
}

.activity-card__summary {
  margin: 0;
  font-size: 12.8px;
  line-height: 1.5;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.activity-card__rewards {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.reward-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--border-soft);
  background: var(--modal-bg, #efe2c4);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-main);
  max-width: 260px;
  min-width: 0;
}

.dark-mode .reward-chip,
.dark-theme .reward-chip {
  background: #281d13;
}

.reward-chip img {
  width: 18px;
  height: 18px;
  object-fit: contain;
  flex-shrink: 0;
}

.reward-chip__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reward-chip__qty {
  color: var(--accent-ink, #557574);
  font-weight: 700;
  flex-shrink: 0;
}

.dark-mode .reward-chip__qty,
.dark-theme .reward-chip__qty {
  color: var(--accent-bright, #93b3b2);
}

@container (max-width: 560px) {
  .activity-card {
    flex-direction: column;
    gap: 10px;
    padding: 10px;
  }

  .activity-card__thumb {
    width: 100%;
  }
}

/* ====== 详情弹窗 & 自适应活动模块 ====== */
.activity-modal-body {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.activity-modal-body :deep(.ui-section) {
  margin-bottom: 0;
}

/* 紧凑双栏 Hero */
.activity-hero {
  display: grid;
  grid-template-columns: minmax(240px, 300px) minmax(0, 1fr);
  gap: 16px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--border-soft);
  align-items: start;
}

.activity-hero.is-no-media {
  grid-template-columns: minmax(0, 1fr);
}

.activity-hero__media {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
  cursor: zoom-in;
  background: #231911;
  box-shadow: 0 3px 10px rgba(43, 31, 21, 0.18);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.activity-hero__media:hover {
  transform: translateY(-1px);
  border-color: var(--accent-ink, #557574);
  box-shadow: 0 6px 16px rgba(43, 31, 21, 0.24);
}

.activity-hero__media img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 11;
  object-fit: cover;
}

.banner-zoom-tip {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 236, 195, 0.45);
  background: rgba(25, 18, 13, 0.76);
  color: #fff4d8;
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

.activity-hero__info {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.activity-modal-badges,
.activity-modal-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.activity-modal-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--text-main);
}

@container (max-width: 600px) {
  .activity-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .activity-hero__media img {
    max-height: 230px;
  }
}

/* 紧凑品质物品砖 */
.act-item-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(182px, 100%), 1fr));
  gap: 8px;
}

.act-item-grid.is-compact {
  grid-template-columns: repeat(auto-fill, minmax(min(148px, 100%), 1fr));
  gap: 6px;
}

.act-item-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.act-item-tile {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}

.act-item-tile.is-sm {
  padding: 5px 8px;
  gap: 7px;
}

.act-item-tile:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: var(--accent-ink, #557574);
  box-shadow: 0 3px 10px rgba(43, 31, 21, 0.12);
}

.act-item-tile:disabled {
  cursor: default;
  opacity: 0.92;
}

.dark-mode .act-item-tile,
.dark-theme .act-item-tile {
  background: rgba(45, 34, 23, 0.85);
}

.act-item-tile__icon {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  border: 1.5px solid var(--border-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.act-item-tile.is-sm .act-item-tile__icon {
  width: 32px;
  height: 32px;
}

.act-item-tile__icon img {
  width: 30px;
  height: 30px;
  object-fit: contain;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.25));
}

.act-item-tile.is-sm .act-item-tile__icon img {
  width: 24px;
  height: 24px;
}

.act-item-tile__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.32;
  gap: 1px;
}

.act-item-tile__name {
  font-size: 12.8px;
  font-weight: 700;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.act-item-tile.is-sm .act-item-tile__name {
  font-size: 12.2px;
}

.act-item-tile__qty {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dark-mode .act-item-tile__qty,
.dark-theme .act-item-tile__qty {
  color: var(--accent-bright, #93b3b2);
}

.act-item-tile__note {
  font-style: normal;
  font-weight: 500;
  color: var(--text-muted);
}

.act-item-tile__sub {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 通行手册皮肤亮点横幅 & 等级表 */
.bp-skin-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 10px 14px;
  border-radius: 9px;
  border: 1px solid rgba(180, 130, 50, 0.45);
  border-left: 4px solid var(--q5, #ffb64d);
  background: linear-gradient(90deg, rgba(255, 182, 77, 0.14), rgba(255, 182, 77, 0.03));
}

.bp-skin-banner__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.bp-skin-banner__name {
  font-size: 14px;
  color: var(--text-main);
}

.bp-table-wrap {
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
}

.bp-row {
  display: grid;
  grid-template-columns: 62px minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px;
  align-items: center;
  border-top: 1px solid var(--border-faint, rgba(143, 115, 81, 0.22));
}

.bp-row--head {
  border-top: 0;
  font-size: 12.2px;
  font-weight: 700;
  color: var(--text-muted);
  background: rgba(135, 107, 72, 0.14);
}

.bp-row.is-highlight {
  background: rgba(180, 130, 50, 0.09);
  box-shadow: inset 3px 0 0 var(--q5, #ffb64d);
}

.bp-col-lv {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}

.bp-col-track {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

@container (max-width: 520px) {
  .bp-row {
    grid-template-columns: 48px minmax(0, 1fr) minmax(0, 1fr);
    gap: 6px;
    padding: 7px 8px;
  }
}

.mini-reward-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 5px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  color: var(--text-main);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  max-width: 100%;
  text-align: left;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.mini-reward-pill:hover:not(:disabled) {
  border-color: var(--accent-ink, #557574);
  transform: translateY(-1px);
}

.mini-reward-pill:disabled {
  cursor: default;
}

.dark-mode .mini-reward-pill,
.dark-theme .mini-reward-pill {
  background: rgba(54, 41, 28, 0.85);
}

.mini-reward-pill img {
  width: 16px;
  height: 16px;
  object-fit: contain;
  flex-shrink: 0;
}

/* 大额订单对照卡 */
.bonus-strip {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(180, 130, 50, 0.42);
  background: rgba(255, 182, 77, 0.08);
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.order-card {
  container-type: inline-size;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.order-card__head {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}

.order-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
}

.dark-mode .order-badge,
.dark-theme .order-badge {
  background: rgba(54, 41, 28, 0.9);
}

.order-card__flow {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) 28px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}

.order-side {
  min-width: 0;
}

.order-side__label {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.order-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  margin-top: 16px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  font-size: 14px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
}

.dark-mode .order-arrow,
.dark-theme .order-arrow {
  background: rgba(54, 41, 28, 0.9);
  color: var(--accent-bright, #93b3b2);
}

@container (max-width: 540px) {
  .order-card__flow {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .order-arrow {
    justify-self: center;
    margin-top: 0;
    transform: rotate(90deg);
  }
}

/* 里程碑多列卡片网格（签到 / 累抽 / 补给 / 社媒） */
.milestone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  gap: 10px;
}

.milestone-grid.is-dual {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@container (max-width: 520px) {
  .milestone-grid.is-dual {
    grid-template-columns: minmax(0, 1fr);
  }
}

.milestone-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.milestone-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.milestone-card__title {
  font-size: 13px;
  color: var(--text-main);
}

.step-ext-link {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
  text-decoration: none;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.step-ext-link:hover {
  background: var(--accent-ink, #557574);
  border-color: var(--accent-ink, #557574);
  color: #fff8eb;
}

.dark-mode .step-ext-link,
.dark-theme .step-ext-link {
  background: rgba(54, 41, 28, 0.85);
  color: var(--accent-bright, #93b3b2);
}

/* 世界探险 24 关紧凑 2 列列表 */
.compact-step-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: 7px;
}

.compact-step-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-soft);
  min-width: 0;
}

.compact-step-row__label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  flex-shrink: 0;
}

.compact-step-row__rewards {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  min-width: 0;
}

/* 充值返利长规则说明 */
.rule-card {
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  border-left: 3px solid var(--accent-ink, #557574);
}

.rule-line {
  margin: 0 0 8px;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-main);
}

.rule-line:last-child {
  margin-bottom: 0;
}

.rule-line :deep(.rule-em) {
  color: var(--accent-ink, #446665);
  font-weight: 700;
  padding: 0 2px;
}

.dark-mode .rule-line :deep(.rule-em),
.dark-theme .rule-line :deep(.rule-em) {
  color: var(--accent-bright, #93b3b2);
}
</style>
