<template>
  <div class="navigation-wrapper" :class="{ 'is-desktop': isDesktop }">
    <!-- 1. 侧边栏模式 (默认) -->
    <template v-if="menuMode === 'side'">
      <Transition name="fade">
        <div v-if="isOpen && !isDesktop" class="nav-mask" @click="handleClose"></div>
      </Transition>
      <Transition :name="isDesktop ? '' : 'slide-side'">
        <div v-if="isOpen || isDesktop" class="side-panel" :class="{ 'desktop-panel': isDesktop }">
          <div v-if="!isDesktop" class="side-header">
            <div class="side-header-title">
              <h2>功能导航</h2>
              <span class="side-header-sub">深渊之歌助手</span>
            </div>
            <button class="close-btn" @click="handleClose">✕</button>
          </div>
          <div
            ref="sideBodyRef"
            class="side-body"
            :class="{ 'is-mobile': !isDesktop, 'paper-panel': !isDesktop, 'corner-nails': !isDesktop }"
            @scroll="syncSideScrollState"
          >
            <div class="side-category-title">
              <span>导航目录</span>
            </div>

            <!-- 首页置顶入口 -->
            <div
              class="side-item side-item--home"
              :class="{ active: currentRoute === '/' }"
              @click="handleNavigate('/')"
            >
              <img :src="getImageUrl('/ui/item_00004.webp')" class="icon-img game-sprite" alt="首页" />
              <span class="item-name">首页</span>
            </div>

            <!-- 分组导航列表（支持展开/收起） -->
            <div class="nav-groups-container">
              <div v-for="cat in navCategories" :key="cat.key" class="nav-category-group">
                <div
                  class="nav-category-header"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                  @click="toggleCategory(cat.key)"
                  role="button"
                  tabindex="0"
                  :aria-expanded="!isCategoryCollapsed(cat.key)"
                  @keydown.enter.space.prevent="toggleCategory(cat.key)"
                >
                  <span class="nav-category-name">{{ cat.title }}</span>
                  <span class="nav-category-line"></span>
                  <span class="nav-category-count">{{ cat.items.length }}</span>
                  <svg class="nav-category-arrow" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                    <path d="M2.5 4.5L6 8L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>

                <div
                  class="nav-category-collapse"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                  @transitionend="syncSideScrollState"
                >
                  <div class="nav-category-collapse__clip">
                    <div class="nav-category-items">
                      <div
                        v-for="item in cat.items"
                        :key="item.path"
                        class="side-item"
                        :class="{ active: currentRoute === item.path }"
                        @click="handleNavigate(item.path)"
                      >
                        <img :src="getImageUrl(item.icon)" class="icon-img game-sprite" />
                        <span class="item-name">{{ item.name }}</span>
                        <span v-if="!isDesktop" class="arrow">›</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <span v-if="isDesktop && canScrollUp" class="side-scroll-cue side-scroll-cue--up" aria-hidden="true"></span>
          <span v-if="isDesktop && canScrollDown" class="side-scroll-cue side-scroll-cue--down" aria-hidden="true"></span>
        </div>
      </Transition>
    </template>

    <!-- 2. 底部抽屉模式 -->
    <template v-else-if="menuMode === 'bottom'">
      <Transition name="fade">
        <div v-if="isOpen" class="nav-mask" @click="handleClose"></div>
      </Transition>
      <Transition name="slide-bottom">
        <div v-if="isOpen" class="bottom-sheet paper-panel corner-nails">
          <div class="sheet-handle" @click="handleClose"></div>
          <div class="sheet-header">
            <h3>功能导航</h3>
            <div class="sheet-header-actions">
              <div
                class="header-home-btn"
                :class="{ active: currentRoute === '/' }"
                @click="handleNavigate('/')"
                title="返回首页"
              >
                <img :src="getImageUrl('/ui/item_00004.webp')" class="home-btn-icon" alt="" />
                <span class="home-btn-text">首页</span>
              </div>
              <button class="close-btn" @click="handleClose">✕</button>
            </div>
          </div>
          <div class="sheet-content">
            <div class="grid-section">
              <div class="grid-category-title">导航目录</div>
              <div v-for="cat in navCategories" :key="cat.key" class="nav-category-group">
                <div
                  class="nav-category-header is-sheet"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                  @click="toggleCategory(cat.key)"
                >
                  <span class="nav-category-name">{{ cat.title }}</span>
                  <span class="nav-category-line"></span>
                  <span class="nav-category-count">{{ cat.items.length }}</span>
                  <svg class="nav-category-arrow" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                    <path d="M2.5 4.5L6 8L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                <div
                  class="nav-category-collapse"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                >
                  <div class="nav-category-collapse__clip">
                    <div class="tools-grid">
                      <div
                        v-for="item in cat.items"
                        :key="item.path"
                        class="grid-item"
                        :class="{ active: currentRoute === item.path }"
                        @click="handleNavigate(item.path)"
                      >
                        <img :src="getImageUrl(item.icon)" class="icon-img game-sprite" />
                        <span class="grid-item-name">{{ item.name }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </template>

    <!-- 3. 顶部下拉模式 -->
    <template v-else-if="menuMode === 'top'">
      <Transition name="fade-top">
        <div v-if="isOpen" class="top-overlay" @click="handleClose">
          <div class="top-panel paper-panel" @click.stop>
            <div class="grid-section">
              <div class="grid-category-title-row">
                <div class="grid-category-title">导航目录</div>
                <div
                  class="header-home-btn"
                  :class="{ active: currentRoute === '/' }"
                  @click="handleNavigate('/')"
                  title="返回首页"
                >
                  <img :src="getImageUrl('/ui/item_00004.webp')" class="home-btn-icon" alt="" />
                  <span class="home-btn-text">首页</span>
                </div>
              </div>
              <div v-for="cat in navCategories" :key="cat.key" class="nav-category-group">
                <div
                  class="nav-category-header is-top"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                  @click="toggleCategory(cat.key)"
                >
                  <span class="nav-category-name">{{ cat.title }}</span>
                  <span class="nav-category-line"></span>
                  <span class="nav-category-count">{{ cat.items.length }}</span>
                  <svg class="nav-category-arrow" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                    <path d="M2.5 4.5L6 8L9.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                <div
                  class="nav-category-collapse"
                  :class="{ 'is-collapsed': isCategoryCollapsed(cat.key) }"
                >
                  <div class="nav-category-collapse__clip">
                    <div class="tools-grid">
                      <div
                        v-for="item in cat.items"
                        :key="item.path"
                        class="grid-item"
                        :class="{ active: currentRoute === item.path }"
                        @click="handleNavigate(item.path)"
                      >
                        <img :src="getImageUrl(item.icon)" class="icon-img game-sprite" />
                        <span class="grid-item-name">{{ item.name }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getImageUrl } from '../utils/env.js'
import { prefetchDeferredRouteChunks } from '../router/index.js'
import { NAV_ROUTES, getGroupedNavRoutes } from '../config/navRoutes.js'

const props = defineProps({
  isOpen: Boolean,
  items: {
    type: Array,
    default: null
  },
  menuMode: {
    type: String,
    default: 'side' // 'side', 'bottom', 'top'
  },
  isDesktop: {
    type: Boolean,
    default: false
  }
})
const emit = defineEmits(['close'])

const route = useRoute()
const router = useRouter()
function scrollActiveSideItemIntoView({ smooth = false } = {}) {
  const container = sideBodyRef.value
  if (props.menuMode !== 'side' || !container) return
  const activeEl = container.querySelector('.side-item.active')
  if (!activeEl) return

  const cRect = container.getBoundingClientRect()
  const aRect = activeEl.getBoundingClientRect()
  const pad = 16
  if (aRect.top >= cRect.top + pad && aRect.bottom <= cRect.bottom - pad) return

  const targetTop = container.scrollTop + (aRect.top - cRect.top) - (container.clientHeight - aRect.height) / 2
  container.scrollTo({
    top: Math.max(0, targetTop),
    behavior: smooth ? 'smooth' : 'auto'
  })
  syncSideScrollState()
}

// 打开导航即表达跳转意图：补齐首屏空闲预取跳过的最重路由分包（/gacha）。
watch(() => props.isOpen, open => {
  if (!open) return
  prefetchDeferredRouteChunks()
  if (props.menuMode === 'side') {
    nextTick(() => scrollActiveSideItemIntoView({ smooth: false }))
  }
})

const currentRoute = computed(() => route.path)
const sideBodyRef = ref(null)
const canScrollUp = ref(false)
const canScrollDown = ref(false)
let sideBodyResizeObserver = null

const syncSideScrollState = () => {
  const el = sideBodyRef.value
  if (!el || !props.isDesktop) {
    canScrollUp.value = false
    canScrollDown.value = false
    return
  }

  canScrollUp.value = el.scrollTop > 1
  canScrollDown.value = (
    el.scrollHeight > el.clientHeight + 1 &&
    el.scrollTop + el.clientHeight < el.scrollHeight - 1
  )
}

// --- 统一配置导航数据（单一权威来源引入自 config/navRoutes.js） ---
const navList = computed(() => props.items || NAV_ROUTES)

const navCategories = computed(() => {
  const groups = getGroupedNavRoutes({ routes: navList.value, useAdminTitle: false })
  return groups.map((g) => ({
    key: g.key,
    title: g.label,
    items: g.items
  }))
})

const STORAGE_KEY = 'syzg_nav_categories_collapsed'
const collapsedCategories = ref(new Set())

const initCollapsedState = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        collapsedCategories.value = new Set(parsed)
      }
    }
  } catch {}
}

