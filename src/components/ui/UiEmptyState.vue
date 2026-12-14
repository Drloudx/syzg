<template>
  <div
    class="ui-empty-state"
    :class="[
      `ui-empty-state--${type}`,
      {
        'ui-empty-state--card': isCardMode,
        'ui-empty-state--empty-card': isEmptyCardMode,
        'ui-empty-state--compact': compact,
        'paper-panel': isCardMode && type !== 'loading',
        'corner-nails': isCardMode && type !== 'loading'
      }
    ]"
  >
    <!-- 加载中：小尺寸用紧凑双环，页面级用星盘罗盘 + 渐隐金线铭牌 -->
    <template v-if="type === 'loading'">
      <span v-if="compact" class="ui-empty-state__spinner" aria-hidden="true">
        <span class="ui-empty-state__spinner-inner"></span>
        <span class="ui-empty-state__spinner-star">✦</span>
      </span>

      <div v-else class="loading-astrolabe-stage">
        <div class="astrolabe-spinner" aria-hidden="true">
          <span class="astrolabe-aura"></span>
          <span class="astrolabe-ticks"></span>
          <span class="astrolabe-orbit"></span>
          <span class="astrolabe-core"></span>
          <span class="astrolabe-cardinals"></span>
          <span class="astrolabe-star">✦</span>
        </div>

        <div class="cartouche-ribbon">
          <div class="cartouche-rule cartouche-rule--top" aria-hidden="true">
            <span class="cartouche-diamond">◆</span>
          </div>
          <div class="cartouche-band">
            <div class="wave-text" role="status" :aria-label="waveLabel">
              <span
                v-for="(ch, idx) in waveChars"
                :key="`wc-${idx}`"
                class="wave-char"
                :style="{ '--char-i': idx }"
              >{{ ch }}</span>
            </div>
            <p v-if="subText" class="ui-empty-state__subtext">{{ subText }}</p>
          </div>
          <div class="cartouche-rule cartouche-rule--bottom" aria-hidden="true"></div>
        </div>
      </div>
    </template>

    <!-- 错误状态：羊皮纸印章警示徽记 -->
    <div v-else-if="type === 'error'" class="ui-empty-state__error-badge" aria-hidden="true">
      <span class="ui-empty-state__badge-icon">!</span>
    </div>

    <!-- 空状态：卡片模式用典籍寻卷徽章，非卡片/内嵌模式保留原版经典星芒 -->
    <div v-else-if="isEmptyCardMode" class="ui-empty-state__empty-badge" aria-hidden="true">
      <svg viewBox="0 0 28 28" width="24" height="24" fill="none">
        <circle cx="12.5" cy="12.5" r="6.8" fill="currentColor" fill-opacity="0.1" stroke="currentColor" stroke-width="1.8" />
        <path d="M17.6 17.6L22.4 22.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        <path d="M12.5 9.2L13.3 11.7L15.8 12.5L13.3 13.3L12.5 15.8L11.7 13.3L9.2 12.5L11.7 11.7L12.5 9.2Z" fill="currentColor" fill-opacity="0.8" />
      </svg>
    </div>
    <span v-else class="ui-empty-state__ornament" aria-hidden="true">✦</span>

    <!-- 标题（错误状态或显式传入时） -->
    <h3 v-if="displayTitle" class="ui-empty-state__title">{{ displayTitle }}</h3>

    <!-- 提示正文（非紧凑 loading 已由逐字跳动文案展示，不再重复一行静态文字） -->
    <p v-if="type !== 'loading' || compact" class="ui-empty-state__text">{{ displayText }}</p>

    <!-- 可选副提示文案 -->
    <p v-if="hint && type === 'empty'" class="ui-empty-state__hint">{{ hint }}</p>

    <!-- 原始技术详情（弱化展示，防粗糙裸露） -->
    <p v-if="technicalDetail" class="ui-empty-state__tech-detail" :title="technicalDetail">
      {{ technicalDetail }}
    </p>

    <!-- 动作区：支持具名插槽或自动重试按钮 -->
    <div v-if="$slots.action || canRetry" class="ui-empty-state__action">
      <slot name="action">
        <UiButton
          v-if="canRetry"
          variant="primary"
          size="md"
          @click="emit('retry')"
        >
          {{ retryText }}
        </UiButton>
      </slot>
    </div>
  </div>
