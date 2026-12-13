<template>
  <!-- 模式 A：偏上悬浮 Spotlight 搜索板（移动端底部快捷栏呼出） -->
  <div v-if="variant === 'spotlight'" class="spotlight-search-box" :class="containerClass">
    <div class="spotlight-input-row">
      <svg class="spotlight-search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7"></circle>
        <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
      </svg>
      <input
        ref="searchInputRef"
        type="text"
        v-model="query"
        @focus="handleFocus"
        placeholder="搜索角色、物品、装备、任务、活动..."
        class="spotlight-input"
      />
      <button v-if="query" type="button" class="spotlight-clear-btn" aria-label="清空输入" @click="clearQuery">✕</button>
      <button type="button" class="spotlight-close-btn" aria-label="关闭搜索" @click="$emit('close')">取消</button>
    </div>

    <div class="spotlight-body">
      <template v-if="!query.trim()">
        <div v-if="recentSearches.length" class="spotlight-section">
          <div class="spotlight-section__head">
            <span class="spotlight-section__title">
              最近搜索
              <em v-if="!isEditingHistory" class="spotlight-section__tip">（长按可单独删除）</em>
            </span>
            <div class="spotlight-section__actions">
              <button v-if="isEditingHistory" type="button" class="spotlight-history-done" @click="isEditingHistory = false">完成</button>
              <button type="button" class="spotlight-clear-history" @click="$emit('clear-history')">清空</button>
            </div>
          </div>
          <div class="spotlight-chips" :class="{ 'is-editing': isEditingHistory }">
            <span
              v-for="term in recentSearches"
              :key="`recent-${term}`"
              class="spotlight-chip-wrap"
            >
              <button
                type="button"
                class="spotlight-chip"
                @pointerdown="onHistoryPointerDown"
                @pointermove="onHistoryPointerMove"
                @pointerup="cancelHistoryLongPress"
                @pointercancel="cancelHistoryLongPress"
                @contextmenu.prevent
                @click="onHistoryChipClick(term)"
              >{{ term }}</button>
              <button
                v-if="isEditingHistory"
                type="button"
                class="spotlight-chip__del"
                :aria-label="`删除 ${term}`"
                @click.stop="$emit('remove-history', term)"
              >✕</button>
            </span>
          </div>
        </div>

        <p class="spotlight-hint">支持搜角色、物品、装备、技能、任务、活动、词条与站内页面 · 点空白处关闭</p>
      </template>

      <div v-else-if="loading && results.length === 0" class="search-empty spotlight-empty">
        正在加载搜索索引...
      </div>

      <div v-else-if="results.length === 0" class="search-empty spotlight-empty">
        未找到“{{ query }}”的相关结果
      </div>

      <div v-else class="search-result-list spotlight-results" @scroll.passive="onResultsScroll">
        <div
          v-for="item in displayedResults"
          :key="`${item.type}-${item.id}`"
          class="search-result-item"
          @click="handleSelect(item)"
        >
          <span class="item-type-badge" :class="item.type">
            {{ typeLabel(item.type) }}
          </span>
          <span class="item-name" :class="`quality-text-${item.quality}`">{{ item.name }}</span>
          <div class="item-tags-flex" v-if="item.categoryTags && item.categoryTags.length">
            <span v-for="tag in item.categoryTags" :key="tag" class="category-tag-pill">{{ tag }}</span>
          </div>
          <span v-else class="item-tag">{{ subTagLabel(item) }}</span>
        </div>
        <button
          v-if="hasMoreResults"
          type="button"
          class="search-load-more"
          @click.stop="loadMoreResults"
        >已显示 {{ displayedResults.length }} / {{ results.length }} 条 · 点击或下滑加载更多</button>
        <div v-else class="search-result-footer">共 {{ results.length }} 条结果</div>
      </div>
    </div>
  </div>

  <!-- 模式 B：默认行内搜索框（桌面顶栏 / 旧双行顶栏） -->
  <div v-else class="global-search-container" :class="containerClass">
    <div class="global-search-box">
      <svg class="search-icon-img" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7"></circle>
        <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
      </svg>
      <input
        ref="searchInputRef"
        type="text"
        v-model="query"
        @focus="handleFocus"
        placeholder="全站快捷搜索..."
        class="global-search-input"
      />
      <kbd v-if="!query" class="search-kbd" aria-hidden="true">Ctrl K</kbd>
      <button v-if="query" class="clear-btn" @click="query = ''">✕</button>
    </div>

    <!-- 快捷搜索结果下拉 -->
    <Transition name="search-drop">
      <div
        v-if="isSearchOpen && query.trim()"
        ref="dropdownRef"
        class="global-search-dropdown paper-panel"
        @scroll.passive="onResultsScroll"
      >
        <div v-if="loading && results.length === 0" class="search-empty">
          正在加载搜索索引...
        </div>
        <div v-else-if="results.length === 0" class="search-empty">
          未找到“{{ query }}”的相关结果
        </div>
        <div v-else class="search-result-list">
          <div
            v-for="item in displayedResults"
            :key="`${item.type}-${item.id}`"
            class="search-result-item"
            @click="handleSelect(item)"
          >
            <span class="item-type-badge" :class="item.type">
              {{ typeLabel(item.type) }}
            </span>
            <span class="item-name" :class="`quality-text-${item.quality}`">{{ item.name }}</span>
            <div class="item-tags-flex" v-if="item.categoryTags && item.categoryTags.length">
              <span v-for="tag in item.categoryTags" :key="tag" class="category-tag-pill">{{ tag }}</span>
            </div>
            <span v-else class="item-tag">{{ subTagLabel(item) }}</span>
          </div>
          <button
            v-if="hasMoreResults"
            type="button"
            class="search-load-more"
            @click.stop="loadMoreResults"
          >已显示 {{ displayedResults.length }} / {{ results.length }} 条 · 点击或下滑加载更多</button>
          <div v-else class="search-result-footer">共 {{ results.length }} 条结果</div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  containerClass: {
    type: String,
    default: ''
  },
  modelValue: {
    type: String,
    default: ''
  },
  isSearchOpen: {
    type: Boolean,
    default: false
  },
  results: {
    type: Array,
    default: () => []
  },
  variant: {
    type: String,
    default: 'inline'
  },
  recentSearches: {
    type: Array,
    default: () => []
  },
  loading: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['update:modelValue', 'focus', 'select', 'remove-history', 'clear-history', 'close'])

