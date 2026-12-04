<template>
  <div class="page-view-container discussions-page">
    <!--
      这是**站内总讨论区**：归属键固定为 `site:general`，与各图鉴页面的讨论
      （`item:xxx`、`hero:xxx`…）是**完全分开**的两套内容，不聚合、不互相搬运。
      各页面的讨论在各自详情里；右栏「最新讨论」只镜像**本站内讨论区**
      （服务端 `/api/recent` 只查 `site:general`，右栏发表后本地直插也按 `pageKey` 过滤）。

      外层纸张面板：内容直接铺在地图背景上会看不清，与符石图鉴的内容区同一形态。
    -->
    <section class="discussion-panel paper-panel corner-nails">
      <header class="discussion-head">
        <div class="discussion-head-left">
          <h3 class="discussion-title">
            <span class="discussion-title-diamond" aria-hidden="true">◆</span>
            <span class="discussion-title-desktop">站内讨论区</span>
            <span class="discussion-title-mobile">站内频道</span>
          </h3>
        </div>
        <button
          type="button"
          class="discussion-refresh-btn"
          :class="{ 'is-refreshing': refreshing }"
          :disabled="refreshing"
          aria-label="刷新讨论"
          title="刷新讨论"
          @click="manualRefresh"
        >
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="23 4 23 10 17 10"></polyline>
            <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>
          </svg>
          <span class="discussion-refresh-text">刷新</span>
        </button>
      </header>

      <!--
        定位卡片：从「谁回复了我 / 我的评论」点「去看看」跳进来，而那条评论
        **不在首屏里**时显示。只展示「被回复的那条 + 回复本身」，
        而不是把那条硬塞进列表（那会打乱游标分页），也不逐页往回翻
        （代价随"多老"增长，最坏几十次请求）。**恒定 1 次请求**，见
        `fetchCommentContext` 与后端 `commentContext` 的说明。

        🔴 **必须放在滚动容器之外**（与下方发表区同理）。
        放进 `.discussion-scroll` 里踩过一个坑：卡片在列表上方，而首屏默认滚到最新
        （最下方）→ 卡片被顶出视野，用户看到的还是列表底部，**与修复前观感一样**。
        而"把容器滚到顶部"又会触发「滚到顶部 80px 内就加载更早的历史」——
        于是它**自动一页页往前翻**，直到真把那条翻出来、卡片随即消失
        （正是本文想避免的"逐页翻"）。放在容器外两个问题一起消失：
        不占滚动位置、也绝不触发加载。
      -->
      <div v-if="pinned" class="discussion-pinned paper-panel">
        <div class="discussion-pinned-head">
          <span class="discussion-pinned-title">你查看的这条消息不在当前页</span>
          <button type="button" class="discussion-pinned-close" title="关闭" @click="pinned = null">✕</button>
        </div>

        <!-- 被回复的那条（父评论可能已被隐藏/删除，或这条本身就是顶层评论） -->
        <div v-if="pinned.parent" class="discussion-pinned-item is-parent">
          <span class="discussion-pinned-tag">被回复</span>
          <span class="comment-nick">{{ pinned.parent.nick }}</span>
          <p class="discussion-pinned-body"><EmoticonText :text="pinned.parent.body" /></p>
        </div>
        <p v-else-if="pinned.comment.parentId" class="discussion-pinned-gone">
          被回复的那条消息已不可见
        </p>

        <!-- 回复本身 -->
        <div class="discussion-pinned-item">
          <span class="discussion-pinned-tag">回复</span>
          <span class="comment-nick">{{ pinned.comment.nick }}</span>
          <p class="discussion-pinned-body"><EmoticonText :text="pinned.comment.body" /></p>
        </div>

        <p class="discussion-pinned-hint">
          往上滚动可以查看它前后的完整对话。
        </p>
      </div>

      <!--
        「没找到那一条」的提示（与卡片互斥）。
        为什么要有：早先找不到就**静默什么都不做**，用户点了「去看看」跳到页面后
        毫无反应，分不清是坏了还是自己看漏了。明确说一句，用户就知道该怎么办。
      -->
      <div v-else-if="notFound" class="discussion-pinned discussion-pinned--gone">
        <span>没找到这条消息，可能已被删除或隐藏。</span>
        <button type="button" class="discussion-pinned-close" title="关闭" @click="notFound = false">✕</button>
      </div>

      <div ref="scrollRoot" class="discussion-scroll">
        <CommentsPanel
          ref="listRef"
          :page-key="SITE_PAGE_KEY"
          :page-label="SITE_PAGE_LABEL"
          title=""
          variant="chat"
          read-only
          reverse
          @loading-earlier="(busy) => (suppressAutoScroll = busy)"
          @reply="(comment) => composerRef?.startReply(comment)"
        />
      </div>

      <!--
        「↓ N 条新消息」浮条：用户**往上翻历史**时来了新消息，不打断他（不自动滚到底），
        但也必须让他知道有新内容 —— 否则新消息是**静默到达**的，用户以为没人说话。

        为什么是浮条而不是 toast：toast 会自己消失，用户没看到就永久错过；
        浮条是可点击的待办，点一下就能落到最新。
        条数是本地减法（`commentsLength` 差值），**不产生任何请求**。
      -->
      <Transition name="discussion-new-fade">
        <button
          v-if="newMessageCount > 0"
          type="button"
          class="discussion-new-badge"
          @click="jumpToNewMessages"
        >
          ↓ {{ newMessageCount }} 条新消息
        </button>
      </Transition>

      <!--
        发表区：**放在滚动容器之外**，因此始终固定在面板底部（用户要求"悬浮"）。
        留在容器里就只能跟着列表滚，消息一多会被推出视野——那是"列表底部"不是"容器底部"。
        列表里的「回复」按钮在本组件之外（`CommentsPanel` 里），所以经这里把目标转发给发表区。
      -->
      <CommentComposer
        ref="composerRef"
        class="discussion-composer"
        variant="chat"
        :page-key="SITE_PAGE_KEY"
        :page-label="SITE_PAGE_LABEL"
        @posted="onPosted"
      />
    </section>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import CommentsPanel from '../components/CommentsPanel.vue'