</template>

<script setup>
import { computed, useAttrs } from 'vue'
import UiButton from './UiButton.vue'

/**
 * UiEmptyState —— 空/加载/错误状态
 * 支持羊皮纸卡片形态、错误文案智能友好化与一键重试。
 * type: empty | loading | error
 */
const props = defineProps({
  text: { type: String, default: '暂无数据' },
  hint: { type: String, default: '' },
  type: { type: String, default: 'empty' },
  title: { type: String, default: '' },
  retryText: { type: String, default: '重试' },
  card: { type: Boolean, default: null },
  retryable: { type: Boolean, default: null },
  compact: { type: Boolean, default: false }
})

const emit = defineEmits(['retry'])
const attrs = useAttrs()

/** 默认在 error 模式下呈现带铆钉底板的羊皮纸卡片，loading 采用无框器物方案 */
const isCardMode = computed(() => {
  if (props.card !== null) return props.card
  return props.type === 'error'
})

/** empty 默认带温润不透明羊皮纸卡片底板（compact 或显式 :card="false" 时关闭），隔绝背景地图线条 */
const isEmptyCardMode = computed(() => {
  if (props.type !== 'empty') return false
  if (props.card === false || props.compact) return false
  return true
})

const canRetry = computed(() => {
  if (props.retryable !== null) return props.retryable
  return Boolean(attrs.onRetry)
})

/** 智能清洗原始技术报错（如 Failed to fetch / NetworkError），杜绝生硬英文直接暴露 */
const parsedText = computed(() => {
  const raw = props.text || ''
  const isNetworkFetchError = /Failed to fetch|NetworkError|Load failed|Failed to load resource/i.test(raw)

  if (isNetworkFetchError) {
    return {
      text: '网络连接出现波动，未能载入数据，请稍后重试',
      tech: raw
    }
  }

  return {
    text: raw,
    tech: ''
  }
})

const displayText = computed(() => parsedText.value.text)
const technicalDetail = computed(() => parsedText.value.tech)

const waveLabel = '正在加载中。。。'
const waveChars = Array.from(waveLabel)

const subText = computed(() => {
  const t = String(displayText.value || '').trim()
  if (!t || /^正在加载中[.。…]*$|^加载中[.。…]*$|^数据加载中[.。…]*$/.test(t)) return ''
  return t
})

const displayTitle = computed(() => {
  if (props.title) return props.title
  if (props.type === 'error') return '数据装配未完成'
  return ''
})
</script>

<style scoped>
.ui-empty-state {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
  gap: 10px;
  color: var(--text-faint, #8a6d4d);
  text-align: center;
  box-sizing: border-box;
}

/* 错误 / 加载卡片形态：羊皮纸面板底衬，自带边框、阴影与四角铆钉 */
.ui-empty-state--card {
  width: 100%;
  max-width: 520px;
  margin: 32px auto;
  padding: 36px 28px;
  background-color: rgba(223, 206, 179, 0.94);
  border: 2px solid var(--border-color);
  box-shadow: 2px 2px 10px rgba(0, 0, 0, 0.35), inset 0 0 20px rgba(135, 107, 72, 0.12);
  border-radius: 4px;
}

.ui-empty-state--loading {
  width: min(100%, 380px);
  margin-inline: auto;
  align-self: center;
  padding: 20px 16px;
}

.loading-astrolabe-stage {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.astrolabe-spinner {
  position: relative;
  width: 60px;
  height: 60px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.astrolabe-aura {
  position: absolute;
  inset: -16px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(248, 236, 212, 0.78) 0%,
    rgba(232, 213, 179, 0.38) 46%,
    transparent 74%
  );
  pointer-events: none;
}
.dark-mode .astrolabe-aura,
.dark-theme .astrolabe-aura {
  background: radial-gradient(
    circle,
    rgba(36, 25, 16, 0.72) 0%,
    rgba(36, 25, 16, 0.3) 48%,
    transparent 74%
  );
}

.astrolabe-ticks {
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: repeating-conic-gradient(
    from -1.5deg,
    rgba(138, 106, 31, 0.56) 0deg 2deg,
    transparent 2deg 15deg
  );
  -webkit-mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4.5px));
  mask: radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4.5px));
  animation: ui-empty-spin 22s linear infinite;
}
.dark-mode .astrolabe-ticks,
.dark-theme .astrolabe-ticks {
  background: repeating-conic-gradient(
    from -1.5deg,
    rgba(216, 175, 86, 0.62) 0deg 2deg,
    transparent 2deg 15deg
  );
}

