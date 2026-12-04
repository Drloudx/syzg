<template>
  <div v-if="visible" class="captcha">
    <div v-if="!embedded" class="captcha-head">
      <span class="captcha-title">安全验证</span>
    </div>

    <div class="captcha-prompt-row">
      <span class="captcha-tip">请在图中依次点击：</span>
      <div v-if="promptImages.length" class="captcha-prompt-targets">
        <span
          v-for="(src, idx) in promptImages"
          :key="idx"
          class="captcha-target-card"
        >
          <img :src="src" alt="" class="captcha-target-img" />
          <span class="captcha-target-num">{{ idx + 1 }}</span>
        </span>
      </div>
    </div>

    <!--
      ⚠️ 占位态**不能**复用 `.captcha-stage` 这个类：
      那个类是"SVG 容器"的标识，测试与父组件都靠它找题目。
      混用会让"正在出题…"也被当成题目（表现为拿到一个没有 <svg> 的容器）。
    -->
    <p v-if="error && state !== 'error'" class="captcha-inline-err" role="alert">{{ error }}</p>

    <div v-if="state === 'loading'" class="captcha-placeholder">正在出题…</div>
    <div v-else-if="state === 'error'" class="captcha-placeholder">
      <p class="captcha-err">{{ errorText }}</p>
      <button type="button" class="captcha-btn" @click="load()">重试</button>
    </div>
    <div
      v-else
      ref="stageEl"
      class="captcha-stage"
      :class="{ 'is-sending': state === 'sending' }"
      @click="onStageClick"
      v-html="svg"
    ></div>

    <div class="captcha-foot">
      <button
        type="button"
        class="captcha-btn captcha-btn--ghost"
        :disabled="state === 'loading' || state === 'sending'"
        @click="onRefreshClick"
      >
        换一批
      </button>
      <span v-if="state === 'sending'" class="captcha-note">正在校验…</span>
      <span v-else-if="picked.length" class="captcha-note">
        已选 {{ picked.length }}/{{ expected }}（再点一次可取消）
      </span>
    </div>
  </div>
</template>

<script setup>
/**
 * 蛋点选人机验证。
 *
 * ## 职责边界（重要）
 *
 * 本组件**只负责出题与收集点击**，拿到 `{ captchaId, picks }` 就 emit 出去；
 * **真正的提交与判定由父组件（发码那一步）做**。原因是：
 *
 * 🔴 **客户端不知道答案，所以"点错"只能由服务端判定。**
 *    服务端的作废规则是"校验一次即删题"（无论对错），所以父组件拿到 403 后
 *    必须调 `reset()` 换新题 —— 界面上的"点错了会自动换新题"说的就是这个流程，
 *    而不是本地先判一次对错。
 *
 * ## `v-html` 的安全性
 *
 * 这里渲染的是**服务端生成的 SVG**，内容 = 固定模板 + 蛋图 base64 + 随机数，
 * **不含任何用户输入**，所以不存在注入面。它必须内联进 DOM（而不是塞进 `<img>`），
 * 原因有二：一是 `.hit` 热区要能接收点击；二是背景图是按 URL 引用的
 * （见 `src/utils/authCaptcha.js` 的说明），`<img data:>` 里加载不出来。
 */

import { computed, nextTick, ref, watch } from 'vue'

import { CAPTCHA_PROMPT_COUNT } from '../config/auth.js'
import { fetchCaptcha } from '../utils/authApi.js'
import { getImageUrl, isTapTap } from '../utils/env.js'

const props = defineProps({
  /** 是否展开。父组件在"点了发送验证码"时置 true */
  visible: { type: Boolean, default: false },
  /**
   * 放进弹窗（`CaptchaDialog`）里渲染。
   *
   * 只改一件事：**不再自己画标题**（弹窗标题已经是「安全验证」）。
   */
  embedded: { type: Boolean, default: false },
  error: { type: String, default: '' }
})

const emit = defineEmits(['complete', 'state', 'clear-error'])

const state = ref('loading') // loading | picking | sending | error
const svg = ref('')
const captchaId = ref('')
const picked = ref([])
const errorText = ref('')
const stageEl = ref(null)

const expected = CAPTCHA_PROMPT_COUNT

