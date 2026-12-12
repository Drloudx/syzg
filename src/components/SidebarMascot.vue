<template>
  <div ref="host" class="sidebar-mascot" :data-character="active.id" :data-rigged="hasMascotRig(active.id) ? 'true' : null" :aria-busy="loading" :style="{ '--mascot-play-state': playing ? 'running' : 'paused' }">
    <!-- Trusted, repository-owned SVG; no runtime markup or original PNG download. -->
    <div class="mascot-art" :data-action="currentAction" :data-hero="active.id" :data-rigged="hasMascotRig(active.id) ? 'true' : null" aria-hidden="true">
      <div v-if="hasMascotRig(active.id) && artwork" class="mascot-drawing"><MascotScene :key="active.id" :character="active.id" :action="currentAction" :playing="playing" :paused="paused" :reduced-motion="reducedMotion" @state="hilState = $event" /></div>
      <div v-else class="mascot-drawing" v-html="artwork"></div>
      <span v-if="currentAction === 'think' && !reducedMotion && (!hasMascotRig(active.id) || (hilState.action === 'think' && hilState.stage === 'loop'))" class="mascot-thought-bubble">?</span>
    </div>
    <div class="mascot-controls">
      <div class="mascot-caption" aria-hidden="true">
        <span class="mascot-caption-name">{{ active.name }}</span>
        <span class="mascot-caption-sep">·</span>
        <span class="mascot-caption-status">{{ paused ? '已暂停' : concreteActionName }}</span>
      </div>
      <UiButton
        ref="switchButton"
        class="mascot-control mascot-switch"
        variant="ghost" size="sm" type="button"
        :disabled="loading"
        aria-label="选择吉祥物角色与设置"
        aria-haspopup="dialog"
        :aria-expanded="pickerOpen"
        aria-controls="mascot-character-picker"
        :title="`当前：${active.name} · ${actionName}；选择吉祥物与动作`"
        @click="pickerOpen = !pickerOpen"
      >
        <span>{{ loading ? '加载中' : '切换角色' }}</span>
        <i v-if="!loading" class="mascot-chevron" :class="{ 'is-open': pickerOpen }" aria-hidden="true"></i>
      </UiButton>
    </div>
    <span class="mascot-announcement" role="status">{{ loadFailed ? '角色加载失败，请重试' : `当前吉祥物：${active.name}` }}</span>
    <UiPopover
      v-model:visible="pickerOpen"
      id="mascot-character-picker"
      :anchor="switchButton?.$el"
      title="选择吉祥物"
    >
      <template #heading-actions v-if="batchCount > 1">
        <nav class="mascot-batch-controls" aria-label="切换吉祥物批次">
          <UiButton variant="ghost" size="sm" :disabled="batch === 0 || loading" aria-label="上一批角色" @click="batch--"><span class="mascot-batch-arrow" aria-hidden="true">‹</span>上一批</UiButton>
          <span class="mascot-batch-position" aria-live="polite">{{ batch + 1 }} / {{ batchCount }}</span>
          <UiButton variant="ghost" size="sm" :disabled="batch >= batchCount - 1 || loading" aria-label="下一批角色" @click="batch++">下一批<span class="mascot-batch-arrow" aria-hidden="true">›</span></UiButton>
        </nav>
      </template>
      <div class="mascot-options">
        <UiButton
          v-for="character in batchCharacters"
          :key="character.id"
          class="mascot-option"
          :variant="active.id === character.id ? 'secondary' : 'ghost'"
          size="sm" type="button"
          :aria-label="`选择${character.name}`"
          :aria-pressed="active.id === character.id"
          :data-character-option="character.id"
          :disabled="loading"
          @click="loadCharacter(character, true)"
        >
          <span v-if="hasMascotRig(character.id) && previews[character.id]" class="mascot-option-art" aria-hidden="true"><MascotScene :character="character.id" preview /></span>
          <span v-else-if="previews[character.id]" class="mascot-option-art" aria-hidden="true" v-html="previews[character.id]"></span>
          <span v-else class="mascot-option-art mascot-preview-placeholder" aria-hidden="true">{{ previewErrors[character.id] ? '点击重试' : '加载中' }}</span>
          <span class="mascot-option-name">{{ character.name }}</span>
        </UiButton>
      </div>

      <!-- 弹窗底部整合工具栏：动作切换与动画开关 -->
      <div v-if="!reducedMotion" class="mascot-footer-settings">
        <div class="mascot-action-bar">
          <span class="mascot-setting-label">动作：</span>
          <div class="mascot-action-chips">
            <button
              v-for="entry in availableActions"
              :key="entry.id"
              type="button"
              class="mascot-action-chip"
              :class="{ 'is-active': selectedAction === entry.id }"
              :aria-pressed="selectedAction === entry.id"
              :title="entry.detail"
              @click="selectAction(entry.id)"
            >
              {{ entry.name }}
            </button>
          </div>
        </div>

        <button
          type="button"
          class="mascot-motion-btn"
          :class="{ 'is-paused': paused }"
          :aria-pressed="paused"
          :title="paused ? '播放动画' : '暂停动画'"
          @click="togglePaused"
        >
          <span class="mascot-motion-icon">{{ paused ? '▶' : '⏸' }}</span>
          <span>{{ paused ? '播放' : '暂停' }}</span>
        </button>
      </div>

      <div v-if="loadFailed" class="mascot-picker-error" role="alert">
        <span>角色加载失败，请重试</span>
        <UiButton variant="ghost" size="sm" @click="loadCharacter(requested, true)">重试</UiButton>
      </div>
    </UiPopover>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { UiButton, UiPopover } from './ui/index.js'
