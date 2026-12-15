<template>
  <div
    class="furniture-showcase furniture-portrait-section paper-panel"
    :data-detail-furniture-id="furniture.id"
  >
    <!-- 简洁单层实景展台（无顶部双深色条；按钮轻浮在右上角） -->
    <div class="showcase-stage" :class="`quality-bg-${quality}`">
      <div v-if="sceneViews.length > 1 || (currentImageUrl && !isPlaceholder)" class="showcase-floating-actions">
        <button
          v-if="sceneViews.length > 1"
          type="button"
          class="showcase-action-btn"
          :title="hasBackView ? '四向旋转预览（含背面实图）' : '左右镜像翻转'"
          @click="cycleDirection"
        >
          <svg class="showcase-btn-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13.2 7.5A5.2 5.2 0 1 1 11.4 3.6M11.8 1.8v2.7H9.1"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span>{{ rotateButtonText }}</span>
        </button>

        <button
          v-if="currentImageUrl && !isPlaceholder"
          type="button"
          class="showcase-action-btn"
          title="放大查看原图"
          @click="emitZoom"
        >
          <svg class="showcase-btn-icon" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M10.5 10.5L14 14M7 5v4M5 7h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          <span>大图</span>
        </button>
      </div>

      <div class="furniture-portrait-section__preview stage-plain-viewport">
        <img
          :key="`${furniture.id}-${activeSkin?.type || 'base'}`"
          class="showcase-sprite"
          :class="{
            'is-placeholder': isPlaceholder,
            'is-flipped': isFlipped,
            'is-zoomable': Boolean(currentImageUrl && !isPlaceholder)
          }"
          :style="spriteMaxStyle"
          :src="currentImageUrl || missingImageUrl"
          :alt="currentTitle"
          @error="handleImageError"
          @load="handleImageLoad"
          @click="handleSpriteClick"
        />
      </div>

      <!-- 底部精简信息角标 -->
      <div class="showcase-hud-bar">
        <div class="showcase-hud-group">
          <span v-if="placement" class="hud-chip">
            占地 {{ currentW }}×{{ currentH }} 格
          </span>
          <span v-if="activeView && sceneViews.length > 1" class="hud-chip">
            {{ directionLabel }}
          </span>
        </div>
        <div v-if="placementHintText" class="showcase-hud-group showcase-hud-group--right">
          <span class="hud-chip">{{ placementHintText }}</span>
        </div>
      </div>
    </div>

    <!-- 多外观切换条 -->
    <div v-if="(furniture.skins || []).length > 1" class="showcase-skins-bar">
      <span class="showcase-skins-label">外观</span>
      <div class="showcase-skins-list">
        <button
          v-for="skin in furniture.skins"
          :key="skin.type"
          type="button"
          class="skin-switch-chip"
          :class="{ 'is-active': skin.type === activeSkin?.type }"
          @click="selectSkin(skin.type)"
        >
          <span>{{ skin.name || '默认外观' }}</span>
          <em v-if="skin.homeLevel" class="skin-switch-lv">Lv.{{ skin.homeLevel }}</em>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { getImageUrl, handleImageFallback } from '../utils/env.js'

