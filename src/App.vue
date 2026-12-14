<template>
  <div
    ref="appScrollRoot"
    class="app-container"
    :class="{ 'dark-mode': isDarkMode, 'dark-theme': isDarkMode, 'is-native-shell': isNative, 'has-mobile-bottom-bar': navTriggerMode === 'bottom' && !isGachaFullscreen && !isAdminRoute, 'is-mail-reader': route.path === '/partner-mails', 'is-gacha-stage': isGachaFullscreen, 'is-gacha-analysis': route.path.includes('/gacha/analysis') || route.path === '/gacha-analysis', 'is-privacy-page': route.path === '/privacy', 'is-not-found-page': isNotFoundPage, 'is-route-switching': routeNavigating }"
    @scroll.passive="scheduleStickyClipping"
  >
    <header class="app-header">
      <div class="header-content">
        <div class="header-top-row">
          <!-- 标题区点击回首页：用 div + role=link 避免与 hash 路由双触发 -->
          <div
            class="header-left header-left--home"
            role="link"
            tabindex="0"
            :title="`回到首页`"
            @click="goHome"
            @keydown.enter.prevent="goHome"
            @keydown.space.prevent="goHome"
          >
            <img :src="getImageUrl('/ui/logo.webp')" class="app-logo" alt="深渊之歌" />
            <div class="header-title-wrap">
              <h1 class="header-title">{{ pageTitle }}</h1>
              <span class="header-brand">深渊之歌wiki</span>
            </div>
          </div>

          <GlobalSearchBox
            ref="desktopSearchBoxRef"
            container-class="desktop-search"
            v-model="globalQuery"
            :is-search-open="isSearchOpen"
            :loading="isIndexLoading"
            :results="filteredSearchIndex"
            @focus="handleSearchFocus"
            @select="handleSelectSearchResult"
          />

          <div class="header-right">
            <button
              v-if="showThemeToggle"
              class="icon-btn"
              @click="toggleDarkMode"
              :title="isDarkMode ? '切换浅色模式' : '切换暗色模式'"
            >
              <img
                :src="isDarkMode ? getImageUrl('/ui/theme-light.svg') : getImageUrl('/ui/theme-dark.svg')"
                class="theme-icon-img"
                alt="主题切换"
                loading="lazy"
              />
            </button>

            <button
              class="icon-btn header-discussions-btn"
              :class="{ 'is-active': route.path === '/discussions' }"
              @click.stop="openDiscussions"
              :title="route.path === '/discussions' ? '返回上一页' : '讨论区'"
            >
              <img :src="getImageUrl('/ui/chat-bubble.svg')" alt="讨论区" class="theme-icon-img" />
            </button>

            <button
              class="icon-btn header-account-btn"
              @click.stop="openAccountModal()"
              :title="totalUnreadCount > 0 ? `账号（${totalUnreadCount} 条未读提醒）` : '账号'"
              :aria-label="totalUnreadCount > 0 ? `账号，有 ${totalUnreadCount} 条未读提醒` : '账号'"
            >
              <img :src="getImageUrl('/ui/account.svg')" alt="账号" class="theme-icon-img" />
              <span v-if="totalUnreadCount > 0" class="header-unread-badge" data-unread-badge>
                {{ totalUnreadCount > 99 ? '99+' : totalUnreadCount }}
              </span>
            </button>
            <!-- 平板 / 原生壳顶部导航入口（仅 769~1024px 或原生壳，手机端在底部栏或下方搜索栏旁） -->
            <button
              v-if="navTriggerMode !== 'floating' && !isGachaFullscreen"
              type="button"
              class="icon-btn tablet-nav-btn"
              :class="{ 'is-active': isNavOpen, 'mobile-only': !isNative }"
              aria-label="打开导航菜单"
              title="导航菜单"
              @click.stop="isNavOpen = !isNavOpen"
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
                <line x1="4" y1="7" x2="20" y2="7"></line>
                <line x1="4" y1="12" x2="20" y2="12"></line>
                <line x1="4" y1="17" x2="20" y2="17"></line>
              </svg>
            </button>
            <div class="settings-container">
              <button class="icon-btn" @click.stop="toggleSettings" title="设置">
                <img :src="getImageUrl('/ui/setting.svg')" alt="设置" class="setting-icon-img" />
              </button>

              <div v-if="isSettingsOpen" class="settings-mask" @click.stop="isSettingsOpen = false"></div>

              <Transition name="settings-drop">
                <div v-if="isSettingsOpen" class="settings-dropdown paper-panel">
                  <div class="dropdown-item" :class="{ 'mobile-only': !isNative }" @click="showMenuModeModal = true; isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/menu.svg')" class="item-icon" />
                    <span>切换菜单模式</span>
                  </div>
                  <div class="dropdown-item" @click="showNoticeModal = true; isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/announcement.svg')" class="item-icon" />
                    <span>公告</span>
                  </div>
                  <div class="dropdown-item" @click="showPageSettingsModal = true; isSettingsOpen = false">
                    <svg class="item-icon item-icon--svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <line x1="4" y1="6" x2="20" y2="6"></line>
                      <line x1="4" y1="12" x2="20" y2="12"></line>
                      <line x1="4" y1="18" x2="20" y2="18"></line>
                      <circle cx="9" cy="6" r="2" fill="currentColor"></circle>
                      <circle cx="15" cy="12" r="2" fill="currentColor"></circle>
                      <circle cx="10" cy="18" r="2" fill="currentColor"></circle>
                    </svg>
                    <span>页面设置</span>
                  </div>
                  <div class="dropdown-item" @click="showVersionCheckModal = true; isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/update.svg')" class="item-icon" />
                    <span>版本检查</span>
                  </div>
                  <div class="dropdown-item" @click="showAboutModal = true; isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/we.svg')" class="item-icon" />
                    <span>关于我们</span>
                  </div>
                  <div class="dropdown-item" @click="handleExportData(); isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/export .svg')" class="item-icon" />
                    <span>导出数据</span>
                  </div>
                  <div class="dropdown-item" @click="triggerUniversalImport(); isSettingsOpen = false">
                    <img :src="getImageUrl('/ui/output.svg')" class="item-icon" />
                    <span>导入数据</span>
                  </div>
                  <div v-if="isAdmin" class="dropdown-item" @click="goAdmin">
                    <img :src="getImageUrl('/ui/setting.svg')" class="item-icon" />
                    <span>后台管理</span>
                  </div>
                </div>
              </Transition>
            </div>
          </div>
        </div>

        <!-- 移动端搜索行（仅 header / floating 模式显示） -->
        <div class="mobile-search-row">
          <GlobalSearchBox
            container-class="mobile-search"
            v-model="globalQuery"
            :is-search-open="isSearchOpen"
            :results="filteredSearchIndex"
            @focus="handleSearchFocus"
            @select="handleSelectSearchResult"
          />
          <button
            v-if="navTriggerMode === 'header' && !isGachaFullscreen"
            type="button"
            class="mobile-nav-btn"
            :class="{ 'is-active': isNavOpen }"
            aria-label="打开导航菜单"
            title="导航菜单"
            @click.stop="isNavOpen = !isNavOpen"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
              <line x1="4" y1="7" x2="20" y2="7"></line>
              <line x1="4" y1="12" x2="20" y2="12"></line>
              <line x1="4" y1="17" x2="20" y2="17"></line>
            </svg>
            <span>导航</span>
          </button>
        </div>
      </div>
      <div class="header-progress-bar" :class="{ 'is-active': routeLoading && !isAdminRoute }" aria-hidden="true"></div>
    </header>

    <div class="main-layout-row">
      <div v-if="!isNative" class="desktop-sidebar-container desktop-only">
        <NavigationMenu :is-desktop="true" :is-dark="isDarkMode" menu-mode="side" />
      </div>

      <main class="app-main" @click="isSearchOpen = false" @animationend="scheduleStickyClipping">
        <ItemDetailModal 
          v-if="itemModalMounted"
          v-model:visible="itemModalState.visible" 
          :item="itemModalState.item"
          :categoryTree="itemModalState.categoryTree" 
        />
        <!-- 全局怪物详情弹窗：/daily、/dungeons、/chapters 点怪物名时弹出，不跳页 -->
        <MonsterDetailModal
          v-if="monsterModalMounted"
          v-model:visible="monsterModalState.visible"
          :monster-id="monsterModalState.monsterId"
          :initial-level="monsterModalState.initialLevel"
          :scale-hp="monsterModalState.scaleHp"
          :scale-atk="monsterModalState.scaleAtk"
        />
        <!--
          路由切换加载态：**绝对定位覆盖**，不参与页面高度计算。
          🔴 不要改回「占位撑高」（`min-height: 60vh` 之类）。
          撑高会让切页期间的 `scrollHeight` 多出一个中间值：
          旧页 10726 → 空白+占位 ~1200 → 新页 1601，
          滚动条滑块跟着变两跳（先拉满再缩短）。覆盖层则完全不改变文档高度。
          🔴 后台路由一律不显示（`!isAdminRoute`）：后台是独立整屏布局，
          这层会盖在前台地图壳上，出现「转圈浮在导航目录右边、右栏还在」的怪画面。
        -->
        <div v-if="routeLoading && !isAdminRoute" class="route-loading">
          <UiEmptyState type="loading" :text="routeLoadingText" />
        </div>
        <RouterView v-show="!routeLoading || isAdminRoute" />
      </main>

      <!-- 右栏：最新讨论预览与交流群（卡池页隐藏以留出固定画布宽度） -->
      <div v-if="!isNative && route.path !== '/gacha'" class="desktop-right-container desktop-only">
        <aside class="page-info-panel paper-panel corner-nails">
          <div class="info-title-bar">
            <button type="button" class="info-title-text info-title-link" @click="openDiscussions">
              最新讨论
            </button>
            <button type="button" class="info-title-enter" @click="openDiscussions">进入讨论 ✦</button>
          </div>
          <div class="info-body">
            <div
              ref="recentDiscussionsRef"
              class="recent-discussions"
            >
              <ul v-if="recentLoading" class="recent-skeleton-list" data-loading-skeleton aria-hidden="true">
                <li v-for="n in 4" :key="`recent-sk-${n}`" class="recent-skeleton-item">
                  <span class="parchment-skeleton recent-skeleton-avatar"></span>
                  <span class="recent-skeleton-main">
                    <span class="recent-skeleton-head">
                      <span class="parchment-skeleton recent-skeleton-nick"></span>
                      <span class="parchment-skeleton recent-skeleton-time"></span>
                    </span>
                    <span class="parchment-skeleton recent-skeleton-body"></span>
                    <span class="parchment-skeleton recent-skeleton-body is-short"></span>
                  </span>
                </li>
              </ul>
              <p v-else-if="!recentComments.length" class="info-note">还没有讨论。</p>
              <ul v-else class="recent-list">
                <li v-for="c in recentComments" :key="c.id" class="recent-item">
                  <button type="button" class="recent-btn" @click="openDiscussionFor(c)">
                    <img
                      v-if="recentAvatarUrl(c.avatar)"
                      class="recent-avatar"
                      :src="recentAvatarUrl(c.avatar)"
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                    <span v-else class="recent-avatar recent-avatar-fallback" aria-hidden="true">
                      {{ (c.nick || '?').slice(0, 1) }}
                    </span>
                    <span class="recent-main">
                      <span class="recent-header">
                        <span class="recent-nick">{{ c.nick }}</span>
                        <time v-if="c.createdAt" class="recent-time" :datetime="isoTime(c.createdAt)">{{ formatTime(c.createdAt) }}</time>
                      </span>
                      <!--
                        正文里的 `[e:包:名]` 表情 token 也要出图，否则右栏会显示成一串内部标识。
                        **必须套一层普通 inline 容器**：`.recent-body` 是 `display:-webkit-box`
                        的两行截断（-webkit-line-clamp:2），直接塞 `<img>` 会被当成 box item
                        竖着堆起来；包一层 inline span 后，图片回到正常的行内排版，
                        截断仍按这个容器的行数生效。
                      -->
                      <span class="recent-body"><span class="recent-body-text"><EmoticonText :text="c.body" /></span></span>
                    </span>
                  </button>
                </li>
              </ul>
            </div>

            <div class="info-section recent-foot">
              <p class="info-note recent-group">
                <span class="recent-group-label">
                  <img :src="getImageUrl('/ui/icon_group_users.svg')" class="recent-group-icon" alt="" />
                  <span>大书院交流群</span>
                </span>
                <a
                  class="recent-group-link"
                  href="https://qm.qq.com/q/iolDkZyD2E"
                  target="_blank"
                  rel="noopener noreferrer"
                >963318625</a>
              </p>
            </div>


            <SidebarMascot v-if="mascotDesktop" />
          </div>
        </aside>
      </div>
    </div>

    <!-- 手机端底部高频导航栏（<=768px 且为 bottom 模式显示） -->
    <nav
      v-if="navTriggerMode === 'bottom' && !isGachaFullscreen && !isAdminRoute"
      class="mobile-bottom-bar"
      aria-label="移动端快捷导航"
    >
      <button
        type="button"
        class="mobile-bottom-bar__btn"
        :class="{ 'is-active': route.path === '/' && !isNavOpen && !isMobileSearchExpanded }"
        @click.stop="goHomeFromBottomBar"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 10.5L12 3l9 7.5"></path>
          <path d="M5 9.5V20h14V9.5"></path>
          <path d="M10 20v-6h4v6"></path>
        </svg>
        <span>首页</span>
      </button>

      <button
        type="button"
        class="mobile-bottom-bar__btn"
        :class="{ 'is-active': isMobileSearchExpanded }"
        :aria-expanded="isMobileSearchExpanded"
        @click.stop="toggleMobileSearch"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7"></circle>
          <line x1="21" y1="21" x2="16.5" y2="16.5"></line>
        </svg>
        <span>搜索</span>
      </button>

      <button
        type="button"
        class="mobile-bottom-bar__btn"
        :class="{ 'is-active': route.path === '/discussions' && !isNavOpen && !isMobileSearchExpanded }"
        @click.stop="openDiscussionsFromBottomBar"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path>
        </svg>
        <span>讨论</span>
      </button>

      <button
        type="button"
        class="mobile-bottom-bar__btn"
        :class="{ 'is-active': isNavOpen }"
        :aria-expanded="isNavOpen"
        @click.stop="toggleNavFromBottomBar"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
          <line x1="4" y1="6.5" x2="20" y2="6.5"></line>
          <line x1="4" y1="12" x2="20" y2="12"></line>
          <line x1="4" y1="17.5" x2="20" y2="17.5"></line>
        </svg>
        <span>导航</span>
      </button>
    </nav>

    <!-- 移动端边缘吸附可拖动快捷菜单挂件（仅悬浮球模式启用） -->
    <EdgeFloatingWidget
      v-if="navTriggerMode === 'floating'"
      :hidden="isGachaFullscreen"
      @toggle-nav="isNavOpen = !isNavOpen"
    />

    <!-- 侧边导航栏（模拟招募为整页游戏画面，不显示） -->
    <NavigationMenu v-if="!isGachaFullscreen" :class="{ 'mobile-only': !isNative }" :is-open="isNavOpen" :menu-mode="menuMode" @close="isNavOpen = false" />
      
    <UpdateModal v-if="updateModalMounted" ref="updateModalRef" />
    <MenuModeModal v-if="menuModeMounted" v-model="showMenuModeModal" v-model:mode="menuMode" v-model:trigger-mode="navTriggerMode" />
    <PageSettingsModal
      v-if="pageSettingsMounted"
      v-model="showPageSettingsModal"
      v-model:holo-mode="holoCardMode"
      v-model:portrait-effect-mode="portraitEffectMode"
    />
    <NoticeModal v-model="showNoticeModal" />
    <VersionCheckModal v-if="versionCheckMounted" v-model="showVersionCheckModal" @request-update="handleRequestUpdate" />
    <AboutModal v-if="aboutMounted" v-model="showAboutModal" />
    <AccountModal
      v-if="accountModalMounted"
      v-model="isAccountOpen"
      :close-on-auth="accountCloseOnAuth"
      @authenticated="handleAccountAuthenticated"
    />
    <UiModal
      :visible="!!itemLoadError"
      title="物品详情加载失败"
      max-width="480px"
      scroll-id="itemLoadErrorScroll"
      teleport-to="body"
      @update:visible="dismissItemLoadError"
    >
      <div class="message-content">{{ itemLoadError }}</div>
      <template #footer>
        <UiButton @click="loadGlobalItem(route.query.itemId)">重新加载</UiButton>
      </template>
    </UiModal>
    
    <RewardProbabilityModal v-if="rewardModalMounted" />

    <UiModal
      v-model:visible="showMessageModal"
      :title="messageTitle"
      max-width="480px"
      :z-index="12000"
      teleport-to="body"
      @close="onMessageModalClose"
    >
      <div class="message-content">{{ messageText }}</div>
      <template #footer>
        <UiButton @click="onMessageModalClose">确定</UiButton>
      </template>
    </UiModal>
    
    <input
      type="file"
      ref="universalFileInput"
      style="display: none"
      accept=".json"
      @change="handleUniversalImport"
    />

    <!-- 移动端偏上悬浮 Spotlight 搜索浮层 -->
    <Teleport to="body">
      <Transition name="spotlight-overlay">
        <div
          v-if="isMobileSearchExpanded"
          class="spotlight-backdrop"
          :class="{ 'dark-mode': isDarkMode, 'dark-theme': isDarkMode }"
          role="dialog"
          aria-modal="true"
          aria-label="全站快捷搜索"
          @click.self="closeMobileSearch"
        >
          <div class="spotlight-panel paper-panel">
            <GlobalSearchBox
              ref="mobileSearchBoxRef"
              variant="spotlight"
              v-model="globalQuery"
              :is-search-open="isSearchOpen"
              :loading="isIndexLoading"
              :results="filteredSearchIndex"
              :recent-searches="recentSearches"
              @focus="handleSearchFocus"
              @select="handleMobileSelectSearchResult"
              @remove-history="removeRecentSearch"
              @clear-history="clearRecentSearches"
              @close="closeMobileSearch"
            />
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, Teleport, Transition, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import NavigationMenu from './components/NavigationMenu.vue'
import GlobalSearchBox from './components/GlobalSearchBox.vue'
import { avatarPath, avatarCatalogState, loadAvatarCatalog } from './utils/avatarCatalog.js'
import { openAccountModal, registerAccountModal } from './utils/accountModal.js'
import { currentUser, isLoggedIn, refreshUnreadSummary, restoreSession, totalUnreadCount } from './utils/authSession.js'
import { SITE_PAGE_KEY, fetchRecentComments } from './utils/commentApi.js'
import { lastPostedComment, commentPostedAt } from './utils/commentEvents.js'
import UiButton from './components/ui/UiButton.vue'
import UiEmptyState from './components/ui/UiEmptyState.vue'
import UiModal from './components/ui/UiModal.vue'
import EdgeFloatingWidget from './components/ui/EdgeFloatingWidget.vue'
import EmoticonText from './components/EmoticonText.vue'
import { itemModalState, openItemDetail } from './utils/itemModalState'
import { monsterModalState } from './utils/monsterModalState'
import { rewardModalState } from './utils/rewardModalState.js'
import { fetchItemListData } from './utils/itemParser'
import { formatResourceLoadError } from './utils/resourceClient.js'
import { resetModalScrollCoordinator } from './utils/modalScrollCoordinator.js'
import { loadNavPreferences } from './utils/navPreferences.js'
import {
  applyHoloModeToDocument,
  applyPortraitEffectModeToDocument,
  loadPagePreferences,
  savePagePreferences
} from './utils/pagePreferences.js'
import { prefetchRouteChunks, routeLoading, routeLoadingText, routeLoadingTitle, routeNavigating } from './router/index.js'

