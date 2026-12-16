import { computed, getCurrentScope, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { isBlacklisted } from '../../config/blacklist.js'
import { ENABLE_DESIGNER_FORMULAS } from '../../config/featureFlags.js'
import { getGroupedNavRoutes } from '../../config/navRoutes.js'
import { fetchWithFallback } from '../../utils/request.js'

const VALID_TYPES = new Set([
  'page', 'recipe', 'achievement', 'pet', 'pet_egg', 'item', 'furniture', 'role', 'equip', 'monster',
  'task', 'event', 'explore', 'exchange', 'hidden', 'research', 'camp_building', 'partner_mail',
  'dungeon', 'chapter', 'glossary',
  'relic', 'rune', 'tower', 'activity_dungeon', 'freight', 'daily', 'skin', 'diary', 'activity'
])

const PAGE_SEARCH_ALIASES = {
  '/items': '物品 道具 材料 消耗品 掉落 来源',
  '/furniture': '家具 营地装饰 蓝图 舒适度',
  '/facilities': '设施 营地 营地升级 属性研究 锻造台 工作台 制药台 磨坊 制作 打造',
  '/heroes': '角色 伙伴 英雄 技能 星阶 属性 赠礼',
  '/partner-mails': '伙伴邮件 信件 好感度 邮件',
  '/pets': '魔物 宠物 宠物图鉴 被动 技能',
  '/equip': '装备 武器 防具 饰品 套装 随机词条',
  '/runes': '符石 鉴定 合成 镶嵌',
  '/relics': '遗器 法盘 拼图 秘境遗器',
  '/recipes': '食谱 料理 做菜 食材 烹饪 食物',
  '/petseggs': '魔物收益 魔物蛋 孵化 银币 经验 收益 培育室 育室',
  '/achievement': '成就 成就查询 收集 进度',
  '/diary': '冒险日记 剧情 主线 支线 书籍 cg 词典',
  '/monsters': '怪物 敌人 boss 首领 弱点 属性',
  '/tasks': '任务 主线 支线 委托 伙伴任务 剧情',
  '/events': '事件 随机事件 探索区域 探索',
  '/dungeons': '副本 地图 宝箱 商人 路线 掉落',
  '/chapters': '关卡 章节 推图 主线关卡',
  '/skins': '皮肤 角色皮肤 时装 外观',
  '/exchange': '兑换 商店 委托兑换 兑换商店',
  '/freight': '货运站 货运 贸易 订单 跑商',
  '/daily': '日常计划 每日 体力 委托 今日必做',
  '/tower': '神匠之塔 爬塔 80层 塔层 首领',
  '/activity-dungeons': '活动副本 限时副本 兑换池',
  '/activities': '活动汇总 活动 限时活动',
  '/pvp': '挑战赛 pvp 竞技场 段位 排名 赛季兑换 战斗结算 赛事规则',
  '/hidden': '被隐藏的物品 隐藏物品 隐藏宝箱 场景宝箱 书籍 鸟巢 魔物蛋巢 驻足聆听 偶遇事件 刷新机制 探索收集',
  '/gacha': '模拟招募 抽卡 抽卡模拟 招募 卡池',
  '/gacha/analysis': '抽卡分析 招募记录 欧非 保底 统计 导入',
  '/damage': '伤害计算 伤害计算器 dps 打桩 爆发轴 伤害公式 词条收益',
  '/monster-team': '魔物出战 配队模拟 队伍被动 魔物搭配 智能推荐 排除词条',
  '/glossary': ENABLE_DESIGNER_FORMULAS
    ? '词条 词条百科 战斗规则 伤害公式 职业被动 异常状态 机制'
    : '词条 词条百科 战斗规则 职业被动 异常状态 机制',
  '/misc': '其他 培育室 育室 槽位 扩建 扩张 消耗 费用'
}

const EXTRA_PAGE_ENTRIES = [
  {
    id: 'page-slot-cost',
    name: '培育室槽位扩建消耗',
    targetPath: '/misc',
    category: '其他功能',
    categoryTags: ['其他功能', '培育室'],
    aliases: '培育室槽位扩建消耗 育室槽位消耗 培育室 育室 槽位 扩建 扩张 消耗 费用 魔物蛋 银币 氪金 孵化槽位'
  },
  {
    id: 'page-home',
    name: '书院首页',
    targetPath: '/',
    category: '页面导航',
    categoryTags: ['首页', '页面'],
    aliases: '首页 主页 书院首页 公告 今日必做'
  },
  {
    id: 'page-discussions',
    name: '讨论区',
    targetPath: '/discussions',
    category: '页面导航',
    categoryTags: ['社区', '页面'],
    aliases: '讨论区 留言 社区 反馈 交流 评论'
  },
  {
    id: 'page-privacy',
    name: '隐私协议',
    targetPath: '/privacy',
    category: '页面导航',
    categoryTags: ['说明', '页面'],
    aliases: '隐私协议 隐私说明 条款'
  }
]

/** 构建站内页面与功能快捷入口，供全局搜索即时召回（无需等待大索引文件） */
export function buildGlobalPageEntries() {
  const entries = []
  for (const group of getGroupedNavRoutes()) {
    for (const item of group.items) {
      const aliases = PAGE_SEARCH_ALIASES[item.path] || ''
      entries.push({
        type: 'page',
        id: `page:${item.path}`,
        name: item.name,
        quality: 0,
        category: group.label,
        subTag: '页面直达',
        categoryTags: [group.label, '页面'],
        targetPath: item.path,
        keywords: `${item.name} ${group.label} ${item.path} ${aliases}`.toLowerCase(),
        _nameLower: item.name.toLowerCase()
      })
    }
  }
  for (const extra of EXTRA_PAGE_ENTRIES) {
    entries.push({
      type: 'page',
      id: extra.id,
      name: extra.name,
      quality: 0,
      category: extra.category,
      subTag: '页面直达',
      categoryTags: extra.categoryTags,
      targetPath: extra.targetPath,
      targetQuery: extra.targetQuery,
      keywords: `${extra.name} ${extra.category} ${extra.targetPath} ${extra.aliases}`.toLowerCase(),
      _nameLower: extra.name.toLowerCase()
    })
  }
  return entries
}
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

  const globalPageEntries = buildGlobalPageEntries()

  const filteredSearchIndex = computed(() => {
    const query = debouncedQuery.value.trim().toLowerCase()
    if (!query) return []
    const parts = query.split(/\s+/).filter(Boolean)
    return [...globalPageEntries, ...searchIndex.value]
      .filter(item => parts.every(part => item.keywords.includes(part)))
      .sort((a, b) => {
        const aName = a._nameLower
        const bName = b._nameLower
        return Number(bName === query) - Number(aName === query)
          || Number(bName.startsWith(query)) - Number(aName.startsWith(query))
          || Number(bName.includes(query)) - Number(aName.includes(query))
          || Number(b.type === 'page') - Number(a.type === 'page')
      })
  })

  const handleSelectSearchResult = async item => {
    isSearchOpen.value = false
    saveRecentSearch(item?.name || globalQuery.value.trim())
    globalQuery.value = ''

    const directRoutes = {
      page: { path: item.targetPath || '/', query: item.targetQuery || {} },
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
          ...(item.exchangeMod ? { mod: item.exchangeMod } : {}),
          ...(item.exchangeSub ? { sub: item.exchangeSub } : {}),
          ...(item.name ? { q: item.name } : {})
        }
      },
      hidden: {
        path: '/hidden',
        query: {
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
