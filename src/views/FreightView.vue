<template>
  <div class="page-view-container freight-page">
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput
          :model-value="search"
          placeholder="搜索货品、订单、NPC 或材料…（空格=“且”，、=“或”）"
          @update:model-value="setFilter('q', $event)"
        />
      </template>
      <UiTabs :model-value="tab" :options="tabs" @update:model-value="changeTab" />

      <!--
        价格档位**只有市场有**。依据：FreightOrderItemTemp.cs 的字段里没有 priceBg / priceType，
        订单报酬就是 moneyLabel 上一个纯数字；档位判定只存在于 FreightMarketItemTemp.cs。
      -->
      <UiFilterRow v-if="tab === 'market'" label="价格档位：">
        <UiFilterPill :active="!tier" @click="setFilter('tier', '')">基价</UiFilterPill>
        <UiFilterPill
          v-for="entry in tiers"
          :key="entry.key"
          :active="tier === entry.key"
          @click="setFilter('tier', entry.key)"
        >{{ entry.label }}</UiFilterPill>
      </UiFilterRow>

      <!-- 市场专属：采购方式 -->
      <UiFilterRow v-if="tab === 'market'" label="交易方式：">
        <UiFilterPill :active="!kind" @click="setFilter('kind', '')">全部</UiFilterPill>
        <UiFilterPill :active="kind === 'buyIn'" @click="setFilter('kind', 'buyIn')">买入</UiFilterPill>
        <UiFilterPill :active="kind === 'sellOut'" @click="setFilter('kind', 'sellOut')">卖出</UiFilterPill>
      </UiFilterRow>

      <!-- 订单专属：材料品质筛选 -->
      <UiFilterRow v-if="tab === 'orders'" label="材料品质：">
        <UiFilterPill :active="!materialQuality" @click="setFilter('quality', '')">全部</UiFilterPill>
        <UiFilterPill
          v-for="q in ORDER_QUALITY_OPTIONS"
          :key="q.value"
          :quality="q.value"
          :active="materialQuality === String(q.value)"
          @click="setFilter('quality', String(q.value))"
        >{{ q.label }}</UiFilterPill>
      </UiFilterRow>

      <div v-if="tab !== 'rules'" class="collection-counter">
        共 <span class="count-num">{{ counter }}</span> {{ tab === 'market' ? '件货品' : '个订单' }}
      </div>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在加载货运站数据..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />
    <UiCardGrid v-else id="freightScroll" class="freight-content paper-panel" :content-style="{ gridTemplateColumns: 'minmax(0, 1fr)' }">
      <!-- ── 市场 ── -->
      <template v-if="tab === 'market'">
        <div v-if="filteredGoods.length" class="freight-grid">
          <!--
            卡片是两行网格：
              第一行 = 图标 + 名称/徽章/主价签/库存
              第二行 = 通栏的 5 档对比（跨满卡片宽度，落在图标正下方那块区域）
            这样档位对比能拿到整卡宽度，5 档不必挤在左侧正文列里。
          -->
          <article v-for="good in displayedGoods" :key="good.typeId" class="good-entry" :data-good="good.typeId">
            <UiItemCard
              :name="good.name"
              :img="getImageUrl(`/Common_ItemIcon/${good.img}.webp`)"
              :quality="good.quality"
              @click="openItem(good.typeId)"
              @img-error="handleImageFallback"
            />
            <div class="good-entry__body">
              <!--
                名字行：品质徽章 + 买入 / 卖出徽章。
                **只有品质徽章用品质色**（UiTag 的 badge-N）；买入 / 卖出走 UiTag 默认配色，
                避免同排三枚彩色徽章抢视线 —— 品质色只用来表达品质。
              -->
              <div class="good-entry__head">
                <h3 class="good-entry__name">{{ good.name }}</h3>
                <UiTag :quality="good.quality">{{ qualityLabel(good.quality) }}</UiTag>
                <UiTag v-if="good.buyIn">买入</UiTag>
                <UiTag v-if="good.sellOut">卖出</UiTag>
              </div>
              <!--
                A 口径：只给「基价 × 5 档阈值」的区间，不编造实时价。
                主价签按游戏原版：`cart_price_*` 整条（64×28，右侧箭头已画在 sprite 内）里放
                银币图标 item_00001 + 数字。默认显示基价（对应「持平」），
                选中档位后换成该档的可能价区间。
              -->
              <div class="good-entry__price">
                <span class="price-bar" :class="`price-bar--${activeTier ? activeTier.key : 'ori'}`">
                  <img class="price-bar__coin" :src="coinIcon" alt="" aria-hidden="true" />
                  <span class="price-bar__value">
                    {{ activeTier ? `${tierRange(good, activeTier).low}~${tierRange(good, activeTier).high}` : good.basePrice }}
                  </span>
                </span>
                <span class="good-entry__price-note">
                  <template v-if="activeTier">{{ activeTier.label }} · 基价 {{ good.basePrice }}</template>
                  <template v-else>基准价 {{ good.basePrice }} · 浮动 ±40%</template>
                </span>
              </div>
              <!--
                库存与补货只在「可买入」时显示。
                依据 `FreightMarketItemTemp.Init(typeId, num, haveNum, isBuy)`：
                `haveNum` 是市场当前存货，只在买入列表有意义；`buyIn=false` 的货品
                市场根本不进货（源码 `isBuy && !marketItemConf.buyIn` 直接置遮罩），
                给它标库存上限与补货周期是编出来的信息。
              -->
              <p v-if="good.buyIn" class="good-entry__stock">
                库存上限 {{ good.maxNum }} · 每 {{ formatDuration(good.addTime) }} 补 {{ good.addNum }}
              </p>
            </div>
            <!-- 5 档行情标尺：连续胶囊频谱条 + 档位区间 -->
            <div class="tier-spectrum">
              <div class="tier-spectrum__labels">
                <span
                  v-for="entry in tiers"
                  :key="entry.key"
                  class="tier-spectrum__label"
                  :class="[`is-${entry.key}`, { 'is-active': tier === entry.key }]"
                >
                  <i class="tier-spectrum__arrow" :class="`tier-spectrum__arrow--${entry.key}`" aria-hidden="true"></i>
                  <span>{{ entry.label }}</span>
                </span>
              </div>
              <div class="tier-spectrum__bar" :class="{ 'has-active': Boolean(tier) }">
                <span
                  v-for="entry in tiers"
                  :key="entry.key"
                  class="tier-spectrum__segment"
                  :class="[`is-${entry.key}`, { 'is-active': tier === entry.key }]"
                  :title="`${entry.label} ${tierRange(good, entry).low}~${tierRange(good, entry).high}`"
                ></span>
              </div>
              <div class="tier-spectrum__values">
                <span
                  v-for="entry in tiers"
                  :key="entry.key"
                  class="tier-spectrum__val"
                  :class="[`is-${entry.key}`, { 'is-active': tier === entry.key }]"
                >
                  {{ tierRange(good, entry).low }}~{{ tierRange(good, entry).high }}
                </span>
              </div>
            </div>
          </article>
        </div>
        <UiEmptyState v-else text="没有符合条件的货品" />
      </template>

      <!-- ── 订单 ── -->
      <template v-else-if="tab === 'orders'">
        <div v-if="filteredOrders.length" class="order-grid">
          <!-- 书院 UI 卡片：左侧大立绘（无框），右侧主体（标题+报酬胶囊、台词寄语、需求物资） -->
          <article
            v-for="order in displayedOrders"
            :key="order.orderTypeId"
            class="order-card"
            :data-order="order.orderTypeId"
          >
            <!-- 左侧：NPC 自由站立大立绘（去掉框）与称谓 -->
            <div class="order-card__npc-col">
              <img
                v-if="order.charaImg"
                class="order-card__npc"
                :src="npcUrl(order.charaImg)"
                :alt="order.name"
                loading="lazy"
                decoding="async"
                @error="onNpcError($event, order.charaImg)"
              />
              <span v-if="getNpcName(order.tip)" class="order-card__npc-name" :title="getNpcName(order.tip)">
                {{ getNpcName(order.tip) }}
              </span>
            </div>

            <!-- 右侧：主体信息 -->
            <div class="order-card__body">
              <!-- 顶栏：订单标题 + 报酬胶囊（已去除溢价标签） -->
              <div class="order-card__head">
                <h3 class="order-card__name">{{ order.name }}</h3>
                <div class="order-card__reward" title="完成订单获得银币">
                  <img class="order-card__coin" :src="coinIcon" alt="" aria-hidden="true" />
                  <span class="order-card__reward-value">+{{ order.reward }}</span>
                </div>
              </div>

              <!-- 委托人附言 / 台词（书院引语样式） -->
              <blockquote v-if="order.charaText" class="order-card__quote" :title="order.charaText.trim()">
                “{{ order.charaText.trim() }}”
              </blockquote>

              <!-- 需求物资列表（已去除原料原价） -->
              <div class="order-card__needs">
                <div class="order-card__needs-head">
                  <span class="order-card__needs-title">交付需求</span>
                </div>

                <div class="order-card__items">
                  <div
                    v-for="line in order.items"
                    :key="line.typeId"
                    class="order-card__item-wrap"
                    :title="`${line.name} × ${line.num}（点击查看详情）`"
                    @click="openItem(line.typeId)"
                  >
                    <UiItemCard
                      :name="line.name"
                      :img="getImageUrl(`/Common_ItemIcon/${line.img}.webp`)"
                      :quality="line.quality"
                      :show-name="false"
                      @img-error="handleImageFallback"
                    >
                      <template #extra>
                        <span class="order-card__item-qty">×{{ line.num }}</span>
                      </template>
                    </UiItemCard>
                    <span class="order-card__item-label" :class="`quality-text-${line.quality}`">
                      {{ line.name }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
        <UiEmptyState v-else text="没有符合条件的订单" />
      </template>

      <!-- ── 货运站规则 ── -->
      <template v-else>
        <UiSection title="货运站等级">
          <div class="rule-table">
            <div class="rule-row rule-row--head">
              <span>等级</span><span>营地中心</span><span>载重新增</span><span>累计载重</span><span>说明</span>
            </div>
            <div v-for="level in levels" :key="level.level" class="rule-row">
              <span>Lv{{ level.level }}</span>
              <span>{{ level.centerLevel }} 级</span>
              <span>{{ level.gain }}</span>
              <span>{{ level.total }}</span>
              <span>{{ level.desc.replace(/[{}]/g, '') }}</span>
            </div>
          </div>
        </UiSection>

        <UiSection title="订单规则">
          <div class="rule-list">
            <p>订单上限 <strong>{{ data.order.orderNumMax }}</strong> 个，超过后不再刷新新订单。</p>
            <p>空位每 <strong>{{ formatDuration(data.order.orderTimeSeconds) }}</strong> 刷新 1 个订单。</p>
            <p>每日完成 <strong>{{ dailyTarget }}</strong> 个订单可领 <strong>{{ data.order.dailyRewardMoney }}</strong> 银币。</p>
            <p v-if="ENABLE_DESIGNER_FORMULAS">报酬公式：<strong>Σ(货品售价 × 数量) × 委托倍率 + 300（基础值保底）</strong>，向下取整。</p>
          </div>
        </UiSection>

        <UiSection title="市场价格规则">
          <div class="rule-list">
            <p>市场价格每 <strong>{{ formatDuration(data.market.priceInterval) }}</strong> 刷新一次。</p>
            <p>
              当前价 / 基础价 落在 <strong>{{ data.market.priceMin }} ~ {{ data.market.priceMax }}</strong>，
              均分 5 档：<strong>极低</strong>（≤{{ thresholds[0] }}）、<strong>低价</strong>（≤{{ thresholds[1] }}）、
              <strong>持平</strong>（≤{{ thresholds[2] }}）、<strong>高价</strong>（≤{{ thresholds[3] }}）、
              <strong>极高</strong>（>{{ thresholds[3] }}）。
            </p>
            <p>
              载重：基础 <strong>{{ data.ability.orderWeight }}</strong>（满级建筑累计 {{ data.ability.maxOrderWeight }}），
              超重按比例追加运回时间：<strong>追加时间 = {{ formatDuration(data.ability.orderOverweightTimeSeconds) }} × (超载数量 ÷ 额定载重)</strong>。
            </p>
          </div>
        </UiSection>
      </template>
    </UiCardGrid>
    <UiBackToTop scroll-container="#freightScroll" />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { fetchWithFallback } from '../utils/request.js'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { getRarityName } from '../utils/gameMappings.js'
import { useLazyList } from '../composables/useLazyList.js'
import { ENABLE_DESIGNER_FORMULAS } from '../config/featureFlags.js'
import { UiTabs, UiFilterPanel, UiSearchInput, UiFilterRow, UiFilterPill, UiCardGrid, UiItemCard, UiTag,
  UiEmptyState, UiBackToTop, UiSection } from '../components/ui/index.js'

const route = useRoute()
const router = useRouter()

const tabs = [
  { value: 'market', label: '市场' },
  { value: 'orders', label: '订单' },
  { value: 'rules', label: '货运站规则' }
]

const data = ref(null)
const loading = ref(true)
const error = ref('')
/** NPC 立绘加载失败时记下的名字，用于回退到 order_empty 占位图 */
const failedNpcs = ref(new Set())

const queryString = key => (typeof route.query[key] === 'string' ? route.query[key] : '')
const tab = computed(() => (tabs.some(entry => entry.value === route.query.tab) ? route.query.tab : 'market'))
const search = computed(() => queryString('q'))
const tier = computed(() => queryString('tier'))
const kind = computed(() => queryString('kind'))
const materialQuality = computed(() => queryString('quality'))

const ORDER_QUALITY_OPTIONS = [
  { value: 1, label: getRarityName(1) },
  { value: 2, label: getRarityName(2) },
  { value: 3, label: getRarityName(3) },
  { value: 4, label: getRarityName(4) }
]

const tiers = computed(() => data.value?.market.tiers || [])
const levels = computed(() => data.value?.carriage.levels || [])
const thresholds = computed(() => (tiers.value.length
  ? [...tiers.value].reverse().map(entry => entry.max)
  : []))

/** 每日订单目标：orderDailyTarget 形如 { "1": { num, reward } }，取第一档 */
const dailyTarget = computed(() => {
  const target = data.value?.order.orderDailyTarget
  const first = target ? Object.values(target)[0] : null
  return first?.num ?? 0
})

/** 银币图标：游戏货币栏与市场价签用的都是 item_00001 */
const coinIcon = computed(() => getImageUrl('/Common_ItemIcon/item_00001.webp'))
const npcUrl = name => `/images/FreightPanel_Atlas/${name}.webp`

const qualityLabel = quality => getRarityName(Number(quality))

function formatDuration(seconds) {
  const total = Number(seconds) || 0
  if (total >= 3600 && total % 3600 === 0) return `${total / 3600} 小时`
  if (total >= 60) return `${Math.round(total / 60)} 分钟`
  return `${total} 秒`
}

/** 某件货在某个档位下的代表价：档位区间中值 × 基础价，向上取整到整数便于阅读 */
const tierPrice = (good, entry) => Math.round(good.basePrice * ((entry.min + entry.max) / 2))

/** 某件货在某个档位下的价格区间：基础价 × 档位上下界 */
const tierRange = (good, entry) => ({
  low: Math.round(good.basePrice * entry.min),
  high: Math.round(good.basePrice * entry.max)
})

/** 当前选中的档位对象；未选中时为 null */
const activeTier = computed(() => tiers.value.find(entry => entry.key === tier.value) || null)

/**
 * 价格档位对货品的命中判定。
 *
 * 网页拿不到服务端实时 `priceScale`，所以这里按「这件货的价格区间是否覆盖该档」来筛：
 * 基础价 × 档位阈值区间与货品自身的 [low, high] 有交集即算命中 —— 也就是
 * 「这档价位对这件货是可能的」。全部 5 档都会命中同一件货，因此该筛选的真实含义是
 * **按档位给货品排序并标出该档价格**，而不是排除。
 *
 * 这一点必须如实：不假装知道当前价。见 docs/context/specs/CAMP_AND_LIFE.md 的货运站小节。
 */
const matchesText = (haystack, needle) => {
  if (!needle) return true
  const text = haystack.filter(Boolean).join(' ').toLowerCase()
  // 空格 = 且，、= 或
  const groups = needle.trim().toLowerCase().split('、')
  return groups.every(group => group.split(/\s+/).filter(Boolean).every(word => text.includes(word)))
}

const filteredGoods = computed(() => {
  const list = data.value?.goods || []
  return list.filter(good => matchesText(
    [good.name, good.tip, good.typeId],
    search.value
  ) && (!kind.value || good[kind.value] === true))
})

const filteredOrders = computed(() => {
  const list = data.value?.orders || []
  const qVal = materialQuality.value ? Number(materialQuality.value) : 0
  return list.filter(order => {
    if (qVal && !order.items.some(line => Number(line.quality) === qVal)) {
      return false
    }
    return matchesText(
      [order.name, order.charaText, order.tip, ...order.items.map(line => line.name)],
      search.value
    )
  })
})

const counter = computed(() => (tab.value === 'market' ? filteredGoods.value.length : filteredOrders.value.length))

const { displayedItems: displayedGoods } = useLazyList(filteredGoods, 24, '#freightScroll')
const { displayedItems: displayedOrders } = useLazyList(filteredOrders, 12, '#freightScroll')

function onNpcError(event, name) {
  if (failedNpcs.value.has(name)) return
  failedNpcs.value = new Set([...failedNpcs.value, name])
  event.target.src = '/images/FreightPanel_Atlas/cart_order_empty.webp'
}

function getNpcName(tip) {
  if (!tip) return ''
  const parts = tip.split(/[,，]/)
  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed.toLowerCase().startsWith('lv')) {
      return trimmed
    }
  }
  return ''
}

