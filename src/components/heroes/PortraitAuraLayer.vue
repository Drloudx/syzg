<template>
  <div
    v-if="auraEnabled"
    ref="layerRef"
    class="portrait-aura-layer"
    :style="auraStyle"
    aria-hidden="true"
  >
    <div class="portrait-aura-layer__glow" />
    <canvas ref="canvasRef" class="portrait-aura-layer__canvas" />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createAuraParticles, getPortraitAuraPreset } from '../../utils/portraitAuraConfig.js'
import {
  PORTRAIT_EFFECT_CHANGE_EVENT,
  readPortraitEffectEnabled
} from '../../utils/pagePreferences.js'

const props = defineProps({
  element: {
    type: [String, Number],
    default: ''
  },
  active: {
    type: Boolean,
    default: true
  }
})

const layerRef = ref(null)
const canvasRef = ref(null)

const prefEnabled = ref(readPortraitEffectEnabled())
const reducedMotion = ref(false)
const inViewport = ref(true)
const pageVisible = ref(typeof document === 'undefined' ? true : document.visibilityState !== 'hidden')

const preset = computed(() => getPortraitAuraPreset(props.element))
const auraEnabled = computed(() => prefEnabled.value && !reducedMotion.value)
const shouldAnimate = computed(() => auraEnabled.value && props.active && inViewport.value && pageVisible.value)

const auraStyle = computed(() => ({
  '--aura-glow-core': preset.value.glowCore,
  '--aura-glow-mid': preset.value.glowMid
}))

let ctx = null
let particles = []
let width = 0
let height = 0
let dpr = 1
let rafId = 0
let running = false
let startMs = 0
let elapsedSec = 0
let resizeObserver = null
let intersectionObserver = null
let motionMediaQuery = null

function syncCanvasSize() {
  const canvas = canvasRef.value
  if (!canvas) return false
  const cssW = canvas.clientWidth
  const cssH = canvas.clientHeight
  if (!cssW || !cssH) return false
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  const nextW = Math.max(1, Math.round(cssW * dpr))
  const nextH = Math.max(1, Math.round(cssH * dpr))
  if (canvas.width !== nextW || canvas.height !== nextH) {
    canvas.width = nextW
    canvas.height = nextH
  }
  width = cssW
  height = cssH
  if (!ctx) {
    ctx = canvas.getContext('2d')
  }
  return Boolean(ctx)
}

function drawFourPointStar(ctx, size, fill, accent, alpha) {
  const outer = size
  const inner = size * 0.24
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const a0 = (i * Math.PI) / 2
    const a1 = a0 + Math.PI / 4
    const ox = Math.cos(a0) * outer
    const oy = Math.sin(a0) * outer
    const ix = Math.cos(a1) * inner
    const iy = Math.sin(a1) * inner
    if (i === 0) ctx.moveTo(ox, oy)
    else ctx.lineTo(ox, oy)
    ctx.lineTo(ix, iy)
  }
  ctx.closePath()
  ctx.globalAlpha = alpha * 0.78
  ctx.fillStyle = fill
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 0, Math.max(1, size * 0.2), 0, Math.PI * 2)
  ctx.globalAlpha = alpha * 0.9
  ctx.fillStyle = accent
  ctx.fill()
}

