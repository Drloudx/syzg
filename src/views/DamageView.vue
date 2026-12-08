<template>
  <div class="page-view-container damage-page">
    <UiFilterPanel class="filter-panel paper-panel dc-sticky-filter-host" :collapsible="false">
      <div id="damageStickyHost" class="dc-sticky-host" />
    </UiFilterPanel>
    <UiCardGrid id="damageScroll" class="damage-content" :content-style="{ gridTemplateColumns: 'minmax(0, 1fr)' }">
      <DamageCalculatorPanel />
    </UiCardGrid>
    <UiBackToTop />
  </div>
</template>

<script setup>
import DamageCalculatorPanel from '../components/sims/DamageCalculatorPanel.vue'
import UiCardGrid from '../components/ui/UiCardGrid.vue'
import UiBackToTop from '../components/ui/UiBackToTop.vue'
import UiFilterPanel from '../components/ui/UiFilterPanel.vue'
</script>

<style scoped>
.damage-page {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.dc-sticky-filter-host {
  margin-bottom: 0;
  padding: 9px 12px;
}

.damage-content {
  flex: 1 1 auto !important;
  min-height: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  padding: 2px 0 0;
}

@media (max-width: 600px) {
  .damage-content {
    flex: 1 1 0% !important;
    min-height: 0 !important;
    overflow-y: auto !important;
    -webkit-overflow-scrolling: touch;
  }
}
</style>
