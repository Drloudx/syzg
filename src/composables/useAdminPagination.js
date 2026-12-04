import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 构建后台分页条目的页码数组。
 *
 * @param {number} current 当前页码
 * @param {number} total 总页数
 * @param {{ compact?: boolean }} [options]
 * @returns {Array<number | '...'>}
 */
export function buildAdminPaginationItems(current, total, { compact = false } = {}) {
  const safeTotal = Math.max(1, Number(total) || 1)
  const safeCurrent = Math.min(safeTotal, Math.max(1, Number(current) || 1))

  if (safeTotal <= 1) return [1]

  if (compact) {
    if (safeTotal <= 5) {
      return Array.from({ length: safeTotal }, (_, i) => i + 1)
    }
    if (safeCurrent <= 2) {
      return [1, 2, 3, '...', safeTotal]
    }
    if (safeCurrent >= safeTotal - 1) {
      return [1, '...', safeTotal - 2, safeTotal - 1, safeTotal]
    }
    if (safeCurrent === 3) {
      return [1, 2, 3, 4, '...', safeTotal]
    }
    if (safeCurrent === safeTotal - 2) {
      return [1, '...', safeTotal - 3, safeTotal - 2, safeTotal - 1, safeTotal]
    }
    return [1, '...', safeCurrent - 1, safeCurrent, safeCurrent + 1, '...', safeTotal]
  }

  const delta = 2
  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, i) => i + 1)
  }

  let left = safeCurrent - delta
  let right = safeCurrent + delta

  if (left <= 2) {
    left = 2
    right = 2 + delta * 2
  }
  if (right >= safeTotal - 1) {
    right = safeTotal - 1
    left = (safeTotal - 1) - delta * 2
  }

  left = Math.max(2, left)
  right = Math.min(safeTotal - 1, right)

  const items = [1]
  if (left > 2) items.push('...')
  for (let i = left; i <= right; i++) {
    items.push(i)
  }
  if (right < safeTotal - 1) items.push('...')
  items.push(safeTotal)
  return items
}

/**
 * 监听窄屏断点以切换紧凑分页页码数量（默认 `<= 640px`）。
 *
 * @param {number} [breakpoint=640]
 */
export function useCompactPagination(breakpoint = 640) {
  const query = `(max-width: ${breakpoint}px)`
  const isCompact = ref(false)
  let mql = null

  function sync() {
    isCompact.value = Boolean(mql?.matches)
  }

  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    mql = window.matchMedia(query)
    sync()
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', sync)
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(sync)
    }
  })

  onBeforeUnmount(() => {
    if (!mql) return
    if (typeof mql.removeEventListener === 'function') {
      mql.removeEventListener('change', sync)
    } else if (typeof mql.removeListener === 'function') {
      mql.removeListener(sync)
    }
  })

  return isCompact
}