import { MASCOTS } from '../config/mascots.js'
import { loadMascotArtwork } from '../utils/mascotArtwork.js'
import MascotScene from './mascot/MascotScene.vue'
import { hasMascotRig } from './mascot/mascotModels.js'
import '../assets/mascot/idle.css'
import '../assets/mascot/actions.css'

const host = ref(null)
const switchButton = ref(null)
const actionButton = ref(null)
const actionPickerOpen = ref(false)
const route = useRoute()
const pickerOpen = ref(false)
const batchSize = 7
const batch = ref(0)
const batchCount = Math.ceil(MASCOTS.length / batchSize)
const batchCharacters = computed(() => MASCOTS.slice(batch.value * batchSize, (batch.value + 1) * batchSize))
const previews = ref({})
const previewErrors = ref({})
const paused = ref(false)
const selectedAction = ref('random')
const currentAction = ref('idle')
const hilState = ref({ action: 'idle', stage: 'loop' })
const actions = [
  { id: 'random', name: '随机', detail: '轮播切换 · 1~3分钟随机动作' },
  { id: 'idle', name: '待机', detail: '呼吸 · 眨眼' },
  { id: 'think', name: '思考', detail: '抬手托腮 · 偏头' },
  { id: 'swing', name: '秋千', detail: '握绳轻荡 · 晃脚' },
  { id: 'fish', name: '钓鱼', detail: '看漂 · 收线提竿' }
]

// 各动作随机配置（权重与随机持续时间范围/秒，每个动作至少 1 分钟左右）
const ACTION_RANDOM_CONFIGS = {
  idle: { minSec: 60, maxSec: 120, weight: 3 },
  think: { minSec: 50, maxSec: 90, weight: 2 },
  swing: { minSec: 60, maxSec: 150, weight: 2.5 },
  fish: { minSec: 75, maxSec: 180, weight: 2.5 }
}

const actionName = computed(() => actions.find(entry => entry.id === selectedAction.value)?.name || '随机')
const concreteActionName = computed(() => actions.find(entry => entry.id === currentAction.value)?.name || '待机')
const reducedMotion = ref(false)
const inView = ref(false)
const pageVisible = ref(false)
const playing = computed(() => !paused.value && !reducedMotion.value && inView.value && pageVisible.value)
const preferenceKey = 'mitora-mascot-paused'
const characterKey = 'sidebar-mascot-character'
const actionKey = 'sidebar-mascot-action'
const active = ref(MASCOTS[0])
// Only hand-checked articulated models expose the full choreography. A portrait
// remains idle until its limbs and props have been individually verified.
const availableActions = computed(() => {
  if (hasMascotRig(active.value.id)) {
    return actions
  }
  const idleEntry = actions.find(a => a.id === 'idle') || { id: 'idle', name: '待机' }
  return [{ ...idleEntry, detail: '轻呼吸' }]
})
const artwork = ref('')
const loading = ref(false)
const loadFailed = ref(false)
let requested = MASCOTS[0]
let loadOperation = 0
let artworkRequest
let previewRequest
let observer
let motionPreference
let randomTimer = null

