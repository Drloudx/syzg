<template>
  <button
    type="button"
    class="furniture-card"
    :class="`quality-border-${quality}`"
    :data-quality="quality"
    :data-main-type="furniture.mainType"
    :data-sub-type="furniture.subType"
    :data-has-blueprint="hasBlueprint"
    data-image-fallback="custom"
    :title="`${furniture.name} - 查看实景与详情`"
    :aria-label="`查看家具 ${furniture.name} 的详情`"
    @click="emit('click')"
  >
    <span class="furniture-card__preview" :class="`quality-bg-${quality}`">
      <img
        class="furniture-card__image"
        :class="{ 'is-placeholder': !imageUrl }"
        :src="imageUrl || missingImageUrl"
        :alt="furniture.name"
        loading="lazy"
        @error="handlePreviewFallback"
        @load="handlePreviewLoad"
      />

      <span v-if="sizeText || skinCount > 1" class="furniture-card__top-left">
        <span v-if="sizeText" class="furniture-card__size">{{ sizeText }}</span>
        <span v-if="skinCount > 1" class="furniture-card__skins">{{ skinCount }}款</span>
      </span>

      <span v-if="hasBlueprint" class="furniture-card__blueprint">有图纸</span>
    </span>

    <span class="furniture-card__body">
      <strong class="furniture-card__name" :class="`quality-text-${quality}`">
        {{ furniture.name }}
      </strong>
      <span class="furniture-card__category">
        <span>{{ categoryText }}</span>
        <span v-if="primaryStyle" class="furniture-card__style">{{ primaryStyle }}</span>
      </span>
      <span class="furniture-card__meta">
        <span class="furniture-card__dec" :class="{ 'has-value': decValue > 0 }">装饰 {{ decValue }}</span>
        <span class="furniture-card__place">{{ placeBadgeText }}</span>
      </span>
    </span>
  </button>
</template>

<script setup>
import { computed } from 'vue'
import { getImageUrl, handleImageFallback } from '../utils/env.js'

