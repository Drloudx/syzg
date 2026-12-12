<template>
  <div class="ui-search" :class="{ 'is-focused': focused }">
    <div class="ui-search__field">
      <svg class="ui-search__icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7"></circle>
        <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
      </svg>
      <input
        type="text"
        class="ui-search__input"
        :value="modelValue"
        :placeholder="placeholder"
        :autocomplete="autocomplete"
        @input="onInput"
        @focus="onFocus"
        @blur="focused = false"
      />
      <button v-if="clearable && modelValue" type="button" class="ui-search__clear" @click="clear" title="清空" aria-label="清空">
        ✕
      </button>
    </div>
    <button
      v-if="filterPanel && filterPanel.collapsible.value"
      class="ui-search__toggle"
      type="button"
      :aria-expanded="filterPanel.expanded.value"
      :aria-controls="filterPanel.contentId"
      :title="filterPanel.expanded.value ? '收起筛选' : '展开筛选'"
      :aria-label="filterPanel.expanded.value ? '收起筛选' : '展开筛选'"
      @click="filterPanel.toggle"
    >
      <span>{{ filterPanel.expanded.value ? '收起' : '筛选' }}</span>
      <svg
        class="ui-search__chevron"
        :class="{ 'is-expanded': filterPanel.expanded.value }"
        viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
      >
        <path d="M4 6l4 4 4-4" />
      </svg>
    </button>
  </div>
</template>

<script setup>
/**
 * UiSearchInput —— 羊皮纸搜索框；位于 UiFilterPanel 内时显示筛选折叠按钮。
 */
import { inject, ref } from 'vue'
import { filterPanelKey } from './filterPanelContext.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '搜索...' },
  clearable: { type: Boolean, default: true },
  autocomplete: { type: String, default: 'off' }
})
const emit = defineEmits(['update:modelValue', 'focus', 'input'])

const focused = ref(false)
const filterPanel = inject(filterPanelKey, null)

const onInput = (e) => {
  emit('update:modelValue', e.target.value)
  emit('input', e.target.value)
}
const onFocus = (e) => {
  focused.value = true
  emit('focus', e)
}
const clear = () => emit('update:modelValue', '')
</script>

<style scoped>
.ui-search {
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  box-sizing: border-box;
  gap: 8px;
  flex-shrink: 0;
}
.ui-search__field {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}
.ui-search__toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-width: 68px;
  min-height: 36px;
  padding: 0 11px;
  flex-shrink: 0;
  border: 1px solid var(--filter-pill-border, rgba(128, 98, 62, 0.34));
  border-radius: 6px;
  background: var(--filter-pill-bg, rgba(244, 236, 218, 0.78));
  box-shadow: var(--filter-pill-inset, inset 0 1px 0 rgba(255, 250, 238, 0.56));
  color: var(--text-muted, #6b5134);
  font: 600 13px var(--font-ui);
  cursor: pointer;
  transition:
    background var(--dur-fast, 140ms) ease,
    border-color var(--dur-fast, 140ms) ease,
    color var(--dur-fast, 140ms) ease,
    transform var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.ui-search__toggle:hover {
  background: var(--filter-pill-hover-bg, rgba(251, 245, 231, 0.96));
  border-color: var(--filter-pill-hover-border, rgba(114, 84, 50, 0.58));
  color: var(--text-main);
}
.ui-search__toggle:active {
  transform: scale(0.96);
}
.ui-search__chevron {
  transition: transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
  flex-shrink: 0;
}
.ui-search__chevron.is-expanded {
  transform: rotate(180deg);
}
.ui-search__toggle:focus-visible {
  outline: 2px solid var(--accent-bright);
  outline-offset: 2px;
}
@media (pointer: coarse) {
  .ui-search__toggle { min-height: 44px; }
  .ui-search__input { min-height: 44px; }
}
.ui-search__icon {
  position: absolute;
  left: 12px;
  color: var(--border-color, #8f7351);
  pointer-events: none;
  opacity: 0.9;
}
.ui-search__input {
  width: 100%;
  height: 36px;
  padding: 6px 34px 6px 38px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.42));
  border-radius: 6px;
  font-size: 14px;
  background: var(--filter-input-bg, #efe5cf);
  color: var(--input-text, #3e2a14);
  box-sizing: border-box;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
  box-shadow: inset 0 1px 3px rgba(43, 31, 21, 0.08), 0 1px 0 rgba(255, 250, 238, 0.45);
  font-family: var(--font-ui);
}
.ui-search__input::placeholder {
  color: var(--text-faint, #8a6d4d);
}
.ui-search__input:focus {
  outline: none;
  border-color: rgba(142, 106, 58, 0.78);
  background: var(--filter-input-focus-bg, #f6eedc);
  box-shadow: inset 0 1px 2px rgba(43, 31, 21, 0.06), 0 0 0 3px rgba(154, 116, 66, 0.20);
}
.ui-search__clear {
  position: absolute;
  right: 8px;
  background: transparent;
  border: none;
  color: var(--text-faint, #8a6d4d);
  cursor: pointer;
  font-size: 13px;
  padding: 4px 6px;
  border-radius: 6px;
  transition: all var(--dur-fast, 140ms) ease;
}
.ui-search__clear:hover {
  color: var(--text-main, #3e2a14);
  background: var(--hover-bg, rgba(85, 117, 116, 0.14));
}
.ui-search__clear:active {
  transform: scale(0.92);
}
</style>