.astrolabe-orbit {
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  border: 2px solid rgba(143, 115, 81, 0.14);
  border-top-color: var(--accent, #557574);
  border-right-color: var(--gold, #8a6a1f);
  animation: ui-empty-spin 1.15s linear infinite;
}
.astrolabe-orbit::before {
  content: '';
  position: absolute;
  top: 2px;
  left: 50%;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--gold, #8a6a1f);
  transform: translate(-50%, -50%);
  box-shadow: 0 0 6px rgba(138, 106, 31, 0.55);
}

.astrolabe-core {
  position: absolute;
  inset: 14px;
  border-radius: 50%;
  border: 1.5px dashed rgba(138, 106, 31, 0.52);
  border-bottom-color: var(--accent, #557574);
  animation: ui-empty-spin-rev 2.2s linear infinite;
}

/* 四向小锚点刻度 */
.astrolabe-cardinals {
  position: absolute;
  inset: -4px;
  pointer-events: none;
}
.astrolabe-cardinals::before,
.astrolabe-cardinals::after {
  content: '';
  position: absolute;
  background: linear-gradient(
    90deg,
    rgba(138, 106, 31, 0.8) 0 5px,
    transparent 5px calc(100% - 5px),
    rgba(138, 106, 31, 0.8) calc(100% - 5px) 100%
  );
}
.astrolabe-cardinals::before {
  left: 0;
  right: 0;
  top: 50%;
  height: 1.5px;
  transform: translateY(-50%);
}
.astrolabe-cardinals::after {
  top: 0;
  bottom: 0;
  left: 50%;
  width: 1.5px;
  transform: translateX(-50%);
  background: linear-gradient(
    180deg,
    rgba(138, 106, 31, 0.8) 0 5px,
    transparent 5px calc(100% - 5px),
    rgba(138, 106, 31, 0.8) calc(100% - 5px) 100%
  );
}

.astrolabe-star {
  font-size: 13px;
  line-height: 1;
  color: var(--gold, #8a6a1f);
  animation: ui-empty-star-pulse 2s ease-in-out infinite;
}

.cartouche-ribbon {
  width: min(100%, 340px);
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

.cartouche-rule {
  position: relative;
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(138, 106, 31, 0.25) 18%,
    rgba(138, 106, 31, 0.72) 50%,
    rgba(138, 106, 31, 0.25) 82%,
    transparent 100%
  );
}
.dark-mode .cartouche-rule,
.dark-theme .cartouche-rule {
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(216, 175, 86, 0.2) 18%,
    rgba(216, 175, 86, 0.65) 50%,
    rgba(216, 175, 86, 0.2) 82%,
    transparent 100%
  );
}

.cartouche-diamond {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  font-size: 9px;
  line-height: 1;
  color: var(--gold, #8a6a1f);
  padding: 0 5px;
  text-shadow: 0 0 6px rgba(248, 236, 212, 0.9);
}

.cartouche-band {
  padding: 11px 24px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(247, 236, 214, 0.72) 22%,
    rgba(247, 236, 214, 0.84) 50%,
    rgba(247, 236, 214, 0.72) 78%,
    transparent 100%
  );
}
.dark-mode .cartouche-band,
.dark-theme .cartouche-band {
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(36, 25, 16, 0.66) 22%,
    rgba(36, 25, 16, 0.78) 50%,
    rgba(36, 25, 16, 0.66) 78%,
    transparent 100%
  );
}

.ui-empty-state__ornament {
  font-size: 26px;
  color: var(--border-color, #8f7351);
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  line-height: 1;
}

/* 空状态典籍卡片：不透明暖羊皮纸底板，彻底隔绝背后深渊地图的树林与线条 */
.ui-empty-state--empty-card {
  width: min(100%, 420px);
  margin: 28px auto;
  padding: 28px 24px 26px;
  border-radius: 12px;
  background: linear-gradient(180deg, rgba(244, 234, 213, 0.96) 0%, rgba(232, 218, 190, 0.96) 100%);
  border: 1px solid rgba(143, 115, 81, 0.42);
  border-bottom-color: rgba(119, 91, 58, 0.56);
  box-shadow: 0 6px 20px rgba(48, 30, 12, 0.14), inset 0 1px 0 rgba(255, 250, 238, 0.65);
}
.dark-mode .ui-empty-state--empty-card,
.dark-theme .ui-empty-state--empty-card {
  background: linear-gradient(180deg, rgba(58, 44, 30, 0.96) 0%, rgba(45, 34, 23, 0.96) 100%);
  border-color: rgba(168, 134, 88, 0.36);
  border-bottom-color: rgba(168, 134, 88, 0.52);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.36), inset 0 1px 0 rgba(255, 238, 206, 0.08);
}

.ui-empty-state__empty-badge {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #8c5c19;
  background: radial-gradient(circle, rgba(214, 162, 74, 0.22) 0%, rgba(168, 125, 52, 0.08) 100%);
  border: 1px solid rgba(182, 132, 48, 0.38);
  box-shadow: inset 0 1px 0 rgba(255, 250, 238, 0.5);
  margin-bottom: 2px;
}
.dark-mode .ui-empty-state__empty-badge,
.dark-theme .ui-empty-state__empty-badge {
  color: #ecc57d;
  background: radial-gradient(circle, rgba(214, 162, 74, 0.2) 0%, rgba(156, 110, 40, 0.08) 100%);
  border-color: rgba(214, 162, 74, 0.38);
  box-shadow: inset 0 1px 0 rgba(255, 238, 206, 0.08);
}
.ui-empty-state--compact .ui-empty-state__empty-badge {
  width: 36px;
  height: 36px;
}
.ui-empty-state--compact .ui-empty-state__empty-badge svg {
  width: 18px;
  height: 18px;
}

.ui-empty-state__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  letter-spacing: 0.5px;
}

.dark-mode .ui-empty-state__title {
  color: #dfceb3;
}

.ui-empty-state__text {
  margin: 0;
  font-size: 14px;
  line-height: 1.55;
  color: var(--text-muted, #6b5134);
}

.ui-empty-state--empty .ui-empty-state__text {
  font-style: italic;
  color: var(--text-faint, #8a6d4d);
}

.ui-empty-state--empty-card .ui-empty-state__text {
  font-size: 15px;
  font-weight: 700;
  font-style: normal;
  color: var(--text-main, #3e2a14);
}
.dark-mode .ui-empty-state--empty-card .ui-empty-state__text,
.dark-theme .ui-empty-state--empty-card .ui-empty-state__text {
  color: #efe2c8;
}

.ui-empty-state__hint {
  margin: -2px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--text-muted, #6b5134);
}
.dark-mode .ui-empty-state__hint,
.dark-theme .ui-empty-state__hint {
  color: rgba(226, 208, 178, 0.78);
}

.ui-empty-state--error .ui-empty-state__text {
  color: var(--danger, #8b0000);
}

.dark-mode .ui-empty-state--error .ui-empty-state__text {
  color: #e06a6a;
}

.ui-empty-state__tech-detail {
  margin: 0;
  font-size: 12px;
  color: var(--text-faint, #8a6d4d);
  opacity: 0.75;
  font-family: monospace;
  word-break: break-all;
}

/* 错误印章徽章 */
.ui-empty-state__error-badge {
  width: 44px;
  height: 44px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--danger-soft, rgba(139, 0, 0, 0.10));
  border: 2px solid var(--danger, #8b0000);
  box-shadow: inset 0 0 6px rgba(139, 0, 0, 0.2);
  margin-bottom: 4px;
}

.ui-empty-state__badge-icon {
  font-size: 22px;
  font-weight: 900;
  color: var(--danger, #8b0000);
  line-height: 1;
  font-family: var(--font-ui);
}

.dark-mode .ui-empty-state__error-badge {
  border-color: #e06a6a;
  background: rgba(224, 106, 106, 0.15);
}

.dark-mode .ui-empty-state__badge-icon {
  color: #e06a6a;
}

.ui-empty-state__spinner {
  position: relative;
  width: 42px;
  height: 42px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(198, 146, 52, 0.14) 0%,
    rgba(85, 117, 116, 0.06) 55%,
    transparent 74%
  );
}
.ui-empty-state__spinner::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  border: 2.5px solid rgba(143, 115, 81, 0.16);
  border-top-color: var(--accent, #557574);
  border-right-color: var(--gold, #8a6a1f);
  animation: ui-empty-spin 1.05s linear infinite;
}
.ui-empty-state__spinner-inner {
  position: absolute;
  inset: 7px;
  border-radius: 50%;
  border: 1.5px solid rgba(143, 115, 81, 0.14);
  border-bottom-color: var(--gold, #8a6a1f);
  border-left-color: rgba(85, 117, 116, 0.52);
  animation: ui-empty-spin-rev 1.45s linear infinite;
}
.ui-empty-state__spinner-star {
  font-size: 11px;
  line-height: 1;
  color: var(--gold, #8a6a1f);
  opacity: 0.92;
  animation: ui-empty-star-pulse 2s ease-in-out infinite;
}

@keyframes ui-empty-spin {
  to { transform: rotate(360deg); }
}
@keyframes ui-empty-spin-rev {
  to { transform: rotate(-360deg); }
}
@keyframes ui-empty-star-pulse {
  0%, 100% { transform: scale(0.9); opacity: 0.72; }
  50% { transform: scale(1.1); opacity: 1; }
}

.ui-empty-state__loading-caption {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
}

.wave-text {
  display: inline-flex;
  align-items: baseline;
  justify-content: center;
  gap: 1px;
  font-family: var(--font-ui);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.8px;
  color: var(--text-main, #3e2a14);
}

.dark-mode .wave-text,
.dark-theme .wave-text {
  color: #ead8bc;
}

.wave-char {
  display: inline-block;
  will-change: transform;
  animation: charWaveJump 2.2s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
  animation-delay: calc(var(--char-i, 0) * 0.12s);
}

@keyframes charWaveJump {
  0%, 42%, 100% {
    transform: translateY(0) scale(1, 1);
  }
  16% {
    transform: translateY(-5px) scale(0.98, 1.05);
  }
  28% {
    transform: translateY(1px) scale(1.03, 0.96);
  }
  36% {
    transform: translateY(-0.5px) scale(1, 1);
  }
}

.ui-empty-state__subtext {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-muted, #6b5134);
  opacity: 0.84;
  letter-spacing: 0.3px;
}

.dark-mode .ui-empty-state__subtext,
.dark-theme .ui-empty-state__subtext {
  color: rgba(223, 206, 179, 0.76);
}

@media (prefers-reduced-motion: reduce) {
  .ui-empty-state__spinner::before,
  .ui-empty-state__spinner-inner,
  .ui-empty-state__spinner-star,
  .astrolabe-ticks,
  .astrolabe-orbit,
  .astrolabe-core,
  .astrolabe-star,
  .wave-char {
    animation: none;
  }
}

.ui-empty-state__action {
  margin-top: 8px;
}
</style>

