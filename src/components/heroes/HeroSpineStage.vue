<template>
  <div ref="stageRef" class="hero-spine-stage" :class="{ 'is-ready': isReady, 'is-failed': failed, 'is-compact': compact }">
    <!-- 画布与静态兜底图同框叠放：加载期间稳住位置，第一帧 WebGL 同步绘制完成后交叉淡出，消除闪白与跳动 -->
    <div ref="wrapRef" class="hero-spine-canvas-wrap" @click="triggerTapReaction" @contextmenu.prevent>
      <img
        v-if="fallbackImage"
        :src="getImageUrl(fallbackImage)"
        :alt="alt"
        class="hero-spine-fallback"
        :class="{ 'is-hidden': isReady && !failed }"
        @error="$emit('fallback-error', $event)"
      />
      <canvas
        v-if="!failed"
        :key="canvasKey"
        ref="canvasRef"
        class="hero-spine-canvas"
        :aria-label="alt"
        role="img"
      />
      <!-- 画布脚下半透明站名水印（截图/录屏自带出处，不遮挡人物主体） -->
      <img
        v-if="isReady && !failed"
        :src="getImageUrl('/ui/logo.webp')"
        alt=""
        aria-hidden="true"
        class="hero-spine-watermark"
        draggable="false"
      />
    </div>

    <!-- 动作切换条：始终预留固定槽位高度，避免 isReady 瞬间把画布挤矮导致移动端变形与跳动 -->
    <div class="hero-spine-actions-slot" @click.stop>
      <div v-if="isReady && !failed && quickButtons.length > 0" class="hero-spine-actions">
        <button
          v-for="act in quickButtons"
          :key="act.key"
          type="button"
          class="spine-action-pill"
          :class="{ active: activeAnimName === act.anim }"
          @click="playAction(act)"
        >{{ act.label }}</button>

        <div v-if="totalAnimCount > quickButtons.length" class="spine-more-wrap">
          <button
            type="button"
            class="spine-action-pill spine-more-btn"
            :class="{ active: isExtraAnimActive || menuOpen }"
            :aria-expanded="menuOpen"
            aria-haspopup="listbox"
            @click="toggleMenu"
          >
            <span>{{ moreButtonLabel }}</span>
            <span class="spine-more-caret" :class="{ open: menuOpen }" aria-hidden="true">▾</span>
          </button>

          <div v-if="menuOpen" class="spine-anim-popover" role="listbox" @click.stop>
            <div class="spine-anim-popover-head">
              <span>全部动作（{{ totalAnimCount }}）</span>
              <button type="button" class="spine-anim-close" aria-label="关闭动作列表" @click="menuOpen = false">×</button>
            </div>
            <div class="spine-anim-popover-body">
              <div v-for="group in animGroups" :key="group.key" class="spine-anim-group">
                <div class="spine-anim-group-title">{{ group.title }}</div>
                <div class="spine-anim-grid">
                  <button
                    v-for="item in group.items"
                    :key="item.anim"
                    type="button"
                    role="option"
                    :aria-selected="activeAnimName === item.anim"
                    class="spine-anim-item"
                    :class="{ active: activeAnimName === item.anim }"
                    :title="item.anim"
                    @click="selectFromMenu(item)"
                  >{{ item.label }}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          class="spine-action-pill spine-speed-btn"
          :class="{ active: playbackSpeed < 1 }"
          :title="playbackSpeed < 1 ? '当前 0.5× 慢放，点击恢复 1× 原速' : '当前 1× 原速，点击切换 0.5× 慢放'"
          :aria-pressed="playbackSpeed < 1"
          @click="toggleSpeed"
        >{{ playbackSpeed < 1 ? '0.5×' : '1×' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createSpineScene } from '../../utils/gachaSpinePlayer.js'
import { getCanvasBufferSize } from '../../utils/gachaRenderShared.js'
import { getImageUrl } from '../../utils/env.js'
import { buildHeroSpineActions } from '../../utils/heroSpineAnimations.js'

const props = defineProps({
  bundleUrl: {
    type: String,
    required: true
  },
  skinName: {
    type: String,
    default: 'default'
  },
  fallbackImage: {
    type: String,
    default: ''
  },
  alt: {
    type: String,
    default: '角色动态模型'
  },
  compact: {
    type: Boolean,
    default: false
  }
})

defineEmits(['fallback-error'])

const stageRef = ref(null)
const wrapRef = ref(null)
const canvasRef = ref(null)
const canvasKey = ref(0)
const isReady = ref(false)
const failed = ref(false)
const quickButtons = ref([])
const animGroups = ref([])
const totalAnimCount = ref(0)
const defaultIdleAnim = ref('idle_front')
const activeAnimName = ref('')
const menuOpen = ref(false)
const playbackSpeed = ref(1)

const DEFAULT_SHORT_PAUSE_MS = 550

let sceneInstance = null
let resizeObserver = null
let loopDelayTimer = 0
let actionPlaySeq = 0
let loadSeq = 0
let isUnmounted = false

const activeExtraItem = computed(() => {
  if (!activeAnimName.value) return null
  if (quickButtons.value.some(b => b.anim === activeAnimName.value)) return null
  for (const g of animGroups.value) {
    const found = g.items.find(i => i.anim === activeAnimName.value)
    if (found) return found
  }
  return null
})

const isExtraAnimActive = computed(() => Boolean(activeExtraItem.value))

const moreButtonLabel = computed(() => {
  if (activeExtraItem.value) return activeExtraItem.value.label
  return `更多(${totalAnimCount.value})`
})

function clearLoopTimer() {
  if (loopDelayTimer) {
    clearTimeout(loopDelayTimer)
    loopDelayTimer = 0
  }
}

function disposeScene({ dropContext = false } = {}) {
  clearLoopTimer()
  actionPlaySeq++
  if (sceneInstance) {
    try { sceneInstance.dispose() } catch { /* 忽略 */ }
    if (dropContext) {
      try { sceneInstance.dropContext?.() } catch { /* 忽略 */ }
    }
    sceneInstance = null
  }
}

function findActionByAnim(animName) {
  for (const g of animGroups.value) {
    const found = g.items.find(i => i.anim === animName)
    if (found) return found
  }
  return quickButtons.value.find(b => b.anim === animName) || null
}

function toggleSpeed() {
  playbackSpeed.value = playbackSpeed.value < 1 ? 1 : 0.5
  sceneInstance?.setTimeScale?.('hero', playbackSpeed.value)
}

function playAction(act, { oneShot = false } = {}) {
  if (!sceneInstance || !act?.anim) return
  clearLoopTimer()
  const playSeq = ++actionPlaySeq
  const prevAnim = activeAnimName.value || defaultIdleAnim.value
  activeAnimName.value = act.anim
  // 切换动作时按目标动作真实包围盒平滑跟拍，防止浮空/跳跃/大特效裁掉头顶
  sceneInstance.fitToAnimation?.('hero', act.anim)
  sceneInstance.setTimeScale?.('hero', playbackSpeed.value)

  // 点击画布戳小人：播一次互动动作后自动回到先前动作
  if (oneShot) {
    sceneInstance.play('hero', act.anim, {
      loop: false,
      onComplete: () => {
        if (!sceneInstance || playSeq !== actionPlaySeq) return
        const prevAct = findActionByAnim(prevAnim) || { anim: defaultIdleAnim.value, loop: true }
        playAction(prevAct)
      }
    })
    return
  }

  // 持续类动作（待机/行走/奔跑/挖矿/舞蹈等）无缝循环
  if (act.loop) {
    sceneInstance.play('hero', act.anim, { loop: true })
    return
  }

  // 单次类动作（攻击/技能/受击/胜利/休闲小动作/眨眼等）：播完一遍后短暂停顿再重播，
  // 既不自动跳回待机，又避免 0 间隔连环鬼畜
  const pauseMs = Number(act.pauseMs) > 0 ? Number(act.pauseMs) : DEFAULT_SHORT_PAUSE_MS
  const playOnceThenPause = () => {
    if (!sceneInstance || playSeq !== actionPlaySeq) return
    sceneInstance.play('hero', act.anim, {
      loop: false,
      onComplete: () => {
        if (!sceneInstance || playSeq !== actionPlaySeq) return
        clearLoopTimer()
        loopDelayTimer = setTimeout(() => {
          loopDelayTimer = 0
          playOnceThenPause()
        }, pauseMs)
      }
    })
  }
  playOnceThenPause()
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value
}

function selectFromMenu(item) {
  playAction(item)
  menuOpen.value = false
}

function triggerTapReaction() {
  if (menuOpen.value) {
    menuOpen.value = false
    return
  }
  if (!isReady.value || failed.value) return
  const candidate = quickButtons.value.find(a => a.key === 'attack')
    || quickButtons.value.find(a => a.key === 'skill')
    || quickButtons.value.find(a => a.key === 'win')
  if (candidate) playAction(candidate, { oneShot: true })
}

function handleDocumentClick(event) {
  if (!menuOpen.value) return
  if (stageRef.value && !stageRef.value.contains(event.target)) {
    menuOpen.value = false
  }
}

async function mountSpine() {
  const seq = ++loadSeq
  // 切换骨骼/皮肤时复用了同一个 <canvas>，只释放旧场景纹理与渲染器，绝不调用 dropContext()
  // （WEBGL_lose_context.loseContext 会永久杀掉该画布的 WebGL 上下文，导致切换后白屏与哭脸图标）
  disposeScene({ dropContext: false })
  isReady.value = false
  failed.value = false
  menuOpen.value = false
  playbackSpeed.value = 1
  quickButtons.value = []
  animGroups.value = []
  totalAnimCount.value = 0
  activeAnimName.value = ''

  await nextTick()
  if (seq !== loadSeq) return
  let canvas = canvasRef.value
  if (!canvas || !props.bundleUrl) {
    failed.value = true
    return
  }

  // 若系统/显卡曾导致上下文丢失，换一枚全新的 <canvas> 再初始化
  const existingGl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true })
  if (existingGl && existingGl.isContextLost()) {
    canvasKey.value++
    await nextTick()
    if (seq !== loadSeq) return
    canvas = canvasRef.value
    if (!canvas) {
      failed.value = true
      return
    }
  } else if (existingGl) {
    existingGl.clearColor(0, 0, 0, 0)
    existingGl.clear(existingGl.COLOR_BUFFER_BIT)
  }

  try {
    const { width, height } = getCanvasBufferSize(canvas)
    canvas.width = width || 560
    canvas.height = height || 520

    const scene = await createSpineScene(
      canvas,
      [{
        key: 'hero',
        bundle: getImageUrl(props.bundleUrl),
        skin: props.skinName || 'default',
        premultiply: true
      }],
      {
        fit: 'bounds',
        initialAnimation: 'idle_front',
        padding: 1.1,
        pad: 1
      }
    )

    if (seq !== loadSeq) {
      scene.dispose()
      // 仅在组件已卸载时才丢弃上下文，避免误杀同一画布上正在加载的新场景
      if (isUnmounted) scene.dropContext?.()
      return
    }

    sceneInstance = scene
    const anims = scene.getAnimations?.('hero') || []
    const catalog = buildHeroSpineActions(anims)
    quickButtons.value = catalog.quick
    animGroups.value = catalog.groups
    totalAnimCount.value = catalog.totalCount
    defaultIdleAnim.value = catalog.defaultIdle

    const initial = catalog.quick[0]
    if (initial) {
      scene.fitToAnimation?.('hero', initial.anim, { instant: true })
      scene.play('hero', initial.anim, { loop: true })
      activeAnimName.value = initial.anim
    }
    // 同步完成首帧渲染并确保缓冲区尺寸与当前显示区等比，再显现画布，杜绝切换闪白
    scene.syncSize?.()
    scene.renderNow?.()
    isReady.value = true
  } catch (err) {
    if (seq !== loadSeq) return
    console.warn('[HeroSpineStage] 动态骨骼加载失败，已自动降级静态模型图:', err)
    failed.value = true
  }
}