const UpdateModal = defineAsyncComponent(() => import('./components/UpdateModal.vue'))
const MenuModeModal = defineAsyncComponent(() => import('./components/MenuModeModal.vue'))
const PageSettingsModal = defineAsyncComponent(() => import('./components/PageSettingsModal.vue'))
const NoticeModal = defineAsyncComponent(() => import('./components/NoticeModal.vue'))
const VersionCheckModal = defineAsyncComponent(() => import('./components/VersionCheckModal.vue'))
const AboutModal = defineAsyncComponent(() => import('./components/AboutModal.vue'))
const AccountModal = defineAsyncComponent(() => import('./components/AccountModal.vue'))
const ItemDetailModal = defineAsyncComponent(() => import('./components/ItemDetailModal.vue'))
const MonsterDetailModal = defineAsyncComponent(() => import('./components/MonsterDetailModal.vue'))
const RewardProbabilityModal = defineAsyncComponent(() => import('./components/RewardProbabilityModal.vue'))

import { isBlacklisted } from './config/blacklist.js'
import { navRouteOf } from './config/navRoutes.js'
import { getImageUrl, handleImageFallback, isNative } from './utils/env.js'
import { useBackupData } from './composables/app/useBackupData.js'
import { useGlobalSearch } from './composables/app/useGlobalSearch.js'
import { useNativeShell } from './composables/app/useNativeShell.js'
import { useOverlay } from './composables/useOverlay.js'
import { useVisibilityPolling } from './composables/useVisibilityPolling.js'
import { RECENT_POLL_MS } from './config/discussions.js'

const route = useRoute()
const router = useRouter()

// Load the decorative SVG only when the desktop information panel can be shown.
const SidebarMascot = defineAsyncComponent(() => import('./components/SidebarMascot.vue'))
const mascotDesktop = ref(false)
let mascotViewport
const updateMascotViewport = () => { mascotDesktop.value = !isNative && mascotViewport.matches }
onMounted(() => {
  mascotViewport = window.matchMedia('(min-width: 1025px) and (min-height: 700px)')
  updateMascotViewport()
  mascotViewport.addEventListener('change', updateMascotViewport)
})
onBeforeUnmount(() => mascotViewport?.removeEventListener('change', updateMascotViewport))

const PAGE_TITLES = {
  '/': '书院首页',
  '/items': '物品图鉴',
  '/furniture': '家具图鉴',
  '/facilities': '设施功能',
  '/equip': '装备图鉴',
  '/runes': '符石图鉴',
  '/relics': '遗器图鉴',
  '/heroes': '角色图鉴',
  '/partner-mails': '伙伴邮件',
  '/pets': '魔物图鉴',
  '/monsters': '怪物图鉴',
  '/recipes': '食谱查询',
  '/misc': '其他',
  '/achievement': '成就查询',
  '/diary': '冒险日记',
  '/tasks': '任务图鉴',
  '/events': '事件图鉴',
  '/exchange': '兑换商店',
  '/freight': '货运站',
  '/daily': '日常计划',
  '/petseggs': '魔物收益',
  '/dungeons': '副本图鉴',
  '/chapters': '关卡图鉴',
  '/skins': '角色皮肤',
  '/tower': '神匠之塔',
  '/activity-dungeons': '活动副本',
  '/activities': '活动汇总',
  '/pvp': '挑战赛',
  '/hidden': '被隐藏的物品',
  '/glossary': '词条',
  '/gacha': '模拟招募',
  '/gacha/analysis': '抽卡分析',
  '/damage': '伤害计算',
  '/monster-team': '魔物出战',
  '/admin': '后台',
  '/privacy': '隐私协议',
  '/discussions': '讨论区',
  '/404': '迷失 (404)'
}

const pageTitle = computed(() => {
  if (routeLoading.value && routeLoadingTitle.value) return routeLoadingTitle.value
  return PAGE_TITLES[route.path] || navRouteOf(route.path)?.name || route.meta?.title || '资源库'
})

/** 模拟招募是整页游戏画面：隐藏 Wiki 顶栏与左右栏，画布独占视口（背板由页面自己提供）。 */
const isGachaFullscreen = computed(() => route.path === '/gacha')

/** 404 迷失页面：隐藏左右两栏，主视图全宽居中单栏展示 */
const isNotFoundPage = computed(() => {
  return route.name === 'notFound' || route.name === 'catchAllNotFound' || route.path === '/404'
})

const isNavOpen = ref(false)
const isMobileSearchExpanded = ref(false)
const desktopSearchBoxRef = ref(null)
const mobileSearchBoxRef = ref(null)
const {
  globalQuery,
  isSearchOpen,
  isIndexLoading,
  filteredSearchIndex,
  recentSearches,
  removeRecentSearch,
  clearRecentSearches,
  handleSearchFocus,
  handleSelectSearchResult
} = useGlobalSearch(route, router)

