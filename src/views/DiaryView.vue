<template>
  <div class="page-view-container diary-page">
    <!-- 顶部页签与筛选栏 -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput
          v-model="searchQuery"
          placeholder="搜索章节、支线、词条、书籍、CG 或告示…"
        />
      </template>

      <UiTabs
        v-model="activeTab"
        :options="tabOptions"
        aria-label="冒险日记分类"
      />

      <UiFilterRow v-if="activeTab === 'main' && mainChapters.length" label="章节：">
        <UiFilterPill
          v-for="ch in mainChapters"
          :key="ch.id"
          :active="selectedMainId === ch.id"
          @click="selectedMainId = ch.id"
        >
          {{ ch.title }}
        </UiFilterPill>
      </UiFilterRow>

      <UiFilterRow v-if="activeTab === 'sub'" label="章节：">
        <UiFilterPill :active="selectedSubChapter === 'all'" @click="selectedSubChapter = 'all'">全部</UiFilterPill>
        <UiFilterPill
          v-for="ch in subChapterOptions"
          :key="ch.code"
          :active="selectedSubChapter === ch.code"
          @click="selectedSubChapter = ch.code"
        >
          {{ ch.label }}
        </UiFilterPill>
      </UiFilterRow>

      <UiFilterRow v-if="activeTab === 'board'" label="区域：">
        <UiFilterPill :active="selectedBoardId === 'all'" @click="selectedBoardId = 'all'">全部</UiFilterPill>
        <UiFilterPill
          v-for="board in tipBoards"
          :key="board.id"
          :active="selectedBoardId === board.id"
          @click="selectedBoardId = board.id"
        >
          {{ board.name }}
        </UiFilterPill>
      </UiFilterRow>

      <div class="collection-counter">
        {{ currentCounterText }}
      </div>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在翻开冒险日记..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />

    <div v-else id="diaryScroll" class="diary-scroll" data-main-scroll>
      <!-- 1. 主线章节 -->
      <template v-if="activeTab === 'main'">
        <div v-if="filteredMainChapters.length" class="main-reader">
          <article
            v-for="chapter in filteredMainChapters"
            :key="chapter.id"
            class="reader-card paper-panel-solid"
          >
            <header class="reader-card__head">
              <h2>{{ chapter.title }}</h2>
              <UiTag tone="accent" size="sm">共 {{ chapter.parts.length }} 节</UiTag>
            </header>

            <div class="reader-parts">
              <section
                v-for="part in chapter.parts"
                :key="`${chapter.id}-${part.index}`"
                class="reader-part"
              >
                <div class="reader-part__label">
                  <span class="reader-part__badge">第 {{ part.index }} 节</span>
                </div>
                <p class="reader-part__text">{{ part.text }}</p>
              </section>
            </div>
          </article>
        </div>
        <UiEmptyState v-else text="没有找到匹配的主线章节" />
      </template>

      <!-- 2. 支线章节 -->
      <template v-else-if="activeTab === 'sub'">
        <div v-if="filteredSubStories.length" class="story-grid">
          <button
            v-for="story in filteredSubStories"
            :key="story.id"
            type="button"
            class="story-card paper-panel-solid"
            @click="openSubStory(story)"
          >
            <div class="story-card__top">
              <strong class="story-card__title">{{ story.title }}</strong>
              <UiTag tone="muted" size="sm">{{ story.parts.length }} 节</UiTag>
            </div>
            <div class="story-card__meta">
              <UiTag tone="accent" size="sm">{{ story.chapterLabel }}</UiTag>
            </div>
            <p class="story-card__excerpt">{{ story.excerpt }}</p>
          </button>
        </div>
        <UiEmptyState v-else text="没有符合条件的支线章节" />
      </template>

      <!-- 3. 世界词条 -->
      <template v-else-if="activeTab === 'word'">
        <div v-if="filteredWords.length" class="word-grid">
          <article
            v-for="word in filteredWords"
            :key="word.id"
            class="word-card paper-panel-solid"
          >
            <header class="word-card__head">
              <h3>{{ word.title }}</h3>
            </header>
            <p class="word-card__text">{{ word.text }}</p>
          </article>
        </div>
        <UiEmptyState v-else text="没有找到匹配的世界词条" />
      </template>

      <!-- 4. 典籍书籍 -->
      <template v-else-if="activeTab === 'book'">
        <div v-if="filteredBooks.length" class="story-grid">
          <button
            v-for="book in filteredBooks"
            :key="book.id"
            type="button"
            class="story-card paper-panel-solid"
            @click="openBook(book)"
          >
            <div class="story-card__top">
              <strong class="story-card__title">{{ book.title }}</strong>
              <UiTag tone="gold" size="sm">共 {{ book.parts.length }} 节</UiTag>
            </div>
            <p class="story-card__excerpt">{{ book.excerpt }}</p>
          </button>
        </div>
        <UiEmptyState v-else text="没有找到匹配的典籍书籍" />
      </template>

      <!-- 5. 剧情 CG -->
      <template v-else-if="activeTab === 'cg'">
        <div v-if="filteredCgs.length" class="cg-grid">
          <button
            v-for="cg in filteredCgs"
            :key="cg.id"
            type="button"
            class="cg-card paper-panel-solid"
            :aria-label="`查看剧情CG：${cg.title}`"
            @click="openCg(cg)"
          >
            <span class="cg-card__thumb">
              <img
                :src="getImageUrl(cg.thumb)"
                :alt="cg.title"
                loading="lazy"
                decoding="async"
                @error="handleImgError"
              />
              <span v-if="cg.frames.length > 1" class="cg-card__count">
                {{ cg.frames.length }} 张
              </span>
              <span v-if="cg.altGender" class="cg-card__dual">双视角</span>
            </span>
            <span class="cg-card__caption">
              <span class="cg-card__title">{{ cg.title }}</span>
            </span>
          </button>
        </div>
        <UiEmptyState v-else text="没有找到匹配的剧情 CG" />
      </template>

      <!-- 6. 告示板 -->
      <template v-else-if="activeTab === 'board'">
        <div v-if="filteredTips.length" class="board-grid">
          <article
            v-for="tip in filteredTips"
            :key="tip.id"
            class="board-card paper-panel-solid"
          >
            <header class="board-card__head">
              <h3 class="board-card__title">{{ tip.title }}</h3>
              <UiTag tone="accent" size="sm">{{ tip.boardName }}</UiTag>
            </header>
            <p class="board-card__content">
              <template v-for="(seg, idx) in parseNoticeSegments(tip.content)" :key="idx">
                <span v-if="seg.place" class="board-place">{{ seg.text }}</span>
                <template v-else>{{ seg.text }}</template>
              </template>
            </p>
            <footer class="board-card__foot">
              <span v-if="tip.sign" class="board-card__sign">—— {{ tip.sign }}</span>
              <UiButton
                v-if="tip.taskId"
                size="sm"
                variant="secondary"
                @click="goToTask(tip.taskId)"
              >
                {{ tip.taskName ? `任务：${tip.taskName}` : '查看关联任务' }} →
              </UiButton>
            </footer>
          </article>
        </div>
        <UiEmptyState v-else text="没有找到匹配的告示内容" />
      </template>
    </div>

    <UiBackToTop scroll-container="#diaryScroll" />

    <!-- 支线章节阅读弹窗 -->
    <UiModal
      v-model:visible="storyModalVisible"
      :title="selectedStory ? selectedStory.title : '支线章节'"
      max-width="760px"
      scroll-id="diaryStoryModalScroll"
      :z-index="2000"
      @close="closeSubStory"
    >
      <template v-if="selectedStory">
        <div class="modal-meta-row">
          <UiTag tone="accent">{{ selectedStory.chapterLabel }}</UiTag>
          <UiTag tone="muted">共 {{ selectedStory.parts.length }} 节</UiTag>
        </div>
        <div class="reader-parts">
          <section
            v-for="part in selectedStory.parts"
            :key="`${selectedStory.id}-${part.index}`"
            class="reader-part paper-panel-solid modal-part-box"
          >
            <div class="reader-part__label">
              <span class="reader-part__badge">第 {{ part.index }} 节</span>
            </div>
            <p class="reader-part__text">{{ part.text }}</p>
          </section>
        </div>
      </template>
    </UiModal>

    <!-- 书籍阅读弹窗 -->
    <UiModal
      v-model:visible="bookModalVisible"
      :title="selectedBook ? selectedBook.title : '典籍书籍'"
      max-width="760px"
      scroll-id="diaryBookModalScroll"
      :z-index="2000"
      @close="closeBook"
    >
      <template v-if="selectedBook">
        <div class="modal-meta-row">
          <UiTag tone="gold">共 {{ selectedBook.parts.length }} 节</UiTag>
        </div>
        <div class="reader-parts">
          <section
            v-for="part in selectedBook.parts"
            :key="`${selectedBook.id}-${part.index}`"
            class="reader-part paper-panel-solid modal-part-box"
          >
            <div v-if="selectedBook.parts.length > 1" class="reader-part__label">
              <span class="reader-part__badge">第 {{ part.index }} 节</span>
            </div>
            <p class="reader-part__text book-prose">{{ part.text }}</p>
          </section>
        </div>
      </template>
    </UiModal>

    <!-- CG 鉴赏弹窗 -->
    <UiModal
      v-model:visible="cgModalVisible"
      :title="selectedCg ? selectedCg.title : '剧情 CG'"
      max-width="920px"
      scroll-id="diaryCgModalScroll"
      :z-index="2000"
      @close="closeCg"
    >
      <template v-if="selectedCg">
        <div v-if="selectedCg.altGender" class="cg-viewer__controls">
          <UiSegmentedToggle
            v-model="cgGender"
            :options="[
              { value: 'primary', label: selectedCg.altGender.primaryLabel || '女主视角' },
              { value: 'alt', label: selectedCg.altGender.label || '男主视角' }
            ]"
            aria-label="切换主角视角"
          />
        </div>

        <div class="cg-viewer__stage paper-panel-solid" @click="openCgLightbox">
          <img
            v-if="currentCgFrame"
            :src="getImageUrl(currentCgFrame.image)"
            :alt="`${selectedCg.title} - ${currentCgFrame.label}`"
            class="cg-viewer__img"
            @error="handleImgError"
          />
          <span class="cg-viewer__zoom-tip" aria-hidden="true">点击查看大图</span>
        </div>

        <div v-if="activeCgFrames.length > 1" class="cg-viewer__pager">
          <UiButton
            size="sm"
            variant="secondary"
            :disabled="cgFrameIndex <= 0"
            @click="cgFrameIndex = Math.max(0, cgFrameIndex - 1)"
          >
            ← 上一张
          </UiButton>

          <div class="cg-viewer__thumbs">
            <button
              v-for="(frame, idx) in activeCgFrames"
              :key="frame.id"
              type="button"
              class="cg-frame-pill"
              :class="{ 'is-active': idx === cgFrameIndex }"
              @click="cgFrameIndex = idx"
            >
              {{ idx + 1 }}
            </button>
          </div>

          <UiButton
            size="sm"
            variant="secondary"
            :disabled="cgFrameIndex >= activeCgFrames.length - 1"
            @click="cgFrameIndex = Math.min(activeCgFrames.length - 1, cgFrameIndex + 1)"
          >
            下一张 →
          </UiButton>
        </div>
      </template>
    </UiModal>

    <UiImageLightbox
      v-model:visible="lightboxVisible"
      :src="lightboxSrc"
      :alt="lightboxAlt"
    />
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  UiBackToTop,
  UiButton,
  UiEmptyState,
  UiFilterPanel,
  UiFilterPill,
  UiFilterRow,
  UiImageLightbox,
  UiModal,
  UiSearchInput,
  UiSegmentedToggle,
  UiTabs,
  UiTag
} from '../components/ui/index.js'
import { fetchWithFallback } from '../utils/request.js'
import { getImageUrl, handleImageFallback } from '../utils/env.js'