const props = defineProps({
  furniture: {
    type: Object,
    required: true
  },
  activeSkinType: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['update:activeSkinType', 'zoom'])

const missingImageUrl = getImageUrl('/ui/visibility-off.svg')
const directionIndex = ref(0)
const imageFailed = ref(false)

const quality = computed(() => {
  const value = Number(props.furniture?.quality) || 1
  return Math.min(5, Math.max(1, Math.floor(value)))
})

const placement = computed(() => props.furniture?.placement || null)

const activeSkin = computed(() => {
  const skins = props.furniture?.skins || []
  if (!skins.length) return null
  if (props.activeSkinType) {
    const matched = skins.find(s => s.type === props.activeSkinType)
    if (matched) return matched
  }
  return skins.find(s => s.isDefault) || skins[0]
})

const sceneViews = computed(() => {
  const views = activeSkin.value?.sceneViews
  return Array.isArray(views) ? views : []
})

const activeView = computed(() => {
  if (!sceneViews.value.length) return null
  return sceneViews.value[directionIndex.value % sceneViews.value.length] || sceneViews.value[0]
})

const hasBackView = computed(() => {
  const imgs = new Set(sceneViews.value.map(v => v.img).filter(Boolean))
  return imgs.size > 1
})

const isFlipped = computed(() => Number(activeView.value?.scaleX) < 0)

const buildItemImage = icon => {
  if (!icon) return ''
  return getImageUrl(`/BuildItem/${String(icon).replace(/\.(?:png|jpe?g|webp)$/i, '')}.webp`)
}

const currentImageUrl = computed(() => {
  if (activeView.value?.img) return getImageUrl(activeView.value.img)
  if (activeSkin.value?.image) return getImageUrl(activeSkin.value.image)
  if (activeSkin.value?.icon) return buildItemImage(activeSkin.value.icon)
  if (!activeSkin.value || activeSkin.value.isDefault) {
    if (props.furniture?.displayImage) return getImageUrl(props.furniture.displayImage)
    if (props.furniture?.displayIcon) return buildItemImage(props.furniture.displayIcon)
  }
  return ''
})

const isPlaceholder = computed(() => imageFailed.value || !currentImageUrl.value)

/**
 * 限制极小贴图（如 104×76 的 1×1 桌摆小菜）在展台中的最大拉伸倍率，避免糊成一团；
 * 大型建筑（> 240px）不受此上限影响，照常充满展台。
 */
const spriteMaxStyle = computed(() => {
  const nw = Number(activeView.value?.natW) || 0
  const nh = Number(activeView.value?.natH) || 0
  if (!nw || !nh) return {}
  if (Math.max(nw, nh) >= 220) return {}
  return {
    maxWidth: `min(84%, ${Math.round(nw * 1.9)}px)`,
    maxHeight: `min(100%, ${Math.round(nh * 1.9)}px)`
  }
})

const currentTitle = computed(() => {
  const base = props.furniture?.name || '家具预览'
  const skinName = activeSkin.value?.name
  return skinName && skinName !== '默认外观' && skinName !== base
    ? `${base} · ${skinName}`
    : base
})

const currentW = computed(() => Number(activeView.value?.w || placement.value?.w) || 1)
const currentH = computed(() => Number(activeView.value?.h || placement.value?.h) || 1)

const directionLabel = computed(() => {
  const total = sceneViews.value.length
  if (total <= 1) return '单朝向'
  const idx = directionIndex.value % total
  if (hasBackView.value) {
    const names = ['正面', '右面', '背面', '左面']
    return `${idx + 1}/${total} · ${names[idx] || `朝向${idx + 1}`}`
  }
  return idx === 0 ? '默认朝向' : '左右翻转'
})

const rotateButtonText = computed(() => {
  if (hasBackView.value) {
    return `旋转 ${(directionIndex.value % sceneViews.value.length) + 1}/${sceneViews.value.length}`
  }
  return '翻转'
})

const placementHintText = computed(() => {
  const p = placement.value
  if (!p) return ''
  if (p.isOnWall && !p.isOnFloor) return '可挂墙面'
  if (p.isTable) return '可作桌面承载小物'
  if (p.isOnTable && p.isOnFloor) return '可放地面 / 桌摆'
  if (p.isOnTable) return '桌摆饰品'
  if (p.isCollider === false) return '可穿过不挡路'
  return ''
})

const cycleDirection = () => {
  if (sceneViews.value.length <= 1) return
  directionIndex.value = (directionIndex.value + 1) % sceneViews.value.length
}

const selectSkin = skinType => {
  emit('update:activeSkinType', skinType)
}

const emitZoom = () => {
  if (!currentImageUrl.value || isPlaceholder.value) return
  emit('zoom', {
    url: currentImageUrl.value,
    title: currentTitle.value
  })
}

const handleSpriteClick = () => {
  emitZoom()
}

const handleImageError = event => {
  imageFailed.value = true
  event?.currentTarget?.classList.add('is-placeholder')
  handleImageFallback(event)
}

const handleImageLoad = event => {
  const src = String(event?.currentTarget?.getAttribute('src') || '')
  imageFailed.value = src.includes('/ui/visibility-off.svg')
}

let activePreloadRefs = []

const preloadSceneImages = views => {
  if (typeof Image === 'undefined' || !Array.isArray(views)) return
  const seen = new Set()
  const refs = []
  for (const view of views) {
    if (!view?.img) continue
    const url = getImageUrl(view.img)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    img.decode?.().catch(() => {})
    refs.push(img)
  }
  activePreloadRefs = refs
}

watch(
  () => [props.furniture?.id, props.activeSkinType],
  () => {
    directionIndex.value = 0
    imageFailed.value = false
    preloadSceneImages(sceneViews.value)
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  activePreloadRefs = []
})
</script>

<style scoped>
.furniture-showcase {
  margin-bottom: 14px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  background: var(--paper-soft, #eadcc3);
  box-shadow: 0 2px 8px rgba(43, 31, 21, 0.1);
}

.showcase-stage {
  position: relative;
  box-sizing: border-box;
  height: 306px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 42px 18px 42px;
  overflow: hidden;
  user-select: none;
}

.showcase-floating-actions {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 3;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.showcase-action-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(143, 115, 81, 0.5);
  background: rgba(247, 240, 224, 0.88);
  color: #3e2a14;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 1px 3px rgba(43, 31, 21, 0.12);
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.14s ease;
}

.showcase-action-btn:hover {
  background: #fbf4e4;
  border-color: rgba(168, 125, 52, 0.82);
}

.showcase-action-btn:active {
  transform: scale(0.96);
}

.showcase-btn-icon {
  width: 13px;
  height: 13px;
  flex-shrink: 0;
}

.stage-plain-viewport {
  width: 100%;
  height: 222px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.showcase-sprite {
  display: block;
  width: auto;
  height: auto;
  max-width: min(86%, 440px);
  max-height: 100%;
  object-fit: contain;
  filter: drop-shadow(0 8px 12px rgba(43, 31, 21, 0.24));
}

.showcase-sprite.is-zoomable {
  cursor: zoom-in;
}

.showcase-sprite.is-flipped {
  transform: scaleX(-1);
}

.showcase-sprite.is-placeholder {
  width: 56px;
  height: 56px;
  padding: 14px;
  border-radius: 6px;
  background: rgba(66, 51, 38, 0.72);
  filter: none;
  opacity: 0.76;
  cursor: default;
}

/* 底部信息角标（柔和羊皮纸质感，不抢主体） */
.showcase-hud-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  box-sizing: border-box;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 12px 10px;
  pointer-events: none;
}

.showcase-hud-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.showcase-hud-group--right {
  justify-content: flex-end;
  margin-left: auto;
}

.hud-chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(247, 240, 224, 0.86);
  border: 1px solid rgba(143, 115, 81, 0.42);
  color: #4a351e;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.45;
  white-space: nowrap;
}

/* 多外观切换条 */
.showcase-skins-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
  background: var(--paper-soft, #eadcc3);
  border-top: 1px solid var(--border-soft, rgba(143, 115, 81, 0.4));
}

.showcase-skins-label {
  flex-shrink: 0;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
}

.showcase-skins-list {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.skin-switch-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.48));
  background: rgba(114, 86, 52, 0.08);
  color: var(--text-main, #3e2a14);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.skin-switch-chip:hover {
  border-color: rgba(168, 125, 52, 0.78);
  background: rgba(168, 125, 52, 0.14);
}