function drawFrame(t) {
  if (!syncCanvasSize() || !ctx) return
  const cfg = preset.value

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    const totalRise = height + 40
    const travel = (p.yNorm * totalRise + t * cfg.riseSpeed * p.speedMul) % totalRise
    const y = height + 20 - travel
    const life = Math.max(0, Math.min(1, travel / totalRise))

    const rawX = (p.xNorm * width + t * cfg.driftX * p.speedMul) % (width + 32)
    const swayVal = Math.sin(t * (0.75 + p.speedMul * 0.4) + p.phase)
    const x = rawX - 16 + swayVal * cfg.swayAmp

    const fadeIn = Math.min(1, life / 0.18)
    const fadeOut = Math.min(1, (1 - life) / 0.24)
    const twinkle = 0.60 + 0.40 * Math.sin(t * p.twinkleSpeed + p.phase * 1.9)
    // 克制整体存在感，避免抢夺原画注意力
    const alpha = fadeIn * fadeOut * twinkle * 0.74
    if (alpha <= 0.01) continue

    const fill = p.useAltColor ? cfg.colorB : cfg.colorA
    const accent = cfg.accent || 'rgba(255, 255, 255, 0.85)'

    if (cfg.shape === 'bubble') {
      // 水属性：清透水泡（淡填 + 细环 + 白色高光点）
      ctx.beginPath()
      ctx.arc(x, y, p.size, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.globalAlpha = alpha * 0.22
      ctx.fill()

      ctx.globalAlpha = alpha * 0.74
      ctx.lineWidth = 1.15
      ctx.strokeStyle = fill
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(x - p.size * 0.32, y - p.size * 0.32, Math.max(1, p.size * 0.24), 0, Math.PI * 2)
      ctx.fillStyle = accent
      ctx.globalAlpha = alpha * 0.8
      ctx.fill()
    } else if (cfg.shape === 'flame') {
      // 火属性：软萌绘本风圆润小火苗（65%）+ 暖光柔圆小星火（35%）
      ctx.save()
      ctx.translate(x, y)
      if (i % 3 === 0) {
        // 柔和圆头小星火 + 淡暖光晕
        const r = p.size * 1.4
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
        glow.addColorStop(0, cfg.colorB)
        glow.addColorStop(0.55, cfg.colorA)
        glow.addColorStop(1, 'rgba(248, 168, 72, 0)')
        ctx.globalAlpha = alpha * 0.45
        ctx.fillStyle = glow
        ctx.beginPath()
        ctx.arc(0, 0, r, 0, Math.PI * 2)
        ctx.fill()

        ctx.rotate(t * 0.35 + p.phase)
        const arm = p.size * 0.78
        ctx.strokeStyle = accent
        ctx.lineWidth = 1.6
        ctx.lineCap = 'round'
        ctx.globalAlpha = alpha * 0.78
        ctx.beginPath()
        ctx.moveTo(-arm, 0)
        ctx.lineTo(arm, 0)
        ctx.moveTo(0, -arm)
        ctx.lineTo(0, arm)
        ctx.stroke()

        ctx.beginPath()
        ctx.arc(0, 0, Math.max(1.2, p.size * 0.28), 0, Math.PI * 2)
        ctx.fillStyle = accent
        ctx.globalAlpha = alpha * 0.88
        ctx.fill()
      } else {
        // 胖嘟嘟微卷尖的小火苗 + 柔和暖光圈 + 顶部小火花点
        const s = p.size
        const tilt = swayVal * 0.22
        const tipSway = Math.sin(t * 3.1 + p.phase) * s * 0.22
        ctx.rotate(tilt)

        // 外圈极淡暖晕
        const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 1.9)
        halo.addColorStop(0, cfg.colorB)
        halo.addColorStop(1, 'rgba(248, 168, 72, 0)')
        ctx.globalAlpha = alpha * 0.28
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(0, 0, s * 1.9, 0, Math.PI * 2)
        ctx.fill()

        // 圆润外焰（底部饱满圆肚，火尖轻轻弯曲）
        ctx.beginPath()
        ctx.moveTo(tipSway, -s * 1.25)
        ctx.bezierCurveTo(s * 0.95, -s * 0.55, s * 1.12, s * 0.72, 0, s * 0.82)
        ctx.bezierCurveTo(-s * 1.12, s * 0.72, -s * 0.95, -s * 0.55, tipSway, -s * 1.25)
        ctx.closePath()
        ctx.globalAlpha = alpha * 0.66
        ctx.fillStyle = fill
        ctx.fill()

        // 柔和描边增加手绘绘本感
        ctx.strokeStyle = cfg.colorA
        ctx.lineWidth = 0.85
        ctx.globalAlpha = alpha * 0.55
        ctx.stroke()

        // 奶黄色圆润内焰芯
        ctx.beginPath()
        ctx.moveTo(tipSway * 0.4, -s * 0.38)
        ctx.bezierCurveTo(s * 0.52, -s * 0.02, s * 0.52, s * 0.56, 0, s * 0.60)
        ctx.bezierCurveTo(-s * 0.52, s * 0.56, -s * 0.52, -s * 0.02, tipSway * 0.4, -s * 0.38)
        ctx.closePath()
        ctx.globalAlpha = alpha * 0.85
        ctx.fillStyle = accent
        ctx.fill()

        // 飘在火苗上方的一颗迷你小火星点
        ctx.beginPath()
        ctx.arc(tipSway * 1.4, -s * 1.62, Math.max(0.9, s * 0.2), 0, Math.PI * 2)
        ctx.fillStyle = cfg.colorB
        ctx.globalAlpha = alpha * 0.62
        ctx.fill()
      }
      ctx.restore()
    } else if (cfg.shape === 'leaf') {
      // 风属性：圆润可爱绘本小嫩叶带短叶柄（65%）+ 带可爱小卷尾的柔和微风线（35%）
      ctx.save()
      ctx.translate(x, y)
      if (i % 3 === 0) {
        // 绘本风小卷尾柔风弧线
        const len = p.size * 2.1
        const curlR = Math.max(2.6, p.size * 0.46)
        ctx.rotate(-0.22 + swayVal * 0.1)
        ctx.beginPath()
        ctx.moveTo(-len, curlR * 0.4)
        ctx.quadraticCurveTo(-len * 0.1, -curlR * 0.85, len * 0.58, -curlR * 0.25)
        // 末端轻柔卷起一个小圆弧
        ctx.arc(len * 0.58, -curlR * 1.15, curlR * 0.9, Math.PI * 0.5, -Math.PI * 0.75, true)
        ctx.strokeStyle = fill
        ctx.lineWidth = 1.25
        ctx.lineCap = 'round'
        ctx.globalAlpha = alpha * 0.56
        ctx.stroke()
      } else {
        // 圆润胖乎乎的小嫩叶 + 短叶柄 + 温柔浅叶脉
        const s = p.size
        ctx.rotate(p.rot * 0.55 + t * p.rotSpeed * 0.8 + swayVal * 0.32)

        // 叶片主体（左圆润带柄，右柔和微尖）
        ctx.beginPath()
        ctx.moveTo(-s * 0.95, 0)
        ctx.bezierCurveTo(-s * 0.72, -s * 0.92, s * 0.42, -s * 0.85, s * 1.15, 0)
        ctx.bezierCurveTo(s * 0.42, s * 0.85, -s * 0.72, s * 0.92, -s * 0.95, 0)
        ctx.closePath()
        ctx.globalAlpha = alpha * 0.58
        ctx.fillStyle = fill
        ctx.fill()

        ctx.strokeStyle = cfg.colorA
        ctx.lineWidth = 0.85
        ctx.globalAlpha = alpha * 0.52
        ctx.stroke()

        // 短短的可爱小叶柄
        ctx.beginPath()
        ctx.moveTo(-s * 0.92, 0)
        ctx.quadraticCurveTo(-s * 1.28, s * 0.14, -s * 1.45, s * 0.34)
        ctx.strokeStyle = cfg.colorA
        ctx.lineWidth = 1.05
        ctx.lineCap = 'round'
        ctx.globalAlpha = alpha * 0.62
        ctx.stroke()

        // 柔和主叶脉 + 一对小侧脉
        ctx.beginPath()
        ctx.moveTo(-s * 0.72, 0)
        ctx.quadraticCurveTo(0, -s * 0.08, s * 0.82, 0)
        ctx.moveTo(-s * 0.12, -s * 0.03)
        ctx.lineTo(s * 0.22, -s * 0.34)
        ctx.moveTo(-s * 0.12, 0.03)
        ctx.lineTo(s * 0.22, s * 0.34)
        ctx.strokeStyle = accent
        ctx.lineWidth = 0.8
        ctx.lineCap = 'round'
        ctx.globalAlpha = alpha * 0.72
        ctx.stroke()
      }
      ctx.restore()
    } else if (cfg.shape === 'sand') {
      // 地属性：随风轻扬的细腻沙尘（微粒浮沙 + 极淡流沙短丝）
      ctx.save()
      ctx.translate(x, y)
      if (i % 4 === 0) {
        // 极淡流沙微风丝（两端渐隐，营造扬尘空气感）
        const len = 18 + p.size * 10
        ctx.rotate(-0.18 + swayVal * 0.07)
        const grad = ctx.createLinearGradient(-len, 0, len, 0)
        grad.addColorStop(0, 'rgba(186, 146, 86, 0)')
        grad.addColorStop(0.5, cfg.colorB)
        grad.addColorStop(1, 'rgba(186, 146, 86, 0)')
        ctx.beginPath()
        ctx.moveTo(-len, 0)
        ctx.quadraticCurveTo(0, -3.5, len, -1.2)
        ctx.strokeStyle = grad
        ctx.lineWidth = 1.15
        ctx.lineCap = 'round'
        ctx.globalAlpha = alpha * 0.48
        ctx.stroke()
      } else {
        // 细碎不规则沙尘微粒（两三颗轻散成小簇，避免孤立大圆点）
        const r = p.size
        ctx.rotate(p.rot + t * 0.25)
        ctx.fillStyle = fill
        ctx.globalAlpha = alpha * 0.68
        ctx.beginPath()
        ctx.ellipse(0, 0, r * 1.25, r * 0.78, 0.3, 0, Math.PI * 2)
        ctx.fill()

        // 伴随 1~2 颗极微小的扬尘副粒
        ctx.fillStyle = accent
        ctx.globalAlpha = alpha * 0.56
        ctx.beginPath()
        ctx.arc(r * 3.2, -r * 1.4, Math.max(0.75, r * 0.48), 0, Math.PI * 2)
        ctx.fill()

        if (i % 2 === 0) {
          ctx.fillStyle = cfg.colorA
          ctx.globalAlpha = alpha * 0.44
          ctx.beginPath()
          ctx.arc(-r * 2.6, r * 1.9, Math.max(0.65, r * 0.4), 0, Math.PI * 2)
          ctx.fill()
        }
      }
      ctx.restore()
    } else {
      // 默认/无属性：典籍暖金四角星芒
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t * 0.3 + p.phase)
      drawFourPointStar(ctx, p.size, fill, accent, alpha)
      ctx.restore()
    }
  }

  ctx.restore()
}