const VALID_TABS = new Set(['main', 'sub', 'word', 'book', 'cg', 'board'])

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const error = ref('')
const diary = ref({
  mainChapters: [],
  subStories: [],
  words: [],
  books: [],
  cgs: [],
  tipBoards: []
})

const activeTab = ref(VALID_TABS.has(route.query.tab) ? String(route.query.tab) : 'main')
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')
const selectedMainId = ref(typeof route.query.chapter === 'string' ? route.query.chapter : '')
const selectedSubChapter = ref(typeof route.query.subChapter === 'string' ? route.query.subChapter : 'all')
const selectedBoardId = ref(typeof route.query.board === 'string' ? route.query.board : 'all')

const storyModalVisible = ref(false)
const selectedStory = ref(null)
const bookModalVisible = ref(false)
const selectedBook = ref(null)
const cgModalVisible = ref(false)
const selectedCg = ref(null)
const cgFrameIndex = ref(0)
const cgGender = ref('primary')

const lightboxVisible = ref(false)
const lightboxSrc = ref('')
const lightboxAlt = ref('')

const handleImgError = handleImageFallback

const mainChapters = computed(() => diary.value.mainChapters || [])
const subStories = computed(() => diary.value.subStories || [])
const words = computed(() => diary.value.words || [])
const books = computed(() => diary.value.books || [])
const cgs = computed(() => diary.value.cgs || [])
const tipBoards = computed(() => diary.value.tipBoards || [])