const props = defineProps({
  furniture: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['click'])

const quality = computed(() => {
  const value = Number(props.furniture?.quality) || 1
  return Math.min(5, Math.max(1, Math.floor(value)))
})

const imageUrl = computed(() => {
  if (props.furniture?.displayImage) return getImageUrl(props.furniture.displayImage)
  const icon = props.furniture?.displayIcon
  if (!icon) return ''
  // 全站图片已统一为 .webp；仍兼容传入带扩展名的 icon，故先剥掉再拼
  return getImageUrl(`/BuildItem/${String(icon).replace(/\.(?:png|jpe?g|webp)$/i, '')}.webp`)
})

const missingImageUrl = getImageUrl('/ui/visibility-off.svg')

const handlePreviewFallback = event => {
  event?.currentTarget?.classList.add('is-placeholder')
  handleImageFallback(event)
}

const handlePreviewLoad = event => {
  const image = event?.currentTarget
  if (image && !String(image.getAttribute('src') || '').includes('/ui/visibility-off.svg')) {
    image.classList.remove('is-placeholder')
  }
}

const hasBlueprint = computed(() => (props.furniture?.blueprints || []).length > 0)
const skinCount = computed(() => (props.furniture?.skins || []).length)
const placement = computed(() => props.furniture?.placement || null)

const sizeText = computed(() => {
  if (!placement.value) return ''
  return `${placement.value.w}×${placement.value.h}`
})

const primaryStyle = computed(() => placement.value?.styleTags?.[0] || '')

const categoryText = computed(() => {
  const labels = [props.furniture?.mainName, props.furniture?.subName].filter(Boolean)
  return labels.length ? labels.join(' / ') : '未分类'
})

const decValue = computed(() => Number(props.furniture?.dec) || 0)

const placeBadgeText = computed(() => {
  const p = placement.value
  if (p?.isOnWall && !p?.isOnFloor) return '挂墙'
  if (p?.isTable) return '可作桌面'
  if (p?.isOnTable && !p?.isOnFloor) return '桌摆'
  return props.furniture?.placeName || props.furniture?.place || '未标注'
})
</script>

<style scoped>
.furniture-card {
  width: 100%;
  min-width: 0;
  padding: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  text-align: left;
  color: var(--text-main, #3e2a14);
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  border-radius: 8px;
  box-shadow: 0 2px 6px rgba(43, 31, 21, 0.14), inset 0 1px 0 rgba(255, 250, 238, 0.5);
  cursor: pointer;
  font: inherit;
  letter-spacing: 0;
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
  -webkit-tap-highlight-color: transparent;
}

.furniture-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 14px rgba(43, 31, 21, 0.22), 0 0 0 1px rgba(212, 163, 89, 0.22);
}

.furniture-card:active {
  transform: scale(0.985);
}

.furniture-card:focus-visible {
  outline: 2px solid var(--gold-accent, #c7923e);
  outline-offset: 2px;
}

.furniture-card.quality-border-1 { border-color: var(--q1); }
.furniture-card.quality-border-2 { border-color: var(--q2); }
.furniture-card.quality-border-3 { border-color: var(--q3); }
.furniture-card.quality-border-4 { border-color: var(--q4); }
.furniture-card.quality-border-5 { border-color: var(--q5); }

.furniture-card__preview {
  position: relative;
  width: 100%;
  aspect-ratio: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-bottom: 1px solid rgba(154, 119, 71, 0.24);
}

.furniture-card__image {
  width: 84%;
  height: 84%;
  object-fit: contain;
  filter: drop-shadow(0 5px 6px rgba(43, 31, 21, 0.26));
  transition: transform 0.18s ease;
}

.furniture-card:hover .furniture-card__image:not(.is-placeholder) {
  transform: scale(1.04);
}

.furniture-card__image.is-placeholder {
  width: 42px;
  height: 42px;
  padding: 11px;
  border-radius: 4px;
  background: var(--wood-soft, #463424);
  opacity: 0.72;
  filter: none;
}

.furniture-card__top-left {
  position: absolute;
  top: 7px;
  left: 6px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.furniture-card__size,
.furniture-card__skins {
  padding: 2px 5px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.3;
}

.furniture-card__size {
  background: rgba(56, 39, 23, 0.8);
  border: 1px solid rgba(218, 173, 98, 0.35);
  color: #f6e7c6;
}

.furniture-card__skins {
  background: rgba(182, 122, 36, 0.9);
  border: 1px solid rgba(247, 212, 138, 0.45);
  color: #fff7e4;
}

.furniture-card__blueprint {
  position: absolute;
  top: 7px;
  right: 6px;
  padding: 2px 6px;
  border: 1px solid rgba(176, 126, 48, 0.55);
  border-radius: 4px;
  background: rgba(252, 243, 223, 0.94);
  color: #825216;
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.35;
  box-shadow: 0 1px 3px rgba(43, 31, 21, 0.14);
}

.furniture-card__body {
  min-width: 0;
  padding: 9px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.furniture-card__name {
  width: 100%;
  min-height: 21px;
  overflow: hidden;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  font-size: 13.5px;
  line-height: 1.5;
  word-break: break-all;
}

.furniture-card__category {
  min-height: 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: var(--text-muted, #6b5134);
  font-size: 11.5px;
  line-height: 1.45;
}

.furniture-card__category > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.furniture-card__style {
  flex-shrink: 0;
  padding: 0 5px;
  border-radius: 3px;
  background: rgba(154, 119, 71, 0.14);
  color: #7c5626;
  font-size: 10px;
  font-weight: 600;
}

.furniture-card__meta {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 2px;
  border-top: 1px dashed rgba(154, 119, 71, 0.22);
  color: var(--text-faint, #8a6d4d);
  font-size: 11px;
  line-height: 1.4;
}

.furniture-card__dec.has-value {
  color: #8f5714;
  font-weight: 700;
}

.furniture-card__place {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: right;
}

@media (max-width: 768px) {
  .furniture-card__body {
    padding: 7px 6px 8px;
    gap: 2px;
  }

  .furniture-card__name {
    min-height: 19px;
    font-size: 12.5px;
  }

  .furniture-card__category {
    min-height: 16px;
    font-size: 10.5px;
  }

  .furniture-card__style {
    display: none;
  }

  .furniture-card__meta {
    gap: 4px;
    font-size: 10px;
  }

  .furniture-card__top-left {
    top: 5px;
    left: 5px;
  }

  .furniture-card__size,
  .furniture-card__skins {
    padding: 1px 4px;
    font-size: 9.5px;
  }

  .furniture-card__blueprint {
    top: 5px;
    right: 5px;
    padding: 1px 5px;
    font-size: 9.5px;
  }
}

/* 暗色模式下卡片与预览区：沿用沉静典雅暗木底，由名称与边框表达品质 */
.dark-mode .furniture-card,
.dark-theme .furniture-card {
  background: var(--paper-soft);
  border-color: var(--border-soft);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

.dark-mode .furniture-card:hover,
.dark-theme .furniture-card:hover {
  border-color: rgba(226, 178, 96, 0.65);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.55);
}

.dark-mode .furniture-card__preview,
.dark-theme .furniture-card__preview {
  background: rgba(28, 19, 12, 0.75) !important;
  border-bottom-color: rgba(143, 115, 81, 0.25);
}

.dark-mode .furniture-card__blueprint,
.dark-theme .furniture-card__blueprint {
  background: rgba(45, 33, 21, 0.92);
  color: var(--gold-bright, #ffd78c);
  border-color: rgba(212, 163, 89, 0.45);
}

.dark-mode .furniture-card__style,
.dark-theme .furniture-card__style {
  background: rgba(212, 163, 89, 0.14);
  color: #e6c483;
}

.dark-mode .furniture-card__dec.has-value,
.dark-theme .furniture-card__dec.has-value {
  color: #f0c26b;
}
</style>
