<template>
  <div class="page-view-container tasks-page">

    <!-- 顶部筛选面板：与物品图鉴一致的 UiSearchInput + UiFilterRow + UiFilterPill -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput v-model="searchQuery" placeholder="搜索任务名称、奖励、描述、剧情台词..." />
      </template>

      <!-- 主分类筛选行 -->
      <UiFilterRow label="分类：">
        <UiFilterPill
          v-for="o in typeOptions"
          :key="o.key"
          :active="filterType === o.key"
          @click="selectType(o.key)"
        >
          {{ o.label }}
        </UiFilterPill>
      </UiFilterRow>

      <!-- 子分类筛选行（二级） -->
      <UiFilterRow v-if="currentSubOptions.length" :label="subFilterLabel">
        <UiFilterPill
          v-for="so in currentSubOptions"
          :key="so.key"
          :active="filterSub === so.key"
          @click="filterSub = so.key"
        >
          {{ so.label }}
        </UiFilterPill>
      </UiFilterRow>

      <!-- 搜索范围行：可快速锁定「仅奖励」查产出任务，避免剧情台词提及干扰 -->
      <UiFilterRow label="搜索范围：">
        <UiFilterPill
          v-for="sc in SEARCH_SCOPE_OPTIONS"
          :key="sc.key"
          :active="searchScope === sc.key"
          @click="searchScope = sc.key"
        >
          {{ sc.label }}
        </UiFilterPill>

        <template #right>
          <div class="tasks-counter">
            共 <span class="count-num">{{ filteredTasks.length }}</span> / {{ tasks.length }} 项
          </div>
        </template>
      </UiFilterRow>

      <!--
        剧情搜索索引的加载/失败状态。索引约 0.84 MB（gzip），首次搜索才拉，
        所以必须让用户知道「正在找剧情」，否则打字后结果迟迟不更新会像卡住。
        「仅奖励」模式下无需加载剧情索引，不展示此提示。
      -->
      <div v-if="searchQuery.trim() && searchScope !== 'reward' && (dialogSearchLoading || dialogSearchError)" class="dialog-search-note">
        <span v-if="dialogSearchLoading">正在加载剧情文本，稍后会自动把剧情命中的任务一并列出…</span>
        <span v-else>{{ dialogSearchError }}（仍可按任务名、奖励与描述搜索）</span>
      </div>
    </UiFilterPanel>

    <!-- 加载 / 错误 -->
    <UiEmptyState v-if="!isDataReady" type="loading" text="正在装配任务数据..." />
    <UiEmptyState v-else-if="errorMessage" type="error" :text="errorMessage">
      <template #action><UiButton @click="loadTasks">重试</UiButton></template>
    </UiEmptyState>

    <!-- 单列窗口化，按实际内容测量每张任务卡片高度。 -->
    <UiVirtualGrid v-else ref="taskGrid" id="tasksGridScroll" class="tasks-card-grid" :items="filteredTasks" :estimate-size="150" wide>
      <template #default="{ item }">
      <UiListRow
        :key="item.id"
        :data-task-id="item.id"
        class="task-list-row"
        :class="`is-type-${item.type}`"
        clickable
        @click="openDetail(item)"
      >
        <div class="task-card-main">
          <div class="task-card-info">
            <div class="task-card-name-row">
              <span class="task-type-badge" :class="`is-type-${item.type}`">
                <span class="task-type-gem" aria-hidden="true"></span>
                <span class="task-type-label">{{ item.typeLabel }}</span>
              </span>
              <span class="task-card-name">{{ item.name }}</span>
              <span v-if="item.subLabel && item.subLabel !== item.typeLabel" class="task-sub-pill">{{ item.subLabel }}</span>
              <UiTag v-if="item.close" tone="danger">已下架</UiTag>
            </div>
            <div class="task-card-des">{{ item.des || '（无描述）' }}</div>
            <!-- 奖励命中提示：直接亮出命中的奖励项与数量（含第 5 项以后及步骤奖励） -->
            <div v-if="searchScope !== 'dialog' && rewardHits[item.id]?.length" class="task-card-reward-hit">
              <span class="task-card-reward-hit-label">奖励命中</span>
              <span class="task-card-reward-hit-list">
                <span
                  v-for="(rh, rhIdx) in rewardHits[item.id].slice(0, 3)"
                  :key="rhIdx"
                  class="task-card-reward-hit-item"
                >
                  <span class="task-card-reward-hit-name">{{ rh.name }}</span>
                  <span v-if="rh.countText" class="task-card-reward-hit-count">{{ rh.countText }}</span>
                  <em v-if="rh.fromStep" class="task-card-reward-hit-step">（步骤）</em>
                </span>
                <span v-if="rewardHits[item.id].length > 3" class="task-card-reward-hit-more">
                  +{{ rewardHits[item.id].length - 3 }}
                </span>
              </span>
            </div>
            <!--
              剧情命中提示：显示命中片段，让用户知道「这条是因为剧情台词被搜到的」。
              片段在 `dialogHits` 里**预先算好**（每次搜索只算一遍），
              不在模板里重复调用 —— 虚拟网格会反复渲染可见行。
            -->
            <div v-if="searchScope !== 'reward' && dialogHits[item.id]" class="task-card-dialog-hit">
              <span class="task-card-dialog-hit-label">剧情命中</span>
              <span class="task-card-dialog-hit-text">{{ dialogHits[item.id].snippet }}</span>
            </div>
          </div>
        </div>

        <template #right>
          <div v-if="item.reward.entries.length" class="task-card-rewards">
            <div
              v-for="(rw, rIdx) in item.reward.entries.slice(0, 4)"
              :key="rIdx"
              class="task-card-reward"
              :class="{ 'is-hit': isRewardPreviewHit(rw) }"
              :title="`${rw.name} ${countText(rw)}`"
            >
              <img :src="getImageUrl(rw.icon)" :alt="rw.name" class="task-card-reward-icon" loading="lazy" @error="handleImgError" />
              <span class="task-card-reward-count">{{ countText(rw) }}</span>
            </div>
            <span
              v-if="(item.reward.totalCount || item.reward.entries.length) > 4"
              class="task-card-reward-more"
              :title="`共 ${item.reward.totalCount || item.reward.entries.length} 项奖励`"
            >
              +{{ (item.reward.totalCount || item.reward.entries.length) - 4 }}
            </span>
          </div>
          <span class="task-card-arrow" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="6 3.5 10.5 8 6 12.5" />
            </svg>
          </span>
        </template>
      </UiListRow>
      </template>
      <template #empty>
        <UiEmptyState
          text="未找到符合条件的任务"
          :hint="hasActiveTaskFilter ? '可尝试更换关键词，或清空当前筛选条件' : ''"
        >
          <template v-if="hasActiveTaskFilter" #action>
            <UiButton variant="secondary" size="sm" @click="resetTaskFilters">清空筛选</UiButton>
          </template>
        </UiEmptyState>
      </template>
    </UiVirtualGrid>

    <UiBackToTop scroll-container="#tasksGridScroll" />

    <!-- 详情全屏弹窗 -->
    <UiModal
      v-model:visible="detailVisible"
      :title="selectedTask ? selectedTask.name : '任务详情'"
      max-width="820px"
      scroll-id="taskModalScroll"
      :z-index="2000"
      @close="closeDetail"
    >
      <template v-if="selectedTask">
        <UiEmptyState v-if="detailLoading && !Array.isArray(selectedTask.steps)" type="loading" text="正在加载任务详情..." />
        <UiEmptyState v-else-if="detailError && !Array.isArray(selectedTask.steps)" type="error" :text="detailError">
          <template #action><UiButton @click="openDetail(selectedTask)">重试</UiButton></template>
        </UiEmptyState>
        <template v-else-if="Array.isArray(selectedTask.steps)">
        <!-- 顶部任务概览头卡（整合分类徽标、接取信息与简介背景） -->
        <div class="task-hero-card" :class="`is-type-${selectedTask.type}`">
          <div class="task-hero-head">
            <div class="task-hero-meta">
              <div class="detail-badges">
                <span class="task-type-badge" :class="`is-type-${selectedTask.type}`">
                  <span class="task-type-gem" aria-hidden="true"></span>
                  <span class="task-type-label">{{ selectedTask.typeLabel }}</span>
                </span>
                <span v-if="selectedTask.subLabel && selectedTask.subLabel !== selectedTask.typeLabel" class="task-sub-pill">{{ selectedTask.subLabel }}</span>
                <span v-if="selectedTask.steps.length" class="task-step-count-pill">共 {{ selectedTask.steps.length }} 步</span>
              </div>
              <p class="task-des">{{ selectedTask.des || '（无描述）' }}</p>
            </div>
          </div>

          <blockquote v-if="selectedTask.des2" class="des2-quote">
            <span class="des2-quote-title">委托契约书</span>
            <span class="des2-quote-body">{{ selectedTask.des2 }}</span>
          </blockquote>

          <div class="task-hero-rows">
            <!--
              NPC 行只在**解析出名字**时渲染。
              查不到名字的 uid（实测 25 个）不再显示「未知（内部 id）」—— 游戏任务界面
              （`TaskPanel.cs:385-386`）只显示步骤名与描述，步骤级本就没有 NPC 行。
            -->
            <UiInfoRow v-if="npcText(selectedTask.getTask.npc)" label="接取 NPC" :value="npcText(selectedTask.getTask.npc)" />
            <UiInfoRow v-else-if="npcText(selectedTask.startNpc)" label="起始 NPC" :value="npcText(selectedTask.startNpc)" />
            <!--
              🔴 标签是「任务地点」而不是「起始地点」。
              该值取自**第 1 步的 stepPosition**（执行地点），不是接取点 ——
              如 `wt_yz_02` 接取 NPC 在驿站、首步是狩猎，值是「碎石小径」。
              叫「起始地点」会让人误以为要去那里接任务。
            -->
            <UiInfoRow v-if="selectedTask.startLocation" label="任务地点" :value="selectedTask.startLocation" />
            <UiInfoRow label="接取条件" :value="selectedTask.getTask.condition" />
            <!-- 交互对话：场景 NPC 搭话时的那句话（小车 NPC 的 title 已是名字，不重复显示） -->
            <UiInfoRow v-if="selectedTask.getTask.npc?.line" label="交互对话" :value="selectedTask.getTask.npc.line" />
            <div v-if="selectedTask.getTask.dialog" class="get-task-dialog-row">
              <div class="step-dialog-header">
                <span class="step-dialog-label">任务目标</span>
                <!-- 剧情未收录：不渲染展开按钮，也不显示内部 id -->
                <span v-if="selectedTask.getTask.dialog.missing" class="dialog-missing">（该剧情未收录）</span>
                <div v-else-if="!selectedTask.getTask.dialog.isText" class="dialog-actions">
                  <UiButton variant="secondary" size="sm" @click="toggleDialog('getTask', selectedTask.getTask.dialog.raw)">
                    {{ dialogOpen['getTask'] ? '▲ 收起剧情文本' : '▼ 展开剧情文本' }}
                  </UiButton>
                  <span v-if="selectedTask.getTask.dialog.name" class="dialog-name-label">{{ selectedTask.getTask.dialog.name }}</span>
                  <span v-if="dialogLoading['getTask']" class="dialog-loading">剧情读取中...</span>
                </div>
                <span v-else class="dialog-raw">{{ selectedTask.getTask.dialog.raw }}</span>
              </div>
              <DialogLines v-if="dialogOpen['getTask'] && dialogContent['getTask']" :lines="dialogContent['getTask']" />
            </div>
          </div>
        </div>

        <!-- 任务关联（收拢前置、后续与解锁，保留语义钩子 class） -->
        <UiSection
          v-if="(selectedTask.predecessorTasks && selectedTask.predecessorTasks.length) || selectedTask.addTasks.length || selectedTask.unlockTasks.length || selectedTask.unlockStages.length"
          title="任务链与解锁"
          class="task-relations-section"
        >
          <div class="task-relations-box">
            <UiInfoRow
              v-if="selectedTask.predecessorTasks && selectedTask.predecessorTasks.length"
              label="前置任务"
              class="task-predecessor-section"
            >
              <div class="task-follow-up-list chip-group">
                <button
                  v-for="task in selectedTask.predecessorTasks"
                  :key="task.id"
                  type="button"
                  class="task-link-chip is-prev"
                  :title="`查看前置任务《${task.name}》`"
                  @click="openTaskById(task.id)"
                ><span class="task-link-dir" aria-hidden="true">‹</span>{{ task.name }}</button>
              </div>
            </UiInfoRow>

            <!-- 完成后直接加入当前任务列表，与仅开放接取资格的 unlockTask 分开。 -->
            <UiInfoRow
              v-if="selectedTask.addTasks.length"
              label="后续任务"
              class="task-follow-up-section"
            >
              <div class="task-follow-up-list chip-group">
                <!-- 可点击：任务链导航是 Wiki 查任务的核心路径，原先只能复制名字去搜索 -->
                <button
                  v-for="task in selectedTask.addTasks"
                  :key="task.id"
                  type="button"
                  class="task-link-chip is-next"
                  :title="`查看《${task.name}》`"
                  @click="openTaskById(task.id)"
                >{{ task.name }}<span class="task-link-dir" aria-hidden="true">›</span></button>
              </div>
            </UiInfoRow>

            <UiInfoRow
              v-if="selectedTask.unlockTasks.length"
              label="解锁任务"
              class="task-unlock-section"
            >
              <span class="chip-group">
                <button
                  v-for="ut in selectedTask.unlockTasks"
                  :key="ut.id"
                  type="button"
                  class="task-link-chip is-unlock"
                  :title="`查看《${ut.name}》`"
                  @click="openTaskById(ut.id)"
                >{{ ut.name === ut.id ? ut.id : ut.name }}<span class="task-link-dir" aria-hidden="true">›</span></button>
              </span>
            </UiInfoRow>

            <UiInfoRow
              v-if="selectedTask.unlockStages.length"
              label="解锁关卡"
              class="task-unlock-section"
            >
              <span class="chip-group">
                <span v-for="us in selectedTask.unlockStages" :key="us.id" class="task-stage-chip">
                  {{ us.label }}<template v-if="us.sub">（{{ us.sub }}）</template>
                </span>
              </span>
            </UiInfoRow>
          </div>
        </UiSection>

        <!-- 任务奖励 -->
        <UiSection title="任务奖励">
          <div v-if="selectedTask.reward.entries.length" class="reward-grid">
            <UiRewardCard
              v-for="(rw, rIdx) in selectedTask.reward.entries"
              :key="rIdx"
              :rule="{ targetName: rw.name, targetImg: getImageUrl(rw.icon), targetQuality: rw.quality, min: rw.countMin ?? rw.count, max: rw.countMax ?? rw.count, typeId: rw.typeId }"
              @click="goToItem(rw.typeId)"
            />
            <UiTag v-for="(txt, tIdx) in selectedTask.reward.text" :key="'t' + tIdx" class="reward-text-chip">{{ txt }}</UiTag>
          </div>
          <p v-else class="empty-value-text">无</p>
        </UiSection>

        <!-- 任务步骤 -->
        <UiSection :title="`任务步骤（${selectedTask.steps.length}）`">
          <template v-if="selectedTask.steps.length > 1" #title-end>
            <button type="button" class="steps-toggle-all-btn" @click="toggleAllSteps">
              {{ allStepsExpanded ? '收起全部步骤' : '展开全部步骤' }}
            </button>
          </template>
          <div class="step-list">
            <UiAccordion
              v-for="(step, sIdx) in selectedTask.steps"
              :key="sIdx"
              class="step-accordion"
              :model-value="!!openSteps[sIdx]"
              @update:model-value="toggleStep(sIdx)"
            >
              <template #title>
                <span class="step-no">步骤 {{ step.index }}</span>
                <span class="step-title">{{ step.name || '（无名步骤）' }}</span>
                <span class="step-type-tag">{{ step.typeName }}</span>
              </template>

              <div class="step-body">
                <UiInfoRow label="步骤奖励">
                  <span v-if="step.reward.entries.length || step.reward.text.length" class="chip-group">
                    <span
                      v-for="(rw, rIdx) in step.reward.entries"
                      :key="rIdx"
                      class="step-reward-chip clickable"
                      :title="`${rw.name}（点击查看物品）`"
                      @click="goToItem(rw.typeId)"
                    >
                      <img :src="getImageUrl(rw.icon)" class="step-reward-icon" loading="lazy" @error="handleImgError" />
                      {{ countText(rw) }}
                    </span>
                    <UiTag v-for="(txt, tIdx) in step.reward.text" :key="'t' + tIdx" tone="default">{{ txt }}</UiTag>
                  </span>
                  <span v-else>无</span>
                </UiInfoRow>

                <UiInfoRow label="解锁关卡" v-if="step.unlockStages.length">
                  <span class="chip-group">
                    <UiTag v-for="us in step.unlockStages" :key="us.id">{{ us.label }}</UiTag>
                  </span>
                </UiInfoRow>
                <!--
                  原表 `passStage` 步骤也带 `stepUnlockStage`，但该类型是「通过区域」，
                  解锁含义不适用，解析层已抑制（`unlockSuppressed`）。
                  原先这里渲染「（passStage 不显示）」—— 是把内部类型名与实现细节写给玩家看，
                  且该信息对玩家无价值，改为不渲染这一行。
                -->

                <UiInfoRow v-for="(d, dIdx) in step.detail" :key="'d' + dIdx" :label="d.label" :value="d.value" />

                <UiInfoRow label="目标" v-if="step.monsters && step.monsters.length">
                  <span class="chip-group">
                    <span
                      v-for="mon in step.monsters"
                      :key="mon.id"
                      class="monster-chip"
                      :class="{ clickable: mon.hasMonsterDetail }"
                      :title="mon.hasMonsterDetail ? `${mon.name}（点击查看怪物）` : mon.name"
                      @click="mon.hasMonsterDetail && goToMonster(mon.id)"
                    >
                      <img
                        v-if="mon.icon"
                        :src="getImageUrl(`/images/PicHandBookPanel_Atlas/${mon.icon}.webp`)"
                        class="monster-icon"
                        loading="lazy"
                        @error="handleImgError"
                      />
                      <span class="monster-name">{{ mon.name }}</span>
                    </span>
                  </span>
                </UiInfoRow>

                <UiInfoRow label="道具" v-if="step.submitItems && step.submitItems.length">
                  <span class="chip-group">
                    <span
                      v-for="it in step.submitItems"
                      :key="it.typeId"
                      class="submit-item-chip clickable"
                      :title="`${it.name}（点击查看物品）`"
                      @click="goToItem(it.typeId)"
                    >
                      <img :src="getImageUrl(it.icon)" class="submit-item-icon" loading="lazy" @error="handleImgError" />
                      <span class="submit-item-name">{{ it.name }}</span>
                      <span class="submit-item-count">×{{ it.count }}</span>
                    </span>
                  </span>
                </UiInfoRow>

                <!--
                  「步骤描述」与标题重复时不显示：实测 25 条委托的 `stepName` 与 `stepDes`
                  在原表里就是同一句（「向契约官艾尔莎回报。」），标题已显示该内容，再列一遍是噪音。
                -->
                <UiInfoRow v-if="step.des && step.des !== step.name" stacked label="步骤描述" :value="step.des" />

                <div
                  v-for="(dg, dgIdx) in step.dialogs"
                  :key="'dg' + dgIdx"
                  class="step-dialog-row"
                  :data-dialog-block="sIdx + ':' + dgIdx"
                >
                  <div class="step-dialog-header">
                    <span class="step-dialog-label">{{ dg.label }}</span>
                    <!-- 剧情未收录：不渲染展开按钮，也不显示内部 id -->
                    <span v-if="dg.meta.missing" class="dialog-missing">（该剧情未收录）</span>
                    <div v-else-if="!dg.meta.isText" class="dialog-actions">
                      <UiButton variant="secondary" size="sm" @click="toggleDialog(sIdx + ':' + dgIdx, dg.meta.raw)">
                        {{ dialogOpen[sIdx + ':' + dgIdx] ? '▲ 收起剧情文本' : '▼ 展开剧情文本' }}
                      </UiButton>
                      <span v-if="dg.meta.name" class="dialog-name-label">{{ dg.meta.name }}</span>
                      <span v-if="dialogLoading[sIdx + ':' + dgIdx]" class="dialog-loading">剧情读取中...</span>
                    </div>
                    <span v-else class="dialog-raw">{{ dg.meta.raw }}</span>
                  </div>
                  <DialogLines
                    v-if="dialogOpen[sIdx + ':' + dgIdx] && dialogContent[sIdx + ':' + dgIdx]"
                    :lines="dialogContent[sIdx + ':' + dgIdx]"
                    :highlight-line="getHighlightLineForBlock(sIdx + ':' + dgIdx)"
                  />
                </div>
              </div>
            </UiAccordion>
          </div>
        </UiSection>
        <!-- 讨论区归属到具体任务 -->
        <CommentsPanel
          v-if="taskCommentPageKey"
          :page-key="taskCommentPageKey"
          :page-label="selectedTask?.name || ''"
        />
        </template>
      </template>
    </UiModal>

    <UiBackToTop scroll-container="#taskModalScroll" />
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DialogLines from '../components/TaskDialogLines.vue'
import {
  UiFilterPanel, UiSearchInput,
  UiFilterRow,
  UiFilterPill,
  UiListRow,
  UiEmptyState,
  UiBackToTop,
  UiModal,
  UiSection,
  UiInfoRow,
  UiRewardCard,
  UiTag,
  UiButton,
  UiAccordion
} from '../components/ui/index.js'
import { fetchTaskListData, fetchTaskDetailData, fetchDialogSearchShard } from '../utils/taskParser'
import { TASK_TYPE_LABELS, cleanDialogueLine, resolveRegionName } from '../utils/gameMappings'
import { getImageUrl, handleImageFallback } from '../utils/env'
import { fetchWithFallback, prefetchResourceManifest } from '../utils/request.js'
import UiVirtualGrid from '../components/ui/UiVirtualGrid.vue'
import { isBlacklisted, belongsToHiddenHero } from '../config/blacklist.js'
import CommentsPanel from '../components/CommentsPanel.vue'
import { buildPageKey, COMMENT_PAGE_PREFIX } from '../utils/commentApi.js'