const subChapterOptions = computed(() => {
  const seen = new Map()
  for (const item of subStories.value) {
    if (item.chapterCode && !seen.has(item.chapterCode)) {
      seen.set(item.chapterCode, item.chapterLabel || item.chapterCode)
    }
  }
  return [...seen.entries()].map(([code, label]) => ({ code, label }))
})

const allTips = computed(() => {
  const list = []
  for (const board of tipBoards.value) {
    for (const tip of board.tips || []) {
      list.push({
        ...tip,
        boardId: board.id,
        boardName: board.name,
        chapterLabel: board.chapterLabel
      })
    }
  }
  return list
})

const tabOptions = computed(() => [
  { value: 'main', label: `主线章节 (${mainChapters.value.length})` },
  { value: 'sub', label: `支线章节 (${subStories.value.length})` },
  { value: 'word', label: `词条 (${words.value.length})` },
  { value: 'book', label: `书籍 (${books.value.length})` },
  { value: 'cg', label: `CG (${cgs.value.length})` },
  { value: 'board', label: `告示板 (${allTips.value.length})` }
])

const matchesQuery = (parts) => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return true
  const haystack = parts.filter(Boolean).join(' ').toLowerCase()
  return q.split(/\s+/).every(token => haystack.includes(token))
}

const filteredMainChapters = computed(() => {
  const q = searchQuery.value.trim()
  return mainChapters.value.filter(ch => {
    if (!q && selectedMainId.value && ch.id !== selectedMainId.value) return false
    return matchesQuery([ch.title, ...ch.parts.map(p => p.text)])
  })
})