import CommentComposer from '../components/CommentComposer.vue'
import EmoticonText from '../components/EmoticonText.vue'
import { SITE_PAGE_KEY, SITE_PAGE_LABEL, fetchCommentContext } from '../utils/commentApi.js'
import { useVisibilityPolling } from '../composables/useVisibilityPolling.js'
import { DISCUSSION_POLL_MS } from '../config/discussions.js'

const listRef = ref(null)
/** 发表区（在滚动容器之外）：接收列表里「回复」转发的目标 */
const composerRef = ref(null)
/** 滚动容器 DOM（`ref` 在 setup 期间为 null，所以必须 watch 而不是直接调用） */
const scrollRoot = ref(null)
const refreshing = ref(false)

async function manualRefresh() {
  if (refreshing.value || !listRef.value) return
  refreshing.value = true
  try {
    if ((listRef.value.commentsLength || 0) > 0) {
      await listRef.value.mergeNewComments?.()
    } else {
      await listRef.value.reload?.()
    }
  } finally {
    refreshing.value = false
  }
}

function scrollToLatest() {
  const el = scrollRoot.value
  if (el) el.scrollTop = el.scrollHeight
}

/**
 * 贴着底部（阈值内）就当作"用户在看最新"，新消息进来时自动跟到底。
 *
 * 阈值取一条**文字**消息的高度量级（新评论实测约 78px）：用户已经自己往上翻了一屏，
 * 就不该再被拽下去。
 */
const NEAR_BOTTOM_PX = 120

function isNearBottom() {
  const el = scrollRoot.value
  if (!el) return true
  return el.scrollHeight - el.scrollTop - el.clientHeight <= NEAR_BOTTOM_PX
}

/**
 * **插入之前**是否贴着底部 —— 自动跟随与否只看这一个值。
 *
 * 为什么不能在 watcher 里现算：`flush:'post'` 的 watcher 跑在 DOM 已插入之后，
 * 那时 `scrollHeight` 已经变大，贴底的用户会被算成"已经翻上去了"。文字消息约 78px
 * 还不至于跨过 120px 阈值，但**表情/贴纸消息更高**（贴纸 64px + 署名行 ≈ 124px），
 * 于是"发一条表情消息不自动滚到底"（2026-10-04 用户反馈，复现：gap 992→124）。
 *
 * 维护方式：滚动事件里刷新（用户滚动会触发；程序跟随结束时也停在新底部 → true），
 * 输入过程中发表区高度变化不会触发滚动事件，因此这个值恰好就是"插入前"的状态。
 */