const route = useRoute()
const router = useRouter()

// ===== 开发者开关：true 时隐藏“已下架”任务（面向公开用户）=====
// 改成 false 则显示已下架任务（卡片上仍带灰色“已下架”徽标）
const HIDE_CLOSED_TASKS = true

/**
 * 特殊章节代号 → 地区名。
 * `resolveRegionName()` 只认 cN 与地区名，不认 SP1/SP2；这里补齐，让任务页的
 * 地区黑名单能命中「幽夜古堡」「黏滑溪谷」这两个特殊章节（黑名单里已有这两个名字）。
 */
const SP_SUBKEY_REGION = { SP1: '幽夜古堡', SP2: '黏滑溪谷' }

const tasks = shallowRef([])
/**
 * **全量**任务（不过滤 `close`）。
 *
 * 用途：`?task=` 冷链接与任务链跳转要能定位到已下架任务并给出明确提示，
 * 而不是「列表里找不到 → 静默不打开」。展示仍走 `tasks`（已按 `HIDE_CLOSED_TASKS` 过滤）。
 * 原先是 `loadTasks` 用 `data.tasks`、`watch` 用 `tasks.value`，两条路径口径不一（D3/U3）。
 */
const allTasks = shallowRef([])
const subOptions = ref({})
const isDataReady = ref(false)
const errorMessage = ref('')
const taskGrid = ref(null)
let loadOperation = 0

