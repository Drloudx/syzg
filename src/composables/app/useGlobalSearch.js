import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { isBlacklisted } from '../../config/blacklist.js'
import { fetchWithFallback } from '../../utils/request.js'

const VALID_TYPES = new Set([
  'recipe', 'achievement', 'pet', 'pet_egg', 'item', 'furniture', 'role', 'equip', 'monster',
  'task', 'event', 'explore', 'exchange', 'hidden', 'research', 'camp_building', 'partner_mail',
  'dungeon', 'chapter', 'glossary',
  'relic', 'rune', 'tower', 'activity_dungeon', 'freight', 'daily', 'skin', 'diary', 'activity'
])
const SEARCH_DEBOUNCE_MS = 120
const RECENT_SEARCH_KEY = 'syzg_global_search_history'
const MAX_RECENT_SEARCHES = 8

function readRecentSearches() {
  try {
    if (typeof localStorage === 'undefined') return []
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCH_KEY) || '[]')
    return Array.isArray(parsed)
      ? parsed.filter(item => typeof item === 'string' && item.trim()).slice(0, MAX_RECENT_SEARCHES)
      : []
  } catch {
    return []
  }
}

function writeRecentSearches(list) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(list))
  } catch {
    // 隐私模式或存储受限时静默忽略
  }
}