const filteredSubStories = computed(() => {
  return subStories.value.filter(st => {
    if (selectedSubChapter.value !== 'all' && st.chapterCode !== selectedSubChapter.value) return false
    return matchesQuery([st.title, st.chapterLabel, ...st.parts.map(p => p.text)])
  })
})

const filteredWords = computed(() => {
  return words.value.filter(w => matchesQuery([w.title, w.text]))
})

const filteredBooks = computed(() => {
  return books.value.filter(b => matchesQuery([b.title, ...b.parts.map(p => p.text)]))
})

const filteredCgs = computed(() => {
  return cgs.value.filter(cg => matchesQuery([cg.title, ...cg.frames.map(f => f.label)]))
})

const filteredTips = computed(() => {
  return allTips.value.filter(tip => {
    if (selectedBoardId.value !== 'all' && tip.boardId !== selectedBoardId.value) return false
    return matchesQuery([tip.title, tip.content, tip.sign, tip.boardName, tip.taskName])
  })
})

const currentCounterText = computed(() => {
  if (activeTab.value === 'main') {
    if (!searchQuery.value.trim()) {
      return `共 ${mainChapters.value.length} 章主线 · 当前 ${filteredMainChapters.value[0]?.parts?.length || 0} 节`
    }
    return `共 ${filteredMainChapters.value.length} 章主线`
  }
  if (activeTab.value === 'sub') return `共 ${filteredSubStories.value.length} 篇支线`
  if (activeTab.value === 'word') return `共 ${filteredWords.value.length} 个词条`
  if (activeTab.value === 'book') return `共 ${filteredBooks.value.length} 本书籍`
  if (activeTab.value === 'cg') return `共 ${filteredCgs.value.length} 组 CG`
  return `共 ${filteredTips.value.length} 条告示`
})