function openMobileSearch() {
  isNavOpen.value = false
  isSettingsOpen.value = false
  isMobileSearchExpanded.value = true
  handleSearchFocus()
  nextTick(() => {
    mobileSearchBoxRef.value?.focusInput?.()
  })
}

function closeMobileSearch() {
  isMobileSearchExpanded.value = false
  isSearchOpen.value = false
  if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
    document.activeElement.blur()
  }
  if (typeof window !== 'undefined' && window.innerWidth <= 1024 && window.scrollY > 0) {
    window.scrollTo(0, 0)
  }
}

function toggleMobileSearch() {
  if (isMobileSearchExpanded.value) closeMobileSearch()
  else openMobileSearch()
}

function handleMobileSelectSearchResult(item) {
  handleSelectSearchResult(item)
  closeMobileSearch()
}

function goHomeFromBottomBar() {
  isNavOpen.value = false
  closeMobileSearch()
  goHome()
}

function toggleNavFromBottomBar() {
  closeMobileSearch()
  isSettingsOpen.value = false
  isNavOpen.value = !isNavOpen.value
}

function openDiscussionsFromBottomBar() {
  isNavOpen.value = false
  closeMobileSearch()
  openDiscussions()
}
const { isDarkMode, toggleDarkMode } = useNativeShell()
const showThemeToggle = true
const isAccountOpen = ref(false)
/** 从评论框等流程呼出时，登录/注册完成后自动关闭弹窗并触发回调 */
const accountCloseOnAuth = ref(false)
let accountAuthSuccessCb = null
/** 移动端跳到隐私页时暂存：离开隐私页返回时恢复账号弹窗 */
const wasRegisteringBeforePrivacy = ref(false)

/**
 * 当前账号是不是管理员（`role >= 1`）。**只用来决定"后台管理"入口显不显示**。
 *
 * ⚠️ 这是**登录时的快照**：账号被降级后本地仍是旧值，入口会多显示一会儿。
 * 真正的准入在服务端（`adminSession` 查 `users.role`），点进去会被闸门挡下并
 * 显示「这个账号不是管理员」。所以这里宁可乐观一点 —— 少一次请求，
 * 而判断错了也不会造成越权。
 */
const isAdmin = computed(() => Number(currentUser.value?.role) >= 1)

/**
 * 当前是否在后台管理路由下。
 *
 * 后台（`/admin/**`）是独立整屏布局，自己有一套左侧目录 + 右侧面板，
 * 前台的 `.app-main` 壳在那时其实是个空容器。路由切换的加载态如果照常渲染，
 * 就会浮在前台那张地图背景上（实测会出现「正在打开「后台·用户」…」
 * 的转圈盖在导航目录右侧、右侧讨论栏还在的怪画面）。
 *
 * 用途：后台自己的子导航切换由 `AdminView` 内部负责（无异步分包、瞬时完成），
 * 不需要前台这层加载态。
 */
const isAdminRoute = computed(() => route.path === '/admin' || route.path.startsWith('/admin/'))

/** 从设置菜单进后台（关掉菜单，避免回来后它还开着） */
function goAdmin() {
  isSettingsOpen.value = false
  router.push('/admin')
}

/** 回到首页：已在首页时不重复 push，避免重置滚动位置 */
function goHome() {
  if (route.path === '/') return
  router.push('/')
}

/**
 * 打开/离开讨论区。
 *
 * 讨论区是独立路由（不在当前页就地替换内容区）：链接可分享可刷新、
 * 滚动天然隔离在内容区里，也不必让 11 个视图各自接入"聊天模式"状态。
 * 在讨论区内再点一次 = 返回上一页。
 */
function openDiscussions() {
  if (route.path === '/discussions') {
    router.back()
    return
  }
  // 从物品详情进入时带上当前物品，讨论区默认定位到它（见 DiscussionsView）
  const query = {}
  if (route.query.itemId) query.page = `item:${route.query.itemId}`
  router.push({ path: '/discussions', query })
}

/** 右栏"最新讨论"：跳到那条讨论所属页面的讨论 */
function openDiscussionFor(comment) {
  router.push({
    path: '/discussions',
    query: { page: comment.pageKey, label: comment.pageLabel || '' }
  })
}

/**
 * 右栏「最新讨论」预览（服务端 `/api/recent` 带 30s 边缘共享缓存）：
 *   1. 路由切换：走 15s 客户端节流 + 30s 服务端缓存；
 *   2. 本机发帖：直接本地追加（`addRecentComment`），不重建 DOM；
 *   3. 定时 / 后台切回：由 `useVisibilityPolling`（`RECENT_POLL_MS` = 30 分钟）走 `fresh` 穿透缓存。
 */
const recentComments = ref([])
const recentLoading = ref(false)
const recentLoaded = ref(false)
const RECENT_CLIENT_THROTTLE_MS = 15000
let recentFetchedAt = 0
let recentInFlight = false
const canShowRecentPanel = () =>
  !isNative && route.path !== '/gacha' && typeof window !== 'undefined' && window.innerWidth >= 1025

async function loadRecentDiscussions({ fresh = false, allowThrottled = false } = {}) {
  if (!canShowRecentPanel()) return
  if (recentInFlight) return
  if (!allowThrottled && !fresh && Date.now() - recentFetchedAt < RECENT_CLIENT_THROTTLE_MS) return
  recentInFlight = true
  // 只在**首次**载入时显示加载态：已有内容时静默替换，否则列表会先被抹掉再重建（闪一下）
  if (!recentLoaded.value) recentLoading.value = true
  try {
    const data = await fetchRecentComments({ fresh })
    /*
     * 接口按"最新在前"返回。右栏要与站内讨论区**同一种阅读顺序**（最新在下），
     * 所以先取最新 5 条、再整体反转成"时间正序"——否则用户会觉得
     * "左边最新在下面、右边最新在上面"，两处对不上（实测被指出过）。
     */
    recentComments.value = (data?.comments || []).slice(0, 5).reverse()
    recentLoaded.value = true
    recentFetchedAt = Date.now()
  } catch {
    // 右栏是辅助信息：失败**保留已有内容**（清空会让它闪一下变成空态），首次失败才留空
    if (!recentLoaded.value) recentComments.value = []
  } finally {
    recentInFlight = false
    recentLoading.value = false
  }
}