.skin-switch-chip.is-active {
  background: #423326;
  border-color: #423326;
  color: #efe0bf;
}

.skin-switch-lv {
  font-style: normal;
  font-size: 10px;
  padding: 0 4px;
  border-radius: 4px;
  background: rgba(143, 115, 81, 0.22);
  color: inherit;
}

.skin-switch-chip.is-active .skin-switch-lv {
  background: rgba(239, 224, 191, 0.22);
}

/* 暗色模式适配 */
.dark-mode .furniture-showcase,
.dark-theme .furniture-showcase {
  background: var(--paper-soft);
  border-color: rgba(164, 130, 86, 0.34);
}

.dark-mode .showcase-stage,
.dark-theme .showcase-stage {
  background: rgba(28, 19, 12, 0.78) !important;
}

.dark-mode .showcase-action-btn,
.dark-theme .showcase-action-btn,
.dark-mode .hud-chip,
.dark-theme .hud-chip {
  background: rgba(45, 33, 21, 0.88);
  border-color: rgba(196, 160, 102, 0.38);
  color: #efe0bf;
}

.dark-mode .showcase-action-btn:hover,
.dark-theme .showcase-action-btn:hover {
  background: rgba(62, 46, 29, 0.94);
  border-color: rgba(218, 178, 106, 0.72);
}

.dark-mode .showcase-skins-bar,
.dark-theme .showcase-skins-bar {
  background: var(--paper-soft);
  border-top-color: rgba(164, 130, 86, 0.3);
}

.dark-mode .skin-switch-chip,
.dark-theme .skin-switch-chip {
  background: rgba(255, 240, 212, 0.06);
  border-color: rgba(182, 146, 98, 0.34);
  color: var(--text-main);
}

.dark-mode .skin-switch-chip.is-active,
.dark-theme .skin-switch-chip.is-active {
  background: #efe0bf;
  border-color: #efe0bf;
  color: #261b12;
}

@media (max-width: 640px) {
  .showcase-stage {
    height: 266px;
    padding: 40px 12px 38px;
  }

  .stage-plain-viewport {
    height: 188px;
  }

  .showcase-sprite {
    max-height: 100%;
  }

  .showcase-action-btn {
    height: 26px;
    padding: 0 8px;
    font-size: 11px;
  }

  .hud-chip {
    font-size: 10.5px;
    padding: 2px 7px;
  }
}
</style>