/** 从 SVG 中提取前 3 个提示蛋的 base64 图片，渲染到顶部提示栏 */
const promptImages = computed(() => {
  if (!svg.value) return []
  const matches = [...svg.value.matchAll(/<image href="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((h) => h.startsWith('data:'))
  return matches.slice(0, expected)
})

/** 出题（也用于「换一批」与父组件在失败后调用的 reset） */
async function load() {
  state.value = 'loading'
  picked.value = []
  svg.value = ''
  errorText.value = ''
  emit('state', 'loading')
  try {
    const data = await fetchCaptcha()
    captchaId.value = data.captchaId
    const rawSvg = typeof data.svg === 'string' ? data.svg : ''
    svg.value = isTapTap
      ? rawSvg.replaceAll('href="/ui/map_w1_bg.webp"', `href="${getImageUrl('/ui/map_w1_bg.webp')}"`)
      : rawSvg
    state.value = 'picking'
    emit('state', 'picking')
    // 等 DOM 换上新的 SVG 再放开交互，避免把点击记到旧题上
    await nextTick()
  } catch (err) {
    state.value = 'error'
    errorText.value = err?.message || '验证码暂时出不来，请稍后再试'
    emit('state', 'error')
  }
}

function onRefreshClick() {
  emit('clear-error')
  load()
}

/** 题目点满即交给父组件去提交（本地无法判对错） */
function onStageClick(event) {
  if (state.value !== 'picking') return
  const hit = event.target?.closest?.('.hit')
  if (!hit) return
  const index = Number(hit.dataset.i)
  if (!Number.isInteger(index)) return

  if (props.error) emit('clear-error')

  // 点满前再次点击已选蛋可撤回，方便手指点偏时重选
  if (picked.value.includes(index)) {
    picked.value = picked.value.filter((i) => i !== index)
    syncPickMarks()
    return
  }

  picked.value = [...picked.value, index]
  syncPickMarks()

  if (picked.value.length >= expected) {
    state.value = 'sending'
    emit('state', 'sending')
    emit('complete', { captchaId: captchaId.value, picks: [...picked.value] })
  }
}

/** 给选中的热区加边框高亮 + 右上角点击顺序角标（1 / 2 / 3） */
function syncPickMarks() {
  const host = stageEl.value
  const svgEl = host?.querySelector('svg')
  if (!svgEl) return
  clearMarks()
  const NS = 'http://www.w3.org/2000/svg'
  picked.value.forEach((idx, order) => {
    const hit = svgEl.querySelector(`.hit[data-i="${idx}"]`)
    if (!hit) return
    hit.classList.add('is-picked')

    const x = Number(hit.getAttribute('x')) || 0
    const y = Number(hit.getAttribute('y')) || 0
    const w = Number(hit.getAttribute('width')) || 54
    const cx = x + w - 9
    const cy = y + 9

    const g = document.createElementNS(NS, 'g')
    g.setAttribute('class', 'captcha-pick-badge')
    g.setAttribute('pointer-events', 'none')

    const circle = document.createElementNS(NS, 'circle')
    circle.setAttribute('cx', String(cx))
    circle.setAttribute('cy', String(cy))
    circle.setAttribute('r', '9')
    circle.setAttribute('fill', '#f0c987')
    circle.setAttribute('stroke', '#2a2118')
    circle.setAttribute('stroke-width', '1.5')

    const text = document.createElementNS(NS, 'text')
    text.setAttribute('x', String(cx))
    text.setAttribute('y', String(cy + 3.5))
    text.setAttribute('text-anchor', 'middle')
    text.setAttribute('font-size', '11')
    text.setAttribute('font-weight', '700')
    text.setAttribute('fill', '#2a2118')
    text.textContent = String(order + 1)

    g.appendChild(circle)
    g.appendChild(text)
    svgEl.appendChild(g)
  })
}

/** 把已选状态与序号角标全部清掉 */
function clearMarks() {
  stageEl.value?.querySelectorAll('.hit.is-picked').forEach((el) => el.classList.remove('is-picked'))
  stageEl.value?.querySelectorAll('.captcha-pick-badge').forEach((el) => el.remove())
}

/**
 * 父组件在服务端判定失败后调用：换一道新题，并清掉已选标记。
 * 这正是"错 1 次即整题作废"在界面上的落地。
 */
async function reset() {
  await load()
  await nextTick()
  clearMarks()
}

/** 父组件在提交失败但**题目仍然有效**（比如网络错误）时调用：保留题目，只清已选 */
function unpick() {
  picked.value = []
  state.value = 'picking'
  clearMarks()
}

/**
 * 展开时才出题（`immediate` 让"一开始就 visible"的情况也能触发）。
 *
 * ⚠️ **别在条件里判断 `state !== 'loading'`** —— `state` 的初值就是 `'loading'`，
 * 那个条件会永远为假，`load()` 一次都不会被调用，界面卡在"正在出题…"。
 * （这个 bug 是 Playwright 测试抓到的：容器一直停在占位态。）
 *
 * 判据只用 `!svg.value`：有题就不重复出（用户切走再切回来仍是同一道题），
 * 没题就出（首次展开、或上一次出题失败后重试）。
 */
watch(
  () => props.visible,
  (open) => {
    if (open && !svg.value) load()
  },
  { immediate: true }
)

defineExpose({ load, reset, unpick })
</script>

<style scoped>
.captcha {
  border: 1px solid var(--border-color, #8f7351);
  border-radius: 10px;
  padding: 10px 12px 12px;
  background: rgba(0, 0, 0, 0.18);
}

.captcha-head {
  display: flex;
  align-items: baseline;
  justify-content: flex-start;
  margin-bottom: 8px;
}

.captcha-title {
  font-size: 14px;
  font-weight: 700;
}

.captcha-prompt-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
  min-height: 36px;
}

.captcha-tip {
  margin: 0;
  font-size: 13px;
  color: var(--text-color, #dfcfb4);
  font-weight: 600;
  white-space: nowrap;
}

.captcha-prompt-targets {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.captcha-target-card {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.28);
  border: 1px solid rgba(240, 201, 135, 0.45);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  padding: 2px;
}

.captcha-target-img {
  width: 26px;
  height: 26px;
  object-fit: contain;
  pointer-events: none;
}

.captcha-target-num {
  position: absolute;
  top: -4px;
  right: -5px;
  min-width: 14px;
  height: 14px;
  line-height: 14px;
  border-radius: 7px;
  padding: 0 3px;
  background: #f0c987;
  color: #2a2118;
  font-size: 10px;
  font-weight: 700;
  text-align: center;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.4);
}

.captcha-stage {
  border-radius: 8px;
  overflow: hidden;
  line-height: 0; /* 去掉 SVG 底部的行高缝隙 */
  user-select: none;
  -webkit-user-select: none;
  touch-action: manipulation;
}

.captcha-stage.is-sending {
  opacity: 0.7;
  pointer-events: none;
}

/* 选中的热区：描一圈金边 + 右上角序号。样式由全局选择器注入不进去（scoped），
   所以这里允许穿透到 v-html 生成的内容 */
.captcha-stage :deep(.hit.is-picked) {
  fill: rgba(240, 201, 135, 0.28) !important;
  stroke: #f0c987;
  stroke-width: 2;
  stroke-dasharray: 4 3;
}

.captcha-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 120px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.14);
  font-size: 14px;
  opacity: 0.85;
  line-height: 1.6;
}

.captcha-err {
  margin: 0;
  color: #e8a0a0;
}

.captcha-inline-err {
  margin: 0 0 8px;
  padding: 6px 10px;
  border-radius: 6px;
  border: 1px solid rgba(190, 62, 54, 0.45);
  background: rgba(190, 62, 54, 0.14);
  color: var(--danger, #c43b33);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.4;
}

.captcha-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}

.captcha-btn {
  border: 1px solid var(--border-color, #8f7351);
  border-radius: 8px;
  padding: 6px 14px;
  font-size: 13px;
  font-family: inherit;
  background: #c8a06a;
  color: #2a2118;
  font-weight: 700;
  cursor: pointer;
}

.captcha-btn:disabled {
  opacity: 0.5;
  cursor: default;
}

.captcha-btn--ghost {
  background: transparent;
  color: inherit;
  font-weight: 400;
}

.captcha-note {
  font-size: 12px;
  opacity: 0.65;
}
</style>