const activeCgFrames = computed(() => {
  if (!selectedCg.value) return []
  if (cgGender.value === 'alt' && selectedCg.value.altGender?.frames?.length) {
    return selectedCg.value.altGender.frames
  }
  return selectedCg.value.frames || []
})

const currentCgFrame = computed(() => {
  return activeCgFrames.value[cgFrameIndex.value] || activeCgFrames.value[0] || null
})

function parseNoticeSegments(text) {
  const raw = String(text || '')
  const segments = []
  const regex = /\{([^}]+)\}/g
  let lastIndex = 0
  let match
  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: raw.slice(lastIndex, match.index), place: false })
    }
    segments.push({ text: match[1], place: true })
    lastIndex = match.index + match[0].length
  }
  if (lastIndex < raw.length) {
    segments.push({ text: raw.slice(lastIndex), place: false })
  }
  return segments
}

function updateQuery(patch, replace = false) {
  if (route.path !== '/diary') return
  const next = { ...route.query, ...patch }
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined || v === null || v === '') delete next[k]
  }
  const nav = replace ? router.replace : router.push
  nav({ query: next })
}

watch(activeTab, tab => {
  if (route.query.tab !== tab) {
    updateQuery({ tab }, true)
  }
})

watch(selectedMainId, chId => {
  if (activeTab.value === 'main' && chId && route.query.chapter !== chId) {
    updateQuery({ chapter: chId }, true)
  }
})

function openSubStory(story, syncQuery = true) {
  if (!story) return
  selectedStory.value = story
  storyModalVisible.value = true
  if (syncQuery && route.query.story !== story.id) {
    updateQuery({ tab: 'sub', story: story.id })
  }
}

function closeSubStory() {
  storyModalVisible.value = false
  selectedStory.value = null
  if (route.query.story) {
    updateQuery({ story: undefined }, true)
  }
}

function openBook(book, syncQuery = true) {
  if (!book) return
  selectedBook.value = book
  bookModalVisible.value = true
  if (syncQuery && route.query.book !== book.id) {
    updateQuery({ tab: 'book', book: book.id })
  }
}

function closeBook() {
  bookModalVisible.value = false
  selectedBook.value = null
  if (route.query.book) {
    updateQuery({ book: undefined }, true)
  }
}

function openCg(cg, syncQuery = true) {
  if (!cg) return
  selectedCg.value = cg
  cgGender.value = 'primary'
  cgFrameIndex.value = 0
  cgModalVisible.value = true
  if (syncQuery && route.query.cg !== cg.id) {
    updateQuery({ tab: 'cg', cg: cg.id })
  }
}

function closeCg() {
  cgModalVisible.value = false
  selectedCg.value = null
  if (route.query.cg) {
    updateQuery({ cg: undefined }, true)
  }
}

function openCgLightbox() {
  if (!currentCgFrame.value?.image) return
  lightboxSrc.value = getImageUrl(currentCgFrame.value.image)
  lightboxAlt.value = `${selectedCg.value?.title || '剧情CG'} - ${currentCgFrame.value.label}`
  lightboxVisible.value = true
}

function goToTask(taskId) {
  if (!taskId) return
  router.push({ path: '/tasks', query: { task: taskId } })
}

function handleKeydown(e) {
  if (!cgModalVisible.value || lightboxVisible.value || activeCgFrames.value.length <= 1) return
  if (e.key === 'ArrowLeft') {
    cgFrameIndex.value = Math.max(0, cgFrameIndex.value - 1)
  } else if (e.key === 'ArrowRight') {
    cgFrameIndex.value = Math.min(activeCgFrames.value.length - 1, cgFrameIndex.value + 1)
  }
}