const saveCollapsedState = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...collapsedCategories.value]))
  } catch {}
}

const isCategoryCollapsed = (key) => collapsedCategories.value.has(key)

const toggleCategory = (key) => {
  if (collapsedCategories.value.has(key)) {
    collapsedCategories.value.delete(key)
  } else {
    collapsedCategories.value.add(key)
  }
  saveCollapsedState()
  nextTick(() => {
    syncSideScrollState()
  })
}

// 确保当前所在路由对应的分类始终保持展开，并自动把高亮项滚入左侧可视区
watch(
  () => currentRoute.value,
  (path) => {
    for (const cat of navCategories.value) {
      if (cat.items.some(item => item.path === path)) {
        if (collapsedCategories.value.has(cat.key)) {
          collapsedCategories.value.delete(cat.key)
          saveCollapsedState()
          nextTick(syncSideScrollState)
        }
        break
      }
    }
    nextTick(() => scrollActiveSideItemIntoView({ smooth: true }))
  },
  { immediate: true }
)

initCollapsedState()

const handleClose = () => {
  emit('close')
}

const handleNavigate = (path) => {
  if (currentRoute.value !== path) {
    router.push(path)
  }
  handleClose()
}

onMounted(() => {
  nextTick(() => {
    scrollActiveSideItemIntoView({ smooth: false })
    syncSideScrollState()
    if ('ResizeObserver' in window && sideBodyRef.value) {
      sideBodyResizeObserver = new ResizeObserver(syncSideScrollState)
      sideBodyResizeObserver.observe(sideBodyRef.value)
    }
  })
  window.addEventListener('resize', syncSideScrollState)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncSideScrollState)
  sideBodyResizeObserver?.disconnect()
})
</script>