const INITIAL_VISIBLE_RESULTS = 30
const LOAD_MORE_STEP = 30

const searchInputRef = ref(null)
const dropdownRef = ref(null)
const visibleCount = ref(INITIAL_VISIBLE_RESULTS)

const displayedResults = computed(() => props.results.slice(0, visibleCount.value))
const hasMoreResults = computed(() => props.results.length > visibleCount.value)

const loadMoreResults = () => {
  visibleCount.value = Math.min(props.results.length, visibleCount.value + LOAD_MORE_STEP)
}

const onResultsScroll = (e) => {
  if (!hasMoreResults.value) return
  const el = e?.target
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 48) {
    loadMoreResults()
  }
}

watch(() => [props.modelValue, props.results], () => {
  visibleCount.value = INITIAL_VISIBLE_RESULTS
  if (dropdownRef.value) dropdownRef.value.scrollTop = 0
})

defineExpose({
  focusInput: () => searchInputRef.value?.focus({ preventScroll: true })
})

const query = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const isEditingHistory = ref(false)
let longPressTimer = 0
let pressStartX = 0
let pressStartY = 0
let suppressNextClick = false

const clearLongPressTimer = () => {
  if (longPressTimer) {
    clearTimeout(longPressTimer)
    longPressTimer = 0
  }
}