function clearRandomTimer() {
  if (randomTimer) {
    clearTimeout(randomTimer)
    randomTimer = null
  }
}

function getRandomDuration(actId) {
  const cfg = ACTION_RANDOM_CONFIGS[actId] || { minSec: 60, maxSec: 120 }
  const sec = cfg.minSec + Math.random() * (cfg.maxSec - cfg.minSec)
  return Math.round(sec * 1000)
}

function pickNextRandomAction(current) {
  const pool = ['idle', 'think', 'swing', 'fish'].filter(id => id !== current)
  const totalWeight = pool.reduce((sum, id) => sum + (ACTION_RANDOM_CONFIGS[id]?.weight || 1), 0)
  let roll = Math.random() * totalWeight
  for (const id of pool) {
    const w = ACTION_RANDOM_CONFIGS[id]?.weight || 1
    if (roll <= w) return id
    roll -= w
  }
  return pool[Math.floor(Math.random() * pool.length)] || 'idle'
}

function scheduleNextRandomAction() {
  clearRandomTimer()
  if (selectedAction.value !== 'random' || !playing.value || !hasMascotRig(active.value.id)) {
    return
  }
  const durationMs = getRandomDuration(currentAction.value)
  randomTimer = setTimeout(() => {
    if (selectedAction.value === 'random' && playing.value && hasMascotRig(active.value.id)) {
      currentAction.value = pickNextRandomAction(currentAction.value)
      scheduleNextRandomAction()
    }
  }, durationMs)
}

async function loadCharacter(character, closePicker = false) {
  const operation = ++loadOperation
  artworkRequest?.abort()
  artworkRequest = new AbortController()
  requested = character
  loading.value = true
  loadFailed.value = false
  try {
    const svg = await loadMascotArtwork(character, artworkRequest.signal)
    if (operation !== loadOperation) return
    artwork.value = svg
    previews.value[character.id] = svg
    active.value = character
    if (!hasMascotRig(character.id) && selectedAction.value !== 'idle') {
      selectedAction.value = 'idle'
      currentAction.value = 'idle'
      clearRandomTimer()
      try { localStorage.setItem(actionKey, 'idle') } catch { /* Session fallback remains available. */ }
    } else if (hasMascotRig(character.id)) {
      if (selectedAction.value === 'random') {
        scheduleNextRandomAction()
      } else {
        currentAction.value = selectedAction.value
      }
    }
    actionPickerOpen.value = false
    if (closePicker) {
      pickerOpen.value = false
    }
    try { localStorage.setItem(characterKey, character.id) } catch { /* Session switching still works without storage. */ }
  } catch {
    if (operation === loadOperation) loadFailed.value = true
  } finally {
    if (operation === loadOperation) loading.value = false
  }
  if (closePicker && !loadFailed.value && operation === loadOperation) {
    await nextTick()
    switchButton.value?.$el?.focus({ preventScroll: true })
  }
}

watch(pickerOpen, open => {
  if (open) batch.value = Math.floor(MASCOTS.findIndex(character => character.id === active.value.id) / batchSize)
}, { flush: 'sync' })
watch([pickerOpen, batch], async ([open]) => {
  previewRequest?.abort()
  if (!open) return
  actionPickerOpen.value = false
  const controller = new AbortController()
  previewRequest = controller
  await Promise.allSettled(batchCharacters.value.map(async character => {
    if (previews.value[character.id]) return
    previewErrors.value[character.id] = false
    try {
      const svg = await loadMascotArtwork(character, controller.signal)
      if (!controller.signal.aborted) previews.value[character.id] = svg
    } catch {
      if (!controller.signal.aborted) previewErrors.value[character.id] = true
    }
  }))
})
watch(() => route.fullPath, () => { pickerOpen.value = false; actionPickerOpen.value = false })
watch(reducedMotion, reduced => { if (reduced) actionPickerOpen.value = false })
watch(playing, isPlaying => {
  if (isPlaying) {
    if (selectedAction.value === 'random' && hasMascotRig(active.value.id)) {
      scheduleNextRandomAction()
    }
  } else {
    clearRandomTimer()
  }
})