let nearBottomBeforeInsert = true

function refreshNearBottom() {
  nearBottomBeforeInsert = isNearBottom()
}

/**
 * 平滑滚到最新一条，并在随后一小段窗口里**继续贴底**。
 *
 * 为什么不直接 `el.scrollTop = el.scrollHeight`：那是一次瞬移。用户往上翻着历史
 * 点发表时，画面会在**一帧内**被甩出近千像素（实测 471 → 1357），看起来就是"闪一下"。
 * 换成动画曲线后每帧只移动十几像素，是连续位移而不是瞬移。
 *
 * 为什么不用 `scrollTo({behavior:'smooth'})`：它的时长由浏览器决定且无法取消，
 * 后续插入/上滑加载会与它抢滚动位置；自己按帧推进可以随时被新的滚动目标接管。
 *
 * **目标每帧重取**（`el.scrollHeight - el.clientHeight`）：新评论的 DOM 先插入、
 * 高度随后才稳定，写死一个起始目标会在收尾时对不齐，还得再补跳一下。
 *
 * ⚠️ **动画结束后还要再跟一小段（`FOLLOW_SETTLE_MS`）**：表情图片解码、字体回退、
 * 换行落定都可能在动画结束**之后**才改变内容高度，那时位置已经不在底部了——
 * 用户看到的就是"发了表情消息，中间区域没自动滚到底"（2026-10-04 反馈）。
 * 这段窗口内只做"贴到 scrollHeight"，用户一旦自己滚动就立刻放弃（`onUserScroll`）。
 */
const FOLLOW_ANIM_MS = 260
const FOLLOW_SETTLE_MS = 900
let scrollAnimFrame = 0
let scrollingToLatest = false
let followUntil = 0

function cancelScrollToLatest() {
  if (scrollAnimFrame) {
    cancelAnimationFrame(scrollAnimFrame)
    scrollAnimFrame = 0
  }
  scrollingToLatest = false
}

function animateScrollToLatest() {
  const el = scrollRoot.value
  if (!el) return
  cancelScrollToLatest()
  scrollingToLatest = true

  const start = performance.now()
  followUntil = start + FOLLOW_ANIM_MS + FOLLOW_SETTLE_MS
  const from = el.scrollTop
  let rendered = from
  let lastHeight = el.scrollHeight

  const step = (now) => {
    scrollAnimFrame = 0
    if (!scrollRoot.value) {
      scrollingToLatest = false
      return
    }

    const p = Math.min(1, (now - start) / FOLLOW_ANIM_MS)
    if (p < 1) {
      // 目标每帧重取：新评论插入后 `scrollHeight` 会变，写死目标收尾会对不齐
      const to = el.scrollHeight - el.clientHeight
      // easeOutCubic：起步快、收尾稳，接近聊天软件"滑到最新"的手感
      const want = from + (to - from) * (1 - Math.pow(1 - p, 3))
      /*
       * **只增不减**：这里只会"往最新滚"，任何回退都是抖动。
       * 实测浏览器在收尾时会再微调一次 `scrollHeight`（新评论的换行/图片解码），
       * 若直接写 `want` 就会出现 1px 的回落；钳一下即可消除，且不影响总位移。
       */
      rendered = want > rendered ? want : rendered
      el.scrollTop = rendered
      scrollAnimFrame = requestAnimationFrame(step)
      return
    }

    /*
     * 落定窗口：**只在"内容高度又变了"时补一次贴底**，并且一旦发现位置已经被别人
     * （用户、上滑加载、测试里的程序滚动）挪走就立刻放弃。
     *
     * 为什么不是"每帧强制贴底"：那会与任何外部滚动打架——实测 `verify-post-scroll`
     * 的场景 B（往上翻历史时发表，要求列表原地不动）会被这个窗口反复拽回底部。
     * 改成"高度变了才写 + 位置不对就退出"之后，它只补图片解码/字体落定这一种情况。
     */
    const target = el.scrollHeight - el.clientHeight
    if (Math.abs(el.scrollTop - target) > 2) {
      scrollingToLatest = false
      return
    }
    if (el.scrollHeight !== lastHeight) {
      lastHeight = el.scrollHeight
      el.scrollTop = el.scrollHeight
    }
    if (now < followUntil) {
      scrollAnimFrame = requestAnimationFrame(step)
      return
    }
    scrollingToLatest = false
  }

  // 关键：**同步推第一帧**（此刻仍在"DOM 已更新、尚未绘制"这一帧里，用 rAF 启动会多画一帧中间态）
  step(start)
}