watch(() => [props.bundleUrl, props.skinName], () => {
  mountSpine()
}, { immediate: true })

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  if (typeof ResizeObserver !== 'undefined' && wrapRef.value) {
    resizeObserver = new ResizeObserver(() => {
      sceneInstance?.syncSize?.()
    })
    resizeObserver.observe(wrapRef.value)
  }
})

onBeforeUnmount(() => {
  isUnmounted = true
  document.removeEventListener('click', handleDocumentClick)
  resizeObserver?.disconnect()
  resizeObserver = null
  loadSeq++
  disposeScene({ dropContext: true })
})
</script>

<style scoped>
.hero-spine-stage {
  position: relative;
  width: 100%;
  height: 316px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  user-select: none;
}

.hero-spine-stage.is-compact {
  height: 100%;
}

.hero-spine-canvas-wrap {
  position: relative;
  width: 100%;
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.hero-spine-fallback {
  position: absolute;
  inset: 0;
  margin: auto;
  max-height: 88%;
  max-width: 84%;
  object-fit: contain;
  pointer-events: none;
  opacity: 1;
  transition: opacity 0.14s ease;
}

.hero-spine-fallback.is-hidden {
  opacity: 0;
}

.hero-spine-canvas {
  width: 100%;
  height: 100%;
  display: block;
  opacity: 0;
  transition: opacity 0.14s ease;
}

.hero-spine-stage.is-ready .hero-spine-canvas {
  opacity: 1;
}

/* 脚下水印：与静态方案二位置/大小/透明度一致，截图录屏自带出处 */
.hero-spine-watermark {
  position: absolute;
  left: 50%;
  bottom: 8px;
  transform: translateX(-50%);
  width: clamp(82px, 24%, 116px);
  height: auto;
  opacity: 0.34;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
  filter: drop-shadow(0 1px 2px rgba(43, 31, 21, 0.14));
}

.hero-spine-actions-slot {
  position: relative;
  flex: 0 0 auto;
  width: 100%;
  min-height: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 6;
  padding-top: 2px;
}

.hero-spine-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 5px;
}