function updateVisibility() { pageVisible.value = !document.hidden }
function updateMotionPreference() { reducedMotion.value = motionPreference.matches }
function togglePaused() {
  paused.value = !paused.value
  try { localStorage.setItem(preferenceKey, String(paused.value)) } catch { /* Private browsing may disable storage. */ }
}
async function selectAction(id) {
  if (!availableActions.value.some(entry => entry.id === id)) return
  selectedAction.value = id
  actionPickerOpen.value = false
  clearRandomTimer()
  if (id === 'random') {
    if (hasMascotRig(active.value.id)) {
      currentAction.value = pickNextRandomAction(currentAction.value)
      scheduleNextRandomAction()
    } else {
      currentAction.value = 'idle'
    }
  } else {
    currentAction.value = id
  }
  try { localStorage.setItem(actionKey, selectedAction.value) } catch { /* Keep the session choice. */ }
  await nextTick()
  actionButton.value?.$el?.focus({ preventScroll: true })
}

onMounted(() => {
  try { paused.value = localStorage.getItem(preferenceKey) === 'true' } catch { /* Animation controls remain usable without storage. */ }
  try {
    const saved = localStorage.getItem(actionKey)
    if (saved && actions.some(entry => entry.id === saved)) {
      selectedAction.value = saved === 'hop' ? 'think' : saved
    } else {
      selectedAction.value = 'random'
    }
  } catch {
    selectedAction.value = 'random'
  }
  if (selectedAction.value === 'random') {
    currentAction.value = 'idle'
  } else {
    currentAction.value = selectedAction.value
  }
  let initial = MASCOTS[0]
  try { initial = MASCOTS.find(entry => entry.id === localStorage.getItem(characterKey)) || initial } catch { /* Use the default character. */ }
  loadCharacter(initial)
  updateVisibility()
  document.addEventListener('visibilitychange', updateVisibility)
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  updateMotionPreference()
  motionPreference.addEventListener('change', updateMotionPreference)
  observer = new IntersectionObserver(([entry]) => { inView.value = entry.isIntersecting && entry.intersectionRatio > 0 })
  observer.observe(host.value)
})

onBeforeUnmount(() => {
  clearRandomTimer()
  loadOperation += 1
  artworkRequest?.abort()
  previewRequest?.abort()
  observer?.disconnect()
  document.removeEventListener('visibilitychange', updateVisibility)
  motionPreference?.removeEventListener('change', updateMotionPreference)
})
</script>