function tick(now) {
  if (!running) return
  if (!startMs) startMs = now
  const t = elapsedSec + (now - startMs) * 0.001
  drawFrame(t)
  rafId = window.requestAnimationFrame(tick)
}

function start() {
  if (running || !shouldAnimate.value) return
  running = true
  startMs = 0
  rafId = window.requestAnimationFrame(tick)
}

function pause() {
  if (!running) return
  running = false
  if (rafId) {
    window.cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (startMs) {
    elapsedSec += (performance.now() - startMs) * 0.001
    startMs = 0
  }
}

function bindObservers() {
  cleanupObservers()
  if (typeof ResizeObserver !== 'undefined' && layerRef.value) {
    resizeObserver = new ResizeObserver(() => {
      drawFrame(elapsedSec)
    })
    resizeObserver.observe(layerRef.value)
  }
  if (typeof IntersectionObserver !== 'undefined' && layerRef.value) {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]) inViewport.value = entries[0].isIntersecting
      },
      { threshold: 0.02 }
    )
    intersectionObserver.observe(layerRef.value)
  }
}

function cleanupObservers() {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (intersectionObserver) {
    intersectionObserver.disconnect()
    intersectionObserver = null
  }
}

function handlePrefChange(e) {
  const nextMode = e?.detail
  prefEnabled.value = nextMode ? nextMode !== 'off' : readPortraitEffectEnabled()
}