const onHistoryPointerDown = (e) => {
  clearLongPressTimer()
  suppressNextClick = false
  pressStartX = e.clientX || 0
  pressStartY = e.clientY || 0
  longPressTimer = setTimeout(() => {
    longPressTimer = 0
    isEditingHistory.value = true
    suppressNextClick = true
  }, 420)
}

const onHistoryPointerMove = (e) => {
  if (!longPressTimer) return
  if (Math.hypot((e.clientX || 0) - pressStartX, (e.clientY || 0) - pressStartY) > 8) {
    clearLongPressTimer()
  }
}

const cancelHistoryLongPress = () => {
  clearLongPressTimer()
}

const onHistoryChipClick = (term) => {
  if (suppressNextClick) {
    suppressNextClick = false
    return
  }
  if (isEditingHistory.value) return
  applyQuickQuery(term)
}

watch(() => [props.modelValue, props.recentSearches.length], ([val, len]) => {
  if (String(val || '').trim() || !len) {
    isEditingHistory.value = false
  }
})

onBeforeUnmount(clearLongPressTimer)

const handleFocus = () => emit('focus')
const handleSelect = (item) => emit('select', item)
const clearQuery = () => {
  query.value = ''
  searchInputRef.value?.focus()
}
const applyQuickQuery = (term) => {
  query.value = term
  emit('focus')
  searchInputRef.value?.focus()
}

const typeLabel = (type) => {
  const map = {
    page: '页面',
    role: '角色',
    equip: '装备',
    achievement: '成就',
    recipe: '料理',
    item: '物品',
    furniture: '家具',
    pet: '魔物',
    pet_egg: '魔物蛋',
    monster: '怪物',
    task: '任务',
    event: '事件',
    explore: '探索',
    exchange: '兑换',
    hidden: '隐藏',
    research: '研究',
    camp_building: '建筑',
    partner_mail: '邮件',
    dungeon: '副本',
    chapter: '关卡',
    glossary: '词条',
    relic: '遗器',
    rune: '符石',
    tower: '神匠之塔',
    activity_dungeon: '活动副本',
    freight: '货运',
    daily: '日常',
    skin: '皮肤',
    diary: '日记',
    activity: '活动'
  }
  return map[type] || '未知'
}

const subTagLabel = (item) => {
  if (item.type === 'page') return item.category || '页面直达'
  if (item.type === 'pet') return '魔物'
  if (item.type === 'pet_egg') return '魔物蛋'
  if (item.type === 'achievement') return item.category
  return `${item.category} · ${item.subTag}`
}
</script>

<style scoped>
.global-search-container {
  position: relative;
}

.global-search-box {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
}

.search-icon-img {
  position: absolute;
  left: 12px;
  width: 16px;
  height: 16px;
  color: var(--on-wood-text, #ebdcc3);
  pointer-events: none;
  flex-shrink: 0;
  opacity: 0.95;
}

.global-search-input {
  width: 100%;
  height: 36px;
  padding: 6px 64px 6px 36px;
  border: 1px solid rgba(186, 148, 92, 0.42);
  border-radius: 6px;
  font-size: 13px;
  background: rgba(24, 16, 10, 0.48);
  color: var(--on-wood-text, #ebdcc3);
  box-sizing: border-box;
  transition: all 0.2s ease;
  font-family: var(--font-ui);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.36), 0 1px 0 rgba(255, 232, 190, 0.08);
}
.global-search-input::placeholder {
  color: rgba(223, 206, 179, 0.62);
  font-style: normal;
}
.global-search-input:hover {
  border-color: rgba(212, 172, 108, 0.62);
  background: rgba(32, 22, 14, 0.62);
}
.global-search-input:focus {
  outline: none;
  border-color: rgba(226, 186, 118, 0.82);
  background: rgba(36, 25, 16, 0.78);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.32), 0 0 0 3px rgba(212, 168, 96, 0.18);
}

