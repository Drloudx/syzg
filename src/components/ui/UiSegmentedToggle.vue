<template>
  <div class="seg-toggle" role="group" :aria-label="ariaLabel">
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      class="seg-btn"
      :class="{ 'is-active': modelValue === opt.value }"
      :aria-pressed="modelValue === opt.value"
      :title="opt.title || opt.label"
      @click="$emit('update:modelValue', opt.value)"
    >{{ opt.label }}</button>
  </div>
</template>

<script setup>
/**
 * 分段按钮组 —— 与装备图鉴 `/equip` 的「图文模式 / 图标模式」同一套视觉，
 * 但不带图标（纯文字）。
 *
 * 为什么单独抽组件：配队模拟里有两处要这种样式（模式切换、其他开关），
 * 复制两份样式会漂移。
 */
defineProps({
  modelValue: { type: [String, Number, Boolean], default: '' },
  /** [{ value, label, title? }] */
  options: { type: Array, required: true },
  ariaLabel: { type: String, default: '' },
})
defineEmits(['update:modelValue'])
</script>

<style scoped>
.seg-toggle {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  background: var(--toggle-track-bg, rgba(112, 84, 52, 0.11));
  border: 1px solid var(--toggle-track-border, rgba(128, 98, 62, 0.34));
  box-shadow: var(--toggle-track-shadow, inset 0 1px 2px rgba(43, 31, 21, 0.08));
  border-radius: 6px;
  padding: 2px;
}

.seg-btn {
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  white-space: nowrap;
}

.seg-btn:hover:not(.is-active) {
  color: var(--text-main);
  background: var(--toggle-hover-bg, rgba(248, 240, 224, 0.56));
}

.seg-btn.is-active {
  background: var(--toggle-active-bg, linear-gradient(180deg, #523b26 0%, #3a2819 100%));
  color: var(--toggle-active-color, #f6e7c8);
  font-weight: 700;
  box-shadow: var(--toggle-active-shadow, 0 1px 3px rgba(34, 21, 9, 0.28), inset 0 1px 0 rgba(255, 232, 192, 0.18));
}
</style>