/** 讨论区同款相对时间格式化（近 7 天相对时间，超出显示日期） */
function formatTime(unixSec) {
  if (!unixSec) return ''
  const diff = Math.floor(Date.now() / 1000) - unixSec
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} 天前`
  const d = new Date(unixSec * 1000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function isoTime(unixSec) {
  if (!unixSec) return ''
  return new Date(unixSec * 1000).toISOString()
}

/**
 * 本机发表成功后**直接把新评论插进右栏**，不重新拉取。
 *
 * 重新拉取会把整个列表替换掉（即使内容一样，DOM 也会被销毁重建），
 * 用户看到的就是"右栏闪一下"（实测反馈）。
 *
 * ⚠️ **只有站内讨论区（`site:general`）的那条才插**：右栏是"站内讨论区最新"的预览
 * （服务端 `/api/recent` 也只查这一个 `page_key`）。
 * 🔴 不能假设"站内讨论区是唯一评论入口" —— 图鉴详情弹窗也有各自的讨论区
 * （`item:xxx` / `hero:xxx`…），少了这个判断会导致在物品页发的评论也插进右栏，
 * 而服务端刷新后又消失。
 */
function addRecentComment(comment) {
  if (!comment?.id) return
  if (comment.pageKey && comment.pageKey !== SITE_PAGE_KEY) return
  if (recentComments.value.some((c) => c.id === comment.id)) return
  // 最新在下：追加到末尾；超过 5 条时丢掉最旧的一条
  const next = [...recentComments.value, comment]
  recentComments.value = next.slice(-5)
  recentLoaded.value = true
}


watch(() => route.path, () => loadRecentDiscussions())
watch(commentPostedAt, () => addRecentComment(lastPostedComment.value))

/**
 * 定时刷新右栏，让**别人发的**评论也能出现（不必重开页面）。
 *
 * 这里原来是自己写的 `setInterval` + `visibilitychange`，改成共享的
 * `useVisibilityPolling`：同一套边界（后台停跑、切回立即补一次、预渲染不跑、
 * 用 `setTimeout` 递归避免请求慢时堆积）现在只维护一处，讨论区也用它。
 *
 * 间隔用 `config/discussions.js` 的 `RECENT_POLL_MS`（**30 分钟**，2026-11-14 起）。
 * 右栏在每个页面都常驻，是 Workers 请求量的最大来源；原来与讨论区共用 1 分钟，
 * 用户挂在任意页面不动每小时就打 60 次 `/api/recent`，额度被快速吃掉。
 * 讨论区页面仍用 `DISCUSSION_POLL_MS`（1 分钟）——用户正在那里读，需要快。
 * 切页、发表后、从后台切回这三个时机仍会立即刷新，不必等这 30 分钟。
 * 轮询走 `fresh`（跳服务端 30 秒共享缓存 + 时间戳穿透中间层），
 * 否则会撞上那个缓存窗口、看到的是旧快照。
 */
useVisibilityPolling(() => loadRecentDiscussions({ fresh: true }), {
  intervalMs: RECENT_POLL_MS,
  enabled: canShowRecentPanel
})

useVisibilityPolling(() => refreshUnreadSummary(), {
  intervalMs: RECENT_POLL_MS,
  enabled: isLoggedIn
})

/**
 * 右栏每条评论的缩小头像路径。
 * 用与讨论区同一份头像清单（`avatarPath`），没有清单或 ID 未知时返回空串，
 * 模板会退化用昵称首字占位。
 */
function recentAvatarUrl(id) {
  const path = avatarPath(id)
  return path ? getImageUrl(path) : ''
}

// 右栏有带头像的评论时才需要清单（与讨论区同样的按需加载）
watch(
  recentComments,
  (list) => {
    if (list.some((c) => c.avatar) && avatarCatalogState.value === 'idle') loadAvatarCatalog()
  },
  { immediate: true }
)

const recentDiscussionsRef = ref(null)

function scrollToRecentBottom() {
  const el = recentDiscussionsRef.value
  if (!el) return
  el.scrollTop = el.scrollHeight
}

watch(recentComments, () => {
  nextTick(scrollToRecentBottom)
})

/** 注册全局账号弹窗入口，供评论区等未登录流程统一唤起（避免各子组件重复维护弹窗开关） */
registerAccountModal((options = {}) => {
  accountCloseOnAuth.value = Boolean(options?.closeOnAuth)
  accountAuthSuccessCb = typeof options?.onAuthSuccess === 'function' ? options.onAuthSuccess : null
  isAccountOpen.value = true
})

function handleAccountAuthenticated() {
  const cb = accountAuthSuccessCb
  accountAuthSuccessCb = null
  accountCloseOnAuth.value = false
  cb?.()
}

/**
 * 恢复账号会话：把 localStorage 里的令牌拿去问服务端"这还算数吗"。
 *
 * **不 await**：它会打一次网络，没必要卡住首屏。界面在 `sessionState` 变化后
 * 自行更新（未登录/已登录）。
 */
restoreSession().catch((err) => {
  console.warn('[auth] 恢复会话异常:', err?.message)
})

loadRecentDiscussions()

const isSettingsOpen = ref(false)
useOverlay(isNavOpen, { priority: 6001, close: () => { isNavOpen.value = false } })
useOverlay(isMobileSearchExpanded, { priority: 10999, close: closeMobileSearch })
useOverlay(() => !isMobileSearchExpanded.value && isSearchOpen.value && !!globalQuery.value.trim(), {
  priority: 11000,
  close: () => { isSearchOpen.value = false; document.activeElement?.blur() }
})
useOverlay(isSettingsOpen, { priority: 11001, close: () => { isSettingsOpen.value = false } })
const showMenuModeModal = ref(false)
const showPageSettingsModal = ref(false)
const showNoticeModal = ref(false)
const showVersionCheckModal = ref(false)
const showAboutModal = ref(false)
const showMessageModal = ref(false)
const messageTitle = ref('提示')
const messageText = ref('')
const messageCallback = ref(null)

// 粘性按需挂载开关：全局弹窗首次打开后才加载分包并保持挂载（保留关闭过渡动画）
const itemModalMounted = ref(false)
const monsterModalMounted = ref(false)
const accountModalMounted = ref(false)
const rewardModalMounted = ref(false)
const menuModeMounted = ref(false)
const pageSettingsMounted = ref(false)
const versionCheckMounted = ref(false)
const aboutMounted = ref(false)
const updateModalMounted = ref(isNative)

watch(() => itemModalState.visible, (v) => { if (v) itemModalMounted.value = true }, { immediate: true })
watch(
  [() => monsterModalState.visible, () => route.path === '/monsters' && Boolean(route.query.id)],
  ([visible, hasRouteMonster]) => {
    if (visible || hasRouteMonster) monsterModalMounted.value = true
  },
  { immediate: true }
)
watch(isAccountOpen, (v) => {
  if (v) accountModalMounted.value = true
  else {
    accountCloseOnAuth.value = false
    accountAuthSuccessCb = null
  }
}, { immediate: true })
watch(() => rewardModalState.visible, (v) => { if (v) rewardModalMounted.value = true }, { immediate: true })
watch(showMenuModeModal, (v) => { if (v) menuModeMounted.value = true }, { immediate: true })
watch(showPageSettingsModal, (v) => { if (v) pageSettingsMounted.value = true }, { immediate: true })
watch(showVersionCheckModal, (v) => { if (v) versionCheckMounted.value = true }, { immediate: true })
watch(showAboutModal, (v) => { if (v) aboutMounted.value = true }, { immediate: true })

/**
 * 导航菜单呼出方式：`side`（侧边）/ `bottom`（底部）/ `top`（顶部）。
 *
 * 默认 **bottom**：手机端屏幕高度紧张，侧边抽屉从右侧滑出后只剩窄窄一条内容区，
 * 底部抽屉从下方升起、宽度铺满，更适合竖屏阅读与单手操作。
 * 用户改过之后以 `localStorage.menuMode` 为准（设置 → 切换菜单模式）。
 */
const initialNavPrefs = loadNavPreferences()
const menuMode = ref(initialNavPrefs.menuMode)
const navTriggerMode = ref(initialNavPrefs.navTriggerMode)
const initialPagePrefs = loadPagePreferences()
const holoCardMode = ref(initialPagePrefs.holoMode)
const portraitEffectMode = ref(initialPagePrefs.portraitEffectMode)
applyHoloModeToDocument(holoCardMode.value)
applyPortraitEffectModeToDocument(portraitEffectMode.value)
watch(holoCardMode, (mode) => {
  applyHoloModeToDocument(mode)
  savePagePreferences({ holoMode: mode })
})
watch(portraitEffectMode, (mode) => {
  applyPortraitEffectModeToDocument(mode)
  savePagePreferences({ portraitEffectMode: mode })
})
const appScrollRoot = ref(null)
let stickyClipFrame = 0
let pendingClearRaf = 0

/**
 * 页面切换期间顶住滚动范围：切页瞬间记录旧页滚动高度（此刻旧 DOM 仍在），
 * 写入 .main-layout-row 的 --route-pending-h 行内变量作为临时 min-height，
 * 新页加载完成即撤销，避免加载间隙滚动条拇指闪变（先变长再变短）。
 *
 * 🔴 「新页就绪」的判据必须同时认 `.page-view-container` **与** 首页的 `.home-view`。
 * 首页根节点是 `.home-view`（`HomeView.vue` 第 2 行），不是 pvc ——
 * 只查 pvc 时 `page` 为 null、`done` 立刻为 true，防护在第一帧就被撤掉，
 * 表现为「切到首页时滚动条先拉满再缩短」。同一个坑在首屏骨架判据里踩过一次
 * （见下方 `reveal()` 的注释），这里是第二处。
 */
const setRoutePending = () => {
  const root = appScrollRoot.value
  const row = document.querySelector('.main-layout-row')
  if (!root || !row || window.innerWidth < 1025) return
  const h = Math.max(root.scrollHeight, 1)
  row.style.setProperty('--route-pending-h', `${h}px`)
  row.classList.add('is-route-pending')
  if (pendingClearRaf) cancelAnimationFrame(pendingClearRaf)
  const started = performance.now()
  /*
   * 🔴 判定「就绪」后不能立刻撤锁 —— 要再等**稳定帧**。
   *
   * 实测（2026-11-06）：新页根节点在 t≈110ms 出现且没有 loading 骨架，
   * 但它的首帧还没画出来。此时撤锁，高度立刻从 10726 跳到 1601，
   * 这一跳正好落在用户眼前，就是那句「长变短」。
   *
   * 处理：连续 N 帧「页面已就绪且高度不再变化」才撤，让浏览器先把新页画完。
   */
  let stableFrames = 0
  let lastH = -1
  const poll = () => {
    const page =
      document.querySelector('.page-view-container') ||
      document.querySelector('.home-view')
    const ready = !!page && !page.querySelector('.ui-empty-state--loading, .ui-empty-state--error')
    const naturalH = root.scrollHeight
    if (ready) {
      // 自然高度与上一帧相同才算「画稳了」（内容不再长高）
      if (naturalH === lastH) stableFrames += 1
      else stableFrames = 0
      lastH = naturalH
    } else {
      stableFrames = 0
      lastH = -1
    }
    if (stableFrames >= 2 || performance.now() - started > 4000) {
      /*
       * 🔴 解锁与「滚回顶部」必须同时发生。
       *
       * 之前是在切页那一刻就 `scrollTop = 0`：那时轨道还是旧高度，
       * 滑块先在旧轨道上跳到顶（用户看到「往上」），等新高度生效再变长（「再短」）。
       * 现在改成解锁瞬间一次性完成：撤掉 min-height 的同时归零，
       * 位置与高度在同一次布局里提交，只有一次视觉更新。
       */
      document.querySelectorAll('.main-layout-row.is-route-pending').forEach(r => r.classList.remove('is-route-pending'))
      root.scrollTo({ top: 0, behavior: 'auto' })
      scheduleStickyClipping()
      pendingClearRaf = 0
      return
    }
    pendingClearRaf = requestAnimationFrame(poll)
  }
  pendingClearRaf = requestAnimationFrame(poll)
}

const lastClipTopMap = new WeakMap()
const setClipTop = (element, boundary) => {
  if (!element) return
  const next = `${Math.max(0, boundary - element.getBoundingClientRect().top)}px`
  if (lastClipTopMap.get(element) === next) return
  lastClipTopMap.set(element, next)
  element.style.setProperty('--sticky-clip-top', next)
}

/*
 * 桌面端页面级吸顶裁切。
 *
 * 机制：桌面端滚动发生在整个 `.app-container`（见本文件 @media ≥1025px 的
 * `overflow-y: auto`），而 `[data-main-scroll]` 被强制 `overflow-y: visible`。
 * 于是正文上滑时会经过吸顶筛选框所在区域——必须把它裁掉，否则内容会盖到筛选框上方。
 * 裁切量 = 筛选框底边 − 内容容器顶边，写进 `--sticky-clip-top`，
 * 由 `clip-path: inset(var(--sticky-clip-top) 0 0)` 消费。
 *
 * 🔴 两条**不许省**的约定（省掉就静默失效：不报错，只是内容滚到筛选框上面去）：
 *   1. 筛选框必须是 `UiFilterPanel`（它带 `data-sticky-filter` 标记）——
 *      不要再按 class 名（`filter-panel` / `-filter-panel`）猜，改名就会漏。
 *   2. 内容滚动容器必须带 `data-main-scroll`。`UiCardGrid` / `UiVirtualGrid` 已自带；
 *      自建滚动容器（如 `.dungeon-scroll`）必须自己加。
 *
 * 回归入口：`tests/ui/sticky-clip.spec.js`（逐路由实测裁切真的生效）。
 */
const warnStickyClipping = () => {
  if (window.innerWidth < 1025) return
  document.querySelectorAll('.page-view-container').forEach(page => {
    const scrollers = page.querySelectorAll('[data-main-scroll]')
    if (!scrollers.length) return
    const filter = page.querySelector(':scope > [data-sticky-filter]')
    if (filter) return
    const name = page.className || page.parentElement?.className || '(未知页面)'
    console.warn(
      `[sticky-clip] 页面「${name}」有内容滚动容器但没有直接子级的 UiFilterPanel，` +
      '页面级吸顶裁切不会生效（内容会滚到筛选框上方）。' +
      '修法：把筛选框放回 .page-view-container 直接子级，或用 UiFilterPanel。'
    )
  })
}

const isStickyBoundaryNode = (node) =>
  node instanceof Element && (
    node.hasAttribute('data-sticky-filter') ||
    node.hasAttribute('data-main-scroll') ||
    node.classList.contains('ui-modal-overlay')
  )

const shouldSyncStickyFromMutations = (mutations) => {
  for (const mutation of mutations) {
    const target = mutation.target instanceof Element
      ? mutation.target
      : mutation.target?.parentElement
    if (!target) continue
    // 跳过 [data-main-scroll] 内部非弹窗宿主的结构增删（如 UiVirtualGrid 窗口行回收、懒加载追加与表单更新）
    if (target.closest('[data-main-scroll]') && !target.closest('.ui-modal-host')) {
      let touchesBoundary = false
      for (const node of mutation.addedNodes) {
        if (isStickyBoundaryNode(node)) { touchesBoundary = true; break }
      }
      if (!touchesBoundary) {
        for (const node of mutation.removedNodes) {
          if (isStickyBoundaryNode(node)) { touchesBoundary = true; break }
        }
      }
      if (!touchesBoundary) continue
    }
    return true
  }
  return false
}

const updateStickyClipping = () => {
  stickyClipFrame = 0
  if (window.innerWidth < 1025) return

  document.querySelectorAll('.page-view-container').forEach(page => {
    // 只认约定标记；class 名可由页面自由追加（如 dungeon-filter-panel），不再参与匹配
    const filter = page.querySelector(':scope > [data-sticky-filter]')
    if (!filter) return
    const boundary = filter.getBoundingClientRect().bottom
    page.querySelectorAll('[data-main-scroll]').forEach(content => setClipTop(content, boundary))
  })

  document.querySelectorAll('.ui-modal-overlay:not(.is-teleported)').forEach(modal => {
    const header = modal.querySelector('.ui-modal-header')
    const body = modal.querySelector('.ui-modal-body')
    if (header && body) setClipTop(body, header.getBoundingClientRect().bottom)
  })

  syncInlineModalAlignment()
}

/**
 * 内嵌弹窗兜底对齐：弹窗打开且页面在顶部时，把弹窗/中间容器高度
 * 强算为「两栏底边 - 弹窗顶部」，保证与左右两栏底边齐平。底层页面
 * 的显示隐藏由 UiModal 的统一 CSS 生命周期接管，避免关闭过渡时闪现。
 */
const syncInlineModalAlignment = () => {
  if (window.innerWidth < 1025) return
  const root = appScrollRoot.value
  const rightCol = document.querySelector('.desktop-right-container')
  const appMain = document.querySelector('.app-main')
  const overlay = appMain?.querySelector(':scope > .ui-modal-host > .ui-modal-overlay:not(.is-teleported)')
  const pv = appMain ? appMain.querySelector('.page-view-container') : null
  const modalOpen = !!overlay
  // 页面级弹窗（角色/事件/副本等，UiModal 渲染在 .page-view-container 内部）由 CSS 接管，
  // JS 不干预。跨路由时旧 App 弹窗可能仍在退场，必须先清掉它留在新页面上的行内隐藏。
  const pageOverlay = pv?.querySelector(':scope > .ui-modal-host > .ui-modal-overlay:not(.is-teleported)')
  if (pageOverlay) {
    if (overlay) overlay.style.removeProperty('min-height')
    if (appMain?.style.minHeight) appMain.style.removeProperty('min-height')
    return
  }
  if (modalOpen && root && root.scrollTop <= 2 && rightCol && overlay && appMain) {
    // 用 appMain.top（稳定值）而非 overlay.top（进入动画 translateY 期间会偏移）计算目标高度
    const next = `${Math.max(rightCol.getBoundingClientRect().bottom - appMain.getBoundingClientRect().top, 1)}px`
    if (overlay.style.minHeight !== next) overlay.style.minHeight = next
    if (appMain.style.minHeight !== next) appMain.style.minHeight = next
  } else {
    if (overlay && overlay.style.minHeight) overlay.style.removeProperty('min-height')
    if (appMain && appMain.style.minHeight) appMain.style.removeProperty('min-height')
  }
}

const scheduleStickyClipping = () => {
  if (stickyClipFrame) return
  stickyClipFrame = window.requestAnimationFrame(updateStickyClipping)
}

let bootLoadingRaf = 0
let mainObserver = null
let recentDesktopMq = null
const onRecentViewportChange = () => {
  if (recentDesktopMq?.matches && !recentLoaded.value) loadRecentDiscussions()
}
const handleGlobalImageError = event => {
  if (!(event.target instanceof HTMLImageElement) || event.target.closest('[data-image-fallback="custom"]')) return
  handleImageFallback(event)
  // Legacy handlers used to hide failed images; let the shared fallback finish first.
  event.stopImmediatePropagation()
}

const handleGlobalSearchShortcut = (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
  if (String(e.key || '').toLowerCase() !== 'k') return
  if (isGachaFullscreen.value || isAdminRoute.value) return
  e.preventDefault()
  if (typeof window !== 'undefined' && window.innerWidth <= 768) {
    openMobileSearch()
  } else {
    handleSearchFocus()
    desktopSearchBoxRef.value?.focusInput?.()
  }
}

onMounted(() => {
  document.addEventListener('error', handleGlobalImageError, true)
  window.addEventListener('keydown', handleGlobalSearchShortcut)
  window.addEventListener('resize', scheduleStickyClipping, { passive: true })
  window.addEventListener('syzg:sticky-clip-sync', scheduleStickyClipping)
  // 过滤掉 [data-main-scroll] 内部虚拟列表/懒加载节点的滚动突变，仅对结构边界或筛选栏/弹窗变动重算吸顶裁切
  const mainEl = document.querySelector('.app-main')
  if (mainEl && 'MutationObserver' in window) {
    mainObserver = new MutationObserver((mutations) => {
      if (window.innerWidth < 1025) return
      if (shouldSyncStickyFromMutations(mutations)) scheduleStickyClipping()
    })
    mainObserver.observe(mainEl, { childList: true, subtree: true })
  }
  scheduleStickyClipping()
  // 首屏：骨架期隐藏滚动条（gutter 仍占位不横跳），首个页面数据就绪后以终态尺寸亮出
  const rootEl = appScrollRoot.value
  if (rootEl && window.innerWidth >= 1025) {
    rootEl.classList.add('is-boot-loading')
    const started = performance.now()
    let doneFrames = 0
    const reveal = () => {
      /*
       * 就绪判据：**router-view 已经渲染出任一页面根节点**，且没有 loading/error 骨架。
       *
       * 🔴 不能只认 `.page-view-container`：
       * `/` 的书院首页（HomeView.vue）根节点是 `.home-view`，不用这个类。
       * 只认 pvc 会让首页永远判不到「就绪」→ `is-boot-loading` 永不移除 →
       * 它带的 `overflow: hidden` 一直生效，整页无法滚动，
       * 表现为「浏览器整页长截图只能截到一屏」。
       *
       * 兜底：`.app-main` 下出现任意元素即视为已挂载（路由解析空窗期时它是空的）。
       */
      const page =
        document.querySelector('.page-view-container') ||
        document.querySelector('.app-main > *:not(.ui-modal-host)')
      const ready = page && !page.querySelector('.ui-empty-state--loading, .ui-empty-state--error, [data-loading-skeleton]')
      if (ready) doneFrames++
      else doneFrames = 0
      if (doneFrames >= 2 || performance.now() - started > 4000) {
        rootEl.classList.remove('is-boot-loading')
        scheduleStickyClipping()
        // 首屏稳定后再预取其余路由分包：此时不再与首屏数据/图片抢带宽，
        // 之后切换页面无需等待 chunk 下载，消除「先卡一下再切过去」。
        prefetchRouteChunks()
        return
      }
      bootLoadingRaf = requestAnimationFrame(reveal)
    }
    bootLoadingRaf = requestAnimationFrame(reveal)
  } else {
    // 移动端 / 窄屏没有骨架期滚动条处理，但仍要在首屏就绪后预取路由分包（兼容首页 .home-view）。
    const started = performance.now()
    const settle = () => {
      const page =
        document.querySelector('.page-view-container') ||
        document.querySelector('.app-main > *:not(.ui-modal-host)')
      const ready = page && !page.querySelector('.ui-empty-state--loading, .ui-empty-state--error, [data-loading-skeleton]')
      if (ready || performance.now() - started > 4000) {
        prefetchRouteChunks()
        return
      }
      bootLoadingRaf = requestAnimationFrame(settle)
    }
    bootLoadingRaf = requestAnimationFrame(settle)
  }

  if (!isNative && typeof window !== 'undefined' && 'matchMedia' in window) {
    recentDesktopMq = window.matchMedia('(min-width: 1025px)')
    recentDesktopMq.addEventListener('change', onRecentViewportChange)
  }

  nextTick(scrollToRecentBottom)
})

onBeforeUnmount(() => {
  document.removeEventListener('error', handleGlobalImageError, true)
  window.removeEventListener('keydown', handleGlobalSearchShortcut)
  window.removeEventListener('resize', scheduleStickyClipping)
  window.removeEventListener('syzg:sticky-clip-sync', scheduleStickyClipping)
  recentDesktopMq?.removeEventListener('change', onRecentViewportChange)
  if (stickyClipFrame) window.cancelAnimationFrame(stickyClipFrame)
  if (pendingClearRaf) cancelAnimationFrame(pendingClearRaf)
  if (bootLoadingRaf) cancelAnimationFrame(bootLoadingRaf)
  if (mainObserver) mainObserver.disconnect()
})

const showMessage = (text, title = '提示', callback = null) => {
  messageTitle.value = title
  messageText.value = text
  messageCallback.value = callback
  showMessageModal.value = true
}

const onMessageModalClose = () => {
  showMessageModal.value = false
  if (messageCallback.value) {
    messageCallback.value()
    messageCallback.value = null
  }
}

const toggleSettings = () => {
  isSearchOpen.value = false
  isSettingsOpen.value = !isSettingsOpen.value
}

const { universalFileInput, handleExportData, triggerUniversalImport, handleUniversalImport } = useBackupData(showMessage)

const updateModalRef = ref(null)
let pendingUpdateInfo = null

watch(updateModalRef, (inst) => {
  if (inst?.startUpdateWithInfo && pendingUpdateInfo) {
    const target = pendingUpdateInfo
    pendingUpdateInfo = null
    inst.startUpdateWithInfo(target)
  }
})

const handleRequestUpdate = (info) => {
  pendingUpdateInfo = info
  updateModalMounted.value = true
  if (updateModalRef.value?.startUpdateWithInfo) {
    const target = pendingUpdateInfo
    pendingUpdateInfo = null
    updateModalRef.value.startUpdateWithInfo(target)
  }
}

watch(() => route.path, (newPath, oldPath) => {
  isMobileSearchExpanded.value = false
  // Reset the shared page scroll before the old view is unmounted so route changes do not jump.
  resetModalScrollCoordinator()
  /*
   * 锁高与滚动归零都在 `setRoutePending()` 内部一次完成 ——
   * 不要在这里再单独写一次 `scrollTop = 0`，那会拆成两次样式写入，
   * 造成「先短 → 跳到顶部 → 再短」两跳（见该函数注释）。
   */
  setRoutePending()
  nextTick(() => {
    scheduleStickyClipping()
    // 每次换页体检一次「内容容器 + 筛选框」配对；只在开发期提示，生产静默
    if (import.meta.env.DEV) warnStickyClipping()
  })

  // 移动端/单窗口环境下，注册表单点击「隐私说明」跳到 /#/privacy 时，
  // 账号弹窗不能继续挡在正上方（否则隐私协议会被盖在弹窗底下）。
  // 离开 /privacy 返回上一页时，如果之前在注册，顺手恢复弹窗，避免用户重新找入口。
  if (newPath === '/privacy') {
    if (isAccountOpen.value) {
      wasRegisteringBeforePrivacy.value = true
      isAccountOpen.value = false
    }
  } else if (oldPath === '/privacy' && wasRegisteringBeforePrivacy.value) {
    wasRegisteringBeforePrivacy.value = false
    isAccountOpen.value = true
  }
}, { flush: 'sync' })

const itemLoadError = ref('')
let itemLoadOperation = 0
const dismissItemLoadError = () => {
  itemLoadError.value = ''
  const query = { ...route.query }
  delete query.itemId
  router.replace({ query })
}
const loadGlobalItem = async newId => {
  const operation = ++itemLoadOperation
  itemLoadError.value = ''
  if (newId) {
    // 在覆盖式详情打开（app-main 被锁为视口高度、页面被钳到顶部）之前，先捕获列表滚动位置，
    // 关闭时用它把列表滚回点击处。否则 app-main 被钳制后捕获到的 scrollTop 会被钳到 0。
    const savedScroll = appScrollRoot.value?.scrollTop ?? 0
    try {
      const { items, categoryTree } = await fetchItemListData()
      // The detail can be closed before the async data request resolves. Do
      // not let that stale request reopen the modal after itemId was removed.
      if (operation !== itemLoadOperation || route.query.itemId !== newId) return
      const item = items.find(i => i.typeId === newId)
      if (item && !isBlacklisted(item)) {
        openItemDetail(item, categoryTree, savedScroll)
      } else {
        dismissItemLoadError()
      }
    } catch (e) {
      console.error('Failed to global invoke item:', e)
      if (operation === itemLoadOperation && route.query.itemId === newId) {
        itemLoadError.value = formatResourceLoadError(e, '物品数据暂时不可用，请检查网络后重试。')
      }
    }
  }
}
watch(() => route.query.itemId, loadGlobalItem, { immediate: true })
onBeforeUnmount(() => { itemLoadOperation += 1 })
</script>

<style scoped>
/* ====== 顶部木质导航条（模板 header 风格） ====== */
.app-container {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  height: var(--vh100);
  width: 100%;
  overflow: hidden;
  background-color: transparent;
  color: var(--text-main);
}

.app-header {
  position: relative;
  flex-shrink: 0;
  background: linear-gradient(180deg, rgba(48, 35, 24, 0.96) 0%, rgba(34, 24, 15, 0.98) 100%);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  z-index: 10000;
  padding-top: var(--safe-top);
  box-shadow:
    0 6px 20px rgba(14, 8, 3, 0.44),
    inset 0 -1px 0 rgba(255, 224, 168, 0.14);
  border-bottom: 1px solid rgba(196, 158, 96, 0.42);
}
.header-progress-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -2px;
  height: 2px;
  pointer-events: none;
  opacity: 0;
  overflow: hidden;
  transition: opacity var(--dur-fast, 140ms) ease;
}
.header-progress-bar::before {
  content: '';
  display: block;
  width: 45%;
  height: 100%;
  background: linear-gradient(90deg, transparent, var(--gold, #c69234), var(--accent-bright, #7a9a99), transparent);
  transform: translateX(-100%);
}
.header-progress-bar.is-active {
  opacity: 1;
}
.header-progress-bar.is-active::before {
  animation: headerProgressSlide 1.15s ease-in-out infinite;
}
@keyframes headerProgressSlide {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(320%); }
}
@media (prefers-reduced-motion: reduce) {
  .header-progress-bar.is-active::before {
    width: 100%;
    transform: none;
    animation: none;
    background: var(--gold, #c69234);
  }
}

@media (min-width: 1025px) {
  .app-container {
    display: block;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior-y: none;
    scrollbar-gutter: stable;
  }
  /* 首屏骨架期隐藏滚动条（gutter 仍占位），首个页面数据就绪后以终态尺寸亮出，避免刷新时滚动条短闪 */
  .app-container.is-boot-loading {
    overflow-y: hidden;
  }
  /*
   * 🔴 不要用 `overflow-y: hidden` 来「藏」滚动条。
   *
   * 实测（2026-11-06）：`hidden` 会让滚动条整根**移除再重建**，
   * 表现为「滚动条消失一下又出现」，比原来的跳变更怪。
   * `scrollbar-gutter: stable` 只能保住宽度占位，保不住滑块本身。
   *
   * 正确做法是**不改变滚动条的存在性**，只让高度不要中途变化 ——
   * 那由 `.main-layout-row` 的 `--route-pending-h`（见 setRoutePending）负责。
   */
  .app-container.is-route-switching {
    scroll-behavior: auto;
  }
  .app-header {
    position: fixed;
    top: 0;
    width: 100vw;
    max-width: none;
  }
}

.header-content {
  display: flex;
  flex-direction: column;
  padding: 0 max(20px, env(safe-area-inset-right, 0px)) 0 max(20px, env(safe-area-inset-left, 0px));
  max-width: 1400px;
  margin: 0 auto;
  width: 100%;
  box-sizing: border-box;
}

.header-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: var(--header-height, 60px);
  width: 100%;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex-shrink: 0;
}

/*
 * 标题区整块可点 → 回首页，故给"可点"的视觉与键盘可达性。
 * 用 `width: fit-content` 让高亮只包住内容本身，不横跨整条顶栏
 * （`.header-left` 本来是 `width: 100%`，直接加 hover 会点亮一大片）。
 */
.header-left--home {
  width: fit-content;
  cursor: pointer;
  border-radius: 6px;
  padding: 2px 6px;
  margin-left: -6px;
  transition: background var(--dur-fast, 140ms) ease, transform var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.header-left--home:hover {
  background: rgba(255, 255, 255, 0.08);
}
.header-left--home:active {
  transform: scale(0.985);
}
.header-left--home:focus-visible {
  outline: 2px solid #ffd78c;
  outline-offset: 2px;
}

.app-logo {
  height: 40px;
  width: auto;
  object-fit: contain;
  filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5));
}

.header-title-wrap {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
  min-width: 0;
}

.header-title {
  font-size: 17px;
  font-weight: 700;
  margin: 0;
  color: var(--on-wood-text);
  letter-spacing: 2px;
  text-shadow: 0 0 5px rgba(0, 0, 0, 0.8);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--font-ui);
}

.header-brand {
  font-size: 11px;
  color: rgba(223, 206, 179, 0.65);
  letter-spacing: 3px;
}

.desktop-search {
  display: flex;
  width: clamp(320px, 44vw, 540px);
  max-width: 540px;
  margin: 0 0 0 auto;
  flex-shrink: 1;
}

.mobile-search-row {
  display: none;
  padding-bottom: 10px;
}

@media (max-width: 768px) {
  .header-content {
    padding: 0 max(12px, env(safe-area-inset-right, 0px)) 0 max(12px, env(safe-area-inset-left, 0px));
  }
  .header-top-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    height: 52px;
  }
  .header-left {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1;
    min-width: 0;
  }
  .app-logo {
    height: 32px;
    flex-shrink: 0;
  }
  .header-title-wrap {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    min-width: 0;
  }
  .header-title {
    font-size: 15px;
    line-height: 1.15;
    white-space: nowrap;
    flex-shrink: 0;
  }
  .header-brand {
    font-size: 10.5px;
    line-height: 1.2;
    white-space: nowrap;
    letter-spacing: 1px;
    opacity: 0.8;
    overflow: hidden;
    text-overflow: ellipsis;
    margin-top: 1px;
  }
  .header-right {
    width: auto;
    flex-shrink: 0;
    gap: 6px;
  }
  .desktop-search {
    display: none;
  }
  .mobile-search-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .mobile-search {
    flex: 1;
    min-width: 0;
  }
  .header-right .tablet-nav-btn {
    display: none;
  }
}

.mobile-nav-btn {
  height: 36px;
  padding: 0 11px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid rgba(143, 115, 81, 0.65);
  border-radius: 4px;
  background: rgba(70, 52, 36, 0.85);
  color: var(--on-wood-text);
  font-family: var(--font-ui);
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: all var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
  box-shadow: inset 0 1px 0 rgba(223, 206, 179, 0.15), 0 2px 4px rgba(0, 0, 0, 0.3);
}
.mobile-nav-btn:hover,
.mobile-nav-btn.is-active {
  background: rgba(85, 117, 116, 0.58);
  border-color: var(--accent-bright, #7a9a99);
}
.mobile-nav-btn:active {
  transform: scale(0.95);
}

.header-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: auto;
}

.icon-btn {
  background: rgba(74, 54, 36, 0.72);
  border: 1px solid rgba(182, 144, 88, 0.42);
  color: var(--on-wood-text);
  cursor: pointer;
  width: 36px;
  height: 36px;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
  box-shadow: inset 0 1px 0 rgba(255, 232, 190, 0.14), 0 2px 6px rgba(0, 0, 0, 0.28);
}
.icon-btn:hover {
  background: rgba(96, 72, 48, 0.88);
  border-color: rgba(226, 186, 118, 0.72);
  box-shadow: inset 0 1px 0 rgba(255, 236, 198, 0.22), 0 3px 10px rgba(0, 0, 0, 0.36);
}
.icon-btn:active {
  transform: scale(0.93);
}

/* 当前正停留在这个入口对应的页面时（如讨论区）：给出选中态，
   否则用户看不出"我已经在讨论区里" */
.icon-btn.is-active {
  background: rgba(85, 117, 116, 0.7);
  border-color: var(--accent-bright, #7a9a99);
}

.header-account-btn {
  position: relative;
}

.header-unread-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #c83e37;
  color: #fff8f2;
  font-size: 10px;
  font-weight: 700;
  line-height: 16px;
  text-align: center;
  border: 1.5px solid #3c2a1b;
  pointer-events: none;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}

.theme-icon-img,
.setting-icon-img {
  width: 19px;
  height: 19px;
  object-fit: contain;
  filter: brightness(0) saturate(100%) invert(88%) sepia(16%) saturate(380%) hue-rotate(345deg) brightness(96%) contrast(88%);
  opacity: 0.95;
  transition: opacity 0.2s ease;
}
.icon-btn:hover .theme-icon-img,
.icon-btn:hover .setting-icon-img {
  opacity: 1;
  filter: brightness(0) saturate(100%) invert(95%) sepia(12%) saturate(300%) hue-rotate(345deg) brightness(102%) contrast(92%);
}

/* ====== 设置下拉菜单（羊皮纸面板） ====== */
.settings-container {
  position: relative;
  display: flex;
  align-items: center;
}
.settings-mask {
  position: fixed;
  inset: 0;
  z-index: 1000;
}
.settings-dropdown {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 172px;
  z-index: 1001;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  background-color: var(--modal-bg, #efe2c4);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  box-shadow: 0 12px 28px rgba(24, 14, 6, 0.36), 0 2px 6px rgba(24, 14, 6, 0.16);
  transform-origin: top right;
}
.settings-drop-enter-active {
  transition:
    opacity var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1)),
    transform var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
.settings-drop-leave-active {
  transition:
    opacity var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1)),
    transform var(--dur-fast, 140ms) var(--ease-in, cubic-bezier(0.4, 0, 1, 1));
}
.settings-drop-enter-from,
.settings-drop-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}
.dropdown-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  cursor: pointer;
  color: var(--text-main, #3e2a14);
  font-size: 13px;
  font-weight: 600;
  border-radius: 7px;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.dropdown-item:hover {
  background-color: var(--hover-bg, rgba(85, 117, 116, 0.14));
  color: var(--accent-ink, #2f4a49);
}
.dropdown-item .item-icon {
  width: 17px;
  height: 17px;
  flex-shrink: 0;
  filter: var(--icon-filter, invert(1));
}
.dropdown-item .item-icon--svg {
  filter: none;
  color: currentColor;
}

/* ====== 移动端悬浮导航按钮（木质） ====== */
.nav-fab-btn {
  position: fixed;
  right: 20px;
  bottom: calc(80px + var(--safe-bottom));
  width: var(--floating-control-size, 44px);
  height: var(--floating-control-size, 44px);
  box-sizing: border-box;
  padding: 0;
  appearance: none;
  border-radius: 50%;
  background: var(--floating-control-background, linear-gradient(180deg, #463424, #2b1f15));
  border: var(--floating-control-border, 2px solid #8f7351);
  box-shadow: var(--floating-control-shadow, 0 4px 12px rgba(0, 0, 0, 0.4));
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 4px;
  z-index: var(--floating-control-z, 6002);
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, box-shadow 0.18s ease;
  -webkit-tap-highlight-color: transparent;
}
.nav-fab-btn span {
  display: block;
  width: 19px;
  height: 2px;
  background-color: var(--on-wood-text);
  border-radius: 2px;
  transition: all 0.2s;
}
.nav-fab-btn:hover {
  border-color: var(--accent-bright, #7a9a99);
  background: linear-gradient(180deg, var(--wood, #2b1f15), var(--wood-deep, #1e150d));
}
.nav-fab-btn:active {
  filter: brightness(0.9);
}

/* ====== 主区域布局（桌面三列 grid，顶部留白与 sticky 吸附位一致） ====== */
.app-main {
  width: 100%;
  height: 100%;
  overflow: hidden;
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/*
 * 路由分包下载期间的加载态：**绝对定位覆盖层**，不撑高文档。
 *
 * 🔴 不要改回 `min-height: 60vh` 之类的占位撑高。
 * 撑高会给切页期间多造一个高度：旧页 10726 → 空白+占位 ~1200 → 新页 1601，
 * `scrollHeight` 变两跳，滚动条滑块就先拉满再缩短。
 * 覆盖层完全脱离文档流，页面高度只由目标页决定。
 */
.route-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  /* 不挡住左右栏的滚动条：父级 .app-main 已定位，覆盖中间区即可 */
  z-index: 5;
  pointer-events: none;
}

.route-loading > :deep(.ui-empty-state) {
  margin: 0;
}

/*
 * 统一页面级加载态位置：
 * 无论页面上方是否有筛选栏（高度各不相同），加载卡片始终在 .app-main 正中展示，
 * 与 .route-loading 保持完全一致的位置，消除切页与跨页加载时的上下跳动。
 */
.app-main:has(.route-loading),
.app-main:has(> .page-view-container > .ui-empty-state--loading),
.app-main:has(> .page-view-container .dc-wrap > .ui-empty-state--loading) {
  box-shadow: inset 0 0 110px rgba(43, 31, 21, 0.14);
}
.dark-mode .app-main:has(.route-loading),
.dark-mode .app-main:has(> .page-view-container > .ui-empty-state--loading),
.dark-mode .app-main:has(> .page-view-container .dc-wrap > .ui-empty-state--loading),
.dark-theme .app-main:has(.route-loading),
.dark-theme .app-main:has(> .page-view-container > .ui-empty-state--loading),
.dark-theme .app-main:has(> .page-view-container .dc-wrap > .ui-empty-state--loading) {
  box-shadow: inset 0 0 120px rgba(0, 0, 0, 0.38);
}

.app-main :deep(.page-view-container:has(> .ui-empty-state--loading) > :not(.ui-empty-state--loading)) {
  opacity: 0;
  pointer-events: none;
}
.app-main :deep(.page-view-container > .ui-empty-state--loading),
.app-main :deep(.page-view-container .dc-wrap > .ui-empty-state--loading) {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  margin: 0;
  z-index: 5;
}

.app-container:not(.is-gacha-stage):not(.is-boot-loading) .app-main > :deep(.page-view-container:not(:has(> .ui-empty-state--loading, .dc-wrap > .ui-empty-state--loading))),
.app-container:not(.is-gacha-stage):not(.is-boot-loading) .app-main > :deep(.home-view) {
  animation: routeViewEnter var(--dur-base, 210ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
}
@keyframes routeViewEnter {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .app-container .app-main > :deep(.page-view-container),
  .app-container .app-main > :deep(.home-view) {
    animation: none;
  }
}

@media (min-width: 1025px) {
  .app-main {
    display: block;
    height: auto;
    min-height: calc(var(--vh100) - var(--header-height, 60px) - var(--safe-top, 0px) - 36px);
    overflow: visible;
  }
  .app-main :deep(.page-view-container) {
    height: auto;
    min-height: inherit;
    overflow: visible;
  }
  .app-main :deep([data-main-scroll]) {
    flex: none;
    height: auto !important;
    max-height: none !important;
    overflow-y: visible !important;
    overscroll-behavior: auto;
    clip-path: inset(var(--sticky-clip-top, 0px) 0 0);
  }
  /* Camp paper fills the space left by filters, including when they collapse.
     Longer content still expands into the desktop page scroll. */
  .app-main :deep(.camp-panel > .camp-grid) {
    flex: 1 0 auto;
  }
  /*
   * 图鉴类页面的正文面板：内容少时吸收剩余高度，底边与左右两栏齐平。
   *
   * 🔴 上面 `[data-main-scroll] { flex: none }` 让滚动容器按自身高度排布，
   *    内容多时整页滚动是对的；但内容少时面板就停在半空 ——
   *    实测筛选后：魔物 469 / 怪物 474 / 物品 501 / 角色 689，
   *    而左右两栏底边都在 1060，最多差 591px。
   *
   * 用 `1 0 auto`：grow 吸收剩余空间，basis=auto 让内容超出时自然增长
   * （grow 失效 → 仍整页滚动）。与装备页 .equips-content 同一条策略。
   *
   * 集中在这里而不是逐页写：这 5 个页面的正文容器都是 UiCardGrid 的
   * .ui-card-grid-scroll，加同样的 !important 只会散落 5 处、日后不同步。
   */
  .app-main :deep(.page-view-container > [data-main-scroll]) {
    flex: 1 0 auto;
  }
  .app-main :deep(.page-view-container > .filter-panel),
  .app-main :deep(.page-view-container > .filter-sticky-bar),
  .app-main :deep(.page-view-container > [class*="-filter-panel"]) {
    position: sticky;
    top: calc(var(--header-height, 60px) + var(--safe-top, 0px) + 18px);
    z-index: 30;
    overflow: visible;
    background: var(--surface-panel-sticky-bg);
    box-shadow:
      0 10px 24px rgba(34, 21, 9, 0.24),
      0 2px 6px rgba(34, 21, 9, 0.14),
      inset 0 1px 0 rgba(255, 250, 238, 0.78);
  }
}

@media (min-width: 1025px) {
  .mobile-only {
    display: none !important;
  }
  .desktop-only {
    display: block;
  }
}
@media (max-width: 1024px) {
  .desktop-only,
  .desktop-sidebar-container,
  .desktop-right-container {
    display: none !important;
    visibility: hidden !important;
    width: 0 !important;
    height: 0 !important;
    overflow: hidden !important;
  }
}

.main-layout-row {
  display: grid;
  grid-template-columns: 246px minmax(0, 1fr) 296px;
  gap: 18px;
  flex: 1;
  width: 100%;
  max-width: 1400px;
  margin: 0 auto;
  padding: 18px 20px 18px 20px;
  position: relative;
  overflow: hidden;
  box-sizing: border-box;
  min-height: 0;
}

.is-native-shell .main-layout-row {
  grid-template-columns: minmax(0, 1fr);
}
.is-native-shell .header-top-row {
  display: flex;
  justify-content: space-between;
}
.is-native-shell :deep(.ui-back-to-top) {
  right: 20px;
}

.desktop-sidebar-container {
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: visible;
  display: flex;
  flex-direction: column;
}

.desktop-right-container {
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

@media (min-width: 1025px) {
  .main-layout-row {
    align-items: start;
    flex: none;
    /* 基线=视口高：内容不超一屏时页面无人工溢出（无滚动条）；切页/首屏保护由 is-route-pending/is-boot-loading 负责 */
    min-height: calc(var(--vh100) - var(--safe-top, 0px));
    padding-top: calc(18px + var(--header-height, 60px) + var(--safe-top, 0px));
    overflow: visible;
  }
  /* Facility panels end at the same baseline as the fixed side information panels. */
  .main-layout-row:has(.facilities-page) { padding-bottom: 0; }
  /* 切页瞬间临时顶住旧页高度：见 setRoutePending()，新页加载完成即撤销 */
  .main-layout-row.is-route-pending {
    min-height: var(--route-pending-h, calc(var(--vh100) - var(--safe-top, 0px)));
  }
  .desktop-sidebar-container,
  .desktop-right-container {
    position: sticky;
    top: calc(var(--header-height, 60px) + var(--safe-top, 0px) + 18px);
    height: calc(var(--vh100) - var(--header-height, 60px) - var(--safe-top, 0px) - 36px);
    max-height: calc(var(--vh100) - var(--header-height, 60px) - var(--safe-top, 0px) - 36px);
  }
}

/* 移动端/平板端：彻底隐藏左右侧边栏与右侧信息区，中间主视图全屏铺满 */
@media (max-width: 1024px) {
  .main-layout-row {
    display: flex !important;
    flex-direction: column !important;
    width: 100% !important;
    height: 100% !important;
    flex: 1 !important;
    min-height: 0 !important;
    min-width: 0 !important;
    padding: 8px max(8px, env(safe-area-inset-right, 0px)) calc(8px + var(--safe-bottom, 0px)) max(8px, env(safe-area-inset-left, 0px)) !important;
    margin: 0 !important;
    gap: 0 !important;
    overflow: hidden !important;
  }
  .app-main {
    width: 100% !important;
    height: 100% !important;
    flex: 1 !important;
    min-height: 0 !important;
    min-width: 0 !important;
    display: flex !important;
    flex-direction: column !important;
    overflow: hidden !important;
  }
}

/* 邮件是固定三栏阅读器：覆盖桌面通用的 height:auto / overflow:visible。
   高度使用与两侧栏相同的公式，筛选栏占用多少，阅读器就使用剩余空间。 */
.app-container.is-mail-reader { overflow: hidden; }
@media (min-width: 1025px) {
  .is-mail-reader .main-layout-row {
    height: var(--vh100);
    min-height: 0;
    /* 保持横向可见，避免裁切左栏向左探出的书脊耳标；整页滚动由 .app-container.is-mail-reader 与 .app-main 的 overflow: hidden 兜住 */
    overflow: visible;
  }
  .is-mail-reader .app-main {
    display: flex;
    height: calc(var(--vh100) - var(--header-height, 60px) - var(--safe-top, 0px) - 36px);
    min-height: 0;
    overflow: hidden;
  }
  .is-mail-reader .app-main :deep(.partner-mails-page) {
    height: 100%;
    min-height: 0;
    overflow: hidden;
  }
  .is-mail-reader .app-main :deep(.partner-mails-page > .filter-panel) {
    position: static;
    max-height: 50%;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
}

/* 模拟招募：整页游戏画面。隐藏 Wiki 顶栏 / 左导航 / 右信息栏，主视图区独占整个视口，
   画布由 `GachaStage` 等比缩放居中，背板由页面自己的模糊主视觉铺满（见 assets/gacha.css）。
   注意：`.main-layout-row` 默认是三列 grid，只把左右栏 `display:none` 会让唯一子元素落进第一列，
   因此这里必须把行布局改成单列 flex。 */
.app-container.is-gacha-stage {
  display: flex;
  flex-direction: column;
  height: var(--vh100);
  overflow: hidden;
  /* 桌面端基础规则为页面滚动预留了 scrollbar-gutter: stable，
     整页游戏画面不需要它，否则右边缘会留出一条露出页面背景的槽宽 */
  scrollbar-gutter: auto;
  max-width: none;
}

.is-gacha-stage .app-header,
.is-gacha-stage .desktop-sidebar-container,
.is-gacha-stage .desktop-right-container,
.is-gacha-stage > .nav-fab-btn {
  display: none !important;
}

.is-gacha-stage .main-layout-row {
  display: flex;
  flex-direction: column;
  gap: 0;
  flex: 1 1 auto;
  width: 100%;
  max-width: none;
  height: var(--vh100);
  min-height: 0;
  margin: 0;
  /* 移动端媒体查询（≤1024px）给行容器加了 `padding: 8px + safe-area !important`
     的 Wiki 页边距，横屏手机的刘海/手势条会让左右各留出几十像素、露出 body 的
     羊皮纸背景；整页游戏画面必须用 !important 归零（桌面端无此竞争，行为不变）。 */
  padding: 0 !important;
  overflow: hidden;
}

.is-gacha-stage .app-main {
  display: flex;
  flex-flow: column;
  flex: 1 1 auto;
  width: 100%;
  height: 100%;
  max-width: none;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  visibility: visible;
}

/* 隐私说明页：隐藏左右两栏，主视图全宽居中单栏展示 */
.is-privacy-page .desktop-sidebar-container,
.is-privacy-page .desktop-right-container {
  display: none !important;
}

.is-privacy-page .main-layout-row {
  grid-template-columns: minmax(0, 1fr) !important;
  max-width: 900px !important;
  margin: 0 auto;
}

.is-privacy-page .app-main {
  width: 100%;
}

/* 404 迷失页面：隐藏左右两栏，主视图全宽居中单栏展示 */
.is-not-found-page .desktop-sidebar-container,
.is-not-found-page .desktop-right-container {
  display: none !important;
}

.is-not-found-page .main-layout-row {
  grid-template-columns: minmax(0, 1fr) !important;
  max-width: 900px !important;
  margin: 0 auto;
}

.is-not-found-page .app-main {
  width: 100%;
}

@media (max-width: 1024px) {
  .is-gacha-analysis .main-layout-row {
    padding: 0 !important;
  }
  .is-gacha-analysis .app-main {
    padding: 0 !important;
    display: block !important;
    height: 100% !important;
    overflow-y: auto !important;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior-y: contain;
  }
  .is-gacha-analysis .app-main :deep(.page-view-container) {
    display: flex;
    flex-direction: column;
    height: auto !important;
    min-height: 100% !important;
    overflow: visible !important;
  }
}

@media (max-width: 1024px) {
  .is-privacy-page .main-layout-row {
    padding: 8px max(8px, env(safe-area-inset-right, 0px)) calc(8px + var(--safe-bottom, 0px)) max(8px, env(safe-area-inset-left, 0px)) !important;
  }
  .is-privacy-page .app-main {
    display: block !important;
    height: 100% !important;
    overflow-y: auto !important;
    -webkit-overflow-scrolling: touch;
    overscroll-behavior-y: contain;
  }
  .is-privacy-page .app-main :deep(.page-view-container) {
    display: flex;
    flex-direction: column;
    height: auto !important;
    min-height: 100% !important;
    overflow: visible !important;
  }
}

/* 右侧面板：与左侧导航栏对称，统一典籍羊皮纸材质 */
.page-info-panel {
  width: 100%;
  height: 100%;
  flex: 1;
  margin: 0;
  padding: 10px;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  border: 1px solid var(--surface-panel-border);
  box-shadow: var(--surface-side-shadow);
  border-radius: var(--surface-radius, 6px);
  background: var(--surface-side-bg);
}

.dark-mode .page-info-panel {
  border-color: var(--surface-panel-border);
  box-shadow: var(--surface-side-shadow);
  background: var(--surface-side-bg);
}

.page-info-panel.corner-nails::before,
.page-info-panel.corner-nails::after {
  display: none !important;
}

.info-title-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 6px 10px;
  margin-bottom: 4px;
  background: transparent;
  border: none;
  border-bottom: 1.5px solid rgba(143, 115, 81, 0.42);
}

.info-title-text {
  font-family: var(--font-ui);
  font-size: 14.5px;
  font-weight: 700;
  color: #4a3419;
  letter-spacing: 1.5px;
  display: flex;
  align-items: center;
  gap: 6px;
  text-shadow: none;
}
.info-title-text::before {
  content: '◆';
  font-size: 8.5px;
  color: rgba(120, 88, 52, 0.72);
}
.dark-mode .info-title-text {
  color: #dfceb3;
}
.dark-mode .info-title-text::before {
  color: rgba(212, 178, 124, 0.68);
}

.info-title-link {
  padding: 0;
  border: none;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.info-title-enter {
  position: static;
  transform: none;
  padding: 3px 9px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 600;
  color: #4a3419;
  background: rgba(246, 238, 222, 0.62);
  border: 1px solid rgba(132, 100, 58, 0.42);
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  line-height: 1.45;
}
.info-title-enter:hover {
  background: #4b3420;
  color: #f6e7c8;
  border-color: #3a2616;
}
.dark-mode .info-title-enter {
  color: #ebd6b0;
  background: rgba(54, 39, 25, 0.68);
  border-color: rgba(168, 132, 82, 0.46);
}
.dark-mode .info-title-enter:hover {
  background: #e6d1a8;
  color: #24160a;
  border-color: #e6d1a8;
}

.recent-discussions {
  /*
   * **按内容高度**（`flex: 0 1 auto`），不能是 `flex: 1 1 auto`：
   * 后者会把 info-body 的剩余高度全吃掉，评论只有几条时会在列表下方留一大块空白
   * （用户反馈"这里为什么空这么多空白"）。仍需能收缩（`0 1` 的第二个 1）
   * 以便评论多时在内部滚动。
   */
  flex: 0 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.recent-discussions::-webkit-scrollbar {
  display: none;
}

.recent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.recent-skeleton-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.recent-skeleton-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px 6px;
  border-radius: 6px;
  background: transparent;
  border-bottom: 1px solid rgba(132, 100, 58, 0.18);
}
.dark-mode .recent-skeleton-item {
  border-bottom-color: rgba(168, 132, 82, 0.16);
}
.recent-skeleton-avatar {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border-radius: 50%;
}
.recent-skeleton-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.recent-skeleton-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.recent-skeleton-nick { width: 46%; height: 11px; }
.recent-skeleton-time { width: 26%; height: 10px; }
.recent-skeleton-body { width: 94%; height: 11px; }
.recent-skeleton-body.is-short { width: 68%; }
.recent-item {
  min-width: 0;
  position: relative;
}
.recent-item:not(:last-child)::after {
  content: '';
  display: block;
  height: 1px;
  margin: 0 6px;
  background: linear-gradient(
    to right,
    transparent,
    rgba(132, 100, 58, 0.24) 12%,
    rgba(132, 100, 58, 0.24) 88%,
    transparent
  );
}
.dark-mode .recent-item:not(:last-child)::after {
  background: linear-gradient(
    to right,
    transparent,
    rgba(168, 132, 82, 0.20) 12%,
    rgba(168, 132, 82, 0.20) 88%,
    transparent
  );
}
.recent-btn {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 7px 6px;
  border-radius: 6px;
  background: transparent;
  border: 1px solid transparent;
  box-shadow: none;
  color: var(--text-main);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
  position: relative;
}
.recent-btn:hover {
  background-color: rgba(248, 241, 226, 0.62);
  border-color: rgba(132, 100, 58, 0.26);
}
.recent-btn:active {
  background-color: rgba(240, 230, 210, 0.78);
}
.dark-mode .recent-btn {
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
.dark-mode .recent-btn:hover {
  background-color: rgba(62, 46, 30, 0.52);
  border-color: rgba(168, 132, 82, 0.30);
}

.recent-avatar {
  flex: 0 0 auto;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 1px solid rgba(124, 92, 54, 0.52);
  box-shadow: 0 1px 2px rgba(34, 21, 9, 0.14);
  object-fit: cover;
  margin-top: 1px;
}
.dark-mode .recent-avatar {
  border-color: rgba(182, 144, 88, 0.52);
}
.recent-avatar-fallback {
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--paper-solid);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
}

.recent-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}
.recent-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
  min-width: 0;
}
.recent-nick {
  font-size: 13px;
  font-weight: 700;
  color: #3a2612;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1 1 auto;
}
.dark-mode .recent-nick {
  color: #efe0c2;
}
.recent-time {
  flex-shrink: 0;
  font-size: 11px;
  color: #7e6344;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dark-mode .recent-time {
  color: #a89070;
}
/* 正文最多两行：右栏很窄，长评论会把其余消息挤下去 */
.recent-body {
  font-size: 12.5px;
  line-height: 1.5;
  color: #5b4328;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.dark-mode .recent-body {
  color: #cbb89a;
}
/*
 * 去掉 line-clamp 给末尾加的省略号之外，表情要按右栏的窄宽度收一档：
 * 讨论区里 1.45em 的黄豆在 12.5px 正文下会把两行撑高，贴纸更不可能按 64px 放。
 * 这里只压尺寸，不改讨论区/详情里的正文观感。
 */
.recent-body-text :deep(.emoticon-img--face) {
  width: 1.1em;
  height: 1.1em;
  margin: 0;
}
.recent-body-text :deep(.emoticon-img--sticker) {
  width: 34px;
  height: 34px;
  margin: 0;
}
.recent-foot {
  flex-shrink: 0;
  /*
   * 用普通间距，**不要 `margin-top: auto`**：吉祥物（SidebarMascot）自己就带
   * `margin-top: auto` 且高约 240px，两边都抢剩余空间的话，空白会被"摊"成
   * 列表→交流群之间的一大段（用户反馈"为什么空这么多空白"）。
   * 这里让列表与交流群紧跟标题，剩余空白统一留在最下方。
   */
  margin-top: 6px;
  padding-top: 8px;
  border-top: 1px solid rgba(132, 100, 58, 0.26);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dark-mode .recent-foot {
  border-top-color: rgba(168, 132, 82, 0.24);
}
.recent-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0;
  background: rgba(132, 100, 58, 0.08);
  border: 1px solid rgba(132, 100, 58, 0.24);
  padding: 6px 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #4a3419;
  box-shadow: none;
}
.dark-mode .recent-group {
  background: rgba(24, 17, 11, 0.42);
  border-color: rgba(168, 132, 82, 0.28);
  color: #e6d1ab;
}
.recent-group-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.recent-group-icon {
  width: 15px;
  height: 15px;
  object-fit: contain;
  flex-shrink: 0;
}
.recent-group-link {
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #4a3419;
  text-decoration: none;
  background: rgba(248, 241, 226, 0.68);
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid rgba(132, 100, 58, 0.36);
  transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}
.recent-group-link:hover {
  background: #4b3420;
  color: #f6e7c8;
  border-color: #3a2616;
}
.dark-mode .recent-group-link {
  color: #f0dcb8;
  background: rgba(54, 39, 25, 0.68);
  border-color: rgba(168, 132, 82, 0.42);
}
.dark-mode .recent-group-link:hover {
  background: #e6d1a8;
  color: #24160a;
  border-color: #e6d1a8;
}
.info-cover-image {
  width: 100%;
  height: 110px;
  background-image: url('/ui/map_w1_bg.webp');
  background-position: center;
  background-size: cover;
  border-bottom: 1px solid var(--border-color, #8f7351);
}
.info-body {
  padding: 8px 10px 10px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
  position: relative;
  scrollbar-width: none;
  -ms-overflow-style: none;
}
.info-body::-webkit-scrollbar {
  display: none;
}

.info-body > .info-meta-rows,
.info-body > .info-section {
  flex-shrink: 0;
}
.info-meta-rows {
  margin-bottom: 14px;
}
.info-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
  border-bottom: 1px dashed var(--border-soft, rgba(143, 115, 81, 0.45));
  font-size: 13px;
}
.info-row:last-child {
  border-bottom: none;
}
.info-label {
  font-weight: 700;
  color: var(--text-muted, #6b5134);
}
.info-value {
  color: var(--text-main, #3e2a14);
  font-weight: 600;
}
.info-value--link {
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.info-value--link:hover {
  opacity: 0.75;
}
.info-section {
  margin-top: 4px;
}
.info-section-title {
  margin: 8px 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  border-bottom: 1px solid var(--border-color, #8f7351);
  padding-bottom: 5px;
  letter-spacing: 1px;
}
.info-note {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-muted, #6b5134);
  line-height: 1.65;
}

.message-content {
  text-align: center;
  padding: 10px 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-main);
  white-space: pre-wrap;
  word-break: break-word;
}

/* ====== 手机端单行轻顶栏 + 底部 4 键高频栏 ====== */
.mobile-bottom-bar {
  display: none;
}

@media (max-width: 768px) {
  .app-container.has-mobile-bottom-bar .header-top-row {
    height: 48px;
  }

  .app-container.has-mobile-bottom-bar .app-logo {
    height: 28px;
  }

  .app-container.has-mobile-bottom-bar .header-brand {
    display: none;
  }

  .app-container.has-mobile-bottom-bar .icon-btn {
    width: 34px;
    height: 34px;
  }

  .app-container.has-mobile-bottom-bar .header-discussions-btn {
    display: none;
  }

  .app-container.has-mobile-bottom-bar .mobile-search-row {
    display: none;
    padding-bottom: 0;
  }

  .app-container.has-mobile-bottom-bar .main-layout-row {
    padding-bottom: 0 !important;
  }

  .app-container.has-mobile-bottom-bar :deep(.ui-back-to-top),
  .app-container.has-mobile-bottom-bar :deep(.floating-fab-dock) {
    bottom: calc(64px + var(--safe-bottom, 0px));
  }

  .mobile-bottom-bar {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    flex-shrink: 0;
    background: linear-gradient(180deg, #3c2b1d, var(--wood, #2b1f15));
    border-top: 2px solid var(--border-color, #6b5134);
    box-shadow: 0 -3px 10px rgba(0, 0, 0, 0.34);
    padding: 0 max(6px, env(safe-area-inset-right, 0px)) var(--safe-bottom, 0px) max(6px, env(safe-area-inset-left, 0px));
    z-index: 499;
    user-select: none;
  }

  .mobile-bottom-bar__btn {
    position: relative;
    height: 48px;
    border: none;
    background: transparent;
    color: rgba(235, 220, 195, 0.72);
    font-family: var(--font-ui);
    font-size: 10.5px;
    font-weight: 600;
    line-height: 1.15;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 4px 2px;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    transition: color var(--dur-fast, 140ms) ease, background-color var(--dur-fast, 140ms) ease, transform var(--dur-fast, 140ms) var(--ease-out, cubic-bezier(0.22, 1, 0.36, 1));
  }

  .mobile-bottom-bar__btn:active {
    background: rgba(255, 240, 210, 0.08);
    transform: scale(0.94);
  }

  .mobile-bottom-bar__btn.is-active {
    color: #fff2d6;
  }

  .mobile-bottom-bar__btn.is-active::before {
    content: '';
    position: absolute;
    top: 0;
    left: 24%;
    right: 24%;
    height: 2px;
    border-radius: 0 0 2px 2px;
    background: var(--accent-bright, #7a9a99);
  }
}

/* ====== Spotlight 偏上悬浮搜索遮罩与入离场动效 ====== */
.spotlight-backdrop {
  position: fixed;
  inset: 0;
  z-index: 11500;
  background: rgba(20, 12, 5, 0.54);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: calc(max(9vh, 52px) + var(--safe-top, 0px)) 14px 16px;
  box-sizing: border-box;
  overscroll-behavior: contain;
  touch-action: none;
}

.spotlight-panel {
  width: 100%;
  max-width: 500px;
  border-radius: 8px;
  border: 1px solid var(--surface-panel-border, #8f7351);
  background: var(--paper-soft, #efe2c4);
  box-shadow: 0 20px 48px rgba(18, 10, 4, 0.54);
  overflow: hidden;
  transform-origin: top center;
}

.dark-mode .spotlight-panel,
.dark-theme .spotlight-panel {
  background: #251b13;
  border-color: rgba(168, 132, 82, 0.48);
}

.spotlight-overlay-enter-active {
  transition: opacity 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.spotlight-overlay-leave-active {
  transition: opacity 0.14s ease-in;
}
.spotlight-overlay-enter-from,
.spotlight-overlay-leave-to {
  opacity: 0;
}

.spotlight-overlay-enter-active .spotlight-panel {
  transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}
.spotlight-overlay-leave-active .spotlight-panel {
  transition: transform 0.14s ease-in, opacity 0.14s ease-in;
}
.spotlight-overlay-enter-from .spotlight-panel {
  opacity: 0;
  transform: translateY(-10px) scale(0.97);
}
.spotlight-overlay-leave-to .spotlight-panel {
  opacity: 0;
  transform: translateY(-6px) scale(0.985);
}

@media (prefers-reduced-motion: reduce) {
  .spotlight-overlay-enter-active,
  .spotlight-overlay-leave-active,
  .spotlight-overlay-enter-active .spotlight-panel,
  .spotlight-overlay-leave-active .spotlight-panel {
    transition-duration: 0.01ms;
    transform: none;
  }
}
</style>
