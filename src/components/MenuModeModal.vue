<template>
  <UiModal
    :visible="modelValue"
    title="切换菜单模式"
    max-width="440px"
    teleport-to="body"
    @update:visible="closeModal"
  >
    <p class="mode-desc">请选择导航按钮的显示方式：</p>
    <div class="mode-options">
      <label
        v-for="opt in triggerOptions"
        :key="opt.value"
        class="mode-option paper-panel-solid"
        :class="{ active: currentTrigger === opt.value }"
      >
        <input type="radio" :value="opt.value" v-model="currentTrigger" />
        <span class="mode-preview" :class="`is-${opt.preview}`" aria-hidden="true">
          <span class="pv-header">
            <span class="pv-header-row1">
              <span class="pv-logo" />
              <span class="pv-dots"><i></i><i></i></span>
            </span>
            <span v-if="opt.preview === 'trigger-header'" class="pv-header-row2">
              <span class="pv-search" />
              <span class="pv-top-nav-pill" />
            </span>
          </span>
          <span class="pv-screen">
            <span class="pv-card-grid"><i></i><i></i><i></i><i></i></span>
            <span v-if="opt.preview === 'trigger-floating'" class="pv-edge-pill"><i></i><i class="is-accent"></i></span>
          </span>
          <span v-if="opt.preview === 'trigger-bottom'" class="pv-bottom-bar">
            <i></i><i></i><i></i><i class="is-nav-dot"></i>
          </span>
        </span>
        <span class="mode-content">
          <span class="mode-label">
            <span>{{ opt.label }}</span>
            <UiTag v-if="opt.isDefault" tone="accent" size="sm">默认</UiTag>
          </span>
          <span class="mode-tip">{{ opt.tip }}</span>
        </span>
      </label>
    </div>

    <p class="mode-desc mode-desc--next">请选择您喜欢的菜单呼出方式：</p>
    <div class="mode-options">
      <label
        v-for="opt in menuOptions"
        :key="opt.value"
        class="mode-option paper-panel-solid"
        :class="{ active: currentMode === opt.value }"
      >
        <input type="radio" :value="opt.value" v-model="currentMode" />
        <span class="mode-preview" :class="`is-${opt.preview}`" aria-hidden="true">
          <span class="pv-header">
            <span class="pv-header-row1">
              <span class="pv-logo" />
              <span class="pv-dots"><i></i><i></i></span>
            </span>
          </span>
          <span class="pv-screen">
            <span class="pv-card-grid"><i></i><i></i><i></i><i></i></span>
            <span class="pv-scrim" />
            <span class="pv-drawer" :class="`is-${opt.value}`">
              <i></i><i></i><i v-if="opt.value === 'side'"></i>
            </span>
          </span>
        </span>
        <span class="mode-content">
          <span class="mode-label">
            <span>{{ opt.label }}</span>
            <UiTag v-if="opt.isDefault" tone="accent" size="sm">默认</UiTag>
          </span>
          <span class="mode-tip">{{ opt.tip }}</span>
        </span>
      </label>
    </div>
    <template #footer>
      <UiButton variant="primary" @click="applyMode">确认应用</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { UiModal, UiButton, UiTag } from './ui/index.js'
import { saveNavPreferences } from '../utils/navPreferences.js'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  mode: {
    type: String,
    // 与 App.vue 的 menuMode 默认值保持一致（bottom）
    default: 'bottom'
  },
  triggerMode: {
    type: String,
    // 与 App.vue 的 navTriggerMode 默认值保持一致（bottom：移动端底部快捷栏）
    default: 'bottom'
  }
})

const emit = defineEmits(['update:modelValue', 'update:mode', 'update:triggerMode'])

const currentMode = ref(props.mode)
const currentTrigger = ref(props.triggerMode)
const triggerHintPrefix = computed(() => {
  if (currentTrigger.value === 'bottom') return '点击底部「导航」按钮'
  if (currentTrigger.value === 'header') return '点击顶部「导航」按钮'
  return '点击侧边悬浮按钮'
})

const triggerOptions = [
  {
    value: 'bottom',
    preview: 'trigger-bottom',
    label: '底部快捷栏',
    isDefault: true,
    tip: '顶栏精简为单行，底部常驻首页 / 搜索 / 讨论 / 导航'
  },
  {
    value: 'header',
    preview: 'trigger-header',
    label: '顶部导航',
    isDefault: false,
    tip: '保留双行顶栏，搜索框右侧显示「导航」按钮'
  },
  {
    value: 'floating',
    preview: 'trigger-floating',
    label: '侧边悬浮球',
    isDefault: false,
    tip: '屏幕边缘可拖动快捷球（含回到顶部）'
  }
]

const menuOptions = computed(() => [
  {
    value: 'bottom',
    preview: 'drawer-bottom',
    label: '底部导航栏',
    isDefault: true,
    tip: `${triggerHintPrefix.value}后从屏幕底部显示导航菜单`
  },
  {
    value: 'side',
    preview: 'drawer-side',
    label: '侧边导航栏',
    isDefault: false,
    tip: `${triggerHintPrefix.value}后从屏幕右侧显示导航菜单`
  },
  {
    value: 'top',
    preview: 'drawer-top',
    label: '顶部导航栏',
    isDefault: false,
    tip: `${triggerHintPrefix.value}后从屏幕顶部显示导航菜单`
  }
])

watch(() => props.mode, (newVal) => {
  currentMode.value = newVal
})
watch(() => props.triggerMode, (newVal) => {
  currentTrigger.value = newVal
})
watch(() => props.modelValue, (open) => {
  if (open) {
    currentMode.value = props.mode
    currentTrigger.value = props.triggerMode
  }
})