export function useGlobalSearch(route, router) {
  const globalQuery = ref('')
  const debouncedQuery = ref('')
  const isSearchOpen = ref(false)
  const searchIndex = shallowRef([])
  const isIndexLoaded = ref(false)
  const isIndexLoading = ref(false)
  const recentSearches = ref(readRecentSearches())

  const saveRecentSearch = term => {
    const clean = String(term || '').trim()
    if (!clean) return
    const next = [clean, ...recentSearches.value.filter(t => t !== clean)].slice(0, MAX_RECENT_SEARCHES)
    recentSearches.value = next
    writeRecentSearches(next)
  }

  const removeRecentSearch = term => {
    const clean = String(term || '').trim()
    if (!clean) return
    const next = recentSearches.value.filter(t => t !== clean)
    recentSearches.value = next
    writeRecentSearches(next)
  }

  const clearRecentSearches = () => {
    recentSearches.value = []
    writeRecentSearches([])
  }

  let debounceTimer = 0
  watch(globalQuery, value => {
    clearTimeout(debounceTimer)
    if (!value.trim()) {
      debouncedQuery.value = ''
      return
    }
    debounceTimer = setTimeout(() => {
      debouncedQuery.value = value
    }, SEARCH_DEBOUNCE_MS)
  })
  if (getCurrentScope()) {
    onScopeDispose(() => clearTimeout(debounceTimer))
  }

  const fetchSearchIndex = async () => {
    if (isIndexLoaded.value || isIndexLoading.value) return
    isIndexLoading.value = true
    try {
      const raw = await fetchWithFallback('data/parsed/search-index.json')
      searchIndex.value = (Array.isArray(raw) ? raw : [])
        .filter(item => VALID_TYPES.has(item.type) && !isBlacklisted(item) && item.keywords)
        .map(item => ({ ...item, _nameLower: String(item.name || '').toLowerCase() }))
      isIndexLoaded.value = true
    } catch (error) {
      console.error('Fetch search-index.json error:', error)
    } finally {
      isIndexLoading.value = false
    }
  }

  const handleSearchFocus = () => {
    isSearchOpen.value = true
    fetchSearchIndex()
  }

  const filteredSearchIndex = computed(() => {
    const query = debouncedQuery.value.trim().toLowerCase()
    if (!query) return []
    const parts = query.split(/\s+/).filter(Boolean)
    return searchIndex.value
      .filter(item => parts.every(part => item.keywords.includes(part)))
      .sort((a, b) => {
        const aName = a._nameLower
        const bName = b._nameLower
        return Number(bName === query) - Number(aName === query)
          || Number(bName.startsWith(query)) - Number(aName.startsWith(query))
          || Number(bName.includes(query)) - Number(aName.includes(query))
      })
  })

  const handleSelectSearchResult = async item => {
    isSearchOpen.value = false
    saveRecentSearch(item?.name || globalQuery.value.trim())
    globalQuery.value = ''

    const directRoutes = {
      item: { path: route.path, query: { itemId: item.id } },
      furniture: { path: '/furniture', query: { id: item.id } },
      equip: { path: '/equip', query: { itemId: item.id } },
      task: { path: '/tasks', query: { task: item.id } },
      event: { path: '/events', query: { event: item.id } },
      explore: { path: '/events', query: { tab: 'explore', explore: item.id } },
      exchange: {
        path: '/exchange',
        query: {
          ...(item.exchangeCat ? { cat: item.exchangeCat } : {}),
          ...(item.exchangeSub ? { sub: item.exchangeSub } : {}),
          ...(item.name ? { q: item.name } : {})
        }
      },
      hidden: {
        path: '/misc',
        query: {
          tab: 'hidden',
          ...(item.bigMapName ? { map: item.bigMapName } : {}),
          ...(item.hiddenId ? { id: `hidden-${item.hiddenId}` } : {})
        }
      },
      research: { path: '/facilities', query: { facility: 'camp', mode: 'research', research: item.id, level: 1 } },
      camp_building: { path: '/facilities', query: { facility: 'camp', mode: 'building', building: item.id } },
      partner_mail: { path: '/partner-mails', query: { hero: item.heroId || '', mail: item.id } },
      dungeon: item.battleId
        ? { path: '/dungeons', query: { battle: item.battleId } }
        : { path: '/dungeons', query: { map: item.chapter || 'all', q: item.name } },
      chapter: item.stageId
        ? { path: '/chapters', query: { chapter: item.chapterId || 'all', stage: item.stageId, view: 'list' } }
        : { path: '/chapters', query: { chapter: item.chapterId || item.id, view: 'list' } },
      glossary: { path: '/glossary', query: { id: item.id, section: item.glossaryGroup || 'all' } },
      relic: { path: '/relics', query: { tab: 'list', relic: item.id } },
      rune: { path: '/runes', query: { tab: 'runes', focus: item.id } },
      tower: { path: '/tower', query: { layer: String(item.layer || '') } },
      activity_dungeon: {
        path: '/activity-dungeons',
        query: {
          dungeon: item.dungeonId || item.id,
          ...(item.eventId ? { tab: 'events', event: item.eventId } : {})
        }
      },
      freight: { path: '/freight', query: { tab: item.freightTab || 'orders', q: item.name } },
      daily: { path: '/daily', query: { type: item.id } },
      skin: { path: '/skins', query: { skin: item.id } },
      activity: { path: '/activities', query: { id: item.id } },
      diary: item.diaryTab === 'sub'
        ? { path: '/diary', query: { tab: 'sub', story: item.diaryId } }
        : item.diaryTab === 'book'
          ? { path: '/diary', query: { tab: 'book', book: item.diaryId } }
          : item.diaryTab === 'cg'
            ? { path: '/diary', query: { tab: 'cg', cg: item.diaryId } }
            : item.diaryTab === 'main'
              ? { path: '/diary', query: { tab: 'main', chapter: item.diaryId } }
              : { path: '/diary', query: { tab: item.diaryTab || 'word', q: item.name } }
    }
    const pageRoutes = {
      pet: '/pets', pet_egg: '/petseggs', achievement: '/achievement', recipe: '/recipes',
      monster: '/monsters', role: '/heroes'
    }
    const target = directRoutes[item.type] || { path: pageRoutes[item.type] || '/', query: { id: item.id, q: item.name } }
    const sameRoute = target.path === route.path && JSON.stringify(target.query || {}) === JSON.stringify(route.query || {})
    if (sameRoute) {
      await router.replace({ path: route.path, query: {} })
    }
    await router.push(target)
  }

  return {
    globalQuery,
    isSearchOpen,
    isIndexLoading,
    filteredSearchIndex,
    recentSearches,
    saveRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
    handleSearchFocus,
    handleSelectSearchResult
  }
}