<style scoped>
/* 蒙版动画 */
.fade-enter-active {
  transition: opacity var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fade-leave-active {
  transition: opacity var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.fade-enter-from, .fade-leave-to {
  opacity: 0;
}

/* 侧边栏过渡 */
.slide-side-enter-active {
  transition: transform var(--dur-slow, 280ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.slide-side-leave-active {
  transition: transform var(--dur-base, 210ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.slide-side-enter-from, .slide-side-leave-to {
  transform: translateX(100%);
}

/* 底部抽屉过渡 */
.slide-bottom-enter-active {
  transition: transform var(--dur-slow, 280ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.slide-bottom-leave-active {
  transition: transform var(--dur-base, 210ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.slide-bottom-enter-from, .slide-bottom-leave-to {
  transform: translateY(100%);
}

/* 顶部下拉过渡 */
.fade-top-enter-active {
  transition: opacity var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fade-top-leave-active {
  transition: opacity var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.fade-top-enter-from, .fade-top-leave-to {
  opacity: 0;
}
.fade-top-enter-active .top-panel {
  transition: transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.fade-top-leave-active .top-panel {
  transition: transform var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.fade-top-enter-from .top-panel, .fade-top-leave-to .top-panel {
  transform: translateY(-14px);
}

/* --- 基础样式 --- */
.navigation-wrapper {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

/* 非桌面（移动端/原生端）时，外层容器不参与父级弹性布局：
   其内部面板（side/bottom/top）均为 fixed 定位，height:100% 会占满
   主区域高度，导致 .app-main 被压缩为 0、页面内容不可见。 */
.navigation-wrapper:not(.is-desktop) {
  height: 0;
  flex: 0 0 0;
  overflow: visible;
}

.nav-mask {
  position: fixed;
  top: 0; left: 0; right: 0; bottom: 0;
  background: var(--modal-overlay, rgba(24, 14, 6, 0.5));
  z-index: var(--navigation-overlay-z, 6000);
}

/* --- 1. 侧边栏样式（模板 sidebar 风格） --- */
.side-panel {
  position: fixed;
  top: 0;
  bottom: 0;
  right: 0;
  width: 62%;
  max-width: 270px;
  z-index: var(--navigation-panel-z, 6001);
  display: flex;
  flex-direction: column;
}

.side-panel.desktop-panel {
  position: relative;
  width: 100%;
  max-width: none;
  z-index: 1;
  margin: 0;
  height: 100%;
  flex: 1;
  display: flex;
  flex-direction: column;

  /* 边框 4：手造皮质缝线与内衬层 (无铆钉) */
  border: 2px solid #7a5c3d;
  box-shadow: inset 0 0 0 4px rgba(223, 206, 179, 0.9), inset 0 0 0 5.5px rgba(143, 115, 81, 0.55), 2px 4px 12px rgba(0, 0, 0, 0.22);
  border-radius: 6px;
  background: #e0cfb4;
  padding: 6px;
  overflow: visible;
  box-sizing: border-box;
}

.dark-mode .side-panel.desktop-panel,
.dark-theme .side-panel.desktop-panel,
.dark-mode .side-panel.desktop-panel,
.dark-theme .side-panel.desktop-panel {
  border-color: #5c4327;
  box-shadow: inset 0 0 0 4px rgba(46, 34, 23, 0.95), inset 0 0 0 5.5px rgba(110, 85, 55, 0.55), 2px 4px 12px rgba(0, 0, 0, 0.4);
  background: #2b1f15;
}

.side-header {
  padding: 18px 16px 14px;
  background: linear-gradient(180deg, var(--wood-soft, #463424), var(--wood, #2b1f15));
  border-bottom: 3px solid var(--accent-bright, #7a9a99);
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.side-header-title h2 {
  margin: 0;
  font-size: 17px;
  color: var(--on-wood-text);
  font-weight: 700;
  letter-spacing: 2px;
  text-shadow: 0 0 5px rgba(0, 0, 0, 0.8);
}

.side-header-sub {
  font-size: 11px;
  color: rgba(223, 206, 179, 0.65);
  margin-top: 3px;
  display: block;
  letter-spacing: 2px;
}

.close-btn {
  background: transparent;
  border: 1px solid rgba(223, 206, 179, 0.35);
  border-radius: 4px;
  font-size: 15px;
  color: var(--on-wood-text);
  cursor: pointer;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s ease;
}
.close-btn:hover {
  background: rgba(223, 206, 179, 0.15);
}

/* 侧栏面板：移动端铺满可用空间 */
.side-body {
  flex: 1;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  padding: 14px 12px;
  border-radius: 0;
  border: none;
  border-left: 2px solid var(--border-color, #8f7351);
  background-color: rgba(223, 206, 179, 0.94);
}
.dark-mode .side-body,
.dark-theme .side-body,
.dark-mode .side-body,
.dark-theme .side-body {
  background-color: rgba(46, 34, 23, 0.95);
}
.side-panel.desktop-panel .side-body {
  flex: 1;
  height: 100%;
  border: none;
  padding: 10px;
  border-radius: 0;
  box-shadow: none;
  background: transparent;
  box-sizing: border-box;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.side-panel.desktop-panel .side-body::-webkit-scrollbar { display: none; }

/* 屏蔽默认铜钉，保持定制暗金边框与挂件纯净质感 */
.side-panel.desktop-panel.corner-nails::before,
.side-panel.desktop-panel.corner-nails::after {
  display: none !important;
}

.side-panel.desktop-panel .side-scroll-cue {
  background: linear-gradient(to bottom, transparent, rgba(224, 207, 180, 0.95) 82%);
  border-bottom-left-radius: 6px;
  border-bottom-right-radius: 6px;
}
.side-panel.desktop-panel .side-scroll-cue--up {
  background: linear-gradient(to top, transparent, rgba(224, 207, 180, 0.95) 82%);
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
}

.dark-mode .side-panel.desktop-panel .side-scroll-cue,
.dark-theme .side-panel.desktop-panel .side-scroll-cue,
.dark-mode .side-panel.desktop-panel .side-scroll-cue,
.dark-theme .side-panel.desktop-panel .side-scroll-cue,
.dark-mode .side-scroll-cue,
.dark-theme .side-scroll-cue,
.dark-mode .side-scroll-cue,
.dark-theme .side-scroll-cue {
  background: linear-gradient(to bottom, transparent, rgba(43, 31, 21, 0.96) 82%) !important;
}

.dark-mode .side-panel.desktop-panel .side-scroll-cue--up,
.dark-theme .side-panel.desktop-panel .side-scroll-cue--up,
.dark-mode .side-panel.desktop-panel .side-scroll-cue--up,
.dark-theme .side-panel.desktop-panel .side-scroll-cue--up,
.dark-mode .side-scroll-cue--up,
.dark-theme .side-scroll-cue--up,
.dark-mode .side-scroll-cue--up,
.dark-theme .side-scroll-cue--up {
  background: linear-gradient(to top, transparent, rgba(43, 31, 21, 0.96) 82%) !important;
}

.dark-mode .side-scroll-cue::after,
.dark-theme .side-scroll-cue::after,
.dark-mode .side-scroll-cue::after,
.dark-theme .side-scroll-cue::after {
  border-right-color: var(--accent, #7faea9) !important;
  border-bottom-color: var(--accent, #7faea9) !important;
}

.side-scroll-cue {
  position: absolute;
  right: 2px;
  bottom: 2px;
  left: 2px;
  height: 34px;
  z-index: 3;
  pointer-events: none;
  background: linear-gradient(to bottom, transparent, var(--paper, #dfceb3) 82%);
}
.side-scroll-cue::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 8px;
  width: 7px;
  height: 7px;
  border-right: 2px solid var(--accent-ink, #557574);
  border-bottom: 2px solid var(--accent-ink, #557574);
  transform: translateX(-50%) rotate(45deg);
}
.side-scroll-cue--up {
  top: 2px;
  bottom: auto;
  background: linear-gradient(to top, transparent, var(--paper, #dfceb3) 82%);
}
.side-scroll-cue--up::after {
  top: 8px;
  bottom: auto;
  transform: translateX(-50%) rotate(225deg);
}

.side-category-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  padding: 6px 10px 8px;
  border-bottom: 2px solid var(--border-color, #8f7351);
  margin-bottom: 10px;
  font-family: var(--font-ui);
  letter-spacing: 2px;
}

.side-item {
  display: flex;
  align-items: center;
  padding: 11px 10px;
  color: var(--text-main, #3e2a14);
  cursor: pointer;
  transition: all 0.18s;
  position: relative;
  border-radius: 4px;
  border-bottom: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
}

.side-item:hover {
  background: var(--hover-bg, rgba(85, 117, 116, 0.14));
}

.side-item .icon-img {
  width: 28px;
  height: 28px;
  margin-right: 10px;
  flex-shrink: 0;
  border-radius: 5px;
  padding: 0;
  object-fit: contain;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
}

.side-panel.desktop-panel .side-item .icon-img {
  width: 34px;
  height: 34px;
}

.side-item .item-name {
  font-size: 15px;
  font-weight: 600;
}

.side-item .arrow {
  margin-left: auto;
  color: var(--border-color, #8f7351);
  font-size: 16px;
  font-weight: bold;
}

.side-item.active {
  color: var(--accent-ink, #557574);
  font-weight: bold;
  background-color: rgba(122, 154, 153, 0.14);
}
.dark-mode .side-item.active {
  color: var(--accent-bright, #93b3b2);
}

.side-item.active::before {
  content: '▸';
  position: absolute;
  left: -2px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--accent-bright, #7a9a99);
  font-size: 14px;
}

/* 桌面端专属：PA 风格（深棕烫金压纹徽章） */
.side-panel.desktop-panel .side-category-title {
  font-size: 14.5px;
  font-weight: 700;
  color: #4a3419;
  padding: 6px 4px 10px;
  margin-bottom: 8px;
  letter-spacing: 2px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1.5px solid rgba(143, 115, 81, 0.45);
}
.side-panel.desktop-panel .side-category-title::after {
  content: '◆';
  font-size: 10px;
  color: #a88452;
}
.dark-mode .side-panel.desktop-panel .side-category-title {
  color: #dfceb3;
  border-bottom-color: rgba(143, 115, 81, 0.3);
}

.side-panel.desktop-panel .side-item {
  display: flex;
  align-items: center;
  padding: 9px 12px;
  margin-bottom: 4px;
  color: #4a341d;
  cursor: pointer;
  position: relative;
  border-radius: 6px;
  border: 1px solid transparent;
  transition: background 0.18s ease, color 0.18s ease, transform 0.18s ease, border-color 0.18s ease;
  background-image: linear-gradient(to right, transparent, rgba(143, 115, 81, 0.18) 20%, rgba(143, 115, 81, 0.18) 80%, transparent);
  background-position: bottom;
  background-size: 100% 1px;
  background-repeat: no-repeat;
  border-bottom: none;
}

.side-panel.desktop-panel .side-item:hover {
  background-color: rgba(245, 237, 222, 0.6);
  transform: translateX(3px);
  color: #2b1f15;
}

.side-panel.desktop-panel .side-item.active {
  background: linear-gradient(135deg, #3e2613, #2b1a0d);
  color: #f7e6c4;
  font-weight: 700;
  box-shadow: 0 3px 8px rgba(43, 31, 21, 0.35), inset 0 1px 1px rgba(255, 215, 140, 0.3);
  border-color: rgba(212, 163, 89, 0.7);
  transform: translateX(3px);
}

.side-panel.desktop-panel .side-item.active::before {
  content: '';
  position: absolute;
  left: 0;
  top: 8px;
  bottom: 8px;
  width: 4px;
  border-radius: 0 3px 3px 0;
  background: linear-gradient(180deg, #ffd78c, #c5913e);
  box-shadow: 0 0 6px rgba(255, 215, 140, 0.7);
  transform: none; /* 关键：重置从通用 .side-item.active::before 继承的 translateY(-50%) */
}

.side-panel.desktop-panel .side-item .icon-img {
  width: 34px;
  height: 34px;
  margin-right: 12px;
  object-fit: contain;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
  transition: transform 0.2s ease;
}

.side-panel.desktop-panel .side-item:hover .icon-img {
  transform: scale(1.08);
}

.side-panel.desktop-panel .side-item.active .icon-img {
  filter: drop-shadow(0 2px 5px rgba(255, 215, 140, 0.45));
}

.side-panel.desktop-panel .side-item .item-name {
  font-size: 14.5px;
  letter-spacing: 0.5px;
  font-weight: 600;
}

.side-panel.desktop-panel .side-item.active .item-name {
  color: #f7e6c4;
}

.dark-mode .side-panel.desktop-panel .side-item {
  color: #dfceb3;
  background-image: linear-gradient(to right, transparent, rgba(143, 115, 81, 0.12) 20%, rgba(143, 115, 81, 0.12) 80%, transparent);
}
.dark-mode .side-panel.desktop-panel .side-item:hover {
  background-color: rgba(60, 45, 30, 0.6);
  color: #f7e6c4;
}

/* --- 2. 底部抽屉样式 --- */
.bottom-sheet {
  position: fixed;
  left: 50%;
  bottom: 0;
  transform: translateX(-50%);
  width: 100%;
  max-width: 860px;
  border-radius: 10px 10px 0 0;
  border-bottom: none;
  max-height: 82vh;
  display: flex;
  flex-direction: column;
  z-index: var(--navigation-panel-z, 6001);
  box-shadow: 0 -4px 24px rgba(0, 0, 0, 0.35);
  box-sizing: border-box;
}

.dark-mode .bottom-sheet,
.dark-mode .bottom-sheet {
  background: #251b13;
  border-color: rgba(168, 132, 82, 0.4);
  box-shadow: 0 -4px 32px rgba(0, 0, 0, 0.7);
}
.dark-mode .sheet-header,
.dark-mode .sheet-header {
  border-bottom-color: rgba(168, 132, 82, 0.35);
}
.dark-mode .top-panel,
.dark-mode .top-panel {
  background: #251b13;
  border-color: rgba(168, 132, 82, 0.4);
}

.sheet-handle {
  width: 40px;
  height: 5px;
  background: var(--border-color, #8f7351);
  border-radius: 3px;
  margin: 8px auto 6px;
  cursor: pointer;
}

.sheet-header {
  padding: 8px 16px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 2px solid var(--border-color, #8f7351);
}

.sheet-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.header-home-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px 4px 8px;
  background: rgba(143, 115, 81, 0.14);
  border: 1px solid rgba(143, 115, 81, 0.4);
  border-radius: 16px;
  cursor: pointer;
  transition: all 0.15s ease;
  user-select: none;
}
.header-home-btn:hover {
  background: rgba(143, 115, 81, 0.24);
  border-color: rgba(168, 132, 82, 0.7);
}
.header-home-btn:active {
  transform: scale(0.96);
}
.header-home-btn.active {
  background: rgba(143, 115, 81, 0.28);
  border-color: #8f7351;
}
.home-btn-icon {
  width: 18px;
  height: 18px;
  object-fit: contain;
  display: block;
}
.home-btn-text {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-main, #3e2a14);
  line-height: 1;
}

.sheet-header .close-btn {
  color: var(--text-main, #3e2a14);
  border-color: rgba(143, 115, 81, 0.4);
}
.sheet-header .close-btn:hover {
  background: rgba(143, 115, 81, 0.15);
}

.dark-mode .header-home-btn {
  background: rgba(223, 206, 179, 0.08);
  border-color: rgba(168, 132, 82, 0.35);
}
.dark-mode .header-home-btn:hover {
  background: rgba(223, 206, 179, 0.18);
  border-color: rgba(168, 132, 82, 0.6);
}
.dark-mode .header-home-btn.active {
  background: rgba(168, 132, 82, 0.3);
  border-color: rgba(223, 206, 179, 0.5);
}
.dark-mode .home-btn-text {
  color: #e6d3b3;
}
.dark-mode .sheet-header .close-btn {
  color: #dfceb3;
  border-color: rgba(223, 206, 179, 0.35);
}

.grid-category-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 6px 4px 10px;
}
.grid-category-title-row .grid-category-title {
  margin: 0;
}

.sheet-header h3 {
  margin: 0;
  font-size: 15px;
  color: var(--text-main, #3e2a14);
  font-weight: 700;
  letter-spacing: 2px;
}

.sheet-content {
  padding: 12px 16px calc(24px + var(--safe-bottom, 0px));
  overflow-y: auto;
}

.grid-category-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  margin: 14px 0 8px 4px;
  letter-spacing: 1px;
}

.grid-section:first-child .grid-category-title {
  margin-top: 0;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 12px;
}
@media (max-width: 400px) {
  .tools-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.grid-item {
  background: rgba(233, 220, 195, 0.7);
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  border-radius: 5px;
  padding: 12px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: all 0.18s;
  text-align: center;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.16);
}
.dark-mode .grid-item,
.dark-mode .grid-item {
  background: rgba(48, 35, 23, 0.85);
  border-color: rgba(143, 115, 81, 0.35);
}

.grid-item:hover {
  background: rgba(233, 220, 195, 1);
  border-color: var(--accent-bright, #7a9a99);
}

.dark-mode .grid-item:hover,
.dark-mode .grid-item:hover {
  background: rgba(68, 50, 33, 0.95);
  border-color: var(--accent-bright);
}

.grid-item .icon-img {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  background: transparent;
  border: none;
  border-radius: 0;
  padding: 0;
  object-fit: contain;
  box-sizing: border-box;
  filter: drop-shadow(0 2px 4px rgba(43, 31, 21, 0.22));
}

.grid-item-name {
  font-size: 12px;
  color: var(--text-main, #3e2a14);
  line-height: 1.3;
  font-weight: 600;
}

.grid-item.active {
  background: var(--wood, #2b1f15);
  border-color: #17100a;
}
.grid-item.active .grid-item-name {
  color: var(--on-wood-text);
  font-weight: 700;
}

/* --- 3. 顶部下拉样式 --- */
.top-overlay {
  position: fixed;
  top: calc(var(--header-height, 60px) + var(--safe-top, 0px));
  left: 0; right: 0; bottom: 0;
  background: var(--modal-overlay, rgba(24, 14, 6, 0.45));
  backdrop-filter: blur(3px);
  -webkit-backdrop-filter: blur(3px);
  z-index: var(--navigation-panel-z, 6001);
}

.top-panel {
  padding: 16px;
  border-radius: 0 0 10px 10px;
  border-top: none;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35);
  max-height: 75vh;
  overflow-y: auto;
  max-width: 860px;
  margin: 0 auto;
  width: 100%;
  box-sizing: border-box;
}

@media (max-width: 767px) {
  .top-overlay {
    top: calc(var(--header-height, 60px) + 46px + var(--safe-top, 0px));
  }
}

/* --- 4. 分类分组与展开收起样式 --- */
.nav-category-group {
  margin-bottom: 6px;
}

.nav-category-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 6px 4px;
  font-size: 12px;
  font-weight: 700;
  color: #6b5134;
  cursor: pointer;
  user-select: none;
  transition: color 0.15s ease;
}

.nav-category-header:hover {
  color: #3e2a14;
}

.nav-category-header:focus-visible {
  outline: 1px solid rgba(168, 132, 82, 0.6);
  border-radius: 4px;
}

.nav-category-name {
  letter-spacing: 0.5px;
}

.nav-category-line {
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, rgba(143, 115, 81, 0.45), transparent);
}

.nav-category-count {
  font-size: 11px;
  color: #8c7358;
  font-variant-numeric: tabular-nums;
  font-weight: normal;
}

.nav-category-arrow {
  display: inline-block;
  width: 12px;
  height: 12px;
  color: #9f7d4d;
  flex-shrink: 0;
  transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), color 0.15s ease;
  transform: rotate(0deg);
}

.nav-category-header:hover .nav-category-arrow {
  color: #5c3f1c;
}

.nav-category-header.is-collapsed .nav-category-arrow {
  transform: rotate(-90deg);
}

/* 分组折叠平滑过渡（Grid 真实高度伸缩，收起后禁交互与焦点） */
.nav-category-collapse {
  display: grid;
  grid-template-rows: 1fr;
  opacity: 1;
  visibility: visible;
  transition:
    grid-template-rows var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-base, 210ms) ease,
    visibility 0s;
}
.nav-category-collapse.is-collapsed {
  grid-template-rows: 0fr;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition:
    grid-template-rows var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    opacity var(--dur-fast, 140ms) ease,
    visibility 0s linear var(--dur-base, 210ms);
}
.nav-category-collapse__clip {
  overflow: hidden;
  min-height: 0;
}

/* 抽屉与顶部下拉下的分类标题间距微调 */
.nav-category-header.is-sheet,
.nav-category-header.is-top {
  padding: 6px 4px 6px;
  margin-bottom: 8px;
}

.dark-mode .nav-category-header,
.dark-theme .nav-category-header {
  color: #cbb898;
}

.dark-mode .nav-category-header:hover,
.dark-theme .nav-category-header:hover {
  color: #f7e6c4;
}

.dark-mode .nav-category-line,
.dark-theme .nav-category-line {
  background: linear-gradient(90deg, rgba(168, 132, 82, 0.45), transparent);
}

.dark-mode .nav-category-count,
.dark-theme .nav-category-count {
  color: #a89476;
}

.dark-mode .nav-category-arrow,
.dark-theme .nav-category-arrow {
  color: #c5913e;
}

.dark-mode .nav-category-header:hover .nav-category-arrow,
.dark-theme .nav-category-header:hover .nav-category-arrow {
  color: #f7e6c4;
}

/* --- 首页入口样式 --- */
.side-item--home {
  margin-bottom: 8px;
  background: rgba(143, 115, 81, 0.12);
  border: 1px solid rgba(168, 132, 82, 0.35);
  font-weight: 700;
}

.side-item--home:hover {
  background: rgba(143, 115, 81, 0.22);
  border-color: #a88452;
}

.side-item--home.active {
  background: linear-gradient(135deg, rgba(62, 42, 20, 0.95), rgba(43, 29, 14, 0.95)) !important;
  color: #fff4e0 !important;
  border-color: #d8af56 !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.home-portal-badge {
  font-size: 9px;
  font-weight: 800;
  padding: 1px 4px;
  border-radius: 3px;
  background: #a88452;
  color: #241607;
  letter-spacing: 0.5px;
  margin-left: auto;
}

.side-item--home.active .home-portal-badge {
  background: #d8af56;
  color: #1a0f04;
}

.dark-mode .side-item--home,
.dark-theme .side-item--home {
  background: rgba(143, 115, 81, 0.15);
  border-color: rgba(168, 132, 82, 0.4);
}

.dark-mode .side-item--home.active,
.dark-theme .side-item--home.active {
  background: linear-gradient(135deg, #4d361c, #362412) !important;
  color: #fff4e0 !important;
  border-color: #d8af56 !important;
}
</style>
