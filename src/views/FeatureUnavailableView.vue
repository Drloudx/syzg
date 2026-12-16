<template>
  <div class="page-view-container unavailable-page">
    <div class="unavailable-card paper-panel corner-nails">
      <div class="unavailable-header">
        <div class="unavailable-emblem" aria-hidden="true">
          <div class="unavailable-emblem__ring">
            <img
              :src="getImageUrl('/ui/icon_academy_book.svg')"
              alt="大书院图章"
              class="unavailable-emblem-icon"
              loading="lazy"
            />
          </div>
        </div>

        <div class="unavailable-badge">{{ badgeText }}</div>

        <div class="unavailable-divider" aria-hidden="true">
          <span class="divider-line divider-line--left"></span>
          <span class="divider-ornament">
            <span class="divider-dot"></span>
            <span class="divider-star">✦</span>
            <span class="divider-dot"></span>
          </span>
          <span class="divider-line divider-line--right"></span>
        </div>
      </div>

      <div class="unavailable-body">
        <h2 class="unavailable-title">{{ titleText }}</h2>
        <p class="unavailable-desc">{{ descText }}</p>
      </div>

      <div class="unavailable-actions">
        <UiButton
          variant="primary"
          size="md"
          class="unavailable-btn unavailable-btn--primary"
          @click="goHome"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
            <polyline points="9 22 9 12 15 12 15 22"></polyline>
          </svg>
          <span>返回大书院首页</span>
        </UiButton>
        <UiButton
          variant="secondary"
          size="md"
          class="unavailable-btn unavailable-btn--secondary"
          @click="goBack"
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
          <span>返回上一页</span>
        </UiButton>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiButton } from '../components/ui/index.js'
import { getImageUrl } from '../utils/env.js'

const route = useRoute()
const router = useRouter()

const badgeText = computed(() => route.meta?.unavailableBadge || '暂未开放')
const titleText = computed(() => route.meta?.unavailableTitle || '该功能暂未开放')
const descText = computed(() => route.meta?.unavailableDesc || '当前功能暂时收起，将在公测后重新开放，敬请期待。')

const goHome = () => {
  router.push('/')
}

const goBack = () => {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<style scoped>
.unavailable-page {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-height: 100%;
  padding: 36px 16px;
  box-sizing: border-box;
}

.unavailable-card {
  width: 100%;
  max-width: 600px;
  margin: auto 0;
  padding: 42px 36px 36px;
  border-radius: 10px;
  text-align: center;
  position: relative;
}

.unavailable-header {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.unavailable-emblem {
  width: 78px;
  height: 78px;
  margin-bottom: 14px;
  border-radius: 50%;
  padding: 5px;
  background: radial-gradient(circle, rgba(212, 169, 98, 0.24) 0%, rgba(166, 124, 82, 0.08) 70%, transparent 100%);
  border: 1.5px solid rgba(166, 124, 82, 0.45);
  box-shadow:
    inset 0 1px 4px rgba(255, 250, 240, 0.6),
    0 4px 14px rgba(59, 44, 34, 0.14);
}

.unavailable-emblem__ring {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  border: 1px dashed rgba(166, 124, 82, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(145deg, rgba(255, 248, 232, 0.85), rgba(240, 224, 192, 0.72));
}

.unavailable-emblem-icon {
  width: 44px;
  height: 44px;
  object-fit: contain;
  opacity: 0.92;
}

.unavailable-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #7c4d24;
  background: linear-gradient(180deg, rgba(246, 228, 194, 0.9), rgba(235, 206, 158, 0.85));
  border: 1px solid rgba(166, 124, 82, 0.48);
  margin-bottom: 14px;
}

.unavailable-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: min(260px, 76%);
  margin: 0 auto 20px;
}

.divider-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(166, 124, 82, 0.55), transparent);
}

.divider-ornament {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #a67c52;
  font-size: 12px;
}

.divider-dot {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: rgba(166, 124, 82, 0.65);
}

.unavailable-title {
  margin: 0 0 12px;
  font-size: 22px;
  font-weight: 800;
  color: var(--text-primary, #3b2c22);
  letter-spacing: 0.04em;
}

.unavailable-desc {
  margin: 0 auto 26px;
  max-width: 420px;
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-secondary, #6b5441);
}

.unavailable-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.unavailable-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

@media (max-width: 640px) {
  .unavailable-page {
    padding: 20px 12px;
  }

  .unavailable-card {
    padding: 32px 20px 28px;
  }

  .unavailable-title {
    font-size: 19px;
  }
}
</style>