const closeModal = () => {
  emit('update:modelValue', false)
}

const applyMode = () => {
  const saved = saveNavPreferences({
    menuMode: currentMode.value,
    navTriggerMode: currentTrigger.value
  })
  emit('update:mode', saved.menuMode)
  emit('update:triggerMode', saved.navTriggerMode)
  closeModal()
}
</script>

<style scoped>
.mode-desc {
  margin: 0 0 8px;
  font-size: 13px;
  color: var(--text-muted, #6b5134);
  font-style: italic;
}
.mode-desc--next {
  margin-top: 14px;
}
.mode-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.mode-option {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 9px 11px;
  cursor: pointer;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}
.mode-option.active {
  border-color: var(--accent-ink, #557574);
  box-shadow: 0 0 0 2px rgba(85, 117, 116, 0.25);
}
.mode-option input {
  display: none;
}

/* ====== 迷你手机线框预览 ====== */
.mode-preview {
  position: relative;
  width: 36px;
  height: 52px;
  border-radius: 5px;
  border: 1.5px solid var(--border-color, #8f7351);
  background: var(--modal-bg, #efe2c4);
  overflow: hidden;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  box-shadow: inset 0 1px 2px rgba(43, 31, 21, 0.14);
  transition: border-color 0.18s ease, transform 0.18s ease;
}
.mode-option.active .mode-preview {
  border-color: var(--accent-ink, #557574);
  transform: scale(1.03);
}
.dark-mode .mode-preview,
.dark-theme .mode-preview {
  background: #2c2116;
}

.pv-header {
  background: var(--wood, #2b1f15);
  padding: 2px 3px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex-shrink: 0;
}
.pv-header-row1 {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.pv-logo {
  width: 10px;
  height: 3px;
  border-radius: 1px;
  background: rgba(235, 220, 195, 0.8);
}
.pv-dots {
  display: inline-flex;
  gap: 1.5px;
}
.pv-dots i {
  width: 2.5px;
  height: 2.5px;
  border-radius: 1px;
  background: rgba(235, 220, 195, 0.55);
}
.pv-header-row2 {
  display: flex;
  align-items: center;
  gap: 2px;
}
.pv-search {
  flex: 1;
  height: 4px;
  border-radius: 1.5px;
  background: rgba(235, 220, 195, 0.28);
}
.pv-top-nav-pill {
  width: 8px;
  height: 4px;
  border-radius: 1.5px;
  background: var(--accent-bright, #7a9a99);
}

.pv-screen {
  position: relative;
  flex: 1;
  min-height: 0;
  padding: 4px;
  display: flex;
  flex-direction: column;
}
.pv-card-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 3px;
  flex: 1;
}
.pv-card-grid i {
  display: block;
  border-radius: 2px;
  background: rgba(143, 115, 81, 0.22);
}

.pv-bottom-bar {
  height: 8px;
  background: var(--wood, #2b1f15);
  border-top: 1px solid rgba(143, 115, 81, 0.5);
  display: flex;
  align-items: center;
  justify-content: space-around;
  padding: 0 2px;
  flex-shrink: 0;
}
.pv-bottom-bar i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(235, 220, 195, 0.68);
}
.pv-bottom-bar i.is-nav-dot {
  background: var(--accent-bright, #7a9a99);
  box-shadow: 0 0 0 1px rgba(122, 154, 153, 0.35);
}

.pv-edge-pill {
  position: absolute;
  right: 0;
  top: 56%;
  transform: translateY(-50%);
  height: 10px;
  padding: 0 3px 0 3.5px;
  border-radius: 6px 0 0 6px;
  background: var(--wood, #2b1f15);
  border: 1px solid rgba(223, 206, 179, 0.55);
  border-right: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  box-shadow: -1px 1px 3px rgba(0, 0, 0, 0.35);
}
.pv-edge-pill i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(235, 220, 195, 0.78);
}
.pv-edge-pill i.is-accent {
  background: var(--accent-bright, #7a9a99);
}

.pv-scrim {
  position: absolute;
  inset: 0;
  background: rgba(25, 16, 8, 0.32);
}
.pv-drawer {
  position: absolute;
  background: var(--paper-solid, #f4ead2);
  border: 1px solid var(--accent-ink, #557574);
  padding: 3px;
  display: flex;
  flex-direction: column;
  gap: 2.5px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.28);
}
.dark-mode .pv-drawer,
.dark-theme .pv-drawer {
  background: #3b2d1e;
}
.pv-drawer i {
  display: block;
  height: 2.5px;
  border-radius: 1px;
  background: var(--accent-ink, #557574);
  opacity: 0.78;
}
.pv-drawer.is-bottom {
  left: 0;
  right: 0;
  bottom: 0;
  border-left: 0;
  border-right: 0;
  border-bottom: 0;
  border-radius: 4px 4px 0 0;
}
.pv-drawer.is-side {
  top: 0;
  right: 0;
  bottom: 0;
  width: 54%;
  border-top: 0;
  border-right: 0;
  border-bottom: 0;
  justify-content: center;
}
.pv-drawer.is-top {
  left: 0;
  right: 0;
  top: 0;
  border-top: 0;
  border-left: 0;
  border-right: 0;
  border-radius: 0 0 4px 4px;
}

.mode-content {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.mode-label {
  font-weight: 700;
  font-size: 14.5px;
  margin-bottom: 3px;
  color: var(--text-main, #3e2a14);
  display: flex;
  align-items: center;
  gap: 7px;
}
.mode-tip {
  font-size: 12px;
  color: var(--text-muted, #6b5134);
  line-height: 1.42;
}
</style>