const SEARCH_SCOPE_OPTIONS = [
  { key: 'all', label: '全部' },
  { key: 'reward', label: '仅奖励' },
  { key: 'dialog', label: '仅剧情' }
]
const VALID_SEARCH_SCOPES = new Set(SEARCH_SCOPE_OPTIONS.map(o => o.key))

const filterType = ref(route.query.type || 'all')
const filterSub = ref(route.query.sub || null)
const searchQuery = ref(route.query.q || '')
const searchScope = ref(VALID_SEARCH_SCOPES.has(String(route.query.scope || '')) ? String(route.query.scope) : 'all')

/*
 * ─────────── 剧情全文搜索 ───────────
 *
 * 用户要能「用剧情里的原话搜到任务」（如搜「沃夫加」或某句台词）。
 *
 * 🔴 **索引必须懒加载，不能并进 tasks.json 或首屏搜索索引**：
 * 全量剧情正文约 111 万字符 / 2.1 MB raw（gzip 约 0.84 MB），
 * 而 `search-index.json` 是首屏就要下载的。并进去等于让每个冷启动用户
 * 为「可能用不到的剧情搜索」买单。
 *
 * 触发时机：**用户真的在搜索框里打字时**才开始拉，拉之前先给一句轻提示。
 * 拉取失败不影响普通搜索（按任务名/描述仍可用），只是剧情命中为空。
 */
const dialogSearch = shallowRef(null)
const dialogSearchLoading = ref(false)
const dialogSearchError = ref('')
const DEFAULT_DIALOG_SEARCH_TYPES = ['1', '2', '3', '4']
let dialogSearchTypesCache = null
let dialogSearchTypesPromise = null
const loadedDialogSearchTypes = new Set()
const dialogSearchShardPromises = new Map()

const DIALOG_SEARCH_RETRY_DELAY_MS = 600

const getAvailableDialogSearchTypes = async () => {
  if (dialogSearchTypesCache) return dialogSearchTypesCache
  if (dialogSearchTypesPromise) return dialogSearchTypesPromise
  dialogSearchTypesPromise = (async () => {
    try {
      const idx = await fetchWithFallback('data/parsed/dialog-search/index.json')
      dialogSearchTypesCache = Array.isArray(idx?.types) && idx.types.length ? idx.types.map(String) : DEFAULT_DIALOG_SEARCH_TYPES
    } catch {
      dialogSearchTypesCache = DEFAULT_DIALOG_SEARCH_TYPES
    } finally {
      dialogSearchTypesPromise = null
    }
    return dialogSearchTypesCache
  })()
  return dialogSearchTypesPromise
}

const loadDialogSearchOneShard = (type) => {
  const key = String(type)
  if (loadedDialogSearchTypes.has(key)) return Promise.resolve()
  if (dialogSearchShardPromises.has(key)) return dialogSearchShardPromises.get(key)
  const pending = (async () => {
    let data
    try {
      data = await fetchDialogSearchShard(key)
    } catch (firstErr) {
      console.warn(`剧情索引分片(${key})首次加载失败，自动重试一次：`, firstErr)
      await new Promise((r) => setTimeout(r, DIALOG_SEARCH_RETRY_DELAY_MS))
      data = await fetchDialogSearchShard(key)
    }
    loadedDialogSearchTypes.add(key)
    dialogSearch.value = { ...(dialogSearch.value || {}), ...(data?.tasks || {}) }
  })().finally(() => {
    dialogSearchShardPromises.delete(key)
  })
  dialogSearchShardPromises.set(key, pending)
  return pending
}

const ensureDialogSearch = async (targetType = filterType.value) => {
  const available = await getAvailableDialogSearchTypes()
  const needed = (!targetType || targetType === 'all')
    ? available
    : (available.includes(String(targetType)) ? [String(targetType)] : [])
  const missing = needed.filter((t) => !loadedDialogSearchTypes.has(t))
  if (!missing.length) return

  dialogSearchLoading.value = true
  dialogSearchError.value = ''
  try {
    await Promise.all(missing.map((t) => loadDialogSearchOneShard(t)))
  } catch (err) {
    console.error('加载剧情搜索索引失败:', err)
    dialogSearchError.value = '剧情搜索加载失败，刷新页面重试'
  } finally {
    if (dialogSearchShardPromises.size === 0) {
      dialogSearchLoading.value = false
    }
  }
}