.search-kbd {
  position: absolute;
  right: 10px;
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid rgba(206, 168, 108, 0.32);
  background: rgba(255, 234, 194, 0.09);
  color: rgba(235, 218, 188, 0.76);
  font-family: var(--font-ui);
  font-size: 10.5px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: 0.3px;
  pointer-events: none;
  user-select: none;
}
@media (max-width: 768px), (pointer: coarse) {
  .search-kbd {
    display: none;
  }
  .global-search-input {
    padding-right: 32px;
  }
}

.clear-btn {
  position: absolute;
  right: 10px;
  background: transparent;
  border: none;
  color: var(--on-wood-text, #ebdcc3);
  opacity: 0.85;
  cursor: pointer;
  font-size: 12px;
  padding: 4px;
  border-radius: 3px;
  transition: opacity 0.15s ease;
}
.clear-btn:hover {
  opacity: 1;
}

.global-search-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  right: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 6px;
  z-index: 9000;
  max-height: min(420px, calc(100vh - 90px));
  overflow-y: auto;
  overscroll-behavior: contain;
  box-shadow: 0 14px 32px rgba(18, 10, 4, 0.42);
  border-radius: 6px;
  /*
   * 与符石图鉴卡片同底色（--paper-soft 实心色），替代 paper-panel 的半透明。
   * 半透明会让底层页面文字透上来，把深色品质名（如 .quality-text-5 的 #b15d00）
   * 混成看不清的灰褐色 —— 实心底色才能保证文字对比度。
   */
  background: var(--paper-soft, #e9dcc3);
  transform-origin: top right;
}

.search-drop-enter-active {
  transition:
    opacity var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.search-drop-leave-active {
  transition:
    opacity var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1)),
    transform var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.search-drop-enter-from,
.search-drop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}

