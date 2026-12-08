import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 公共横向 Tablist 交互原语（Roving Tabindex + 方向键导航 + 拖拽滚动 + 指示器同步）。
 * 供 UiTabs 与 UiSegmentedTabs 共用，保持单一交互契约与零样式耦合。
 */
export function useTablist({
  activeSelector,
  computeIndicator,
  revealPadding = 8
}) {
  const containerRef = ref(null)
  const canScroll = ref(false)
  const isAtEnd = ref(true)
  const isDragging = ref(false)
  const indicatorReady = ref(false)
  const indicatorVisible = ref(false)
  const indicatorStyle = ref({})

  let resizeObserver = null
  let indicatorRaf1 = 0
  let indicatorRaf2 = 0
  let dragPointerId = null
  let dragStartX = 0
  let dragStartScrollLeft = 0
  let dragMoved = false
  let suppressNextClick = false

  const syncIndicator = () => {
    const el = containerRef.value
    const active = el?.querySelector(activeSelector)
    if (!el || !active) {
      indicatorVisible.value = false
      return
    }
    const style = computeIndicator(active, el)
    if (!style) {
      indicatorVisible.value = false
      return
    }
    indicatorStyle.value = style
    indicatorVisible.value = true
  }

  const armIndicatorTransition = () => {
    cancelAnimationFrame(indicatorRaf1)
    cancelAnimationFrame(indicatorRaf2)
    indicatorRaf1 = requestAnimationFrame(() => {
      indicatorRaf2 = requestAnimationFrame(() => {
        indicatorReady.value = true
      })
    })
  }

  const syncScrollState = () => {
    const el = containerRef.value
    if (!el) return
    canScroll.value = el.scrollWidth > el.clientWidth + 1
    isAtEnd.value = !canScroll.value || el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
  }

  const revealActiveTab = () => {
    const el = containerRef.value
    const active = el?.querySelector(activeSelector)
    if (!el || !active) {
      syncScrollState()
      return
    }

    const containerRect = el.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    if (activeRect.left < containerRect.left) {
      el.scrollBy({ left: activeRect.left - containerRect.left - revealPadding, behavior: 'smooth' })
    } else if (activeRect.right > containerRect.right) {
      el.scrollBy({ left: activeRect.right - containerRect.right + revealPadding, behavior: 'smooth' })
    }
    requestAnimationFrame(syncScrollState)
  }

  const handlePointerDown = (event) => {
    const el = containerRef.value
    if (!el || !canScroll.value || event.pointerType !== 'mouse' || event.button !== 0) return
    dragPointerId = event.pointerId
    dragStartX = event.clientX
    dragStartScrollLeft = el.scrollLeft
    dragMoved = false
  }

  const handlePointerMove = (event) => {
    const el = containerRef.value
    if (!el || dragPointerId !== event.pointerId) return
    const deltaX = event.clientX - dragStartX
    if (!dragMoved && Math.abs(deltaX) < 4) return
    if (!dragMoved) el.setPointerCapture(event.pointerId)
    dragMoved = true
    suppressNextClick = true
    isDragging.value = true
    event.preventDefault()
    el.scrollLeft = dragStartScrollLeft - deltaX
  }

  const finishPointerDrag = (event) => {
    const el = containerRef.value
    if (!el || dragPointerId !== event.pointerId) return
    if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId)
    dragPointerId = null
    isDragging.value = false
    syncScrollState()
    if (dragMoved) window.setTimeout(() => { suppressNextClick = false }, 0)
  }

  const cancelPointerDrag = (event) => {
    if (dragPointerId !== event.pointerId) return
    dragPointerId = null
    dragMoved = false
    suppressNextClick = false
    isDragging.value = false
  }

  const consumeDragClick = () => {
    if (!suppressNextClick) return false
    suppressNextClick = false
    return true
  }

  /**
   * 计算 WAI-ARIA roving tabindex：当前选中项为 0，其余为 -1；
   * 若当前值未命中任何启用项，则由首个启用项兜底接收焦点。
   */
  const getTabIndex = (index, options, currentValue, getValue) => {
    const opt = options[index]
    if (!opt || opt.disabled) return -1
    if (getValue(opt) === currentValue) return 0
    const hasMatch = options.some((item) => item && !item.disabled && getValue(item) === currentValue)
    if (hasMatch) return -1
    const firstEnabled = options.findIndex((item) => item && !item.disabled)
    return index === firstEnabled ? 0 : -1
  }

  /**
   * 支持 ArrowLeft / ArrowRight / Home / End 切换页签并同步移动焦点。
   */
  const handleTabKeydown = (event, options, currentValue, getValue, onSelect) => {
    const key = event.key
    if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'Home' && key !== 'End') return

    const enabledIndices = []
    for (let i = 0; i < options.length; i += 1) {
      if (options[i] && !options[i].disabled) enabledIndices.push(i)
    }
    if (!enabledIndices.length) return

    event.preventDefault()

    const tabs = containerRef.value ? [...containerRef.value.querySelectorAll('[role="tab"]')] : []
    const focusedIndex = tabs.indexOf(document.activeElement)
    const activeIndex = enabledIndices.find((idx) => getValue(options[idx]) === currentValue)
    const anchorIndex = focusedIndex >= 0 && !options[focusedIndex]?.disabled
      ? focusedIndex
      : (activeIndex ?? enabledIndices[0])
    const pos = Math.max(0, enabledIndices.indexOf(anchorIndex))

    let nextPos = pos
    if (key === 'ArrowRight') nextPos = (pos + 1) % enabledIndices.length
    else if (key === 'ArrowLeft') nextPos = (pos - 1 + enabledIndices.length) % enabledIndices.length
    else if (key === 'Home') nextPos = 0
    else if (key === 'End') nextPos = enabledIndices.length - 1

    const targetIndex = enabledIndices[nextPos]
    const targetValue = getValue(options[targetIndex])
    if (targetValue !== currentValue) onSelect(targetValue)

    nextTick(() => {
      const nextTabs = containerRef.value?.querySelectorAll('[role="tab"]')
      nextTabs?.[targetIndex]?.focus({ preventScroll: true })
    })
  }

  onMounted(() => {
    nextTick(() => {
      syncScrollState()
      revealActiveTab()
      syncIndicator()
      armIndicatorTransition()
      if ('ResizeObserver' in window && containerRef.value) {
        resizeObserver = new ResizeObserver(() => {
          syncScrollState()
          syncIndicator()
        })
        resizeObserver.observe(containerRef.value)
      }
      document.fonts?.ready?.then(() => syncIndicator())
    })
    window.addEventListener('resize', syncScrollState)
  })

  onBeforeUnmount(() => {
    cancelAnimationFrame(indicatorRaf1)
    cancelAnimationFrame(indicatorRaf2)
    resizeObserver?.disconnect()
    window.removeEventListener('resize', syncScrollState)
  })

  return {
    containerRef,
    canScroll,
    isAtEnd,
    isDragging,
    indicatorReady,
    indicatorVisible,
    indicatorStyle,
    syncScrollState,
    syncIndicator,
    revealActiveTab,
    handlePointerDown,
    handlePointerMove,
    finishPointerDrag,
    cancelPointerDrag,
    consumeDragClick,
    getTabIndex,
    handleTabKeydown
  }
}