/**
 * 当前搜索词的**剧情命中**：taskId -> `{ snippet, stepIndex, dialogIndex, lineIndex }`。
 *
 * 预先算成一个 map 而不是在模板里调函数：虚拟网格会反复渲染可见行，
 * 每行都去扫一遍索引是浪费。只有搜索词或索引变化时才重算。
 *
 * 命中位置（步骤/剧情/行）一并算出来，供 `openDetail` 打开详情后
 * **自动展开对应步骤与剧情、并滚到那一行** —— 用户搜到一句话，
 * 点进去就该看见它，而不是自己再翻。
 */
const dialogHits = computed(() => {
  const q = searchQuery.value.trim()
  const hits = {}
  if (!q || !dialogSearch.value) return hits
  for (const [taskId, blocks] of Object.entries(dialogSearch.value)) {
    if (!Array.isArray(blocks)) continue
    outer:
    for (const [bIdx, block] of blocks.entries()) {
      const lines = block?.lines || []
      for (const [lIdx, line] of lines.entries()) {
        const at = String(line).indexOf(q)
        if (at < 0) continue
        // 命中位置前后各取 18 字做摘要，避免卡片被长句撑破
        const start = Math.max(0, at - 18)
        const end = Math.min(line.length, at + q.length + 18)
        hits[taskId] = {
          snippet: `${start > 0 ? '…' : ''}${line.slice(start, end)}${end < line.length ? '…' : ''}`,
          // block.key 形如 `步骤下标:剧情下标`，与 dialogOpen 的键一致
          blockKey: block.key,
          blockIndex: bIdx,
          lineIndex: lIdx
        }
        break outer
      }
    }
  }
  return hits
})

const detailVisible = ref(false)
const selectedTask = ref(null)
const detailLoading = ref(false)
const detailError = ref('')
let detailRequestToken = 0

/** 讨论区归属键：`task:<id>` */
const taskCommentPageKey = computed(() => buildPageKey(COMMENT_PAGE_PREFIX.task, selectedTask.value?.id))
const openSteps = ref({})
const dialogOpen = ref({})
const dialogContent = ref({})
const dialogLoading = ref({})

const typeOptions = computed(() => {
  const opts = [{ key: 'all', label: '全部' }]
  for (let i = 1; i <= 5; i++) {
    opts.push({ key: String(i), label: TASK_TYPE_LABELS[i] })
  }
  return opts
})

const currentSubOptions = computed(() => {
  if (filterType.value === 'all') return []
  // 章节筛选按钮也要过黑名单：否则被隐藏的章节（如第四章/第五章）仍作为按钮出现，
  // 点进去是空列表（任务本身已被 filteredTasks 过滤）——按钮与内容不一致。
  return (subOptions.value[filterType.value] || [])
    .filter(opt => !isBlacklisted(opt.label ?? opt.key ?? opt))
})

/**
 * 二级筛选行的标签文案。
 *
 * 同一行组件在不同分类下承载的内容并不相同：
 *   1 主线 / 2 支线 → 章节序号（序章、第一章…）
 *   3 委托          → 地区名（求生者草原、秋日荒野…）
 *   4 伙伴          → **角色编号区间**（002~019、020~039、040~060）
 *   5 活动          → 活动名
 *
 * 原先一律写死「章节：」，在「伙伴」下会误导 —— 那几个数字是
 * `fav_hero_002_1` 里的角色编号，不是关卡章节。按分类给出准确文案。
 */
const subFilterLabel = computed(() => {
  switch (String(filterType.value)) {
    case '1':
    case '2':
      return '章节：'
    case '3':
      return '地区：'
    case '4':
      return '角色编号：'
    case '5':
      return '活动：'
    default:
      return '分类：'
  }
})

/**
 * NPC 行的显示文本；**查不到名字时返回空串**，调用方据此不渲染该行。
 *
 * 不再显示「未知（内部 id）」：那些 uid（`ke_sldsd_21`、`NPC031` …）在任何表里都没有名字，
 * 展示内部 id 对玩家无意义。游戏任务界面也不显示 NPC 名（`TaskPanel.cs:385-386`）。
 */
/**
 * 奖励数量文案。
 *
 * 委托奖励存在 `min≠max` 的随机数量（实测 11 条，如 3~5 随机），
 * 只显示最小值会把「3~5」说成固定「×3」。相等时才用「×N」。
 */
const countText = (entry) => {
  const min = Number(entry?.countMin ?? entry?.count ?? 0)
  const max = Number(entry?.countMax ?? min)
  if (!max || min === max) return `×${min}`
  return `${min}~${max}`
}

const npcText = (npc) => {
  if (!npc || !npc.name || npc.name === '未知') return ''
  return npc.name
}

/**
 * 当前搜索词的**奖励命中**：taskId -> `[{ name, countText, fromStep }]`。
 * 只匹配奖励名称（不匹配数量数字），同时覆盖主奖励前 4 项、文本奖励以及 `rewardExtra`（第 5 项以后 + 步骤奖励）。
 */
const rewardHits = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const hits = {}
  if (!q || searchScope.value === 'dialog') return hits
  for (const item of tasks.value) {
    const matched = []
    const seen = new Set()
    const check = (name, cText = '', fromStep = false) => {
      const cleanName = String(name || '').trim()
      if (!cleanName || !cleanName.toLowerCase().includes(q)) return
      const key = `${cleanName}|${cText}|${fromStep ? 1 : 0}`
      if (seen.has(key)) return
      seen.add(key)
      matched.push({ name: cleanName, countText: cText, fromStep })
    }
    for (const rw of item.reward?.entries || []) {
      check(rw.name, countText(rw), false)
    }
    for (const txt of item.reward?.text || []) {
      check(txt, '', false)
    }
    for (const ex of item.rewardExtra || []) {
      check(ex.name, ex.countText || '', Boolean(ex.fromStep))
    }
    if (matched.length) hits[item.id] = matched
  }
  return hits
})

const isRewardPreviewHit = (rw) => {
  if (searchScope.value === 'dialog') return false
  const q = searchQuery.value.trim().toLowerCase()
  if (!q || !rw?.name) return false
  return String(rw.name).toLowerCase().includes(q)
}

const filteredTasks = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const scope = searchScope.value
  const matched = []

  for (const item of tasks.value) {
    /*
     * 黑名单：命中关键字即隐藏。
     *
     * 🔴 `region` 这一项**不能少**（2026-10-07 修）：
     * 黑名单里存的是**地区名**（「黑森林」「霜烬平原」），而主线任务的
     * `subLabel` 是**章节序号**（「第五章」），两者字面上永远匹配不上 ——
     * 于是被隐藏的地区**整章漏出**（实测 42 条）。任务页搜**剧情正文**时最明显，
     * 因为对话里会直接出现「黑森林」这类词。
     *
     * 现在把 `subLabel` 过一遍 `resolveRegionName()`（第五→c5→霜烬平原），
     * 主线与委托两种写法就都归到地区名上了。
     */
    if (
      isBlacklisted({
        id: item.id,
        name: item.name,
        desc: item.des,
        tip: item.typeLabel,
        label: item.subLabel,
        /*
         * 把**地区名**送进黑名单。
         *
         * 用 `place` 而不是新造一个 `region` 字段：`place` 是 `isBlacklisted`
         * **确实会读**的字段（见 blacklist.js 里 `parts` 的拼装清单）。
         * 自造字段会被静默忽略 —— 代码看着改了、行为没变，最难查。
         *
         * ⚠️ `place` 必须是**数组**：blacklist 里写的是 `...item.place`，
         * 直接传字符串会被按字符展开（"霜烬平原" → "霜 烬 平 原"），反而匹配不上。
         *
         * 🔴 `subKey` 也要送：SP1/SP2 是**特殊章节**（幽夜古堡 / 黏滑溪谷），
         * 它们的任务 `subLabel` 就是 `SP1`/`SP2`，`resolveRegionName()` 里没有这两个
         * 代号（只有 cN ↔ 地区名），会返回空 → 黑名单匹配不到 → **整章漏出**
         * （实测 30 条 SP 任务在任务页可见，而这两章在游戏里本就不在世界地图上）。
         * 直接把 `subKey` 放进 `place`，让黑名单里的「幽夜古堡」「黏滑溪谷」命中；
         * 同时补一条字母代号兜底（见下）。
         */
        place: [resolveRegionName(item.subLabel), SP_SUBKEY_REGION[item.subKey]].filter(Boolean)
      })
    ) {
      continue
    }
    /*
     * 隐藏角色的好感度事件（fav_hero_047_1 这类）不出现在任务图鉴。
     * 判据统一走 `belongsToHiddenHero`，名单见 blacklist.js HIDDEN_HERO_IDS ——
     * 与角色图鉴、伙伴邮件是同一份，不各自维护。
     */
    if (belongsToHiddenHero(item)) continue
    if (filterType.value !== 'all' && String(item.type) !== filterType.value) continue
    if (filterSub.value && item.subKey !== filterSub.value) continue

    if (!q) {
      matched.push({ item, rank: 0 })
      continue
    }

    const hitReward = Boolean(rewardHits.value[item.id]?.length)
    const hitDialog = Boolean(dialogHits.value[item.id])

    if (scope === 'reward') {
      if (!hitReward) continue
      matched.push({ item, rank: 0 })
      continue
    }
    if (scope === 'dialog') {
      if (!hitDialog) continue
      matched.push({ item, rank: 0 })
      continue
    }

    // 全部模式：任务名 > 奖励 > 描述/ID/分类 > 剧情台词（让真实产出任务排在纯台词提及前面）
    const hitName = Boolean(item.name && item.name.toLowerCase().includes(q))
    const hitMeta = [item.id, item.des, item.typeLabel, item.subLabel].some((x) => x && x.toLowerCase().includes(q))
    if (!hitName && !hitReward && !hitMeta && !hitDialog) continue
    const rank = hitName ? 0 : hitReward ? 1 : hitMeta ? 2 : 3
    matched.push({ item, rank })
  }

  if (q && scope === 'all') {
    matched.sort((a, b) => a.rank - b.rank)
  }
  return matched.map(entry => entry.item)
})

