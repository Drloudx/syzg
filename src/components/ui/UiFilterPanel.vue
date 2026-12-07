<template>
  <!--
    `data-sticky-filter` 是**约定标记**，不是样式钩子：桌面端由 App.vue 的 updateStickyClipping()
    取它的底边作为裁切基线（--sticky-clip-top），让正文从筛选框下沿整齐消失、不盖到筛选框上方。
    ⚠️ 不要删掉或改名 —— 删了页面级裁切会**静默失效**（不报错，内容直接滚到筛选框上方）。
  -->
  <div class="filter-panel paper-panel" data-sticky-filter :class="{ 'is-filter-collapsed': !expanded }">
    <slot name="search" />
    <div
      :id="contentId"
      class="ui-filter-content"
      :class="{ 'is-collapsed': !expanded }"
      @transitionend="onCollapseTransitionEnd"
    >
      <div class="ui-filter-content__clip">
        <div class="ui-filter-content__inner">
          <slot />
        </div>
      </div>
    </div>
    <slot name="footer" />
  </div>
</template>

<script setup>
import { nextTick, provide, readonly, ref, toRef } from 'vue'
import { createFilterPanelId, filterPanelKey } from './filterPanelContext.js'

/**
 * `collapsible=false` 用于「面板里只有搜索框和页签、没有可折叠的筛选项」的页面：
 * 此时隐藏搜索框右侧的收起/展开按钮，内容恒为展开，避免出现收起不了任何东西的按钮。
 */
const props = defineProps({
  collapsible: { type: Boolean, default: true }
})

const expanded = ref(true)
const contentId = createFilterPanelId()
const notifyStickyClipSync = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('syzg:sticky-clip-sync'))
  }
}
const onCollapseTransitionEnd = (event) => {
  if (event.target === event.currentTarget && event.propertyName === 'grid-template-rows') {
    notifyStickyClipSync()
  }
}

provide(filterPanelKey, {
  expanded: readonly(expanded),
  collapsible: toRef(props, 'collapsible'),
  contentId,
  toggle: () => {
    expanded.value = !expanded.value
    nextTick(notifyStickyClipSync)
  }
})
</script>

<style scoped>
.ui-filter-content {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  visibility: visible;
  min-width: 0;
  transition:
    grid-template-rows var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    margin-top var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-base, 210ms) ease,
    visibility 0s;
}
.ui-filter-content.is-collapsed {
  grid-template-rows: 0fr;
  margin-top: -9px;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    grid-template-rows var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    margin-top var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-fast, 140ms) ease,
    visibility 0s linear var(--dur-base, 210ms);
}
.ui-filter-content__clip {
  overflow: hidden;
  min-height: 0;
}
.ui-filter-content__inner {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
}
</style>