.spine-action-pill {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid rgba(138, 106, 68, 0.42);
  background: rgba(242, 233, 214, 0.92);
  color: var(--text-muted, #6b5134);
  font-family: var(--font-ui);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.spine-action-pill:hover {
  border-color: var(--accent-ink, #557574);
  color: var(--text-main, #3e2a14);
}

.spine-action-pill.active {
  background: var(--wood-soft, #463424);
  border-color: rgba(186, 148, 92, 0.65);
  color: #f4e6cb;
}

.spine-more-wrap {
  position: static;
}

.spine-more-caret {
  font-size: 10px;
  transition: transform 0.15s ease;
}

.spine-more-caret.open {
  transform: rotate(180deg);
}

.spine-speed-btn {
  min-width: 34px;
  justify-content: center;
  font-variant-numeric: tabular-nums;
}

.spine-anim-popover {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  transform: translateX(-50%);
  width: min(320px, calc(100vw - 40px));
  max-height: 236px;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  border: 1px solid rgba(138, 106, 68, 0.48);
  background: rgba(247, 240, 226, 0.98);
  box-shadow: 0 12px 28px rgba(42, 28, 15, 0.22);
  backdrop-filter: blur(8px);
  overflow: hidden;
  z-index: 20;
}

.spine-anim-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 11px;
  border-bottom: 1px solid rgba(138, 106, 68, 0.22);
  font-family: var(--font-ui);
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
}

.spine-anim-close {
  border: none;
  background: transparent;
  color: var(--text-muted, #6b5134);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  padding: 0 2px;
}

.spine-anim-popover-body {
  overflow-y: auto;
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.spine-anim-group-title {
  font-family: var(--font-ui);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted, #7a6042);
  margin-bottom: 4px;
}

.spine-anim-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.spine-anim-item {
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px solid rgba(138, 106, 68, 0.28);
  background: rgba(255, 251, 242, 0.9);
  color: var(--text-main, #46321d);
  font-family: var(--font-ui);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.3;
  cursor: pointer;
  transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
}

.spine-anim-item:hover {
  border-color: var(--accent-ink, #557574);
  background: rgba(85, 117, 116, 0.1);
}

.spine-anim-item.active {
  background: var(--wood-soft, #463424);
  border-color: rgba(186, 148, 92, 0.72);
  color: #f6e8ce;
}

@media (max-width: 520px) {
  .hero-spine-stage {
    height: 300px;
  }

  .hero-spine-actions {
    gap: 4px;
  }

  .spine-action-pill {
    padding: 3px 7px;
    font-size: 11px;
  }
}

.dark-mode .spine-action-pill,
.dark-theme .spine-action-pill {
  background: rgba(44, 32, 21, 0.9);
  border-color: rgba(168, 132, 82, 0.38);
  color: #d6c3a4;
}

.dark-mode .spine-action-pill.active,
.dark-theme .spine-action-pill.active {
  background: rgba(186, 148, 92, 0.28);
  border-color: rgba(226, 186, 118, 0.72);
  color: #f8ebd2;
}

.dark-mode .spine-anim-popover,
.dark-theme .spine-anim-popover {
  background: rgba(33, 25, 18, 0.97);
  border-color: rgba(168, 132, 82, 0.42);
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48);
}

.dark-mode .spine-anim-popover-head,
.dark-theme .spine-anim-popover-head {
  color: #efe1c6;
  border-bottom-color: rgba(168, 132, 82, 0.22);
}

.dark-mode .spine-anim-group-title,
.dark-theme .spine-anim-group-title {
  color: #b79f7b;
}

.dark-mode .spine-anim-item,
.dark-theme .spine-anim-item {
  background: rgba(52, 39, 27, 0.85);
  border-color: rgba(168, 132, 82, 0.3);
  color: #dfd0b4;
}

.dark-mode .spine-anim-item.active,
.dark-theme .spine-anim-item.active {
  background: rgba(186, 148, 92, 0.34);
  border-color: rgba(226, 186, 118, 0.78);
  color: #fff3da;
}
</style>