function syncFromRoute() {
  if (route.path !== '/diary') return
  if (VALID_TABS.has(route.query.tab)) {
    activeTab.value = String(route.query.tab)
  }
  if (typeof route.query.q === 'string' && route.query.q !== searchQuery.value) {
    searchQuery.value = route.query.q
  }
  if (!selectedMainId.value && mainChapters.value.length) {
    const fromQuery = typeof route.query.chapter === 'string'
      ? mainChapters.value.find(c => c.id === route.query.chapter)?.id
      : ''
    selectedMainId.value = fromQuery || mainChapters.value[0].id
  }

  const storyId = typeof route.query.story === 'string' ? route.query.story.trim() : ''
  if (storyId) {
    const foundStory = subStories.value.find(s => s.id === storyId)
    if (foundStory) {
      activeTab.value = 'sub'
      openSubStory(foundStory, false)
    }
  } else {
    storyModalVisible.value = false
    selectedStory.value = null
  }

  const bookId = typeof route.query.book === 'string' ? route.query.book.trim() : ''
  if (bookId) {
    const foundBook = books.value.find(b => b.id === bookId)
    if (foundBook) {
      activeTab.value = 'book'
      openBook(foundBook, false)
    }
  } else {
    bookModalVisible.value = false
    selectedBook.value = null
  }

  const cgId = typeof route.query.cg === 'string' ? route.query.cg.trim() : ''
  if (cgId) {
    const foundCg = cgs.value.find(c => c.id === cgId)
    if (foundCg) {
      activeTab.value = 'cg'
      openCg(foundCg, false)
    }
  } else {
    cgModalVisible.value = false
    selectedCg.value = null
  }
}

watch(() => [route.query.tab, route.query.story, route.query.book, route.query.cg, route.query.chapter], () => {
  if (mainChapters.value.length) syncFromRoute()
})

watch(cgGender, () => {
  if (cgFrameIndex.value >= activeCgFrames.value.length) {
    cgFrameIndex.value = 0
  }
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetchWithFallback('data/parsed/adventure-diary.json')
    diary.value = {
      mainChapters: Array.isArray(res?.mainChapters) ? res.mainChapters : [],
      subStories: Array.isArray(res?.subStories) ? res.subStories : [],
      words: Array.isArray(res?.words) ? res.words : [],
      books: Array.isArray(res?.books) ? res.books : [],
      cgs: Array.isArray(res?.cgs) ? res.cgs : [],
      tipBoards: Array.isArray(res?.tipBoards) ? res.tipBoards : []
    }
    syncFromRoute()
  } catch (err) {
    console.error('Failed to load adventure diary:', err)
    error.value = '冒险日记数据加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadData()
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<style scoped>
.diary-page {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.filter-panel {
  flex-shrink: 0;
  margin-bottom: 10px;
}

.collection-counter {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
}

.diary-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 4px 2px calc(20px + var(--safe-bottom, 0px));
}

@media (min-width: 1025px) {
  .diary-scroll {
    padding: 0;
  }
}

/* ====== 主线阅读器 ====== */
.main-reader {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.reader-card {
  padding: 18px 20px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.reader-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 12px;
  margin-bottom: 14px;
  border-bottom: 1px solid var(--border-faint, rgba(143, 115, 81, 0.25));
}

.reader-card__head h2 {
  margin: 0;
  font-size: 18px;
  color: var(--text-main);
}

.reader-parts {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.reader-part {
  padding-bottom: 12px;
  border-bottom: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.24));
}

.reader-part:last-child {
  padding-bottom: 0;
  border-bottom: 0;
}

.modal-part-box {
  padding: 14px 16px;
  border-radius: 6px;
  border: 1px solid var(--border-soft);
}

.reader-part__label {
  margin-bottom: 6px;
}

.reader-part__badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  font-size: 11.5px;
  font-weight: 700;
  background: rgba(122, 154, 153, 0.16);
  color: var(--accent-ink, #557574);
  border: 1px solid rgba(122, 154, 153, 0.35);
}

.dark-mode .reader-part__badge,
.dark-theme .reader-part__badge {
  color: var(--accent-bright, #93b3b2);
  background: rgba(127, 174, 169, 0.18);
}

.reader-part__text {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.85;
  color: var(--text-main);
  white-space: pre-line;
}

.book-prose {
  font-size: 14.5px;
  line-height: 1.9;
}

/* ====== 支线 & 书籍卡片网格 ====== */
.story-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 760px) {
  .story-grid {
    grid-template-columns: 1fr;
  }
}

.story-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
}

.story-card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-bright);
  box-shadow: 0 5px 14px rgba(62, 42, 20, 0.14);
}

