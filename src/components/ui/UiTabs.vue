<template>
  <div class="ui-tabs-shell" :class="{ 'is-scrollable': canScroll, 'is-at-end': isAtEnd }">
    <div
      ref="tabsRef"
      class="ui-tabs"
      :class="{ 'is-dragging': isDragging }"
      role="tablist"
      @scroll="syncScrollState"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="finishPointerDrag"
      @pointercancel="cancelPointerDrag"
    >
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        role="tab"
        class="ui-tabs__item"
        :class="{ 'is-active': modelValue === opt.value }"
        @click="selectOption(opt.value)"
      >
        {{ opt.label }}
      </button>
      <span
        class="ui-tabs__indicator"
        :class="{ 'is-ready': indicatorReady, 'is-visible': indicatorVisible }"
        :style="indicatorStyle"
        aria-hidden="true"
      ></span>
    </div>
    <span v-if="canScroll && !isAtEnd" class="ui-tabs__scroll-cue" aria-hidden="true"></span>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/**
 * UiTabs —— 墨迹下划线页签（详情页内部子页签）
 * options: [{ value, label }]
 */
const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue'])

const tabsRef = ref(null)
const canScroll = ref(false)
const isAtEnd = ref(true)
const isDragging = ref(false)
const indicatorReady = ref(false)
const indicatorVisible = ref(false)
const indicatorStyle = ref({})
let tabsResizeObserver = null
let indicatorRaf1 = 0
let indicatorRaf2 = 0
let dragPointerId = null
let dragStartX = 0
let dragStartScrollLeft = 0
let dragMoved = false
let suppressNextClick = false

const syncIndicator = () => {
  const el = tabsRef.value
  const active = el?.querySelector('.ui-tabs__item.is-active')
  if (!el || !active || active.offsetWidth <= 0) {
    indicatorVisible.value = false
    return
  }
  const inset = Math.min(10, Math.floor(active.offsetWidth * 0.2))
  const left = active.offsetLeft + inset
  const width = Math.max(0, active.offsetWidth - inset * 2)
  indicatorStyle.value = {
    transform: `translateX(${left}px)`,
    width: `${width}px`
  }
  indicatorVisible.value = true
}

const armIndicatorTransition = () => {
  cancelAnimationFrame(indicatorRaf1)
  cancelAnimationFrame(indicatorRaf2)
  indicatorRaf1 = requestAnimationFrame(() => {
    indicatorRaf2 = requestAnimationFrame(() => {
      indicatorReady.value = true
    })
  })
}

const syncScrollState = () => {
  const el = tabsRef.value
  if (!el) return
  canScroll.value = el.scrollWidth > el.clientWidth + 1
  isAtEnd.value = !canScroll.value || el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
}

const revealActiveTab = () => {
  const el = tabsRef.value
  const active = el?.querySelector('.ui-tabs__item.is-active')
  if (!el || !active) {
    syncScrollState()
    return
  }

  const containerRect = el.getBoundingClientRect()
  const activeRect = active.getBoundingClientRect()
  if (activeRect.left < containerRect.left) {
    el.scrollBy({ left: activeRect.left - containerRect.left - 12, behavior: 'smooth' })
  } else if (activeRect.right > containerRect.right) {
    el.scrollBy({ left: activeRect.right - containerRect.right + 12, behavior: 'smooth' })
  }
  requestAnimationFrame(syncScrollState)
}

const handlePointerDown = event => {
  const el = tabsRef.value
  if (!el || !canScroll.value || event.pointerType !== 'mouse' || event.button !== 0) return
  dragPointerId = event.pointerId
  dragStartX = event.clientX
  dragStartScrollLeft = el.scrollLeft
  dragMoved = false
}

const handlePointerMove = event => {
  const el = tabsRef.value
  if (!el || dragPointerId !== event.pointerId) return
  const deltaX = event.clientX - dragStartX
  if (!dragMoved && Math.abs(deltaX) < 4) return
  if (!dragMoved) el.setPointerCapture(event.pointerId)
  dragMoved = true
  suppressNextClick = true
  isDragging.value = true
  event.preventDefault()
  el.scrollLeft = dragStartScrollLeft - deltaX
}

