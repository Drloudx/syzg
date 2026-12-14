<template>
  <UiModal
    :visible="modelValue"
    title="页面设置"
    max-width="440px"
    teleport-to="body"
    @update:visible="closeModal"
  >
    <div class="settings-section">
      <div class="settings-section__head">
        <span class="settings-section__title">卡片光栅效果</span>
        <span class="settings-section__scope">角色 / 皮肤 / 魔物图鉴</span>
      </div>
      <p class="settings-desc">选择桌面端鼠标悬停卡片时的 3D 倾斜与光栅表现：</p>

      <div class="holo-options" role="radiogroup" aria-label="卡片光栅效果">
        <label
          v-for="opt in HOLO_MODE_OPTIONS"
          :key="opt.value"
          class="holo-option paper-panel-solid"
          :class="{ active: currentHoloMode === opt.value }"
        >
          <input
            type="radio"
            name="holo-card-mode"
            :value="opt.value"
            :checked="currentHoloMode === opt.value"
            @change="selectHoloMode(opt.value)"
          />
          <span class="holo-preview" :class="`is-${opt.value}`" aria-hidden="true">
            <span class="hp-frame">
              <span class="hp-art" />
              <span v-if="opt.value !== 'off'" class="hp-sheen" />
            </span>
          </span>
          <span class="holo-content">
            <span class="holo-label">
              <span>{{ opt.label }}</span>
              <UiTag v-if="opt.isDefault" tone="accent" size="sm">默认</UiTag>
            </span>
            <span class="holo-tip">{{ opt.tip }}</span>
          </span>
        </label>
      </div>

      <p class="settings-footnote">选择后立即生效并自动保存（移动端默认保持静态展示）。</p>
    </div>

    <template #footer>
      <UiButton variant="primary" @click="closeModal(false)">完成</UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { computed } from 'vue'
import { UiModal, UiButton, UiTag } from './ui/index.js'
import { HOLO_MODE_OPTIONS, normalizeHoloMode } from '../utils/pagePreferences.js'

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false
  },
  holoMode: {
    type: String,
    default: 'depth'
  }
})

const emit = defineEmits(['update:modelValue', 'update:holoMode'])

const currentHoloMode = computed(() => normalizeHoloMode(props.holoMode))

const selectHoloMode = (value) => {
  emit('update:holoMode', normalizeHoloMode(value))
}

const closeModal = (val) => {
  emit('update:modelValue', Boolean(val))
}
</script>

<style scoped>
.settings-section {
  display: flex;
  flex-direction: column;
}

.settings-section__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.settings-section__title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
}

.settings-section__scope {
  font-size: 11.5px;
  color: var(--text-faint, #8a6d4d);
}

.settings-desc {
  margin: 0 0 12px;
  color: var(--text-muted, #6b5134);
  font-size: 13px;
  line-height: 1.5;
}

.holo-options {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.holo-option {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 13px;
  border-radius: 6px;
  cursor: pointer;
  border: 1.5px solid var(--border-soft, rgba(143, 115, 81, 0.42));
  transition: border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.18s ease;
}

.holo-option:hover {
  border-color: var(--accent-ink, #557574);
}

.holo-option.active {
  border-color: var(--accent-ink, #557574);
  background: rgba(85, 117, 116, 0.09);
  box-shadow: 0 0 0 1px rgba(85, 117, 116, 0.18);
}

.holo-option input[type="radio"] {
  accent-color: var(--accent-ink, #557574);
  width: 16px;
  height: 16px;
  margin: 0;
  flex-shrink: 0;
  cursor: pointer;
}

/* 迷你卡片示意图标（直观区分三种手感） */
.holo-preview {
  position: relative;
  width: 42px;
  height: 52px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  perspective: 140px;
}

.hp-frame {
  position: relative;
  width: 34px;
  height: 44px;
  border-radius: 4px;
  border: 1.5px solid rgba(154, 114, 58, 0.72);
  background: linear-gradient(160deg, #513b27 0%, #2d1f14 100%);
  overflow: hidden;
  box-shadow: 0 3px 6px rgba(24, 14, 6, 0.28);
}

.hp-art {
  position: absolute;
  inset: 4px;
  border-radius: 2px;
  background: radial-gradient(circle at 50% 34%, #f2d49b 0 6px, transparent 6.5px),
    radial-gradient(ellipse 12px 14px at 50% 82%, #d5a96b 0 65%, transparent 68%);
  background-color: rgba(242, 224, 190, 0.16);
}

.hp-sheen {
  position: absolute;
  inset: 0;
  background: linear-gradient(
    125deg,
    transparent 18%,
    rgba(130, 232, 255, 0.45) 42%,
    rgba(255, 190, 228, 0.42) 55%,
    rgba(255, 228, 148, 0.48) 68%,
    transparent 84%
  );
  mix-blend-mode: screen;
}

.holo-preview.is-depth .hp-frame {
  transform: rotateY(-14deg) rotateX(6deg) translateY(-1px);
  box-shadow: 4px 5px 8px rgba(24, 14, 6, 0.36);
}

.holo-preview.is-depth .hp-art {
  transform: scale(1.12) translate(2px, -1px);
}

.holo-preview.is-flat .hp-frame {
  transform: rotateY(-10deg) rotateX(4deg);
}

.holo-preview.is-off .hp-frame {
  opacity: 0.78;
  box-shadow: 0 1px 3px rgba(24, 14, 6, 0.22);
}

.holo-content {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1;
}

.holo-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
}

.holo-tip {
  font-size: 12px;
  line-height: 1.45;
  color: var(--text-muted, #6b5134);
}

.settings-footnote {
  margin: 12px 0 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-faint, #8a6d4d);
}

.dark-mode .holo-option.active,
.dark-theme .holo-option.active {
  border-color: var(--accent-bright, #7faea9);
  background: rgba(127, 174, 169, 0.14);
  box-shadow: 0 0 0 1px rgba(127, 174, 169, 0.25);
}

.dark-mode .holo-option:hover,
.dark-theme .holo-option:hover {
  border-color: var(--accent-bright, #7faea9);
}

.dark-mode .holo-option input[type="radio"],
.dark-theme .holo-option input[type="radio"] {
  accent-color: var(--accent-bright, #7faea9);
}
</style>