/* 用户自己滚动＝想自己看：立刻放弃"滑到最新"，不跟用户抢滚动位置。
   只认用户发起的滚动，程序滚动（scrollingToLatest）不触发。
   顺带刷新"插入前是否贴底"（这个标志只能在插入之前维护，见 nearBottomBeforeInsert）。 */
function onUserScroll() {
  refreshNearBottom()
  if (!scrollingToLatest) cancelScrollToLatest()
  /*
   * 用户**自己滚到底**了 → 他已经在看最新，提示该消失。
   * 只在这一处清零（而不是每帧判断）：清零点就是"用户贴底"这一刻。
   */
  if (newMessageCount.value > 0 && isNearBottom()) newMessageCount.value = 0
}

/**
 * 用户**明确的交互意图**：立刻放弃自动跟随。
 *
 * 为什么不能只靠 `scroll` 事件分辨：程序滚动也会触发 `scroll`，而 0.9 秒的落定窗口里
 * 每帧都在写 `scrollTop`，靠"是不是我们滚的"去猜会很脆。滚轮 / 触摸 / 按键这些事件
 * **只会由用户产生**，用它来打断最可靠（用户往上翻时不该被继续拽到底部）。
 */
function onUserIntent() {
  cancelScrollToLatest()
}

/**
 * 抑制"自动滚到最新"的标志。
 *
 * 往上翻历史（自动加载更早消息）时，`commentsLength` 会变化，
 * 若不管就会把用户又拽回底部（同时也会覆盖 CommentsPanel 内部的锚点补偿）。
 */
let suppressAutoScroll = false

/** 数据是否已经来过一次：首次载入直接落到底，之后的增量才用动画 */
let hadData = false

/**
 * 发表后：
 *   - 正常评论：**只把新那一条并进列表**（不重拉整页，避免列表重建导致滚动条闪烁）；
 *   - 进了待审（`pending`）：它不在公开列表里，才需要重拉一次以保持与真实状态一致。
 *
 * 滚到最新那条由下面的 watch 统一负责（它按"是否贴近底部"决定跟不跟），
 * 这里不再自己滚一次——否则会与 watch 抢滚动目标。
 */
async function onPosted(data) {
  suppressAutoScroll = false
  // 自己发的不算"新消息"（本地插入，用户正在看）——置标志让下面的 watcher 跳过计数
  selfPosting = true
  if (data?.pending) {
    await listRef.value?.reload()
  } else if (data?.comment) {
    listRef.value?.addPostedComment(data.comment)
  }
  // 计数在 watcher 里同步读完，这里恢复标志要等 watcher 跑过（flush:'post'）
  await nextTick()
  selfPosting = false
}

/**
 * 「↓ N 条新消息」的条数。**本地减法，零请求**。
 *
 * ## 三个必须排除的来源（都不算"新消息"）
 *
 * 1. **往上翻历史**（`suppressAutoScroll`）：加载更早的消息也会让 `commentsLength` 变大，
 *    但那是**旧消息**，提示"N 条新消息"会误导用户以为有人刚说话。
 * 2. **自己发表**（`selfPosting`）：本地插入，用户正在看，不需要提示。
 * 3. **定位跳转**（`locateId`）：`?c=` 定位期间列表会变，与"新消息"无关。
 *
 * ## 什么时候才清零
 *
 * 用户**自己滚到底**（`isNearBottom()` 为真）→ 他已经在看最新了，提示多余。
 * 注意不能只看"是否贴底就清零"，否则用户手动往下拖到底后提示还在。
 */
const newMessageCount = ref(0)
/** 上一次已知的列表长度（计数基准）。-1 = 还没拿到首批数据 */
let lastKnownLength = -1
/** 正在插入自己发的评论：这一跳不计数 */
let selfPosting = false

/** 底部有新消息时落到底并清零 */
function jumpToNewMessages() {
  newMessageCount.value = 0
  animateScrollToLatest()
}