function openItem(typeId) {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    data.value = await fetchWithFallback('data/parsed/freight.json')
  } catch (cause) {
    error.value = '货运站数据加载失败，请重试。'
    console.error('Failed to load freight data:', cause)
  } finally {
    loading.value = false
  }
}

function changeTab(value) {
  const query = { ...route.query, tab: value }
  // 切模块时清掉只属于上一模块的筛选，避免 URL 里留着无效键
  delete query.tier
  delete query.kind
  delete query.quality
  router.push({ path: '/freight', query })
}

function setFilter(key, value) {
  const query = { ...route.query, tab: tab.value }
  if (value) query[key] = value
  else delete query[key]
  router.replace({ query })
}

watch(() => tab.value, () => {
  const scroller = document.querySelector('#freightScroll')
  if (scroller) scroller.scrollTo({ top: 0, behavior: 'auto' })
})

onMounted(loadData)
</script>

<style scoped>
.collection-counter { font-size: 13px; font-weight: 600; color: var(--text-muted); white-space: nowrap; }
.filter-panel :deep(.ui-filter-pill.is-active) { color: var(--on-wood-text); }

.freight-content { background: var(--paper); padding: 12px 14px calc(88px + var(--safe-bottom, 0px)); }

/* ── 市场 ── */
.freight-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
/*
 * 卡片是两行网格：
 *   行 1 = 图标（col 1）+ 名称/徽章/主价签/库存（col 2）
 *   行 2 = 5 档对比，跨满整卡宽度，正好落在图标与正文下方
 * 用 grid 而不是 flex：档位对比要的是整卡宽度，flex 换行拿不到跨列。
 *
 * 🔴 行高用 `1fr auto`：第一行吸收剩余高度，第二行（档位对比）贴底。
 *    不加的话，同一行两张卡里「有没有库存那行」会让档位对比错位 20px，
 *    并排看就是阶梯状。
 */