/**
 * 搜索词变化时按需拉取剧情索引。
 *
 * 放在 watch 里而不是 `filteredTasks` 计算属性里：计算属性必须保持纯函数，
 * 在里面发请求会造成「渲染触发副作用」。用 `flush:'post'` 让首帧先渲染
 * 已有的任务名/奖励/描述结果，剧情命中随后补上（避免搜索框打字时卡一下）。
 *
 * 🔴 **`immediate: true` 是必需的**：搜索词可能来自 URL（`?q=记忆` 的分享/刷新），
 * 那种情况下 `searchQuery` 在初始化时就已有值、不会触发 change 事件，
 * 不加 immediate 索引永远不加载 —— 表现为"分享出去的搜索链接点开没有剧情命中"。
 */
watch([searchQuery, filterType, searchScope], ([q, type, scope]) => {
  if (scope !== 'reward' && String(q || '').trim()) ensureDialogSearch(type)
}, { flush: 'post', immediate: true })


const selectType = (key) => {
  filterType.value = key
  filterSub.value = null
}

const handleImgError = handleImageFallback

// ---------- 详情 ----------
/**
 * 按 id 打开另一个任务的详情（任务链导航）。
 *
 * 「后续任务 / 解锁任务」是 Wiki 查任务链的核心路径：原先是纯文本标签，
 * 用户只能复制名字去搜索框再搜一遍。这里直接切详情并同步 `?task=`。
 *
 * 目标可能已被 `close` 过滤（`visibleTasks` 之外）：此时给出提示而不是静默失败。
 */
const openTaskById = (id) => {
  if (!id) return
  const target = tasks.value.find(t => t.id === id) || allTasks.value.find(t => t.id === id)
  if (!target) {
    errorMessage.value = '该任务已下架，无法打开'
    return
  }
  if (target.close) {
    errorMessage.value = '该任务已下架，无法打开'
    return
  }
  openDetail(target)
}

const openDetail = async (item) => {
  const token = ++detailRequestToken
  selectedTask.value = item
  detailError.value = ''
  openSteps.value = {}
  dialogOpen.value = {}
  dialogContent.value = {}
  detailVisible.value = true
  router.replace({ query: { ...route.query, task: item.id } })

  if (!Array.isArray(item?.steps)) {
    detailLoading.value = true
    try {
      const detail = await fetchTaskDetailData(item.id)
      if (token !== detailRequestToken || !detailVisible.value) return
      Object.assign(item, detail)
      selectedTask.value = { ...item }
    } catch (err) {
      if (token !== detailRequestToken || !detailVisible.value) return
      console.error('加载任务详情失败:', err)
      detailError.value = '任务详情加载失败，请重试'
      return
    } finally {
      if (token === detailRequestToken) detailLoading.value = false
    }
  } else {
    detailLoading.value = false
  }

  // 从搜索结果点进来时，自动展开并滚到命中的那句剧情
  revealDialogHit(item.id)
}

/**
 * 展开命中的步骤与剧情，并把那一行滚进视野。
 *
 * 用户搜一句话就是为了找到它 —— 点进去还要自己翻步骤、找剧情、再往下滚，
 * 等于把搜索的价值又还回去了。这里做成「点开即见」。
 *
 * 三个必须处理的时序问题：
 *  1. 剧情正文是**按需 fetch** 的（`toggleDialog` 内部 await），所以要等它把
 *     `dialogContent` 填好、DOM 渲染出来之后才能定位；
 *  2. 详情弹窗本身是 `UiModal` 内嵌覆盖层，滚动容器是 `#taskModalScroll`，
 *     不是页面 —— 用 `scrollIntoView` 会把外层页面一起滚（项目已知坑）；
 *  3. 只在**用户从搜索结果进入**时定位；正常浏览点开任务时不该乱跳。
 */
const getHighlightLineForBlock = (blockKey) => {
  if (searchScope.value === 'reward' || !selectedTask.value?.id) return -1
  const hit = dialogHits.value[selectedTask.value.id]
  if (!hit || hit.blockKey !== blockKey) return -1
  return Number.isFinite(hit.lineIndex) ? hit.lineIndex : -1
}

const revealDialogHit = async (taskId) => {
  if (searchScope.value === 'reward') return
  /*
   * 冷链接（`?task=...&q=...`）下索引可能**还在下载**：`openDetail` 由数据加载
   * 完成触发，而索引是并行发起的。这时 `dialogHits` 还是空的，直接返回就会
   * 出现"分享出去的搜索链接点开没有定位"。所以先等索引就绪（失败则静默放弃）。
   */
  if (!dialogHits.value[taskId] && searchQuery.value.trim()) {
    await ensureDialogSearch(selectedTask.value?.type ?? filterType.value)
  }
  const hit = dialogHits.value[taskId]
  if (!hit) return
  const [stepIndex, dialogIndex] = String(hit.blockKey).split(':').map(Number)
  if (!Number.isFinite(stepIndex) || !Number.isFinite(dialogIndex)) return

  // 1) 展开所属步骤
  openSteps.value = { ...openSteps.value, [stepIndex]: true }

  // 2) 展开该段剧情（内部会按需拉取剧本文件）
  const dg = selectedTask.value?.steps?.[stepIndex]?.dialogs?.[dialogIndex]
  if (dg && !dg.meta?.isText) {
    await toggleDialog(hit.blockKey, dg.meta.raw)
  }

  // 3) 等布局稳定后，先滚内层剧情框（.dialog-lines），再滚外层弹窗（#taskModalScroll）
  await nextTick()
  const scroller = document.getElementById('taskModalScroll')
  if (!scroller) return
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
  let lastHeight = -1
  for (let i = 0; i < 20; i++) {
    await frame()
    if (scroller.scrollHeight === lastHeight) break
    lastHeight = scroller.scrollHeight
  }

  const target = document.querySelector(
    `[data-dialog-block="${hit.blockKey}"] [data-dialog-line="${hit.lineIndex}"]`
  )
  if (!target) return

  // 3a) 剧情文本容器本身有 max-height: 60vh + overflow-y: auto，必须先将其内部滚到命中行居中
  const innerScroller = target.closest('.dialog-lines')
  if (innerScroller && innerScroller.scrollHeight > innerScroller.clientHeight + 2) {
    const innerRect = innerScroller.getBoundingClientRect()
    const targetRectBefore = target.getBoundingClientRect()
    const innerTop =
      innerScroller.scrollTop +
      targetRectBefore.top -
      innerRect.top -
      (innerScroller.clientHeight - targetRectBefore.height) / 2
    innerScroller.scrollTop = Math.max(0, innerTop)
  }

  // 3b) 内层已即时对齐后再测一次坐标，将命中行居中滚入外层弹窗可视区
  const targetRect = target.getBoundingClientRect()
  const rootRect = scroller.getBoundingClientRect()
  const top = scroller.scrollTop + targetRect.top - rootRect.top - (scroller.clientHeight - targetRect.height) / 2
  scroller.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
}

const closeDetail = () => {
  detailRequestToken += 1
  detailVisible.value = false
  detailLoading.value = false
  detailError.value = ''
  selectedTask.value = null
  if (route.query.task) {
    const q = { ...route.query }
    delete q.task
    router.replace({ query: q })
  }
}

