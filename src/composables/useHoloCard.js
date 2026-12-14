import { onBeforeUnmount } from 'vue'

/**
 * 轻量 3D 视差 + 光栅扫光卡片交互（纯 CSS 变量驱动，rAF 合并，零第三方依赖）。
 *
 * 设计约束：
 * - 仅在支持精准悬停（hover: hover & pointer: fine）且未开启减弱动态效果的桌面端生效；
 * - 平时静止零开销，仅在当前悬停的单张卡片上更新 `--holo-*` 变量；
 * - 建议将事件绑定在稳定的外层容器，将 3D transform 施加于内层 `.holo-stage`，彻底避免边缘抖动。
 */
export function useHoloCard(options = {}) {
  const defaultMaxTilt = Number(options.maxTilt) > 0 ? Number(options.maxTilt) : 9
  let rafId = 0
  let pendingTask = null

  const canAnimate = () => {
    if (typeof document !== 'undefined' && document.documentElement?.dataset?.holoMode === 'off') return false
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    return window.matchMedia('(hover: hover) and (pointer: fine)').matches
  }

  const flush = () => {
    rafId = 0
    const task = pendingTask
    pendingTask = null
    if (!task) return
    const { el, clientX, clientY, maxTilt } = task
    if (!el || !el.isConnected) return

    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return

    const x = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)
    const y = Math.min(Math.max((clientY - rect.top) / rect.height, 0), 1)
    const dx = (x - 0.5) * 2 // -1 .. +1
    const dy = (y - 0.5) * 2 // -1 .. +1

    const rotateY = (dx * maxTilt).toFixed(2)
    const rotateX = (-dy * maxTilt).toFixed(2)
    const px = (x * 100).toFixed(1)
    const py = (y * 100).toFixed(1)
    const angle = (118 + dx * 28 - dy * 14).toFixed(1)
    // 光栅位移：随视角在 -40% ~ +40% 之间顺滑错位，模拟物理光栅斜纹折光
    const bgX = (50 + dx * 38).toFixed(1)
    const bgY = (50 + dy * 38).toFixed(1)

    const style = el.style
    style.setProperty('--holo-rx', `${rotateX}deg`)
    style.setProperty('--holo-ry', `${rotateY}deg`)
    style.setProperty('--holo-dx', dx.toFixed(3))
    style.setProperty('--holo-dy', dy.toFixed(3))
    style.setProperty('--holo-px', `${px}%`)
    style.setProperty('--holo-py', `${py}%`)
    style.setProperty('--holo-bg-x', `${bgX}%`)
    style.setProperty('--holo-bg-y', `${bgY}%`)
    style.setProperty('--holo-angle', `${angle}deg`)
  }

  const onHoloEnter = (event, maxTilt = defaultMaxTilt) => {
    if (!canAnimate()) return
    const el = event?.currentTarget
    if (!el) return
    el.classList.add('is-holo-active')
    onHoloMove(event, maxTilt)
  }

  const onHoloMove = (event, maxTilt = defaultMaxTilt) => {
    if (!canAnimate()) return
    const el = event?.currentTarget
    if (!el) return
    if (!el.classList.contains('is-holo-active')) {
      el.classList.add('is-holo-active')
    }
    pendingTask = {
      el,
      clientX: event.clientX,
      clientY: event.clientY,
      maxTilt
    }
    if (!rafId) {
      rafId = window.requestAnimationFrame(flush)
    }
  }

  const onHoloLeave = (event) => {
    const el = event?.currentTarget
    if (!el) return
    if (pendingTask?.el === el) {
      pendingTask = null
    }
    el.classList.remove('is-holo-active')
    const style = el.style
    style.setProperty('--holo-rx', '0deg')
    style.setProperty('--holo-ry', '0deg')
    style.setProperty('--holo-dx', '0')
    style.setProperty('--holo-dy', '0')
    style.setProperty('--holo-px', '50%')
    style.setProperty('--holo-py', '50%')
    style.setProperty('--holo-bg-x', '50%')
    style.setProperty('--holo-bg-y', '50%')
    style.setProperty('--holo-angle', '118deg')
  }

  onBeforeUnmount(() => {
    if (rafId) {
      window.cancelAnimationFrame(rafId)
      rafId = 0
    }
    pendingTask = null
  })

  return {
    onHoloEnter,
    onHoloMove,
    onHoloLeave
  }
}