.good-entry {
  display: grid;
  grid-template-columns: 70px minmax(0, 1fr);
  grid-template-rows: 1fr auto;
  align-items: start;
  gap: 10px 12px;
  padding: 12px;
  min-width: 0;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
}
.good-entry :deep(.ui-item-card) { width: 70px; margin: 0; }
.good-entry :deep(.ui-item-card__name) { display: none; }
.good-entry__body { min-width: 0; display: flex; flex-direction: column; height: 100%; }
/* 5 档行情标尺跨两列，占满卡片宽度 */
.good-entry .tier-spectrum { grid-column: 1 / -1; }
/*
 * 名字行：名字与品质/买入/卖出徽章排在同一行。
 * 徽章统一走 UiTag 的 badge-N（边框与文字用品质色，背景是 --quality-label-bg），
 * 所以三枚徽章看起来是一组，不会和左侧物品卡抢视线。
 */
.good-entry__head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 6px; }
.good-entry__name { margin: 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.good-entry__head .ui-tag { flex: none; padding: 1px 6px; font-size: 11px; }
.good-entry__price { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 8px; font-size: 13px; }

/*
 * 价格条 —— 与游戏市场列表同构。
 *
 * 背景用 `cart_price_*`（64×28，右侧箭头已画在 sprite 内）。图集给的是
 * borderLeft 8 / borderRight 24：左边 8px 圆角、右边 24px 箭头，中段拉伸。
 * 游戏里这几条 sprite 是 `mType: 1`（Sliced）+ `mWidth: 148`，所以这里也用九宫格，
 * 不能用 `background-size: 100% 100%` —— 整图拉伸会把箭头横向扯宽。
 *
 * 🔴 左右用 border-width、上下必须为 **0**：原来写 `border: 24px` 会真的占掉
 *    上下各 24px，元素被撑到 76px 再把内容盒压成 0；而 `border-image-width`
 *    只改绘制宽度、不改布局。所以这里显式 `border-width: 0 24px 0 8px`。
 */
.price-bar {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  flex: none;
  height: 28px;
  padding: 0 2px 0 4px;
  box-sizing: border-box;
  border-style: solid;
  border-width: 0 24px 0 8px;
  border-color: transparent;
  border-image-slice: 0 24 0 8 fill;
  border-image-width: 0 24px 0 8px;
  border-image-repeat: stretch;
  font-size: 12px;
  line-height: 1;
}
.price-bar--max { border-image-source: url('/images/FreightPanel_Atlas/cart_price_max.webp'); }
.price-bar--high { border-image-source: url('/images/FreightPanel_Atlas/cart_price_high.webp'); }
.price-bar--ori { border-image-source: url('/images/FreightPanel_Atlas/cart_price_ori.webp'); }
.price-bar--low { border-image-source: url('/images/FreightPanel_Atlas/cart_price_low.webp'); }
.price-bar--min { border-image-source: url('/images/FreightPanel_Atlas/cart_price_min.webp'); }
.price-bar__coin { width: 17px; height: 17px; flex: none; object-fit: contain; }
.price-bar__value { font-weight: 700; color: #fff8e6; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7); white-space: nowrap; }

.good-entry__price-note { font-size: 12px; line-height: 1.5; color: var(--text-muted); }

/* 库存与补货：一行小字，与游戏里 market 列表底部的辅助信息同位置 */
.good-entry__stock { margin: auto 0 0; padding-top: 6px; font-size: 12px; line-height: 1.5; color: var(--text-muted); }

/*
 * 5 档行情标尺（方案 A）：连续胶囊频谱条 + 档位区间
 * 消除孤立格子感，将 5 档区间作为连续数轴一体化呈现。
 */
.tier-spectrum {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px dashed var(--border-soft);
  min-width: 0;
}

.tier-spectrum__labels {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
}

.tier-spectrum__label {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
}

.tier-spectrum__label.is-active {
  color: var(--accent-ink);
  font-weight: 700;
}

.tier-spectrum__arrow {
  display: block;
  width: 0;
  height: 0;
  flex: none;
}
.tier-spectrum__arrow--max { border-left: 4px solid transparent; border-right: 4px solid transparent; border-bottom: 7px solid #d4553f; }
.tier-spectrum__arrow--high { border-left: 4px solid transparent; border-right: 4px solid transparent; border-bottom: 7px solid #d38a2e; }
.tier-spectrum__arrow--ori { width: 7px; height: 2.5px; border-radius: 1px; background: #8c7d6c; }
.tier-spectrum__arrow--low { border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 7px solid #98a82b; }
.tier-spectrum__arrow--min { border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 7px solid #4f9b45; }

/* 连续胶囊标尺条：5 段首尾相连 */
.tier-spectrum__bar {
  display: flex;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(143, 115, 81, 0.12);
  gap: 1px;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.1);
}

.tier-spectrum__segment {
  flex: 1;
  height: 100%;
  transition: opacity 0.2s ease, filter 0.2s ease;
}

.tier-spectrum__segment.is-max { background: linear-gradient(180deg, #e56752 0%, #c44732 100%); }
.tier-spectrum__segment.is-high { background: linear-gradient(180deg, #e59c3e 0%, #bf7a20 100%); }
.tier-spectrum__segment.is-ori { background: linear-gradient(180deg, #a19281 0%, #7d6e5d 100%); }
.tier-spectrum__segment.is-low { background: linear-gradient(180deg, #b0c036 0%, #8b991f 100%); }
.tier-spectrum__segment.is-min { background: linear-gradient(180deg, #60b355 0%, #438f39 100%); }

/* 顶栏有选中档位时，其余段淡化，选中的段高亮 */
.tier-spectrum__bar.has-active .tier-spectrum__segment:not(.is-active) {
  opacity: 0.35;
  filter: grayscale(40%);
}
.tier-spectrum__bar.has-active .tier-spectrum__segment.is-active {
  opacity: 1;
  filter: drop-shadow(0 0 3px rgba(212, 85, 63, 0.4));
}

.tier-spectrum__values {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 3px;
}

.tier-spectrum__val {
  font-size: 10.5px;
  font-weight: 600;
  color: var(--text-sub, #6b5c4d);
  text-align: center;
  white-space: nowrap;
  letter-spacing: -0.3px;
  padding: 1px 0;
  border-radius: 3px;
}

.tier-spectrum__val.is-active {
  color: var(--accent-ink);
  font-weight: 700;
  background: rgba(85, 117, 116, 0.12);
}

/* ── 订单（大书院卡片 UI） ── */
.order-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }

.order-card {
  display: grid;
  grid-template-columns: 135px minmax(0, 1fr);
  gap: 8px;
  padding: 10px 12px;
  min-width: 0;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.order-card:hover {
  transform: translateY(-2px);
  border-color: var(--border-hover, #c2a884);
  box-shadow: 0 3px 8px rgba(0, 0, 0, 0.08);
}

/* 左侧 NPC 展位：无框、自由站立、微负边距吸收透明空气 */
.order-card__npc-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  min-height: 165px;
  min-width: 0;
  margin-right: -16px;
  pointer-events: none;
}

.order-card__npc {
  width: 100%;
  height: 100%;
  max-height: 165px;
  object-fit: contain;
  object-position: bottom center;
  filter: drop-shadow(0 4px 8px rgba(0, 0, 0, 0.28));
  pointer-events: none;
  transition: transform 0.2s ease;
  margin-top: auto;
}

.order-card:hover .order-card__npc {
  transform: translateY(-2px) scale(1.05);
}

.order-card__npc-name {
  font-size: 11px;
  font-weight: 600;
  color: var(--text-muted);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
  padding: 1px 6px;
  border-radius: 3px;
  background: rgba(143, 115, 81, 0.06);
  margin-top: 4px;
}

/* 右侧主体信息 */
.order-card__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  gap: 8px;
  position: relative;
  z-index: 1;
}

.order-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.order-card__name {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
  line-height: 1.3;
}

.order-card__reward {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: 4px;
  background: rgba(94, 134, 90, 0.12);
  border: 1px solid rgba(94, 134, 90, 0.35);
  flex: none;
}

.order-card__coin {
  width: 16px;
  height: 16px;
  object-fit: contain;
  flex: none;
}

.order-card__reward-value {
  font-size: 13px;
  font-weight: 700;
  color: #2b7430;
  white-space: nowrap;
  line-height: 1;
}

.dark-mode .order-card__reward-value,
.dark-theme .order-card__reward-value {
  color: #79cb7f;
}

/* 委托台词 */
.order-card__quote {
  margin: 0;
  padding: 5px 8px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-muted);
  font-style: italic;
  background: rgba(143, 115, 81, 0.05);
  border-left: 2px solid var(--accent-light, #c4a47c);
  border-radius: 0 4px 4px 0;
  overflow-wrap: anywhere;
}

/* 需求材料 */
.order-card__needs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: auto;
  padding-top: 6px;
  border-top: 1px dashed var(--border-soft);
}

.order-card__needs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}

.order-card__items {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  flex-wrap: wrap;
}

.order-card__item-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  width: 54px;
  cursor: pointer;
  transition: transform 0.15s ease;
}

.order-card__item-wrap:hover {
  transform: translateY(-2px);
}

.order-card__item-wrap :deep(.ui-item-card) {
  width: 54px;
  margin: 0;
}

.order-card__item-qty {
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9);
}

.order-card__item-label {
  font-size: 11px;
  font-weight: 500;
  line-height: 1.2;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

/* ── 规则 ── */
.rule-table { display: flex; flex-direction: column; gap: 2px; }
.rule-row { display: grid; grid-template-columns: 56px 80px 76px 76px minmax(0, 1fr); gap: 8px; padding: 6px 4px; font-size: 13px; border-bottom: 1px solid var(--border-soft); }
.rule-row--head { font-weight: 700; color: var(--text-muted); }
.rule-row span { min-width: 0; overflow-wrap: anywhere; }
.rule-table__note { margin: 8px 0 0; font-size: 12px; line-height: 1.7; color: var(--text-muted); }
.rule-table__note code { font-family: var(--font-mono, monospace); font-size: 12px; }
.rule-table__note strong { color: var(--accent-ink); }
.rule-list { display: flex; flex-direction: column; gap: 6px; font-size: 13px; line-height: 1.7; }
.rule-list p { margin: 0; }
.rule-list strong { color: var(--accent-ink); }
.rule-list__note { color: var(--text-muted); font-size: 12px; }

@media (max-width: 1024px) {
  .order-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .order-card { grid-template-columns: 125px minmax(0, 1fr); gap: 8px; padding: 10px; }
  .order-card__npc { max-height: 155px; }
  .order-card__npc-col { min-height: 155px; }
}
@media (max-width: 640px) {
  .freight-content { padding-inline: 10px; }
  .freight-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .order-grid { grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .order-card { grid-template-columns: 110px minmax(0, 1fr); padding: 10px; gap: 8px; }
  .order-card__npc { max-height: 145px; }
  .order-card__npc-col { min-height: 145px; }
  .good-entry { padding: 10px; gap: 8px; }
  .tier-spectrum__val { font-size: 9.5px; letter-spacing: -0.4px; }
  .tier-spectrum__label { font-size: 10px; }
  .rule-row { grid-template-columns: 44px 62px 62px 62px minmax(0, 1fr); font-size: 12px; }
}
@media (max-width: 480px) {
  .order-card { grid-template-columns: 90px minmax(0, 1fr); gap: 6px; padding: 8px; }
  .order-card__npc { max-height: 120px; }
  .order-card__npc-col { min-height: 120px; }
  .order-card__name { font-size: 14px; }
  .order-card__item-wrap { width: 48px; }
  .order-card__item-wrap :deep(.ui-item-card) { width: 48px; }
}
</style>