function handleVisibilityChange() {
  pageVisible.value = document.visibilityState !== 'hidden'
}

function handleMotionChange(e) {
  reducedMotion.value = Boolean(e.matches)
}

watch(
  preset,
  (nextPreset) => {
    particles = createAuraParticles(nextPreset)
    if (auraEnabled.value) drawFrame(elapsedSec)
  },
  { immediate: true }
)

watch(auraEnabled, async (enabled) => {
  if (!enabled) {
    pause()
    cleanupObservers()
    ctx = null
    return
  }
  await nextTick()
  ctx = null
  bindObservers()
  drawFrame(elapsedSec)
  start()
})

watch(shouldAnimate, (active) => {
  if (active) {
    start()
  } else {
    pause()
  }
})

onMounted(async () => {
  if (typeof window !== 'undefined') {
    window.addEventListener(PORTRAIT_EFFECT_CHANGE_EVENT, handlePrefChange)
    if (typeof window.matchMedia === 'function') {
      motionMediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
      reducedMotion.value = Boolean(motionMediaQuery.matches)
      if (typeof motionMediaQuery.addEventListener === 'function') {
        motionMediaQuery.addEventListener('change', handleMotionChange)
      }
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }

  await nextTick()
  if (auraEnabled.value) {
    bindObservers()
    drawFrame(elapsedSec)
    start()
  }
})

onBeforeUnmount(() => {
  pause()
  cleanupObservers()
  ctx = null
  if (typeof window !== 'undefined') {
    window.removeEventListener(PORTRAIT_EFFECT_CHANGE_EVENT, handlePrefChange)
  }
  if (motionMediaQuery && typeof motionMediaQuery.removeEventListener === 'function') {
    motionMediaQuery.removeEventListener('change', handleMotionChange)
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})
</script>

<style scoped>
.portrait-aura-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  z-index: 0;
}

.portrait-aura-layer__glow {
  position: absolute;
  inset: -8%;
  background: radial-gradient(
    ellipse 58% 64% at 50% 50%,
    var(--aura-glow-core, rgba(186, 148, 86, 0.2)) 0%,
    var(--aura-glow-mid, rgba(218, 188, 132, 0.08)) 52%,
    transparent 78%
  );
  animation: portrait-aura-breathe 5.4s ease-in-out infinite;
  will-change: opacity, transform;
}

.portrait-aura-layer__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}

@keyframes portrait-aura-breathe {
  0%, 100% {
    opacity: 0.52;
    transform: scale(0.98);
  }
  50% {
    opacity: 0.82;
    transform: scale(1.03);
  }
}

@media (prefers-reduced-motion: reduce) {
  .portrait-aura-layer__glow {
    animation: none;
  }
}
</style>