const finishPointerDrag = event => {
  const el = tabsRef.value
  if (!el || dragPointerId !== event.pointerId) return
  if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
  dragPointerId = null
  isDragging.value = false
  syncScrollState()
  if (dragMoved) window.setTimeout(() => { suppressNextClick = false }, 0)
}

const cancelPointerDrag = event => {
  if (dragPointerId !== event.pointerId) return
  dragPointerId = null
  dragMoved = false
  suppressNextClick = false
  isDragging.value = false
}

const selectOption = value => {
  if (suppressNextClick) {
    suppressNextClick = false
    return
  }
  emit('update:modelValue', value)
}

onMounted(() => {
  nextTick(() => {
    syncScrollState()
    revealActiveTab()
    syncIndicator()
    armIndicatorTransition()
    if ('ResizeObserver' in window && tabsRef.value) {
      tabsResizeObserver = new ResizeObserver(() => {
        syncScrollState()
        syncIndicator()
      })
      tabsResizeObserver.observe(tabsRef.value)
    }
    document.fonts?.ready?.then(() => syncIndicator())
  })
  window.addEventListener('resize', syncScrollState)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(indicatorRaf1)
  cancelAnimationFrame(indicatorRaf2)
  tabsResizeObserver?.disconnect()
  window.removeEventListener('resize', syncScrollState)
})

watch(
  () => [props.modelValue, props.options.length, props.options.map(o => o?.label).join('|')],
  () => nextTick(() => {
    revealActiveTab()
    syncIndicator()
  })
)
</script>

<style scoped>
.ui-tabs-shell {
  position: relative;
  min-width: 0;
}

.ui-tabs {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 2px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  overflow-x: auto;
  scrollbar-width: none;
}
.ui-tabs::-webkit-scrollbar { display: none; }
.ui-tabs-shell.is-scrollable .ui-tabs,
.ui-tabs-shell.is-scrollable .ui-tabs__item { cursor: grab; }
.ui-tabs.is-dragging,
.ui-tabs.is-dragging .ui-tabs__item { cursor: grabbing; user-select: none; }
.ui-tabs-shell.is-scrollable:not(.is-at-end)::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 2px;
  width: 28px;
  pointer-events: none;
  background: linear-gradient(to right, transparent, var(--paper, #dfceb3) 78%);
  opacity: 0.94;
}
.ui-tabs__scroll-cue {
  position: absolute;
  right: 7px;
  top: 50%;
  width: 7px;
  height: 7px;
  border-top: 2px solid var(--accent-ink, #557574);
  border-right: 2px solid var(--accent-ink, #557574);
  transform: translateY(-60%) rotate(45deg);
  pointer-events: none;
  z-index: 1;
}
.ui-tabs__item {
  position: relative;
  background: transparent;
  border: none;
  padding: 8px 14px;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-muted, #6b5134);
  cursor: pointer;
  white-space: nowrap;
  font-family: var(--font-ui);
  transition: color var(--dur-fast, 140ms) ease, transform var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.ui-tabs__item:hover {
  color: var(--text-main, #3e2a14);
}
.ui-tabs__item:active {
  transform: scale(0.97);
}
.ui-tabs__item.is-active {
  color: var(--accent-ink, #557574);
  font-weight: 700;
}
.dark-mode .ui-tabs__item.is-active {
  color: var(--accent-bright, #93b3b2);
}
.ui-tabs__indicator {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 3px;
  background: var(--accent-bright, #7a9a99);
  border-radius: 2px 2px 0 0;
  box-shadow: 0 -1px 2px rgba(0, 0, 0, 0.2);
  pointer-events: none;
  opacity: 0;
  z-index: 1;
}
.ui-tabs__indicator.is-visible {
  opacity: 1;
}
.ui-tabs__indicator.is-ready {
  transition:
    transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    width var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-fast, 140ms) ease;
}
</style>
