<template>
  <div class="ui-segmented" :class="{ 'is-scrollable': canScroll, 'is-at-end': isAtEnd }">
    <div
      ref="containerRef"
      class="ui-segmented__scroller"
      :class="{ 'is-dragging': isDragging, 'has-indicator': indicatorVisible }"
      role="tablist"
      @scroll="syncScrollState"
      @keydown="onKeydown"
      @pointerdown="handlePointerDown"
      @pointermove="handlePointerMove"
      @pointerup="finishPointerDrag"
      @pointercancel="cancelPointerDrag"
    >
      <span
        class="ui-segmented__indicator"
        :class="{ 'is-ready': indicatorReady, 'is-visible': indicatorVisible }"
        :style="indicatorStyle"
        aria-hidden="true"
      ></span>
      <button
        v-for="(opt, index) in options"
        :key="getOptionValue(opt)"
        type="button"
        role="tab"
        class="ui-segmented__item"
        :class="{ 'is-active': modelValue === getOptionValue(opt) }"
        :aria-selected="modelValue === getOptionValue(opt)"
        :disabled="Boolean(opt?.disabled)"
        :tabindex="getTabIndex(index, options, modelValue, getOptionValue)"
        @click="selectOption(opt)"
      >
        {{ opt.label ?? opt.name ?? opt.title ?? getOptionValue(opt) }}
      </button>
    </div>
    <span v-if="canScroll && !isAtEnd" class="ui-segmented__scroll-cue" aria-hidden="true"></span>
  </div>
</template>

<script setup>
import { nextTick, watch } from 'vue'
import { useTablist } from '../../composables/useTablist.js'

/**
 * UiSegmentedTabs —— 木刻分段切换（图鉴大分类/状态页签）
 * options: [{ value, label, disabled? }]
 */
const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  options: { type: Array, default: () => [] }
})
const emit = defineEmits(['update:modelValue'])

const getOptionValue = (opt) => {
  if (typeof opt === 'string' || typeof opt === 'number') return opt
  if (!opt) return ''
  return opt.value !== undefined ? opt.value : (opt.key !== undefined ? opt.key : opt.id)
}

const {
  containerRef,
  canScroll,
  isAtEnd,
  isDragging,
  indicatorReady,
  indicatorVisible,
  indicatorStyle,
  syncScrollState,
  syncIndicator,
  revealActiveTab,
  handlePointerDown,
  handlePointerMove,
  finishPointerDrag,
  cancelPointerDrag,
  consumeDragClick,
  getTabIndex,
  handleTabKeydown
} = useTablist({
  activeSelector: '.ui-segmented__item.is-active',
  revealPadding: 8,
  computeIndicator: (active) => {
    if (active.offsetWidth <= 0 || active.offsetHeight <= 0) return null
    return {
      transform: `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`,
      width: `${active.offsetWidth}px`,
      height: `${active.offsetHeight}px`
    }
  }
})

const selectOption = (opt) => {
  if (consumeDragClick() || opt?.disabled) return
  emit('update:modelValue', getOptionValue(opt))
}

const onKeydown = (event) => {
  handleTabKeydown(event, props.options, props.modelValue, getOptionValue, (value) => {
    emit('update:modelValue', value)
  })
}

watch(
  () => [props.modelValue, props.options.length, props.options.map(o => o?.label ?? o?.name ?? o?.title ?? o).join('|')],
  () => nextTick(() => {
    revealActiveTab()
    syncIndicator()
  })
)
</script>

<style scoped>
.ui-segmented {
  position: relative;
  display: inline-flex;
  padding: 4px;
  background: var(--wood, #2b1f15);
  border: 1px solid var(--segmented-border);
  border-radius: 6px;
  box-sizing: border-box;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.45);
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
}
.ui-segmented__scroller {
  position: relative;
  display: flex;
  align-items: center;
  gap: 3px;
  width: 100%;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.ui-segmented__scroller::-webkit-scrollbar { display: none; }
.ui-segmented.is-scrollable .ui-segmented__scroller,
.ui-segmented.is-scrollable .ui-segmented__item { cursor: grab; }
.ui-segmented__scroller.is-dragging,
.ui-segmented__scroller.is-dragging .ui-segmented__item { cursor: grabbing; user-select: none; }
.ui-segmented.is-scrollable:not(.is-at-end)::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  bottom: 4px;
  width: 30px;
  background: linear-gradient(to right, transparent, var(--wood, #2b1f15) 76%);
  pointer-events: none;
}
.ui-segmented__scroll-cue {
  position: absolute;
  right: 11px;
  top: 50%;
  width: 7px;
  height: 7px;
  border-top: 2px solid var(--segmented-text-hover);
  border-right: 2px solid var(--segmented-text-hover);
  transform: translateY(-50%) rotate(45deg);
  pointer-events: none;
  z-index: 1;
}
.ui-segmented__indicator {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 4px;
  background: var(--segmented-active-bg);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.5);
  pointer-events: none;
  opacity: 0;
  z-index: 0;
}
.ui-segmented__indicator.is-visible {
  opacity: 1;
}
.ui-segmented__indicator.is-ready {
  transition:
    transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    width var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    height var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-fast, 140ms) ease;
}
.ui-segmented__item {
  position: relative;
  z-index: 1;
  flex: 0 0 auto;
  padding: 6px 14px;
  border-radius: 4px;
  border: none;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--segmented-text);
  cursor: pointer;
  transition: color var(--dur-fast, 140ms) ease, transform var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
  user-select: none;
  white-space: nowrap;
  font-family: var(--font-ui);
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.5);
}
.ui-segmented__item:hover {
  color: var(--segmented-text-hover);
}
.ui-segmented__item:active {
  transform: scale(0.97);
}
.ui-segmented__item.is-active {
  background: var(--segmented-active-bg);
  color: var(--segmented-active-color);
  font-weight: 700;
  text-shadow: none;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.5);
}
.ui-segmented__scroller.has-indicator .ui-segmented__item.is-active {
  background: transparent;
  box-shadow: none;
}
</style>