const goToItem = (typeId) => {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

const goToMonster = (monId) => {
  if (!monId) return
  router.push({ path: '/monsters', query: { id: monId } })
}

const toggleStep = (idx) => {
  openSteps.value[idx] = !openSteps.value[idx]
}

const hasActiveTaskFilter = computed(() => (
  Boolean(searchQuery.value.trim()) || searchScope.value !== 'all' || filterType.value !== 'all' || Boolean(filterSub.value)
))

const resetTaskFilters = () => {
  searchQuery.value = ''
  searchScope.value = 'all'
  filterType.value = 'all'
  filterSub.value = null
}

const allStepsExpanded = computed(() => {
  const steps = selectedTask.value?.steps
  if (!Array.isArray(steps) || !steps.length) return false
  return steps.every((_, i) => !!openSteps.value[i])
})

const toggleAllSteps = () => {
  const steps = selectedTask.value?.steps
  if (!Array.isArray(steps) || !steps.length) return
  if (allStepsExpanded.value) {
    openSteps.value = {}
  } else {
    const next = {}
    steps.forEach((_, i) => { next[i] = true })
    openSteps.value = next
  }
}

const toggleDialog = async (key, dialogId) => {
  if (dialogOpen.value[key]) {
    dialogOpen.value[key] = false
    return
  }
  if (!dialogContent.value[key]) {
    dialogLoading.value[key] = true
    try {
      const tryFetch = async (name) => {
        try {
          return await fetchWithFallback(`data/taskDialogs/${encodeURIComponent(name)}.json`)
        } catch (e) {
          return null
        }
      }
      // 每个剧情入口只加载自己那一个剧本文件（分段事件已在解析时拆成多个入口）
      const direct = await tryFetch(dialogId)
      const listExps = direct ? direct.exps || [] : []
      dialogContent.value[key] = listExps
        .filter((e) => e.key === 'text' || e.key === 'option')
        .map((e) => {
          if (e.key === 'option') {
            return {
              isOption: true,
              options: (e.para.options || []).map((o) => cleanDialogueLine(o.text))
            }
          }
          const cleanedText = cleanDialogueLine(e.para.text || '')
          if (!cleanedText) return null
          let sp = e.para.charaName || ''
          if (sp === '主角' || sp === '[myName]' || sp === '{myName}') sp = '小工匠'
          return { isOption: false, speaker: sp, text: cleanedText }
        })
        .filter(Boolean)
      if (!dialogContent.value[key].length) {
        dialogContent.value[key] = [{ isOption: false, speaker: '', text: '（该剧情无文本内容）' }]
      }
    } catch (err) {
      dialogContent.value[key] = [{ isOption: false, speaker: '', text: `（剧情文件加载失败：${dialogId}）` }]
    } finally {
      dialogLoading.value[key] = false
    }
  }
  dialogOpen.value[key] = true
}


// ---------- 加载 ----------
const loadTasks = async () => {
  const operation = ++loadOperation
  errorMessage.value = ''
  isDataReady.value = false
  try {
    const data = await fetchTaskListData()
    if (operation !== loadOperation) return
    allTasks.value = data.tasks
    tasks.value = HIDE_CLOSED_TASKS ? data.tasks.filter((t) => !t.close) : data.tasks
    subOptions.value = data.subOptions
    isDataReady.value = true
    // 任务详情/剧情搜索/正文按需取用，预取各自清单省一次冷点击等待；均不在首屏内联
    prefetchResourceManifest('data/parsed/tasks/index.json')
    prefetchResourceManifest('data/parsed/dialog-search/index.json')
    prefetchResourceManifest('data/taskDialogs/dialog.json')
    // 分享链接直达：?task=<任务id> 自动打开详情
    const taskId = route.query.task
    if (taskId) {
      // 用**全量**查找：已下架任务也要能给出「已下架」的明确提示，而不是静默不打开
      const item = allTasks.value.find((t) => t.id === taskId)
      if (item) {
        if (item.close) {
          errorMessage.value = '该任务已下架，无法查看'
        } else {
          if (typeof window !== 'undefined' && window.innerWidth < 1025) {
            await nextTick()
            await taskGrid.value?.scrollToItem(item.id)
          }
          if (operation === loadOperation && route.query.task === taskId) openDetail(item)
        }
      }
    }
  } catch (err) {
    if (operation !== loadOperation) return
    console.error('加载任务数据失败:', err)
    errorMessage.value = '任务数据加载失败，请重试'
    isDataReady.value = true
  }
}

onMounted(loadTasks)
onBeforeUnmount(() => { loadOperation += 1 })

/**
 * 筛选变化时同步 URL。
 *
 * 🔴 **必须保留本页不管理的 query 键**：`itemId`（嵌套物品详情）、`event` 等是
 * 与其它页面共享的参数。原实现新建空 `query` 对象只写本页字段，会把这些键丢掉 ——
 * 表现为「点物品再返回，筛选条件还在 URL 里但 itemId 没了」（U5）。
 */
watch([filterType, filterSub, searchQuery, searchScope], () => {
  const query = { ...route.query }
  if (filterType.value !== 'all') query.type = filterType.value
  else delete query.type
  if (filterSub.value) query.sub = filterSub.value
  else delete query.sub
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()
  else delete query.q
  if (searchScope.value !== 'all') query.scope = searchScope.value
  else delete query.scope
  // `task` 由 openDetail/关闭逻辑维护，这里只透传，不主动删
  router.replace({ query })
})

/**
 * 外部修改 `q` / `scope`（分享链接、浏览器前进/后退）时同步搜索框。
 */
watch(
  () => route.query.q,
  (val) => {
    const next = String(val || '')
    if (next !== searchQuery.value) searchQuery.value = next
  }
)

watch(
  () => route.query.scope,
  (val) => {
    const next = VALID_SEARCH_SCOPES.has(String(val || '')) ? String(val) : 'all'
    if (next !== searchScope.value) searchScope.value = next
  }
)

// 外部修改 task 参数（如浏览器前进/后退、粘贴分享链接）时同步打开/关闭详情
watch(
  () => route.query.task,
  (val) => {
    if (!val) {
      detailVisible.value = false
      selectedTask.value = null
      return
    }
    if (!isDataReady.value) return
    /*
     * 用**全量**查找（与 `loadTasks` 的冷链接路径同口径）。
     * 原实现用 `tasks.value`（已按 close 过滤），导致同一个 `?task=` 参数
     * 「冷链接能开、前进/后退失效」（U3）。
     * 目标已下架时给明确提示，不静默。
     */
    const item = allTasks.value.find((t) => t.id === val)
    if (!item) return
    if (item.close) {
      errorMessage.value = '该任务已下架，无法查看'
      return
    }
    openDetail(item)
  }
)
</script>

<style scoped>
.tasks-counter {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(143, 115, 81, 0.12);
  border: 1px solid rgba(143, 115, 81, 0.22);
}
.tasks-counter .count-num {
  color: var(--text-main);
  font-weight: 800;
}
.dark-mode .tasks-counter,
.dark-theme .tasks-counter {
  background: rgba(212, 174, 108, 0.12);
  border-color: rgba(212, 174, 108, 0.24);
}

/* ---------- 任务列表（UiCardGrid 内通栏卡片流） ---------- */
.tasks-card-grid :deep(.ui-card-grid) {
  grid-template-columns: minmax(0, 1fr);
  align-content: flex-start;
  gap: 8px;
}
/* 暖羊皮纸实体卡片：隔绝地图底纹透字，干净四边描边 */
.tasks-card-grid :deep(.ui-list-row) {
  position: relative;
  overflow: hidden;
  background: linear-gradient(180deg, #efe3ca 0%, #e7d8b9 100%);
  border: 1px solid rgba(143, 115, 81, 0.36);
  border-bottom-color: rgba(119, 91, 58, 0.5);
  border-radius: 9px;
  padding: 12px 15px;
  box-shadow: 0 2px 6px rgba(62, 42, 20, 0.08);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}
.tasks-card-grid :deep(.ui-list-row:hover) {
  transform: translateY(-1px);
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 5px 14px rgba(62, 42, 20, 0.14);
}
.dark-mode .tasks-card-grid :deep(.ui-list-row),
.dark-theme .tasks-card-grid :deep(.ui-list-row) {
  background: linear-gradient(180deg, #3a2c1e 0%, #312418 100%);
  border-color: rgba(164, 130, 86, 0.32);
  border-bottom-color: rgba(164, 130, 86, 0.48);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28);
}
.dark-mode .tasks-card-grid :deep(.ui-list-row:hover),
.dark-theme .tasks-card-grid :deep(.ui-list-row:hover) {
  border-color: rgba(218, 178, 106, 0.72);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.36);
}

.task-list-row {
  grid-column: 1 / -1;
}
.task-card-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

/* 高清还原游戏原版「深木菱钻徽牌」（主线橘金 / 支线碧青 / 委托草绿 / 伙伴香槟金 / 活动绯紫） */
.task-type-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px 2px 8px;
  border-radius: 999px;
  background: linear-gradient(180deg, #423326 0%, #2d2219 100%);
  border: 1px solid rgba(196, 160, 102, 0.34);
  box-shadow: 0 1px 3px rgba(38, 24, 12, 0.24), inset 0 1px 0 rgba(255, 240, 212, 0.12);
  color: #efe0bf;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.5;
  letter-spacing: 0.6px;
  white-space: nowrap;
  flex-shrink: 0;
}
.dark-mode .task-type-badge,
.dark-theme .task-type-badge {
  background: linear-gradient(180deg, #2b2017 0%, #1e150e 100%);
  border-color: rgba(214, 178, 114, 0.36);
  color: #f3e4c3;
}
.task-type-gem {
  width: 7.5px;
  height: 7.5px;
  border-radius: 1.5px;
  transform: rotate(45deg);
  flex-shrink: 0;
  background: linear-gradient(135deg, #ffc45e 0%, #e57f1f 100%);
  box-shadow: 0 0 4px rgba(243, 161, 59, 0.55);
}
.task-type-badge.is-type-2 .task-type-gem {
  background: linear-gradient(135deg, #6ef0e8 0%, #24a9a8 100%);
  box-shadow: 0 0 4px rgba(53, 199, 196, 0.55);
}
.task-type-badge.is-type-3 .task-type-gem {
  background: linear-gradient(135deg, #c6eb5a 0%, #7fb223 100%);
  box-shadow: 0 0 4px rgba(152, 196, 55, 0.55);
}
.task-type-badge.is-type-4 .task-type-gem {
  background: linear-gradient(135deg, #f3d7ad 0%, #c19563 100%);
  box-shadow: 0 0 4px rgba(213, 178, 130, 0.5);
}
.task-type-badge.is-type-5 .task-type-gem {
  background: linear-gradient(135deg, #f885ff 0%, #c139ca 100%);
  box-shadow: 0 0 4px rgba(217, 85, 223, 0.55);
}
.task-type-label {
  line-height: 1.35;
}
.task-card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.task-card-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.task-card-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
  letter-spacing: 0.2px;
}

/* 轻质章节与步数胶囊 */
.task-sub-pill,
.task-step-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.55;
  white-space: nowrap;
}

.task-sub-pill {
  color: var(--text-muted);
  background: rgba(114, 86, 52, 0.1);
  border: 1px solid rgba(143, 115, 81, 0.28);
  font-weight: 600;
}
.dark-mode .task-sub-pill,
.dark-theme .task-sub-pill {
  color: #d9c5a5;
  background: rgba(255, 240, 212, 0.08);
  border-color: rgba(182, 146, 98, 0.26);
}
.task-step-count-pill {
  color: var(--text-muted);
  background: transparent;
  border: 1px dashed rgba(143, 115, 81, 0.36);
  font-weight: 600;
}

.task-card-des {
  font-size: 13px;
  line-height: 1.58;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
/*
 * 剧情命中行：用暖金便签底与标签，与「任务描述」清晰区分。
 */
.task-card-reward-hit {
  display: flex;
  gap: 6px;
  align-items: baseline;
  margin-top: 2px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(168, 125, 52, 0.1);
  border: 1px solid rgba(168, 125, 52, 0.22);
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-main);
  word-break: break-word;
}
.task-card-reward-hit-label {
  flex: 0 0 auto;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #6b4310;
  background: rgba(185, 122, 38, 0.18);
}
.task-card-reward-hit-list {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  min-width: 0;
}
.task-card-reward-hit-item {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
}
.task-card-reward-hit-name {
  font-weight: 600;
  color: var(--text-main);
}
.task-card-reward-hit-count {
  font-weight: 700;
  color: #6b4310;
  font-variant-numeric: tabular-nums;
}
.task-card-reward-hit-step {
  font-style: normal;
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}
.task-card-reward-hit-more {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}
.task-card-reward.is-hit {
  border-color: rgba(185, 122, 38, 0.58);
  background: rgba(185, 122, 38, 0.14);
  box-shadow: 0 0 0 1px rgba(185, 122, 38, 0.2);
}
.task-card-dialog-hit {
  display: flex;
  gap: 6px;
  align-items: baseline;
  margin-top: 2px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(168, 125, 52, 0.1);
  border: 1px solid rgba(168, 125, 52, 0.22);
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-main);
  word-break: break-word;
}
.dark-mode .task-card-dialog-hit,
.dark-theme .task-card-reward-hit {
  display: flex;
  gap: 6px;
  align-items: baseline;
  margin-top: 2px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(168, 125, 52, 0.1);
  border: 1px solid rgba(168, 125, 52, 0.22);
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-main);
  word-break: break-word;
}
.task-card-reward-hit-label {
  flex: 0 0 auto;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #6b4310;
  background: rgba(185, 122, 38, 0.18);
}
.task-card-reward-hit-list {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
  min-width: 0;
}
.task-card-reward-hit-item {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
}
.task-card-reward-hit-name {
  font-weight: 600;
  color: var(--text-main);
}
.task-card-reward-hit-count {
  font-weight: 700;
  color: #6b4310;
  font-variant-numeric: tabular-nums;
}
.task-card-reward-hit-step {
  font-style: normal;
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
}
.task-card-reward-hit-more {
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
}
.task-card-reward.is-hit {
  border-color: rgba(185, 122, 38, 0.58);
  background: rgba(185, 122, 38, 0.14);
  box-shadow: 0 0 0 1px rgba(185, 122, 38, 0.2);
}
.task-card-dialog-hit {
  background: rgba(212, 168, 86, 0.12);
  border-color: rgba(212, 168, 86, 0.26);
}
.task-card-dialog-hit-label {
  flex: 0 0 auto;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 700;
  color: #6b4310;
  background: rgba(185, 122, 38, 0.18);
}
.dark-mode .task-card-dialog-hit-label,
.dark-theme .task-card-dialog-hit-label {
  color: #f3ce8d;
  background: rgba(212, 160, 74, 0.22);
}
.task-card-dialog-hit-text {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.dialog-search-note {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

/* 右侧奖励胶囊组 + 箭头 */
.task-card-rewards {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
}
.task-card-reward {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px 3px 5px;
  border-radius: 999px;
  background: rgba(250, 243, 228, 0.72);
  border: 1px solid rgba(143, 115, 81, 0.26);
}
.dark-mode .task-card-reward,
.dark-theme .task-card-reward {
  background: rgba(26, 18, 12, 0.5);
  border-color: rgba(164, 130, 86, 0.26);
}
.task-card-reward-icon {
  width: 18px;
  height: 18px;
  object-fit: contain;
}
.task-card-reward-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}
.task-card-reward-more {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-muted);
  background: rgba(114, 86, 52, 0.12);
  border: 1px solid rgba(143, 115, 81, 0.24);
}
.task-card-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 999px;
  color: var(--text-muted);
  flex-shrink: 0;
  transition: transform 0.16s ease, color 0.16s ease, background-color 0.16s ease;
}
.task-card-arrow svg {
  display: block;
}
.tasks-card-grid :deep(.ui-list-row:hover) .task-card-arrow {
  transform: translateX(2px);
  color: #7c4f13;
  background: rgba(185, 122, 38, 0.14);
}
.dark-mode .tasks-card-grid :deep(.ui-list-row:hover) .task-card-arrow,
.dark-theme .tasks-card-grid :deep(.ui-list-row:hover) .task-card-arrow {
  color: #f2cb86;
  background: rgba(218, 178, 106, 0.16);
}

/* ---------- 详情弹窗 ---------- */
.task-hero-card {
  position: relative;
  overflow: hidden;
  padding: 16px 18px;
  margin-bottom: 18px;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(247, 238, 220, 0.85) 0%, rgba(235, 221, 194, 0.88) 100%);
  border: 1px solid rgba(143, 115, 81, 0.36);
  box-shadow: 0 2px 8px rgba(62, 42, 20, 0.06);
}
.dark-mode .task-hero-card,
.dark-theme .task-hero-card {
  background: linear-gradient(180deg, rgba(58, 44, 30, 0.92) 0%, rgba(46, 35, 24, 0.94) 100%);
  border-color: rgba(164, 130, 86, 0.32);
}
.task-hero-head {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.task-hero-meta {
  flex: 1;
  min-width: 0;
}
.detail-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 8px;
}
.task-des {
  margin: 0;
  font-size: 14px;
  line-height: 1.72;
  color: var(--text-main);
  white-space: pre-wrap;
  word-break: break-word;
  text-shadow: none;
  -webkit-font-smoothing: antialiased;
}
.des2-quote {
  margin: 12px 0 0;
  padding: 10px 13px;
  background: rgba(168, 125, 52, 0.1);
  border: 1px solid rgba(168, 125, 52, 0.28);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dark-mode .des2-quote,
.dark-theme .des2-quote {
  background: rgba(212, 168, 86, 0.11);
  border-color: rgba(212, 168, 86, 0.26);
}
.des2-quote-title {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.6px;
  color: #7c5216;
}
.dark-mode .des2-quote-title,
.dark-theme .des2-quote-title {
  color: #e9c47f;
}
.des2-quote-body {
  font-size: 13px;
  line-height: 1.68;
  color: var(--text-main);
  white-space: pre-wrap;
  word-break: break-word;
}
.task-hero-rows {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px dashed rgba(143, 115, 81, 0.34);
}
.task-hero-rows :deep(.ui-info-row__value),
.task-relations-box :deep(.ui-info-row__value),
.step-body :deep(.ui-info-row__value) {
  text-align: left;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
}

/* 任务链与解锁收拢盒 */
.task-relations-box {
  padding: 6px 14px;
  border-radius: 9px;
  background: rgba(246, 237, 219, 0.68);
  border: 1px solid rgba(143, 115, 81, 0.3);
}
.dark-mode .task-relations-box,
.dark-theme .task-relations-box {
  background: rgba(54, 41, 28, 0.72);
  border-color: rgba(164, 130, 86, 0.28);
}

/* 剧情对话独立行（满宽，消除左侧空隙） */
.step-dialog-row,
.get-task-dialog-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 2px;
  border-bottom: 1px dashed var(--border-soft, rgba(143, 115, 81, 0.45));
  width: 100%;
  box-sizing: border-box;
}
.step-dialog-row:last-child,
.get-task-dialog-row:last-child {
  border-bottom: none;
}
.step-dialog-header {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  flex-wrap: wrap;
  width: 100%;
}
.step-dialog-label {
  flex: 0 0 76px;
  width: 76px;
  flex-shrink: 0;
  font-weight: 700;
  font-size: 13px;
  color: var(--text-muted, #6b5134);
  white-space: nowrap;
}

/* 横向信息行固定 label 宽度（76px）确保右侧基准线对齐；纵向 stacked 行不限制高度避免产生空白断层 */
:deep(.ui-info-row:not(.is-stacked) .ui-info-row__label) {
  flex: 0 0 76px;
  width: 76px;
  flex-shrink: 0;
  font-size: 13px;
}
:deep(.ui-info-row.is-stacked) {
  gap: 6px;
}
:deep(.ui-info-row.is-stacked .ui-info-row__label) {
  flex: 0 0 auto;
  width: auto;
  font-size: 13px;
}
:deep(.ui-info-row.is-stacked .ui-info-row__value) {
  width: 100%;
  padding: 8px 11px;
  border-radius: 7px;
  background: rgba(143, 115, 81, 0.08);
  border: 1px solid rgba(143, 115, 81, 0.2);
  font-size: 13px;
  line-height: 1.68;
  box-sizing: border-box;
}
.dark-mode :deep(.ui-info-row.is-stacked .ui-info-row__value),
.dark-theme :deep(.ui-info-row.is-stacked .ui-info-row__value) {
  background: rgba(255, 240, 212, 0.05);
  border-color: rgba(182, 146, 98, 0.18);
}

/* UiInfoRow 值插槽内布局：全左对齐 */
.chip-group {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-start;
  align-items: center;
  gap: 6px;
  text-align: left;
}
.task-follow-up-list {
  padding: 2px 0;
  box-sizing: border-box;
}
/* 任务链跳转按钮（前置 / 后续 / 解锁任务） */
.task-link-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border: 1px solid rgba(143, 115, 81, 0.42);
  border-radius: 999px;
  background: rgba(250, 243, 228, 0.85);
  color: var(--text-main, #3e2a14);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}
.task-link-chip:hover {
  background: #f5e6c8;
  border-color: #a6782e;
  color: #5b380b;
  transform: translateY(-1px);
}
.dark-mode .task-link-chip,
.dark-theme .task-link-chip {
  background: rgba(68, 52, 35, 0.9);
  border-color: rgba(186, 149, 96, 0.36);
  color: #f3e6cc;
}
.dark-mode .task-link-chip:hover,
.dark-theme .task-link-chip:hover {
  background: rgba(88, 66, 42, 0.96);
  border-color: #dab36b;
  color: #fde8be;
}
.task-link-chip:focus-visible {
  outline: 2px solid var(--gold, #8a6a1f);
  outline-offset: 2px;
}
.task-link-dir {
  font-size: 14px;
  line-height: 1;
  color: #9b6c24;
  font-weight: 800;
}
.dark-mode .task-link-dir,
.dark-theme .task-link-dir {
  color: #e4bc72;
}
.task-stage-chip {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main);
  background: rgba(143, 115, 81, 0.13);
  border: 1px solid rgba(143, 115, 81, 0.28);
}

.dialog-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
}
.dialog-raw {
  display: block;
  flex: 1;
  min-width: 0;
  text-align: left;
  font-size: 13px;
  color: var(--text-main);
}
.dialog-name-label {
  font-size: 12px;
  color: var(--text-muted);
  word-break: break-word;
}
.dialog-loading,
.dialog-missing {
  font-size: 12px;
  color: var(--text-muted);
}
.empty-value-text {
  margin: 0;
  font-size: 14px;
  color: var(--text-muted);
}

/* 奖励网格 */
.reward-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}
.reward-text-chip {
  justify-self: start;
}

/* 展开/收起全部步骤按钮 */
.steps-toggle-all-btn {
  padding: 3px 10px;
  border-radius: 999px;
  border: 1px solid rgba(143, 115, 81, 0.4);
  background: rgba(246, 236, 215, 0.82);
  color: var(--text-main);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.steps-toggle-all-btn:hover {
  background: #ebd8b4;
  border-color: #a6782e;
}
.dark-mode .steps-toggle-all-btn,
.dark-theme .steps-toggle-all-btn {
  background: rgba(62, 47, 32, 0.9);
  border-color: rgba(182, 146, 98, 0.35);
  color: #f0e2c6;
}
.dark-mode .steps-toggle-all-btn:hover,
.dark-theme .steps-toggle-all-btn:hover {
  background: rgba(82, 62, 41, 0.95);
  border-color: #dab36b;
}

/* 步骤折叠块 */
.step-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.step-accordion :deep(.ui-accordion__title) {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  text-align: left;
}
.step-no {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  color: #f6e7c8;
  background: #4d3621;
  letter-spacing: 0.3px;
}
.dark-mode .step-no,
.dark-theme .step-no {
  color: #2b1d10;
  background: #d8ae66;
}
.step-title {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-main);
  text-align: left;
  line-height: 1.45;
  word-break: break-word;
  white-space: normal;
}
.step-type-tag {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #6b4310;
  background: rgba(185, 122, 38, 0.14);
  border: 1px solid rgba(185, 122, 38, 0.32);
}
.dark-mode .step-type-tag,
.dark-theme .step-type-tag {
  color: #efc986;
  background: rgba(212, 160, 74, 0.16);
  border-color: rgba(212, 160, 74, 0.34);
}
.step-body {
  display: flex;
  flex-direction: column;
}
.step-body :deep(.ui-info-row) {
  justify-content: flex-start;
}

/* 步骤内可点击实体胶囊（步骤奖励 / 怪物目标 / 提交道具） */
.step-reward-chip,
.monster-chip,
.submit-item-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px 3px 6px;
  border-radius: 999px;
  background: rgba(250, 243, 228, 0.78);
  border: 1px solid rgba(143, 115, 81, 0.3);
  font-size: 12.5px;
  color: var(--text-main);
  transition: border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
}
.dark-mode .step-reward-chip,
.dark-theme .step-reward-chip,
.dark-mode .monster-chip,
.dark-theme .monster-chip,
.dark-mode .submit-item-chip,
.dark-theme .submit-item-chip {
  background: rgba(46, 35, 24, 0.85);
  border-color: rgba(164, 130, 86, 0.3);
}
.step-reward-chip.clickable,
.monster-chip.clickable,
.submit-item-chip.clickable {
  cursor: pointer;
}
.step-reward-chip.clickable:hover,
.monster-chip.clickable:hover,
.submit-item-chip.clickable:hover {
  border-color: #a6782e;
  background: #f5e6c8;
  transform: translateY(-1px);
}
.dark-mode .step-reward-chip.clickable:hover,
.dark-theme .step-reward-chip.clickable:hover,
.dark-mode .monster-chip.clickable:hover,
.dark-theme .monster-chip.clickable:hover,
.dark-mode .submit-item-chip.clickable:hover,
.dark-theme .submit-item-chip.clickable:hover {
  border-color: #dab36b;
  background: rgba(74, 56, 36, 0.95);
}
.step-reward-icon {
  width: 19px;
  height: 19px;
  object-fit: contain;
}
.monster-icon {
  width: 22px;
  height: 22px;
  object-fit: contain;
  flex-shrink: 0;
}
.monster-name,
.submit-item-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-main);
}
.submit-item-icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
  flex-shrink: 0;
}
.submit-item-count {
  font-size: 12px;
  font-weight: 700;
  color: #7c5216;
}
.dark-mode .submit-item-count,
.dark-theme .submit-item-count {
  color: #e6be74;
}