/**
 * 滚动位置的**唯一**决策点。
 *
 * `flush: 'post'` 是关键：它在 DOM 更新之后、浏览器绘制之前执行，所以
 * "插入新评论"和"滚动到最新"落在**同一帧**里。之前用双 rAF 延后两帧才滚，
 * 中间会先绘制一帧"新消息已插进视野、但列表还没跟下去"的画面，
 * 紧接着整块再跳一次——用户看到的就是发表时闪一下。
 *
 * 分工：
 *   - 首次载入（`hadData === false`）：直接落到底，不要动画（打开就该停在最新）；
 *   - 新评论插入：**插入前**就在底部附近才自动跟随；用户往上翻着历史时保持不动；
 *   - 往上翻历史（`suppressAutoScroll`）：完全不滚，位置由 CommentsPanel 的锚点补偿负责。
 */
watch(
  () => listRef.value?.commentsLength,
  (n, old) => {
    if (!n) return
    /*
     * 「新消息」计数：只在**用户不在底部、且这次增长不是翻历史/自己发/定位**时才累加。
     * 判据与"要不要自动跟随"共用一套，避免两处各写一份而分叉。
     */
    if (typeof old === 'number' && old > 0 && lastKnownLength === old) {
      const isNewMessage = !suppressAutoScroll && !selfPosting && !locateId.value && hadData
      if (isNewMessage && !nearBottomBeforeInsert) {
        newMessageCount.value += n - old
      }
    }
    lastKnownLength = n

    if (suppressAutoScroll || locateId.value) return
    if (!hadData) {
      hadData = true
      scrollToLatest()
      return
    }
    /*
     * 判据是 `nearBottomBeforeInsert`（**插入前**记下的状态），不是现算的 `isNearBottom()`：
     * 这个 watcher 跑在 DOM 已插入之后，表情消息有 124px 高，现算会把贴底的用户误判成
     * "已经翻上去了"，于是不跟随（2026-10-04 用户反馈的那个 bug）。
     */
    if (typeof old === 'number' && old > 0 && !nearBottomBeforeInsert) return
    animateScrollToLatest()
  },
  { flush: 'post' }
)

/**
 * 首帧/重新挂载时先落到底（此时还没有列表数据，只是把空容器对齐）。
 * 真正的"停在最新"由上面的 watcher 在数据到位后完成。
 */
watch(
  scrollRoot,
  (el) => {
    if (el) {
      scrollToLatest()
      refreshNearBottom()
    }
  },
  { immediate: true }
)

/**
 * 别人发的消息要**不用重开页面就能出现**（用户明确要求）。
 *
 * 之前中间区域只在挂载时拉一次：`pageKey` 永远是 `site:general` 不会变，
 * 而 `commentEvents` 广播只在同一个标签页内传、不跨设备 ——
 * 所以别的设备发的评论在右栏出现了、中间区域却一直没有，必须重开一次聊天。
 *
 * 这里补上前台轮询，间隔见 `config/discussions.js`（与右栏共用同一个值）：
 *   - 只在前台可见时跑，切走/后台完全停，切回立刻补一次（`useVisibilityPolling`）；
 *   - 刷新走 `mergeNewComments`：**只并新增**，不替换列表，
 *     所以"上滑加载过的更早消息"一条不丢，也不会重置滚动位置；
 *   - 并入后 `commentsLength` 变化会触发上面的 watcher，
 *     于是"贴着底部就跟随、翻着历史就原地不动"的规则照旧生效。
 */
useVisibilityPolling(
  () => listRef.value?.mergeNewComments?.(),
  { intervalMs: DISCUSSION_POLL_MS }
)

/**
 * `?c=<评论 id>` —— 从「谁回复了我 / 我的评论」的「去看看」跳进来时，
 * **滚到那一条并闪一下**（这就是"可点击定位"）。
 *
 * 三个必须处理的现实情况：
 *   1. **那一条可能还没加载**（只在第一页里找）—— 这时改走"定位卡片"（见下）；
 *   2. **列表是异步来的**，挂载那一刻还没渲染 —— 所以要等 `commentsLength` 变化后重试；
 *   3. 定位完就把参数从地址栏抹掉：否则用户手动滚走再刷新，又会被拽回去。
 *
 * ## 找不到时的处理
 *
 * 用户点了「去看看」却没定位、也没提示，看起来就是坏了。所以：
 *
 *   1. 先在已加载的列表里找（常见情况：回复就在最近 50 条里）→ 找到就滚过去；
 *   2. 找不到 → 调 `/api/comments/context` 取**那一条 + 被回复的那条**，
 *      在列表上方显示一张卡片。**不逐页往回翻**：那代价随"多老"增长
 *      （最坏几十次请求），而卡片是**恒定 1 次**。
 */
