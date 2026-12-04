<template>
  <div class="page-view-container damage-page">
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
</script>

<style scoped>
.damage-page {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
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