.story-card__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.story-card__title {
  font-size: 15px;
  line-height: 1.4;
  color: var(--text-main);
}

.story-card__meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.story-card__excerpt {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-muted);
}

/* ====== 世界词条网格 ====== */
.word-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 760px) {
  .word-grid {
    grid-template-columns: 1fr;
  }
}

.word-card {
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.word-card__head {
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
}

.word-card__head h3 {
  margin: 0;
  font-size: 15px;
  color: var(--text-main);
}

.word-card__text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-main);
  white-space: pre-line;
}

/* ====== 剧情 CG 画廊 ====== */
.cg-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 900px) {
  .cg-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
}

.cg-card {
  width: 100%;
  display: flex;
  flex-direction: column;
  padding: 6px 6px 8px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.cg-card:hover {
  transform: translateY(-2px);
  border-color: var(--accent-bright);
  box-shadow: 0 6px 14px rgba(62, 42, 20, 0.16);
}

.cg-card__thumb {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 5px;
  overflow: hidden;
  background: rgba(43, 31, 21, 0.12);
}

.cg-card__thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cg-card__count,
.cg-card__dual {
  position: absolute;
  bottom: 6px;
  padding: 2px 7px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  background: rgba(24, 18, 12, 0.78);
  backdrop-filter: blur(2px);
}

.cg-card__count {
  right: 6px;
}

.cg-card__dual {
  left: 6px;
  background: rgba(68, 108, 106, 0.88);
}

.cg-card__caption {
  padding: 8px 4px 0;
  display: block;
}

.cg-card__title {
  display: block;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ====== 告示板 ====== */
.board-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 760px) {
  .board-grid {
    grid-template-columns: 1fr;
  }
}

.board-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.board-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
}

.board-card__title {
  margin: 0;
  font-size: 15px;
  color: var(--text-main);
}

.board-card__content {
  margin: 0;
  flex: 1 1 auto;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-main);
}

.board-place {
  display: inline-block;
  padding: 0 5px;
  margin: 0 2px;
  border-radius: 3px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
  background: rgba(122, 154, 153, 0.15);
}

.dark-mode .board-place,
.dark-theme .board-place {
  color: var(--accent-bright, #93b3b2);
  background: rgba(127, 174, 169, 0.18);
}

.board-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding-top: 4px;
}

.board-card__sign {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-muted);
}

/* ====== 弹窗公共与 CG 查看器 ====== */
.modal-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.cg-viewer__controls {
  display: flex;
  justify-content: center;
  margin-bottom: 12px;
}

.cg-viewer__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
  cursor: zoom-in;
  background: rgba(20, 15, 10, 0.08);
}

.cg-viewer__img {
  display: block;
  width: 100%;
  max-height: 62vh;
  object-fit: contain;
}

.cg-viewer__zoom-tip {
  position: absolute;
  right: 10px;
  bottom: 10px;
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, rgba(244, 237, 224, 0.9));
  color: var(--text-muted);
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

.dark-mode .cg-viewer__zoom-tip,
.dark-theme .cg-viewer__zoom-tip {
  background: rgba(35, 26, 17, 0.85);
}

.cg-viewer__pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.cg-viewer__thumbs {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
}

.cg-frame-pill {
  min-width: 30px;
  height: 28px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--border-soft);
  background: var(--paper-solid, #e8dac1);
  color: var(--text-main);
  font: inherit;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

.cg-frame-pill.is-active {
  border-color: var(--accent-ink, #557574);
  background: var(--accent-ink, #557574);
  color: #fff;
}

.dark-mode .cg-frame-pill.is-active,
.dark-theme .cg-frame-pill.is-active {
  border-color: var(--accent-bright, #7aa3a0);
  background: var(--accent-bright, #7aa3a0);
  color: #1e1610;
}
</style>