const route = useRoute()
const router = useRouter()
const locateId = ref(0)
/** 定位卡片数据：`null` = 不显示。形状见 `fetchCommentContext` */
const pinned = ref(null)

/**
 * 先试列表内定位；没找到就去取上下文。
 *
 * @returns 是否在已加载的列表里找到（找到就不显示卡片）
 */
async function locateOrPin(id) {
  cancelScrollToLatest()
  suppressAutoScroll = true
  await nextTick()
  const found = listRef.value?.scrollToComment?.(id)
  if (found) {
    pinned.value = null
    notFound.value = false
    setTimeout(() => { suppressAutoScroll = false }, 1200)
    return true
  }
  try {
    const data = await fetchCommentContext(SITE_PAGE_KEY, id)
    /*
     * `found: false` = 不存在 / 已隐藏 / 不属于这个页面。
     * 服务端刻意**不区分**这几种（避免被拿来探测"某条评论是否被隐藏"），
     * 所以这里也只给一句中性提示。
     */
    pinned.value = data?.found ? { comment: data.comment, parent: data.parent || null } : null
    if (!data?.found) {
      // 找不到就别留着旧卡片；同时把"没找到"这件事明确说出来
      pinned.value = null
      notFound.value = true
    }
  } catch {
    // 网络失败不该静默：给一句可理解的提示，而不是让用户以为点坏了
    notFound.value = true
  } finally {
    setTimeout(() => { suppressAutoScroll = false }, 1200)
  }
  return false
}

/** 「没找到那一条」的提示（与卡片互斥） */
const notFound = ref(false)

/*
 * ⚠️ 这里**不要**加"卡片出现就把容器滚到顶部"的 watcher。
 *
 * 它引发两个连锁问题：
 *   1. 滚到顶部 80px 内会触发「加载更早的历史」→ **自动一页页往前翻**，
 *      正好是本文想避免的行为；翻到那条时卡片又消失，用户看到的是列表在乱跳；
 *   2. 卡片本身**不需要滚动** —— 它放在 `.discussion-scroll` **之外**，
 *      天然就在列表上方、始终可见。既然不需要滚，就别去动滚动位置。
 */

async function locateFromQuery() {
  const raw = route.query?.c
  const id = Number.parseInt(Array.isArray(raw) ? raw[0] : raw, 10)
  if (!Number.isFinite(id) || id <= 0) return
  locateId.value = id
  pinned.value = null
  notFound.value = false
  // 清掉参数（`replace` 不新增历史，返回键仍然回到上一页）
  router.replace({ query: {} })
  await nextTick()
  await locateOrPin(id)
}

watch(
  () => route.query.c,
  (c) => {
    if (c) locateFromQuery()
  }
)

function onLocateEvent(e) {
  const id = Number.parseInt(e?.detail?.commentId, 10)
  if (Number.isFinite(id) && id > 0) {
    locateId.value = id
    pinned.value = null
    notFound.value = false
    nextTick(async () => {
      const ok = await locateOrPin(id)
      if (ok) {
        setTimeout(() => { locateId.value = 0 }, 1500)
      }
    })
  }
}

// 列表首屏到达后再试一次：进来时 commentsLength 还是 0，那一次必然找不到
watch(
  () => listRef.value?.commentsLength,
  (n) => {
    if (locateId.value && n > 0) {
      nextTick(async () => {
        const ok = await locateOrPin(locateId.value)
        if (ok) {
          setTimeout(() => { locateId.value = 0 }, 1500)
        }
      })
    }
  }
)

onMounted(() => {
  const el = scrollRoot.value
  el?.addEventListener('scroll', onUserScroll, { passive: true })
  // 落定窗口内用户一有滚动意图就停（滚轮/触摸/按键只可能来自用户）
  el?.addEventListener('wheel', onUserIntent, { passive: true })
  el?.addEventListener('touchstart', onUserIntent, { passive: true })
  el?.addEventListener('keydown', onUserIntent)
  window.addEventListener('locate-comment', onLocateEvent)
  locateFromQuery()
})