/* 手机端适配 */
@media (max-width: 640px) {
  .tasks-card-grid :deep(.ui-list-row) {
    padding: 11px 12px 10px;
  }
  .task-list-row {
    flex-wrap: wrap;
    gap: 8px;
  }
  .task-list-row :deep(.ui-list-row__main) {
    width: 100%;
  }
  .task-list-row :deep(.ui-list-row__right) {
    width: 100%;
    justify-content: space-between;
    border-top: 1px dashed rgba(143, 115, 81, 0.34);
    padding-top: 8px;
  }
  .task-card-rewards {
    justify-content: flex-start;
  }
  .task-hero-card {
    padding: 13px 13px;
  }
  .task-hero-head {
    gap: 10px;
  }
  .step-accordion :deep(.ui-accordion__head) {
    align-items: flex-start;
    padding: 9px 10px;
  }
  .step-accordion :deep(.ui-accordion__title) {
    flex-wrap: wrap;
    row-gap: 4px;
  }
}
</style>

<style>
.dark-mode .task-card-reward-hit,
.dark-theme .task-card-reward-hit {
  background: rgba(212, 168, 86, 0.12);
  border-color: rgba(212, 168, 86, 0.26);
}
.dark-mode .task-card-reward-hit-label,
.dark-theme .task-card-reward-hit-label {
  color: #f3ce8d;
  background: rgba(212, 160, 74, 0.22);
}
.dark-mode .task-card-reward-hit-count,
.dark-theme .task-card-reward-hit-count {
  color: #f3ce8d;
}
.dark-mode .task-card-reward.is-hit,
.dark-theme .task-card-reward.is-hit {
  border-color: rgba(212, 168, 86, 0.56);
  background: rgba(212, 168, 86, 0.18);
  box-shadow: 0 0 0 1px rgba(212, 168, 86, 0.24);
}
</style>