<style scoped>
.sidebar-mascot {
  width: 100%;
  max-width: 100%;
  flex: 0 0 auto;
  align-self: stretch;
  margin-top: auto;
  padding-top: 10px;
  border-top: 1px dashed rgba(132, 100, 58, 0.28);
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}
.dark-mode .sidebar-mascot {
  border-top-color: rgba(168, 132, 82, 0.24);
}
.mascot-art {
  position: relative;
  width: 192px;
  max-width: 100%;
  aspect-ratio: 4 / 5;
  contain: layout paint;
}
.mascot-drawing { width: 100%; height: 100%; }
.mascot-art :deep(svg) {
  display: block;
  width: 100%;
  height: 100%;
}
.mascot-controls {
  width: 100%;
  align-self: stretch;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
  min-height: 28px;
  box-sizing: border-box;
}
.mascot-caption {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  pointer-events: none;
}
.mascot-caption-name {
  font-size: 12.5px;
  font-weight: 700;
  color: #3e2a14;
  overflow: hidden;
  text-overflow: ellipsis;
}
.mascot-caption-sep {
  font-size: 11px;
  color: rgba(122, 94, 62, 0.7);
  flex-shrink: 0;
}
.mascot-caption-status {
  font-size: 11.5px;
  font-weight: 600;
  color: #765a3a;
  flex-shrink: 0;
}
.dark-mode .mascot-caption-name {
  color: #efe0c2;
}
.dark-mode .mascot-caption-sep {
  color: rgba(186, 160, 122, 0.6);
}
.dark-mode .mascot-caption-status {
  color: #bba27d;
}
.mascot-control {
  pointer-events: auto;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 600;
  color: #3e2a14;
  background: rgba(246, 238, 222, 0.7);
  border: 1px solid rgba(132, 100, 58, 0.42);
  border-radius: 5px;
  padding: 3px 9px;
  min-height: 26px;
  line-height: 1.35;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
  cursor: pointer;
}
.mascot-control:hover {
  background: #4b3420;
  border-color: #3a2616;
  color: #f6e7c8;
}
.dark-mode .mascot-control {
  color: #ebd6b0;
  background: rgba(54, 39, 25, 0.68);
  border-color: rgba(168, 132, 82, 0.46);
}
.dark-mode .mascot-control:hover {
  background: #e6d1a8;
  border-color: #e6d1a8;
  color: #24160a;
}
.mascot-switch { min-height: 26px; }
.mascot-chevron {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 2px;
  border-right: 1.5px solid currentColor;
  border-bottom: 1.5px solid currentColor;
  transform: translateY(-1px) rotate(45deg);
  transition: transform .15s ease;
}
.mascot-chevron.is-open { transform: translateY(2px) rotate(225deg); }
@media (prefers-reduced-motion: reduce) { .mascot-chevron { transition: none; } }
.mascot-announcement {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.mascot-options {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 6px;
}
.mascot-batch-controls { display: flex; align-items: center; gap: 3px; }
.mascot-batch-controls :deep(.ui-btn) { min-height: 30px; padding: 0 7px; font-size: 13px; color: var(--text-main); gap: 5px; }
.mascot-batch-arrow { font-size: 24px; line-height: 1; }
.mascot-batch-position { min-width: 34px; text-align: center; font-size: 12px; color: var(--text-muted); }
.mascot-action-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
.mascot-action-option { display: flex; flex-direction: column; gap: 5px; padding: 12px 6px; }
.mascot-action-option small { font-size: 11px; font-weight: 400; color: var(--text-muted); }
.mascot-option {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 8px 6px 7px;
  gap: 5px;
  font-size: 12px;
  font-weight: 500;
  border-radius: 6px;
  background: rgba(247, 240, 227, 0.45);
  border: 1px solid rgba(143, 115, 81, 0.28);
  box-shadow: 0 1px 3px rgba(60, 45, 30, 0.05);
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
  cursor: pointer;
}
.mascot-option:hover {
  background: rgba(252, 246, 234, 0.86);
  border-color: rgba(124, 92, 54, 0.56);
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(43, 27, 13, 0.14);
}
.mascot-option[aria-pressed="true"] {
  background: rgba(251, 245, 232, 0.94);
  border: 1.5px solid #6b4b28;
  box-shadow:
    0 2px 8px rgba(43, 27, 13, 0.16),
    inset 0 1px 0 rgba(255, 250, 238, 0.65);
}
.dark-mode .mascot-option {
  background: rgba(43, 31, 21, 0.55);
  border-color: rgba(143, 115, 81, 0.35);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
}
.dark-mode .mascot-option:hover {
  background: rgba(60, 42, 27, 0.85);
  border-color: rgba(196, 160, 108, 0.68);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
}
.dark-mode .mascot-option[aria-pressed="true"] {
  background: rgba(58, 40, 24, 0.92);
  border-color: #dfc392;
  box-shadow:
    0 2px 10px rgba(0, 0, 0, 0.48),
    inset 0 1px 0 rgba(255, 232, 188, 0.14);
}
.mascot-option-art {
  display: block;
  width: 100%;
  aspect-ratio: 4 / 5;
  pointer-events: none;
}
.mascot-option-art :deep(svg) { display: block; width: 100%; height: 100%; }
.mascot-option-art :deep(.idle-motion) { animation: none; }
.mascot-option-art :deep(.hil-scene *) { animation: none; }
.mascot-preview-placeholder { display: grid; place-items: center; }
.mascot-option-name {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  line-height: 1.5;
  text-align: center;
}
.mascot-option[aria-pressed="true"] .mascot-option-name {
  font-weight: 700;
  color: #3e2613;
}
.dark-mode .mascot-option[aria-pressed="true"] .mascot-option-name {
  color: #ffd78c;
}
.mascot-picker-error { display: flex; align-items: center; justify-content: flex-end; font-size: 13px; gap: 8px; }

/* 弹窗底部整合控制条：与全站深胡桃木选中胶囊风格统一，字重清晰可读 */
.mascot-footer-settings {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed rgba(132, 100, 58, 0.35);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.mascot-action-bar {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}
.mascot-setting-label {
  font-size: 12.5px;
  font-weight: 700;
  color: #3e2a14;
  flex-shrink: 0;
}
.mascot-action-chips {
  display: flex;
  gap: 5px;
}
.mascot-action-chip {
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  letter-spacing: 0.3px;
  padding: 4px 10px;
  border-radius: 5px;
  background: rgba(246, 238, 222, 0.78);
  border: 1px solid rgba(132, 100, 58, 0.48);
  color: #3a2612;
  cursor: pointer;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
  line-height: 1.35;
}
.mascot-action-chip:hover {
  background: rgba(253, 248, 238, 0.96);
  border-color: #6b4c28;
  color: #24160a;
}
.mascot-action-chip.is-active {
  background: linear-gradient(180deg, #4b3420 0%, #332113 100%);
  border-color: #2b1a0d;
  color: #f6e7c8;
  font-weight: 700;
  box-shadow:
    0 2px 5px rgba(34, 21, 9, 0.22),
    inset 0 1px 0 rgba(255, 236, 198, 0.16);
}
.mascot-motion-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  font-family: inherit;
  letter-spacing: 0.3px;
  padding: 4px 11px;
  border-radius: 5px;
  background: rgba(246, 238, 222, 0.82);
  border: 1px solid rgba(124, 92, 54, 0.52);
  color: #362210;
  box-shadow: 0 1px 2px rgba(34, 21, 9, 0.08);
  cursor: pointer;
  flex-shrink: 0;
  line-height: 1.35;
  transition: background 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}
.mascot-motion-btn:hover {
  background: #4b3420;
  border-color: #332113;
  color: #f6e7c8;
}
.mascot-motion-btn.is-paused {
  background: rgba(148, 44, 34, 0.14);
  border-color: rgba(148, 44, 34, 0.52);
  color: #7f1f16;
  font-weight: 700;
}
.mascot-motion-btn.is-paused:hover {
  background: rgba(148, 44, 34, 0.22);
  border-color: rgba(148, 44, 34, 0.72);
  color: #61140d;
}
.mascot-motion-icon {
  font-size: 11px;
  line-height: 1;
}
.dark-mode .mascot-setting-label {
  color: #e6d4b2;
}
.dark-mode .mascot-action-chip,
.dark-mode .mascot-motion-btn {
  background: rgba(54, 39, 25, 0.76);
  border-color: rgba(168, 132, 82, 0.46);
  color: #e8d5b3;
}
.dark-mode .mascot-action-chip:hover,
.dark-mode .mascot-motion-btn:hover {
  background: rgba(78, 56, 36, 0.92);
  border-color: rgba(212, 178, 124, 0.72);
  color: #fff3da;
}
.dark-mode .mascot-action-chip.is-active {
  background: linear-gradient(180deg, #e7d4af 0%, #d4bc8e 100%);
  border-color: #e7d4af;
  color: #25170b;
  font-weight: 700;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
}
.dark-mode .mascot-motion-btn.is-paused {
  background: rgba(192, 68, 54, 0.24);
  border-color: rgba(235, 136, 122, 0.58);
  color: #ffd0c8;
}
.dark-mode .mascot-motion-btn.is-paused:hover {
  background: rgba(192, 68, 54, 0.36);
  border-color: rgba(242, 162, 150, 0.76);
  color: #ffe8e4;
}

/* Keep the illustration secondary in short desktop windows; the notes stay above it in normal flow. */
@media (max-height: 780px) {
  .sidebar-mascot { padding-top: 6px; }
  .mascot-art { width: 144px; }
}
</style>