onBeforeUnmount(() => {
  const el = scrollRoot.value
  el?.removeEventListener('scroll', onUserScroll)
  el?.removeEventListener('wheel', onUserIntent)
  el?.removeEventListener('touchstart', onUserIntent)
  el?.removeEventListener('keydown', onUserIntent)
  window.removeEventListener('locate-comment', onLocateEvent)
  cancelScrollToLatest()
})
</script>

<style scoped>
/* 只保留业务布局；按钮/空态等样式仍来自 theme.css 与 Ui 组件 */
.discussions-page {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

/*
 * 内容区纸张底：与符石图鉴的 `.runes-content`（`background: var(--paper)` + 内边距）同一形态。
 * 不加这层的话讨论直接铺在地图背景上，空态与提示文字几乎读不出来。
 */
.discussion-panel {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  height: 100%;
  min-height: 0;
  padding: 0;
  background: var(--paper);
  overflow: hidden;
}

.discussion-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-shrink: 0;
  margin: 0;
  padding: 10px 14px 9px 20px;
  border-bottom: 1.5px solid var(--border-soft);
  background: var(--paper);
}

.discussion-head-left {
  display: flex;
  align-items: center;
  min-width: 0;
}

.discussion-title {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-main);
  font-family: var(--font-ui);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 1.5px;
  line-height: 1.4;
  white-space: nowrap;
}

.discussion-title-diamond {
  font-size: 9px;
  color: #a88452;
  letter-spacing: 0;
}

.discussion-title-mobile {
  display: none;
}

.discussion-refresh-btn {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border: 1px solid rgba(143, 115, 81, 0.45);
  border-radius: 4px;
  background: rgba(143, 115, 81, 0.16);
  color: var(--text-main);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease;
}

.discussion-refresh-btn:hover:not(:disabled) {
  background: rgba(143, 115, 81, 0.28);
  border-color: var(--border-color, #8f7351);
}

.discussion-refresh-btn:disabled {
  opacity: 0.7;
  cursor: default;
}

.discussion-refresh-btn.is-refreshing svg {
  animation: discussion-spin 0.8s linear infinite;
}

@keyframes discussion-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 768px) {
  .discussion-title-desktop {
    display: none;
  }

  .discussion-title-mobile {
    display: inline;
    font-size: 13.5px;
  }
}

/*
 * 滚动容器：`min-height: 0` 是关键——flex 子项默认 min-height:auto 会被内容撑开，
 * 那样消息一多就会把整页撑长、滚动条跑到页面外层（正是用户要求避免的"超出区域"）。
 * 发表区**不在这里面**，所以它始终固定在面板底部。
 *
 * `overflow-anchor: none`：关掉浏览器的**滚动锚定**。它在追加内容时会自行调整滚动位置，
 * 与我们的"滚到最新"互相打架，表现为发表瞬间位置抖动、滚动条闪一下（用户反馈）。
 *
 * `scrollbar-gutter: stable`：滚动条出现/消失不再改变内容宽度，
 * 避免"滚动条一变、列表重排一下"的连带闪烁。
 *
 * ⚠️ **里面 `CommentsPanel` 的尾部外边距必须清掉**（见下方 `:deep`）：
 * `UiSection` 自带 `margin-bottom: 18px`，而讨论区的 `.comments-panel` 正是滚动区里
 * 最后一个区块——这 18px 会变成滚动容器底部的空白尾巴，
 * 表现就是**滚动条比最后一张卡片长出一截**（用户截图指出）。
 * 这里就地清零，不动全局 `UiSection`（其他页面仍需要那 18px 的章节间距）。
 */
.discussion-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  overscroll-behavior: contain;
  overflow-anchor: none;
  scrollbar-gutter: stable;
  padding: 10px 10px 8px;
  background: var(--chat-canvas-bg, #eee5d4);
  box-shadow: inset 0 2px 6px rgba(43, 31, 21, 0.06);
}

.discussion-scroll :deep(.comments-panel) {
  margin-bottom: 0;
}

/* 列表最后一条之后也不再留外边距：滚动区内容的底边＝最后一张卡片的下沿 */
.discussion-scroll :deep(.comments-list) {
  margin-bottom: 0;
}

/* ── 「↓ N 条新消息」浮条 ── */

/*
 * 用**负上边距**把它上浮到列表底部之上（而不是新增一层定位容器）：
 * 面板是 flex 纵向布局（[标题][滚动区][浮条][发表区]），负边距让浮条不占布局高度、
 * 直接叠在滚动区下缘，同时天然紧贴它下方的发表区 —— 发表区高度怎么变都不会错位。
 * 比"绝对定位 + 算发表区高度"稳，也不会在手机上被虚拟键盘顶歪。
 */