.search-empty {
  padding: 14px;
  text-align: center;
  font-size: 13px;
  color: var(--text-muted, #6b5134);
  font-style: italic;
}

.search-result-list {
  display: flex;
  flex-direction: column;
}

.search-load-more {
  width: 100%;
  margin-top: 4px;
  padding: 7px 10px;
  border: 1px dashed var(--border-soft, rgba(143, 115, 81, 0.45));
  border-radius: 4px;
  background: rgba(143, 115, 81, 0.08);
  color: var(--accent-ink, #557574);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.search-load-more:hover {
  background: rgba(85, 117, 116, 0.14);
  border-color: var(--accent-ink, #557574);
}

.search-result-footer {
  padding: 6px 10px 4px;
  text-align: center;
  font-size: 11.5px;
  color: var(--text-faint, #8a6d4d);
}

.search-result-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  cursor: pointer;
  border-radius: 3px;
  border-bottom: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
  transition: background-color 0.15s ease;
}

.search-result-item:last-child {
  border-bottom: none;
}

.search-result-item:hover {
  background: var(--hover-bg, rgba(85, 117, 116, 0.14));
}

.item-type-badge {
  padding: 2px 7px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(43, 31, 21, 0.12);
  color: var(--text-muted, #6b5134);
  flex-shrink: 0;
}

.item-type-badge.role { background: rgba(23, 93, 140, 0.15); color: var(--q3); }
.item-type-badge.equip { background: rgba(126, 42, 168, 0.15); color: var(--q4); }
.item-type-badge.item { background: rgba(85, 117, 116, 0.18); color: var(--accent-ink, #557574); }
.item-type-badge.furniture { background: rgba(176, 97, 12, 0.15); color: var(--q5-text, #b15d00); }
/*
 * 魔物 / 魔物蛋 / 料理 原先用 --q5（#ffb64d 亮橙）配 0.15 淡橙底，
 * 在浅色羊皮纸上对比度极低，几乎看不清。改用 --q5-text（#b15d00 深棕），
 * 与上面的 furniture 保持一致，浅色底上可读。
 */
.item-type-badge.pet, .item-type-badge.pet_egg { background: rgba(176, 97, 12, 0.15); color: var(--q5-text, #b15d00); }
.item-type-badge.achievement { background: rgba(46, 125, 50, 0.15); color: #2e7d32; }
.item-type-badge.recipe { background: rgba(176, 97, 12, 0.18); color: var(--q5-text, #b15d00); }
.item-type-badge.monster { background: var(--danger-soft, rgba(139, 0, 0, 0.1)); color: var(--danger, #8b0000); }
.item-type-badge.task { background: rgba(30, 110, 65, 0.16); color: #1b5e20; }
.item-type-badge.event, .item-type-badge.explore { background: rgba(122, 154, 153, 0.18); color: var(--accent-ink, #557574); }
.item-type-badge.exchange { background: rgba(126, 42, 168, 0.15); color: var(--q4); }
.item-type-badge.hidden { background: rgba(110, 110, 110, 0.16); color: var(--q1-text, #6f5b3c); }
.item-type-badge.research { background: rgba(46, 125, 50, 0.15); color: #2e7d32; }
.item-type-badge.camp_building { background: rgba(184, 115, 51, 0.15); color: #8d4f16; }
.item-type-badge.partner_mail { background: rgba(140, 92, 51, 0.18); color: #844c1a; }
.item-type-badge.dungeon { background: rgba(108, 52, 131, 0.16); color: #6c3483; }
.item-type-badge.chapter { background: rgba(31, 78, 121, 0.16); color: #1f4e79; }
.item-type-badge.glossary { background: rgba(22, 110, 105, 0.16); color: #166e69; }
.item-type-badge.relic { background: rgba(168, 72, 24, 0.16); color: #9a4012; }
.item-type-badge.rune { background: rgba(45, 110, 158, 0.16); color: #245a82; }
.item-type-badge.tower { background: rgba(128, 72, 160, 0.16); color: #6c3483; }
.item-type-badge.activity_dungeon { background: rgba(155, 45, 75, 0.16); color: #8c2340; }
.item-type-badge.freight { background: rgba(145, 102, 26, 0.16); color: #785312; }
.item-type-badge.daily { background: rgba(38, 118, 86, 0.16); color: #1e6246; }
.item-type-badge.skin { background: rgba(176, 60, 128, 0.16); color: #96286a; }
.item-type-badge.diary { background: rgba(138, 88, 42, 0.16); color: #7a4a1b; }
.item-type-badge.activity { background: rgba(188, 114, 24, 0.16); color: #9c5210; }
.item-type-badge.page { background: rgba(138, 106, 31, 0.16); color: #6e4e10; }

.item-name {
  font-size: 14px;
  font-weight: 700;
  flex: 1 1 140px;
  min-width: 110px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-tag-pill,
.item-tag {
  color: var(--accent-ink, #557574);
  background: rgba(122, 154, 153, 0.16);
  border: 1px solid rgba(122, 154, 153, 0.4);
  border-radius: 3px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 1;
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-tags-flex {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 0 1 auto;
  min-width: 0;
  max-width: 58%;
  overflow: hidden;
}

/* 暗色模式下拉弹层与徽章高对比度适配 */
:deep(.dark-mode) .global-search-dropdown,
.dark-mode .global-search-dropdown {
  background: #251b13;
  border: 1px solid rgba(168, 132, 82, 0.45);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.7);
}

:deep(.dark-mode) .search-result-item:hover,
.dark-mode .search-result-item:hover {
  background: rgba(127, 174, 169, 0.16);
}

:deep(.dark-mode) .item-type-badge,
.dark-mode .item-type-badge {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-muted);
}

:deep(.dark-mode) .item-type-badge.role,
.dark-mode .item-type-badge.role { background: rgba(86, 176, 255, 0.18); color: #7ac0f8; }

:deep(.dark-mode) .item-type-badge.equip,
:deep(.dark-mode) .item-type-badge.exchange,
.dark-mode .item-type-badge.equip,
.dark-mode .item-type-badge.exchange { background: rgba(243, 119, 246, 0.18); color: #e79ff8; }

:deep(.dark-mode) .item-type-badge.item,
:deep(.dark-mode) .item-type-badge.event,
:deep(.dark-mode) .item-type-badge.explore,
.dark-mode .item-type-badge.item,
.dark-mode .item-type-badge.event,
.dark-mode .item-type-badge.explore { background: rgba(127, 174, 169, 0.2); color: #9ec9c5; }

:deep(.dark-mode) .item-type-badge.furniture,
:deep(.dark-mode) .item-type-badge.pet,
:deep(.dark-mode) .item-type-badge.pet_egg,
:deep(.dark-mode) .item-type-badge.recipe,
.dark-mode .item-type-badge.furniture,
.dark-mode .item-type-badge.pet,
.dark-mode .item-type-badge.pet_egg,
.dark-mode .item-type-badge.recipe { background: rgba(255, 190, 94, 0.18); color: #ffbe5e; }

:deep(.dark-mode) .item-type-badge.achievement,
:deep(.dark-mode) .item-type-badge.task,
:deep(.dark-mode) .item-type-badge.research,
.dark-mode .item-type-badge.achievement,
.dark-mode .item-type-badge.task,
.dark-mode .item-type-badge.research { background: rgba(80, 180, 90, 0.2); color: #85e090; }

:deep(.dark-mode) .item-type-badge.monster,
.dark-mode .item-type-badge.monster { background: rgba(226, 90, 90, 0.2); color: #f28b8b; }

:deep(.dark-mode) .item-type-badge.camp_building,
:deep(.dark-mode) .item-type-badge.partner_mail,
.dark-mode .item-type-badge.camp_building,
.dark-mode .item-type-badge.partner_mail { background: rgba(212, 140, 70, 0.2); color: #f5b068; }

:deep(.dark-mode) .item-type-badge.dungeon,
.dark-mode .item-type-badge.dungeon { background: rgba(180, 100, 220, 0.2); color: #cf9cf0; }

:deep(.dark-mode) .item-type-badge.chapter,
.dark-mode .item-type-badge.chapter { background: rgba(70, 140, 210, 0.2); color: #89c0f5; }

:deep(.dark-mode) .item-type-badge.glossary,
.dark-mode .item-type-badge.glossary { background: rgba(60, 180, 170, 0.2); color: #7de0d5; }

:deep(.dark-mode) .item-type-badge.relic,
.dark-mode .item-type-badge.relic { background: rgba(235, 130, 70, 0.2); color: #f6a874; }

:deep(.dark-mode) .item-type-badge.rune,
.dark-mode .item-type-badge.rune { background: rgba(86, 176, 255, 0.18); color: #8ac9fa; }

:deep(.dark-mode) .item-type-badge.tower,
.dark-mode .item-type-badge.tower { background: rgba(180, 100, 220, 0.2); color: #d6a4f5; }

:deep(.dark-mode) .item-type-badge.activity_dungeon,
.dark-mode .item-type-badge.activity_dungeon { background: rgba(226, 90, 120, 0.2); color: #f594ac; }

:deep(.dark-mode) .item-type-badge.freight,
.dark-mode .item-type-badge.freight { background: rgba(220, 170, 60, 0.2); color: #f0c96a; }

:deep(.dark-mode) .item-type-badge.daily,
.dark-mode .item-type-badge.daily { background: rgba(70, 185, 130, 0.2); color: #7be2b0; }

:deep(.dark-mode) .item-type-badge.skin,
.dark-mode .item-type-badge.skin { background: rgba(230, 110, 175, 0.2); color: #f598ca; }

:deep(.dark-mode) .item-type-badge.diary,
.dark-mode .item-type-badge.diary { background: rgba(214, 152, 82, 0.2); color: #f2be7e; }

:deep(.dark-mode) .item-type-badge.activity,
.dark-mode .item-type-badge.activity { background: rgba(235, 165, 68, 0.2); color: #f5c36c; }

:deep(.dark-mode) .item-type-badge.page,
.dark-mode .item-type-badge.page { background: rgba(216, 175, 86, 0.2); color: #f0cf82; }

:deep(.dark-mode) .category-tag-pill,
:deep(.dark-mode) .item-tag,
.dark-mode .category-tag-pill,
.dark-mode .item-tag {
  color: var(--accent-bright);
  background: rgba(127, 174, 169, 0.15);
  border-color: rgba(127, 174, 169, 0.35);
}

:deep(.dark-mode) .search-load-more,
.dark-mode .search-load-more {
  color: var(--accent-bright);
  background: rgba(127, 174, 169, 0.1);
  border-color: rgba(127, 174, 169, 0.35);
}

/* ====== Spotlight 偏上悬浮搜索板 ====== */
.spotlight-search-box {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.spotlight-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: linear-gradient(180deg, var(--wood-soft, #463424), var(--wood, #2b1f15));
  border-bottom: 2px solid var(--border-color, #8f7351);
}

.spotlight-search-icon {
  color: rgba(235, 220, 195, 0.85);
  flex-shrink: 0;
}

.spotlight-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--on-wood-text, #ebdcc3);
  font-family: var(--font-ui);
  font-size: 16px;
  line-height: 1.4;
  padding: 2px 0;
  outline: none;
}

.spotlight-input::placeholder {
  color: rgba(223, 206, 179, 0.62);
  font-size: 14px;
}

.spotlight-clear-btn {
  border: none;
  background: rgba(255, 244, 220, 0.14);
  color: var(--on-wood-text, #ebdcc3);
  width: 24px;
  height: 24px;
  border-radius: 50%;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.spotlight-close-btn {
  border: 1px solid rgba(223, 206, 179, 0.35);
  background: rgba(70, 52, 36, 0.72);
  color: var(--on-wood-text, #ebdcc3);
  border-radius: 5px;
  padding: 4px 10px;
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.spotlight-body {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.spotlight-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.spotlight-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.spotlight-section__title {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  letter-spacing: 0.5px;
}

.spotlight-section__tip {
  font-style: normal;
  font-weight: 500;
  font-size: 11px;
  color: var(--text-faint, #8a6d4d);
}

.spotlight-section__actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.spotlight-history-done,
.spotlight-clear-history {
  border: none;
  background: transparent;
  padding: 2px 4px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
  cursor: pointer;
}

.spotlight-history-done {
  color: var(--accent-ink, #446665);
  font-weight: 700;
}

.spotlight-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 9px;
  padding-top: 4px;
}

.spotlight-chip-wrap {
  position: relative;
  display: inline-flex;
}

.spotlight-chip {
  padding: 4px 11px;
  border-radius: 999px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  background: var(--paper-solid, #f4ead2);
  color: var(--text-main, #3e2a14);
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.spotlight-chips.is-editing .spotlight-chip {
  border-style: dashed;
}

.spotlight-chip:active {
  transform: scale(0.97);
}

.spotlight-chip__del {
  position: absolute;
  top: -6px;
  right: -5px;
  width: 16px;
  height: 16px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 250, 240, 0.85);
  background: rgba(90, 74, 58, 0.92);
  color: #fff;
  font-size: 9px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}

.spotlight-chip__del:active {
  transform: scale(0.9);
}

.dark-mode .spotlight-chip,
.dark-theme .spotlight-chip {
  background: rgba(54, 41, 28, 0.9);
  color: var(--text-main);
}

.dark-mode .spotlight-history-done,
.dark-theme .spotlight-history-done {
  color: var(--accent-bright, #93b3b2);
}

.spotlight-hint {
  margin: 2px 0 0;
  font-size: 11.5px;
  color: var(--text-faint, #8a6d4d);
  text-align: left;
  line-height: 1.5;
}

.spotlight-empty {
  padding: 18px 8px;
}

.spotlight-results {
  max-height: min(52vh, 380px);
  overflow-y: auto;
  overscroll-behavior: contain;
  margin: -4px -6px;
  padding: 0 4px;
}
</style>