.discussion-new-badge {
  flex: 0 0 auto;
  align-self: center;
  margin-top: -44px;
  margin-bottom: 6px;
  padding: 6px 14px;
  border: 1px solid var(--accent-ink);
  border-radius: 999px;
  background: var(--paper);
  color: var(--accent-ink);
  font-family: var(--font-ui);
  font-size: 12.5px;
  font-weight: 700;
  line-height: 1.4;
  white-space: nowrap;
  cursor: pointer;
  /* 压在列表上方，且要盖得住滚动条 */
  position: relative;
  z-index: 3;
  box-shadow: 0 2px 8px rgba(43, 31, 21, 0.28);
}

.discussion-new-badge:hover {
  background: var(--paper-soft);
}

/* 出现/消失不要"啪"地跳出来 */
.discussion-new-fade-enter-active,
.discussion-new-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.discussion-new-fade-enter-from,
.discussion-new-fade-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* ── 定位卡片（「去看看」那条不在首屏时显示） ── */

.discussion-pinned {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-left: 3px solid var(--accent-color, #a8722c);
  font-size: 13px;
  line-height: 1.6;
}

.discussion-pinned-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.discussion-pinned-title {
  font-weight: 600;
  color: var(--text-main);
}

.discussion-pinned-close {
  border: none;
  background: none;
  color: var(--text-muted);
  font: inherit;
  cursor: pointer;
  padding: 0 2px;
  line-height: 1;
}

.discussion-pinned-item {
  padding: 6px 0;
}

/* 被回复的那条与回复本身之间给一条细线，视觉上分开"上下文"与"目标" */
.discussion-pinned-item.is-parent {
  border-bottom: 1px dashed var(--border-color, #c9b48e);
  padding-bottom: 8px;
  margin-bottom: 4px;
  opacity: 0.85;
}

.discussion-pinned-tag {
  display: inline-block;
  margin-right: 6px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--paper-solid, #d9c6a6);
  color: var(--text-muted);
  font-size: 11px;
}

.discussion-pinned-body {
  margin: 4px 0 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.discussion-pinned-gone {
  margin: 0 0 4px;
  color: var(--text-muted);
  font-style: italic;
}

.discussion-pinned-hint {
  margin: 8px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}

/* 「没找到」态：与卡片同宽，但不需要左边那条强调色 */
.discussion-pinned--gone {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  border-left-color: var(--text-muted);
  color: var(--text-muted);
}

/*
 * 发表区：固定在滚动容器之外的下方。
 *
 * **不画分隔线、也不留大段空带**：`margin-top` + `padding-top` 之类的空白横在
 * "最后一条留言"和"署名行"之间，看起来像列表底下多出一块没用的区域。
 *
 * 但**不能贴死**：滚动区底边（也就是滚动条的底端）与署名行完全贴在一起会显得挤。
 * 这里留 10px 呼吸间距，并且**同时把面板底部内边距从 14px 收到 6px**，
 * 让"最后一张卡片＋滚动条"这一整块**整体上移约 4px**、滚动条也跟着往上，
 * 而不是把署名行往下推、把发表区挤出面板底边。
 */
.discussion-composer {
  flex: 0 0 auto;
  padding: 8px 16px 8px 10px;
  border-top: 1px solid var(--border-soft);
  background: var(--paper);
}

/*
 * 桌面端高度与左右侧栏、邮件阅读器同口径：
 * App.vue `.app-main :deep(.page-view-container)` 会将页面根容器设为 `height: auto`，
 * 所以这里直接给 `.discussion-panel` 设定与 `.desktop-sidebar-container` 一致的固定高度，
 * 使三栏底边齐平且 `.app-container` 不产生纵向滚动条。
 */
@media (min-width: 1025px) {
  .discussion-panel {
    box-sizing: border-box;
    height: calc(var(--vh100) - var(--header-height, 60px) - var(--safe-top, 0px) - 53px);
  }

  .discussion-head {
    padding: 17px 20px 10px;
  }

  .discussion-title {
    font-size: 14.5px;
  }

  .discussion-scroll {
    padding: 14px 16px 10px;
  }

  .discussion-composer {
    padding: 10px 18px 10px 14px;
  }
}
</style>
