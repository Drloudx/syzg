<template>
  <div class="page-view-container">

    <!-- 筛选区：半透明羊皮纸面板（分类 / 状态 / 子状态 分段页签） -->
    <UiFilterPanel class="filter-sticky-bar rewards-filter-sticky paper-panel">
      <template #search>
        <UiSearchInput v-model="searchQuery" placeholder="搜索奖励、物品、地图或说明..." />
      </template>

      <!-- 主分类（Row 1） -->
      <div class="control-row-1" v-if="!isFixedCategory || currentMainCat === 'slot_cost'">
        <UiFilterRow label="板块：">
          <UiFilterPill
            v-for="cat in visibleMainCategories"
            :key="cat.id"
            :active="currentMainCat === cat.id"
            @click="currentMainCat = cat.id"
          >{{ cat.name }}</UiFilterPill>
        </UiFilterRow>
      </div>

      <!-- PVP 子分类（Row 2） -->
      <div class="control-row-2" v-if="currentMainCat === 'pvp'">
        <UiFilterRow label="类型：">
          <UiFilterPill
            v-for="sub in pvpSubCategories"
            :key="sub.id"
            :active="currentSubCat === sub.id"
            @click="currentSubCat = sub.id"
          >{{ sub.name }}</UiFilterPill>
        </UiFilterRow>
      </div>

      <!-- 隐藏物品类型子分类（Row 2） -->
      <div class="control-row-2" v-if="currentMainCat === 'hidden'">
        <UiFilterRow label="类型：">
          <UiFilterPill
            v-for="sub in hiddenTypeOptions"
            :key="sub.id"
            :active="currentHiddenType === sub.id"
            @click="currentHiddenType = sub.id"
          >{{ sub.name }}</UiFilterPill>
        </UiFilterRow>
      </div>

      <!-- 隐藏物品地图子分类（Row 3，刷新机制时隐藏） -->
      <div class="control-row-3" v-if="currentMainCat === 'hidden' && currentHiddenType !== 'rules'">
        <UiFilterRow label="地图：">
          <UiFilterPill
            v-for="option in hiddenMapOptions"
            :key="option.value"
            :active="currentHiddenCat === option.value"
            @click="currentHiddenCat = option.value"
          >{{ option.label }}</UiFilterPill>
        </UiFilterRow>
      </div>

      <UiFilterRow v-if="currentMainCat === 'hidden' && currentHiddenType === 'encounter'" label="事件：">
        <UiFilterPill
          v-for="kind in encounterKindOptions"
          :key="kind.value"
          :active="currentEncounterKind === kind.value"
          @click="currentEncounterKind = kind.value"
        >
          {{ kind.label }}
        </UiFilterPill>
      </UiFilterRow>

      <UiFilterRow v-else-if="currentMainCat === 'hidden' && currentHiddenType !== 'nest' && currentHiddenType !== 'rules'" label="状态：">
        <UiFilterPill
          v-for="status in hiddenStatusOptions"
          :key="status.value"
          :active="currentHiddenStatus === status.value"
          @click="currentHiddenStatus = status.value"
        >
          {{ status.label }}
        </UiFilterPill>
      </UiFilterRow>

      <div v-if="currentMainCat === 'hidden' && (currentHiddenType === 'encounter' || currentHiddenType === 'nest')" class="hidden-count">
        共有 <span class="count-num">{{ groupedHiddenRewards.length }}</span> 个点位
      </div>
      <div v-else-if="currentMainCat === 'hidden' && currentHiddenType !== 'rules'" class="hidden-count">
        共有 <span class="count-num">{{ mapHiddenRewards.length }}</span> 个点位
        <template v-if="hiddenCollectibleTotal > 0">
          <span class="hidden-count__divider">·</span>
          已收集 <span class="count-num">{{ hiddenCollectedCount }}</span> / {{ hiddenCollectibleTotal }}
        </template>
      </div>

      <!-- 兑换三级分类（Row 3） -->
      <div class="control-row-3" v-if="currentMainCat === 'pvp' && currentSubCat === 'exchange'">
        <UiFilterRow label="赛季：">
          <UiFilterPill
            v-for="subCat in Object.keys(pvpRewards?.exchange || {})"
            :key="subCat"
            :active="currentExchangeCat === subCat"
            @click="currentExchangeCat = subCat"
          >{{ subCat === 's1' ? 'S1 兑换' : `${subCat} 兑换` }}</UiFilterPill>
        </UiFilterRow>
      </div>
    </UiFilterPanel>

    <!-- 加载态 -->
    <UiEmptyState v-if="loading" type="loading" text="正在装配奖励数据..." />

    <!-- 被隐藏的物品列表：虚拟化渲染，避免 165 条 / 664 张卡片一次性挂载导致顿挫 -->
    <UiVirtualGrid
      v-else-if="hasSectionData && currentMainCat === 'hidden' && currentHiddenType !== 'rules'"
      ref="hiddenVirtualGrid"
      id="rewardsScroll"
      class="hidden-virtual-grid"
      :items="groupedHiddenRewards"
      :item-key="hiddenItemKey"
      :estimate-size="220"
      :overscan="2"
    >
      <template #default="{ item: group }">
        <UiListRow
          :id="`hidden-${hiddenItemKey(group)}`"
          class="hidden-list-row"
          :class="{ 'is-collected': !isNonCollectibleReward(group) && isHiddenCollected(group) }"
        >
          <div class="hidden-row-head">
            <div class="hidden-row-title">{{ group.areaName }} - {{ group.roomName }}</div>
            <UiCollectionToggle
              v-if="!isNonCollectibleReward(group)"
              :active="isHiddenCollected(group)"
              @toggle="toggleHiddenCollected(group)"
            />
          </div>
          <div class="hidden-row-info">
            <span class="row-title">{{ group.collectName }}</span>
            <span v-if="group.sourceLabel && group.sourceLabel !== '场景宝箱'" class="source-label">{{ group.sourceLabel }}</span>
            <span v-if="group.collectTip" class="collect-tip">{{ group.collectTip }}</span>
          </div>
          <div class="items-flex">
            <UiRewardCard
              v-for="card in getHiddenRewardCards(group)"
              :key="card.key"
              :rule="card.rule"
              @click="openItem(card.typeId)"
            />
            <span v-if="!getHiddenRewardCards(group).length" class="empty-reward-text">无物品奖励</span>
          </div>
          <!-- 点位预览图：独占一行，放在点位信息下方 -->
          <img
            v-if="group.prevImg"
            :src="getImageUrl(group.prevImg)"
            class="hidden-prev-img"
            alt="点位预览"
            loading="lazy"
            decoding="async"
            @click="openPrevImg(group.prevImg)"
          />
        </UiListRow>
      </template>
      <template #empty>
        <UiEmptyState
          :text="currentHiddenType === 'encounter' ? '当前筛选下暂无驻足聆听/偶遇事件数据' : (currentHiddenType === 'nest' ? '当前筛选下暂无魔物蛋巢数据' : '当前筛选下暂无隐藏点位数据')"
        />
      </template>
    </UiVirtualGrid>

    <!-- 主内容区 -->
    <div
      v-else-if="hasSectionData"
      class="rewards-content"
      :class="{
        'paper-panel': currentMainCat === 'pvp' || (currentMainCat === 'hidden' && currentHiddenType === 'rules'),
        'is-pvp-panel': currentMainCat === 'pvp',
        'is-rank-tab': currentMainCat === 'pvp' && ['rank', 'tier', 'battle'].includes(currentSubCat)
      }"
      id="rewardsScroll"
      data-main-scroll
    >

      <template v-if="currentMainCat === 'pvp'">

        <!-- 挑战赛规则 -->
        <div v-if="currentSubCat === 'rules' && pvpRewards.rules && matchesRewardQuery(pvpRewards.rules, '挑战赛 赛事 赛区 规则 追加挑战')" class="pvp-rules-container">
          <UiSection title="挑战赛规则">
            <div class="pvp-rule-copy">
              <p v-for="(line, index) in ruleLines(pvpRewards.rules.sessionDescription)" :key="index">
                {{ line }}
              </p>
            </div>
            <div class="pvp-purchase-rule">
              <span>追加挑战</span>
              <strong>
                {{ pvpRewards.rules.purchase.price }} 氪金 / {{ pvpRewards.rules.purchase.count }} 次，
                每日最多 {{ pvpRewards.rules.purchase.dailyMax }} 次
              </strong>
            </div>
          </UiSection>

          <UiSection title="赛区规则">
            <div class="pvp-area-grid">
              <article v-for="area in pvpRewards.rules.areas" :key="area.name" class="pvp-area-rule">
                <div class="pvp-area-rule__head">
                  <h4>{{ area.name }}</h4>
                  <span v-if="area.specialDescription">{{ area.specialDescription }}</span>
                  <span v-else>{{ area.modeDescription }}</span>
                </div>
                <p>{{ area.description }}</p>
              </article>
            </div>
          </UiSection>
        </div>
        <UiEmptyState v-if="currentSubCat === 'rules' && !matchesRewardQuery(pvpRewards.rules, '挑战赛 赛事 赛区 规则 追加挑战')" text="未找到匹配的赛事规则" />

        <!-- 兑换奖励（复用通用 UiCompactShopGrid 紧凑双列商店样式） -->
        <div v-if="currentSubCat === 'exchange'" class="reward-list-container">
          <UiCompactShopGrid
            v-if="pvpCompactShopItems.length"
            :items="pvpCompactShopItems"
            card-class="pvp-shop-card"
            cost-class="pvp-cost-pill"
            @item-click="openItem"
          />
          <UiEmptyState v-else text="未找到匹配的兑换奖励" />
        </div>

        <!-- 段位奖励（组件库 UiListPanel + UiListRow flush 模式） -->
        <div v-if="currentSubCat === 'tier'" class="reward-list-container">
          <UiListPanel v-if="filteredPvpTiers.length" flat>
            <template #header>
              <div class="th-rank">段位</div>
              <div class="th-reward">奖励</div>
            </template>
            <UiListRow
              v-for="tier in filteredPvpTiers"
              :key="tier.id"
              :id="`tier-${tier.id}`"
              flush
            >
              <div class="row-left">
                <div class="tier-cell" :class="`is-tier-${getTierBand(tier)}`">
                  <img
                    :src="getTierIcon(tier)"
                    :alt="tier.name"
                    class="tier-icon"
                    loading="lazy"
                  />
                  <div class="tier-info">
                    <span class="row-title tier-title">{{ tier.name }}</span>
                    <span class="tier-score-pill">{{ tier.score }} 分</span>
                  </div>
                </div>
              </div>
              <template #right>
                <div class="row-right flex-start">
                  <div class="items-flex">
                    <div v-for="group in tier.rewardItems" :key="group.typeId || Math.random()" class="item-group">
                      <UiRewardCard
                        v-for="rule in group.rules"
                        :key="rule.typeId"
                        :rule="{
                          targetName: (getCachedItem(rule.typeId) || {}).name || rule.typeId,
                          targetImg: getIcon(rule.typeId),
                          targetQuality: (getCachedItem(rule.typeId) || {}).quality || 1,
                          min: rule.min !== undefined ? rule.min : (rule.num !== undefined ? rule.num : undefined),
                          max: rule.max !== undefined ? rule.max : (rule.num !== undefined ? rule.num : undefined),
                          num: rule.num,
                          typeId: rule.typeId
                        }"
                        @click="openItem(rule.typeId)"
                      />
                    </div>
                    <span v-if="!tier.rewardItems || !tier.rewardItems.length" class="empty-reward-text">无奖励</span>
                  </div>
                </div>
              </template>
            </UiListRow>
          </UiListPanel>
          <UiEmptyState v-else text="未找到匹配的段位奖励" />
        </div>

        <!-- 排名奖励（组件库 UiListPanel + UiListRow flush 模式） -->
        <div v-if="currentSubCat === 'rank'" class="reward-list-container">
          <UiListPanel v-if="filteredPvpRanks.length" flat>
            <template #header>
              <div class="th-rank">排名</div>
              <div class="th-reward">奖励</div>
            </template>
            <UiListRow
              v-for="rank in filteredPvpRanks"
              :key="rank.start"
              :id="`rank-${rank.start}`"
              flush
            >
              <div class="row-left">
                <span class="rank-badge">
                  {{ rank.end === -1 ? `${rank.start}名以后` : `${rank.start} ~ ${rank.end}名` }}
                </span>
              </div>
              <template #right>
                <div class="row-right flex-start">
                  <div class="items-flex">
                    <div v-for="group in rank.rewardItems" :key="group.typeId || Math.random()" class="item-group">
                      <UiRewardCard
                        v-for="rule in group.rules"
                        :key="rule.typeId"
                        :rule="{
                          targetName: (getCachedItem(rule.typeId) || {}).name || rule.typeId,
                          targetImg: getIcon(rule.typeId),
                          targetQuality: (getCachedItem(rule.typeId) || {}).quality || 1,
                          min: rule.min !== undefined ? rule.min : (rule.num !== undefined ? rule.num : undefined),
                          max: rule.max !== undefined ? rule.max : (rule.num !== undefined ? rule.num : undefined),
                          num: rule.num,
                          typeId: rule.typeId
                        }"
                        @click="openItem(rule.typeId)"
                      />
                    </div>
                  </div>
                </div>
              </template>
            </UiListRow>
          </UiListPanel>
          <UiEmptyState v-else text="未找到匹配的排名奖励" />
        </div>

        <!-- 战斗结算（组件库 UiListPanel + UiListRow flush 模式） -->
        <div v-if="currentSubCat === 'battle'" class="reward-list-container">
          <UiListPanel v-if="hasFilteredBattleRewards" flat>
            <template #header>
              <div class="th-rank">结算</div>
              <div class="th-reward">奖励</div>
            </template>
            <UiListRow
              v-if="pvpRewards.battle?.win && matchesRewardQuery(pvpRewards.battle.win, '战斗胜利')"
              id="battle-win"
              flush
            >
              <div class="row-left">
                <div class="battle-cell">
                  <span class="row-title win-title">战斗胜利</span>
                  <span class="battle-score-pill battle-score--win">积分 +{{ pvpRewards.battle.win.score }}</span>
                </div>
              </div>
              <template #right>
                <div class="row-right flex-start">
                  <div class="items-flex">
                    <div v-for="group in pvpRewards.battle.win.rewardItems" :key="group.typeId || Math.random()" class="item-group">
                      <UiRewardCard
                        v-for="rule in group.rules"
                        :key="rule.typeId"
                        :rule="{
                          targetName: (getCachedItem(rule.typeId) || {}).name || rule.typeId,
                          targetImg: getIcon(rule.typeId),
                          targetQuality: (getCachedItem(rule.typeId) || {}).quality || 1,
                          min: rule.min !== undefined ? rule.min : (rule.num !== undefined ? rule.num : undefined),
                          max: rule.max !== undefined ? rule.max : (rule.num !== undefined ? rule.num : undefined),
                          num: rule.num,
                          typeId: rule.typeId
                        }"
                        @click="openItem(rule.typeId)"
                      />
                    </div>
                  </div>
                </div>
              </template>
            </UiListRow>

            <UiListRow
              v-if="pvpRewards.battle?.fail && matchesRewardQuery(pvpRewards.battle.fail, '战斗失败 不获得积分')"
              id="battle-fail"
              flush
            >
              <div class="row-left">
                <div class="battle-cell">
                  <span class="row-title fail-title">战斗失败</span>
                  <span class="battle-score-pill battle-score--fail">不获得积分</span>
                </div>
              </div>
              <template #right>
                <div class="row-right flex-start">
                  <div class="items-flex">
                    <div v-for="group in pvpRewards.battle.fail.rewardItems" :key="group.typeId || Math.random()" class="item-group">
                      <UiRewardCard
                        v-for="rule in group.rules"
                        :key="rule.typeId"
                        :rule="{
                          targetName: (getCachedItem(rule.typeId) || {}).name || rule.typeId,
                          targetImg: getIcon(rule.typeId),
                          targetQuality: (getCachedItem(rule.typeId) || {}).quality || 1,
                          min: rule.min !== undefined ? rule.min : (rule.num !== undefined ? rule.num : undefined),
                          max: rule.max !== undefined ? rule.max : (rule.num !== undefined ? rule.num : undefined),
                          num: rule.num,
                          typeId: rule.typeId
                        }"
                        @click="openItem(rule.typeId)"
                      />
                    </div>
                  </div>
                </div>
              </template>
            </UiListRow>
          </UiListPanel>
          <UiEmptyState v-else text="未找到匹配的战斗奖励" />
        </div>

      </template>

      <!-- 被隐藏的物品 -->
      <template v-else-if="currentMainCat === 'hidden'">
        <!-- 刷新机制与探索规则 -->
        <div v-if="currentHiddenType === 'rules' && matchesRewardQuery(hiddenRulesSearchData, '探索 规则 刷新 机制 宝箱 书籍 偶遇 聆听 跨天 自由探索 魔物蛋巢 蛋巢 体力 魔物蛋 稀有蛋')" class="hidden-rules-container">
          <UiSection title="点位类型与刷新周期">
            <div class="hidden-rule-grid">
              <article class="hidden-rule-card">
                <div class="hidden-rule-card__head">
                  <span class="rule-badge rule-badge--once">常驻探索</span>
                  <h4>被隐藏的物品 / 书籍 / ？？？</h4>
                </div>
                <p><strong>机制属性</strong>：<code>一次性收集 (collectOnce)</code></p>
                <p>固定分布在各自由探索地图的房间内。全部 <strong>场景宝箱</strong> 与 <strong>书籍</strong> 点位均为永久一次性拾取，交互采集一次后永久记录完成，<strong>不再刷新</strong>。</p>
              </article>

              <article class="hidden-rule-card">
                <div class="hidden-rule-card__head">
                  <span class="rule-badge rule-badge--daily">每日轮换</span>
                  <h4>驻足聆听 / 偶遇事件</h4>
                </div>
                <p><strong>机制属性</strong>：<code>每日 04:00 重置次数 (crossDay: 1)</code> · <code>子区域分池轮换 (caijiSeed)</code></p>
                <p><strong>并非一次性</strong>！同一探索区域（如「风车平野」「尾指村」等）内的候选房间共享同一个 <code>lt_pool_*</code>（驻足聆听）或 <code>oy_pool_*</code>（偶遇事件）池；<strong>同区域内的「驻足聆听」与「偶遇事件」各自独立成池、互不占用次数</strong>，每个周期最多可各激活并采集 <strong>1 次</strong>。</p>
                <p>池内具体激活哪个房间点位，由游戏内昼夜周期（<code>WeatherEffect</code>）的随机种子决定；在尚未采集时，若游戏内昼夜切换至下一周期，点位位置可能按种子轮换到同池其他房间。完成任意 1 个点位交互后，该子区域对应的这个池即进入当日冷却，于次日 <strong>凌晨 04:00（<code>CrossDayHour = 4</code>）</strong> 重置可采集次数。</p>
              </article>

              <article class="hidden-rule-card hidden-rule-card--wide">
                <div class="hidden-rule-card__head">
                  <span class="rule-badge rule-badge--nest">每日轮换</span>
                  <h4>魔物蛋巢</h4>
                </div>
                <p><strong>机制属性</strong>：<code>每日 04:00 重置次数 (crossDay: 1)</code> · <code>双房间对半轮换 (caijiSeed)</code> · <code>消耗 1 体力 (collect_white)</code></p>
                <p>大地图野外蛋巢按组分布在各探索区域，每组包含 <strong>2 个</strong>候选房间，各自占据 <strong>50%</strong> 区间，按游戏内昼夜周期（<code>WeatherEffect</code>）的随机种子激活其中 1 个（若一处未见，可在同组另一个候选房间找到）；每次采集必出 <strong>1 颗</strong>对应章节魔物蛋，另有 <strong>2%</strong> 概率额外掉落 <strong>1 颗稀有蛋</strong>。采后该组进入冷却，各组独立计次，于次日 <strong>凌晨 04:00（<code>CrossDayHour = 4</code>）</strong> 重置。</p>
              </article>
            </div>
          </UiSection>
        </div>
        <UiEmptyState v-else-if="currentHiddenType === 'rules'" text="未找到匹配的刷新机制说明" />
      </template>

      <!-- 育室槽位消耗 -->
      <template v-else-if="currentMainCat === 'slot_cost'">
        <div class="reward-list-container">
          <!--
            搜索关键词：`金币` 保留为同义词，因为这一列用的是 ke（氪金）图标，
            旧文案曾误写「金币扩建」，部分用户可能仍按「金币」搜索。
          -->
          <UiListRow
            v-if="slotCosts && matchesRewardQuery(slotCosts, '培育室 槽位 扩建 扩张 消耗 费用 银币 氪金 金币 冒险等级')"
            class="slot-cost-row"
          >
            <div class="slot-cost-title">培育室槽位扩建消耗</div>

            <div class="slot-costs-grid-layout">
              <!-- 银币扩建 -->
              <div class="slot-column-card">
                <h4 class="slot-column-title">
                  <img :src="getImageUrl(REWARD_MODE_INFO.money.icon)" class="slot-title-icon" alt="" />
                  <span>银币扩建</span>
                </h4>
                <div class="slot-cost-list-item" v-for="(item, idx) in slotCosts.petSlotMoney" :key="idx">
                  <span class="slot-times-label">第 {{ idx + 1 }} 次扩建</span>
                  <span class="slot-level-req">需要冒险等级 {{ item.level }}</span>
                  <div class="slot-cost-badge">
                    <img :src="getImageUrl(REWARD_MODE_INFO.money.icon)" class="mini-coin-icon" />
                    <span>×{{ item.value }}</span>
                  </div>
                </div>
              </div>

              <!-- 氪金扩建 -->
              <div class="slot-column-card">
                <h4 class="slot-column-title">
                  <img :src="getImageUrl(REWARD_MODE_INFO.ke.icon)" class="slot-title-icon" alt="" />
                  <span>氪金扩建</span>
                </h4>
                <div class="slot-cost-list-item" v-for="(item, idx) in slotCosts.petSlotKe" :key="idx">
                  <span class="slot-times-label">第 {{ idx + 1 }} 次扩建</span>
                  <span class="slot-level-req">需要冒险等级 {{ item.level }}</span>
                  <div class="slot-cost-badge">
                    <img :src="getImageUrl(REWARD_MODE_INFO.ke.icon)" class="mini-coin-icon" />
                    <span>×{{ item.value }}</span>
                  </div>
                </div>
              </div>
            </div>
          </UiListRow>
          <UiEmptyState v-else :text="slotCosts ? '未找到匹配的育室槽位数据' : '暂无育室槽位数据'" />
        </div>
      </template>

      <template v-else>
        <UiEmptyState text="该板块奖励数据暂未开放，敬请期待..." />
      </template>
    </div>

    <UiBackToTop scroll-container="#rewardsScroll" />

    <!-- 点位预览图全屏查看（与 B 站评论区同款：黑底、无边框、按视口 contain、不滚动） -->
    <UiImageLightbox
      v-model:visible="prevImgModal.visible"
      :src="prevImgModal.url"
      alt="点位预览大图"
      @close="closePrevImg"
    />
  </div>
</template>

<script setup>
import { ref, shallowRef, onMounted, watch, nextTick, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  UiCollectionToggle,
  UiEmptyState,
  UiFilterPill,
  UiFilterRow,
  UiListRow,
  UiListPanel,
  UiCompactShopGrid,
  UiRewardCard,
  UiImageLightbox,
  UiSection,
  UiFilterPanel, UiSearchInput,
  UiBackToTop
} from '../components/ui/index.js'
import UiVirtualGrid from '../components/ui/UiVirtualGrid.vue'
import { fetchWithFallback } from '../utils/request.js'
import { getCachedItem, fetchItemListData } from '../utils/itemParser'
import { getImageUrl } from '../utils/env'
import { isBlacklisted } from '../config/blacklist.js'
import { REWARD_MODE_INFO } from '../utils/gameMappings'
import { resolveScrollTarget } from '../utils/scrollTarget.js'
import { useAppStateStore } from '../stores/appState.js'

const props = defineProps({
  fixedCategory: { type: String, default: '' }
})
const isFixedCategory = computed(() => Boolean(props.fixedCategory))

const route = useRoute()
const router = useRouter()
const appStateStore = useAppStateStore()
const loading = ref(true)
const pvpRewards = ref(null)

const mainCategories = [
  { id: 'pvp', name: '挑战赛' },
  { id: 'hidden', name: '被隐藏的物品' },
  { id: 'slot_cost', name: '培育室槽位扩建消耗' }
]
const visibleMainCategories = computed(() => (
  props.fixedCategory === 'slot_cost'
    ? [{ id: 'slot_cost', name: '培育室槽位扩建消耗' }]
    : mainCategories
))
const resolveMainCategory = value => {
  if (props.fixedCategory) return props.fixedCategory
  if (value === 'combat_rules' || value === 'ph3') return 'pvp'
  return mainCategories.some(cat => cat.id === value) ? value : 'pvp'
}
const currentMainCat = ref(resolveMainCategory(route.query.tab))
const hasSectionData = computed(() => {
  if (currentMainCat.value === 'pvp') return Boolean(pvpRewards.value)
  if (currentMainCat.value === 'hidden') return true
  if (currentMainCat.value === 'slot_cost') return true
  return Boolean(pvpRewards.value)
})

const pvpSubCategories = [
  { id: 'exchange', name: '兑换奖励' },
  { id: 'tier', name: '段位奖励' },
  { id: 'rank', name: '排名奖励' },
  { id: 'battle', name: '战斗结算' },
  { id: 'rules', name: '赛事规则' }
]
const currentSubCat = ref('exchange')
const currentExchangeCat = ref('s1')
const routeTabsReady = ref(false)
const searchQuery = ref(typeof route.query.q === 'string' ? route.query.q : '')

const hiddenRewardsData = shallowRef([])
const hiddenTypeOptions = [
  { id: 'all', name: '全部' },
  { id: 'hidden', name: '被隐藏的物品' },
  { id: 'encounter', name: '驻足聆听 / 偶遇事件' },
  { id: 'nest', name: '魔物蛋巢' },
  { id: 'rules', name: '刷新机制' }
]
const currentHiddenType = ref('all')
const currentHiddenCat = ref('')
const currentHiddenStatus = ref('all')
const currentEncounterKind = ref('all')
const slotCosts = ref(null)

const isEncounterReward = group => group.sourceLabel === '偶遇' || group.collectId?.startsWith('oy_') || group.collectId?.startsWith('lt_')
const isNestReward = group => group.sourceLabel === '魔物蛋' || group.collectId?.includes('yeWaiPet')
const isNonCollectibleReward = group => isEncounterReward(group) || isNestReward(group)
const isListeningReward = group => group.collectId?.startsWith('lt_') || group.collectName === '驻足聆听'
const isRandomEncounterReward = group => group.collectId?.startsWith('oy_') || group.collectName === '偶遇事件'

const filteredHiddenRewardsByType = computed(() => {
  if (currentHiddenType.value === 'hidden') {
    return hiddenRewardsData.value.filter(h => !isNonCollectibleReward(h))
  }
  if (currentHiddenType.value === 'encounter') {
    const encounters = hiddenRewardsData.value.filter(isEncounterReward)
    if (currentEncounterKind.value === 'listening') return encounters.filter(isListeningReward)
    if (currentEncounterKind.value === 'encounter') return encounters.filter(isRandomEncounterReward)
    return encounters
  }
  if (currentHiddenType.value === 'nest') {
    return hiddenRewardsData.value.filter(isNestReward)
  }
  return hiddenRewardsData.value
})

const encounterKindOptions = [
  { value: 'all', label: '全部' },
  { value: 'listening', label: '驻足聆听' },
  { value: 'encounter', label: '偶遇事件' }
]

const hiddenStatusOptions = [
  { value: 'all', label: '全部' },
  { value: 'collected', label: '已收集' },
  { value: 'uncollected', label: '未收集' }
]

const hiddenMapCategories = computed(() => {
  const maps = new Set(filteredHiddenRewardsByType.value.map(h => h.bigMapName))
  return Array.from(maps)
})

const hiddenMapOptions = computed(() => [
  { value: 'all', label: '全部' },
  ...hiddenMapCategories.value.map(mapName => ({ value: mapName, label: mapName }))
])

const mapHiddenRewards = computed(() => {
  const base = filteredHiddenRewardsByType.value
  if (currentHiddenCat.value === 'all') return base
  return base.filter(h => h.bigMapName === currentHiddenCat.value)
})

const groupedHiddenRewards = computed(() => {
  let groups = mapHiddenRewards.value
  if (currentHiddenType.value !== 'encounter' && currentHiddenType.value !== 'nest') {
    if (currentHiddenStatus.value === 'collected') groups = groups.filter(g => !isNonCollectibleReward(g) && isHiddenCollected(g))
    if (currentHiddenStatus.value === 'uncollected') groups = groups.filter(group => !isNonCollectibleReward(group) && !isHiddenCollected(group))
  }
  return groups.filter(group => matchesRewardQuery(group))
})

watch([currentHiddenType, currentEncounterKind], ([newType]) => {
  if (newType !== 'rules' && currentHiddenCat.value !== 'all' && !hiddenMapCategories.value.includes(currentHiddenCat.value)) {
    currentHiddenCat.value = 'all'
  }
})

const hiddenRulesSearchData = {
  title: '被隐藏的物品 场景宝箱 书籍 驻足聆听 偶遇事件 魔物蛋巢 刷新机制 探索规则 自由探索',
  content: '一次性收集 collectOnce 每日 04:00 重置 crossDay CrossDayHour 子区域分池轮换 caijiSeed lt_pool oy_pool WeatherEffect 昼夜周期 随机轮换 候选房间 冷却 魔物蛋巢 野外 体力 collect_white 魔物蛋 稀有蛋'
}

const hiddenVirtualGrid = ref(null)
const hiddenItemKey = group => group.id || group.roomId

const hiddenProgressId = group => {
  const relationId = [group.roomId, group.collectId, group.rewardId].filter(Boolean).join('|')
  return relationId || group.id || group.roomId
}

const collectedHiddenIdSet = computed(() => new Set(
  Array.isArray(appStateStore.collectedHiddenRewardIds) ? appStateStore.collectedHiddenRewardIds : []
))

const isHiddenCollected = group => collectedHiddenIdSet.value.has(hiddenProgressId(group))

const hiddenRewardCardsMap = computed(() => {
  trackItemData()
  const map = new Map()
  for (const group of hiddenRewardsData.value) {
    const cards = []
    for (const [gIdx, grp] of (group.rewardItems || []).entries()) {
      for (const [rIdx, rule] of (grp.rules || []).entries()) {
        const cached = getCachedItem(rule.typeId) || {}
        const min = rule.min !== undefined ? rule.min : (rule.num !== undefined ? rule.num : undefined)
        const max = rule.max !== undefined ? rule.max : (rule.num !== undefined ? rule.num : undefined)
        const hasProb = grp.kind === 'random' && rule.actualProb < 1
        cards.push({
          key: `${grp.typeId || gIdx}-${rIdx}-${rule.typeId}`,
          typeId: rule.typeId,
          rule: {
            targetName: cached.name || rule.typeId,
            targetImg: getIcon(rule.typeId),
            targetQuality: cached.quality || 1,
            min,
            max,
            num: rule.num,
            actualProb: hasProb ? rule.actualProb : undefined,
            probText: hasProb
              ? (grp.rules.length > 1 ? `随机其一 (${Math.round(rule.actualProb * 100)}%)` : `概率 ${Math.round(rule.actualProb * 100)}%`)
              : undefined,
            typeId: rule.typeId
          }
        })
      }
    }
    map.set(hiddenItemKey(group), cards)
  }
  return map
})

const getHiddenRewardCards = group => hiddenRewardCardsMap.value.get(hiddenItemKey(group)) || []

const toggleHiddenCollected = group => {
  appStateStore.toggleHiddenRewardCollected(hiddenProgressId(group))
}

const hiddenCollectibleTotal = computed(() => {
  return mapHiddenRewards.value.filter(h => !isNonCollectibleReward(h)).length
})

const hiddenCollectedCount = computed(() => {
  return mapHiddenRewards.value.filter(h => !isNonCollectibleReward(h) && isHiddenCollected(h)).length
})

const queryText = value => {
  const resolved = Array.isArray(value) ? value[0] : value
  return typeof resolved === 'string' ? resolved : ''
}

/**
 * 物品表按需加载完成前后的响应式触发器。
 * `getCachedItem` 读的是 itemParser 的模块级缓存（非响应式），
 * 下面三个消费函数必须先触摸本 ref，物品到达后使用它们的计算属性才会重算。
 */
const trackItemData = () => itemDataVersion.value

const rewardSearchText = value => {
  trackItemData()
  const parts = []
  const visit = entry => {
    if (entry === null || entry === undefined) return
    if (Array.isArray(entry)) {
      entry.forEach(visit)
      return
    }
    if (typeof entry === 'object') {
      if (entry.typeId) {
        const item = getCachedItem(entry.typeId)
        if (item?.name) parts.push(item.name)
      }
      Object.values(entry).forEach(visit)
      return
    }
    parts.push(String(entry))
  }
  visit(value)
  return parts.join(' ').toLowerCase()
}

const matchesRewardQuery = (value, extra = '') => {
  const query = searchQuery.value.trim().toLowerCase()
  return !query || `${extra} ${rewardSearchText(value)}`.toLowerCase().includes(query)
}

const filteredPvpExchanges = computed(() =>
  (pvpRewards.value?.exchange?.[currentExchangeCat.value] || []).filter(exchange => matchesRewardQuery(exchange, pvpExchangeTitle(exchange)))
)
const pvpCompactShopItems = computed(() => {
  trackItemData()
  return filteredPvpExchanges.value.map(ex => {
    const reward = flattenPvpItems(ex.rewardItems)[0]
    const cachedReward = reward?.typeId ? getCachedItem(reward.typeId) : null
    const costs = flattenPvpItems(ex.consumeItems).map(c => ({
      id: c.typeId,
      name: c.name,
      iconUrl: c.icon,
      num: c.num
    }))
    return {
      id: ex.id,
      domId: `pvpExchange-${ex.id}`,
      name: reward?.name || '兑换物品',
      limitText: pvpLimitText(ex.limitCondition),
      limitNum: ex.limitCondition?.num,
      rewardItem: reward ? {
        id: reward.typeId,
        name: reward.name,
        icon: cachedReward?.img || '',
        quality: reward.quality,
        num: reward.num
      } : null,
      costs
    }
  })
})
const filteredPvpTiers = computed(() =>
  [...(pvpRewards.value?.tier || [])].reverse().filter(tier => matchesRewardQuery(tier, tier.name))
)
const filteredPvpRanks = computed(() =>
  (pvpRewards.value?.rank || []).filter(rank => matchesRewardQuery(rank, `${rank.start} ${rank.end} 排名`))
)
const hasFilteredBattleRewards = computed(() =>
  (pvpRewards.value?.battle?.win && matchesRewardQuery(pvpRewards.value.battle.win, '战斗胜利'))
  || (pvpRewards.value?.battle?.fail && matchesRewardQuery(pvpRewards.value.battle.fail, '战斗失败 不获得积分'))
)

const applyTabsFromRoute = () => {
  searchQuery.value = queryText(route.query.q)

  const requestedMain = queryText(route.query.tab)
  currentMainCat.value = resolveMainCategory(requestedMain)

  if (currentMainCat.value === 'pvp') {
    const requestedSub = queryText(route.query.sub)
    currentSubCat.value = pvpSubCategories.some(cat => cat.id === requestedSub) ? requestedSub : 'exchange'

    if (currentSubCat.value === 'exchange') {
      const exchangeCategories = Object.keys(pvpRewards.value?.exchange || {})
      const requestedSeason = queryText(route.query.season)
      currentExchangeCat.value = exchangeCategories.includes(requestedSeason)
        ? requestedSeason
        : (exchangeCategories[0] || '')
    }
  } else if (currentMainCat.value === 'hidden') {
    const requestedType = queryText(route.query.type)
    currentHiddenType.value = hiddenTypeOptions.some(opt => opt.id === requestedType)
      ? requestedType
      : 'all'
    const requestedMap = queryText(route.query.map)
    currentHiddenCat.value = requestedMap === 'all' || hiddenMapCategories.value.includes(requestedMap)
      ? requestedMap
      : 'all'
    const requestedStatus = queryText(route.query.status)
    currentHiddenStatus.value = hiddenStatusOptions.some(status => status.value === requestedStatus)
      ? requestedStatus
      : 'all'
    const requestedKind = queryText(route.query.kind)
    currentEncounterKind.value = encounterKindOptions.some(kind => kind.value === requestedKind)
      ? requestedKind
      : 'all'
  }
}

const syncTabsToRoute = async () => {
  if (!routeTabsReady.value) return

  const query = { ...route.query }
  if (isFixedCategory.value) {
    delete query.tab
  } else {
    query.tab = currentMainCat.value
  }
  delete query.sub
  delete query.season
  delete query.type
  delete query.map
  delete query.status
  delete query.kind
  delete query.q

  if (currentMainCat.value === 'pvp') {
    query.sub = currentSubCat.value
    if (currentSubCat.value === 'exchange' && currentExchangeCat.value) {
      query.season = currentExchangeCat.value
    }
  } else if (currentMainCat.value === 'hidden') {
    if (currentHiddenType.value && currentHiddenType.value !== 'all') {
      query.type = currentHiddenType.value
    }
    if (currentHiddenType.value !== 'rules' && currentHiddenCat.value) {
      query.map = currentHiddenCat.value
      if (currentHiddenType.value === 'encounter') {
        if (currentEncounterKind.value && currentEncounterKind.value !== 'all') {
          query.kind = currentEncounterKind.value
        }
      } else if (currentHiddenType.value !== 'nest') {
        query.status = currentHiddenStatus.value
      }
    }
  }
  if (searchQuery.value.trim()) query.q = searchQuery.value.trim()

  const currentQuery = route.query
  const keys = new Set([...Object.keys(currentQuery), ...Object.keys(query)])
  const unchanged = [...keys].every(key => queryText(currentQuery[key]) === queryText(query[key]))
  if (!unchanged) await router.replace({ query })
}

onMounted(async () => {
  const fixed = props.fixedCategory
  const needPvp = !fixed || fixed === 'pvp'
  const needHidden = !fixed || fixed === 'hidden'
  const needSlotCost = !fixed || fixed === 'slot_cost'

  const [pvpRes, hiddenRes, slotCostRes] = await Promise.all([
    needPvp
      ? fetchWithFallback('data/parsed/parsed-pvp.json').catch(e => {
        console.error('Failed to load parsed/parsed-pvp.json', e)
        return null
      })
      : Promise.resolve(null),
    needHidden
      ? fetchWithFallback('data/parsed/parsed-hidden.json').catch(e => {
        console.error('Failed to load parsed-hidden.json', e)
        return null
      })
      : Promise.resolve(null),
    needSlotCost
      ? fetchWithFallback('data/parsed/petSetting.json').catch(e => {
        console.error('Failed to load petSetting for slotCosts', e)
        return null
      })
      : Promise.resolve(null)
  ])

  if (pvpRes) {
    pvpRewards.value = pvpRes
    if (pvpRes.exchange) {
      const keys = Object.keys(pvpRes.exchange)
      if (keys.length > 0) currentExchangeCat.value = keys[0]
    }
  }

  if (hiddenRes) {
    hiddenRewardsData.value = hiddenRes.filter(h => !isBlacklisted({
      name: `${h.bigMapName} ${h.areaName} ${h.roomName} ${h.collectName || ''}`
    }))
    if (hiddenRewardsData.value.length > 0) {
      currentHiddenCat.value = 'all'
    }
  }

  if (slotCostRes) {
    slotCosts.value = slotCostRes
  }

  applyTabsFromRoute()
  routeTabsReady.value = true
  await syncTabsToRoute()
  loading.value = false
  setTimeout(() => scrollToTarget(), 300)

  // 物品表（2.4MB）只服务奖励卡上的物品名与图标，不阻塞页面装配：
  // 上面渲染完成后按需加载，到达时 targetName/targetImg 由计算属性自行重算。
  ensureItemData()
})

/**
 * 奖励卡的 targetName / targetQuality / targetImg 依赖 `getCachedItem` / `getIcon` 背后的物品表。
 * 该表体积远大于本页自身的两张小表，因此不放进 onMounted 的等待链：先让页面可读，
 * 再按需加载。
 */
let itemDataPromise = null
const itemDataVersion = ref(0)
const ITEM_CONSUMING_CATS = new Set(['pvp', 'hidden'])
const needsItemData = () => ITEM_CONSUMING_CATS.has(currentMainCat.value)

const ensureItemData = () => {
  if (!needsItemData() || itemDataPromise) return itemDataPromise
  itemDataPromise = fetchItemListData()
    .then(() => { itemDataVersion.value += 1 })
    .catch(err => {
      console.error('Failed to load item data for RewardsView', err)
      itemDataPromise = null
    })
  return itemDataPromise
}

// 页签切到真正消费物品表的分支时再补加载
watch([currentMainCat, currentSubCat], ensureItemData)

const waitForRenderableTarget = async (element, timeout = 1500) => {
  const startedAt = performance.now()
  while (performance.now() - startedAt < timeout) {
    const page = element.closest('.page-view-container')
    if (element.isConnected && element.getBoundingClientRect().height > 0 && (!page || getComputedStyle(page).display !== 'none')) return true
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  return false
}

const alignTargetInViewport = element => {
  const scrollTarget = resolveScrollTarget('#rewardsScroll')
  if (scrollTarget === window) {
    const top = window.scrollY + element.getBoundingClientRect().top - (window.innerHeight - element.offsetHeight) / 2
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
    return
  }

  const targetRect = element.getBoundingClientRect()
  const rootRect = scrollTarget.getBoundingClientRect()
  const top = scrollTarget.scrollTop + targetRect.top - rootRect.top - (scrollTarget.clientHeight - targetRect.height) / 2
  scrollTarget.scrollTo({ top: Math.max(0, top), behavior: 'auto' })
}

const scrollToTarget = async () => {
  const { id } = route.query
  if (!id) return

  let targetId = ''
  if (String(id).startsWith('hidden-')) {
    if (!isFixedCategory.value) currentMainCat.value = 'hidden'
    currentHiddenStatus.value = 'all'
    if (currentHiddenType.value === 'rules') {
      currentHiddenType.value = 'all'
    }
    targetId = id
    // id 可能是唯一条目 id（roomId-摘要）或旧 roomId；匹配时按 id 优先，缺失再回退 roomId。
    const rawKey = id.replace('hidden-', '')
    const rewardGroup = hiddenRewardsData.value.find(h => h.id === rawKey || h.roomId === rawKey)
    if (rewardGroup) {
      currentHiddenCat.value = rewardGroup.bigMapName
      if (currentHiddenType.value !== 'all') {
        const resolvedType = isEncounterReward(rewardGroup)
          ? 'encounter'
          : (isNestReward(rewardGroup) ? 'nest' : 'hidden')
        if (currentHiddenType.value !== resolvedType) currentHiddenType.value = resolvedType
      }
      currentEncounterKind.value = 'all'
    }
  } else {
    if (!isFixedCategory.value) currentMainCat.value = 'pvp'
    if (String(id).startsWith('pvpExchange')) {
      currentSubCat.value = 'exchange'
      targetId = `pvpExchange-${id}`
    } else if (String(id).match(/^\d+$/) && pvpRewards.value?.tier?.find(t => t.id === id)) {
      currentSubCat.value = 'tier'
      targetId = `tier-${id}`
    } else if (String(id).startsWith('pvpRank')) {
      currentSubCat.value = 'rank'
      targetId = `rank-${id}`
    } else if (id === 'pvpWin' || id === 'pvpFailure' || id === 'battle') {
      currentSubCat.value = 'battle'
      if (id === 'pvpWin') targetId = 'battle-win'
      if (id === 'pvpFailure') targetId = 'battle-fail'
    }
  }

  await nextTick()
  if (!targetId) return

  if (String(id).startsWith('hidden-')) {
    await nextTick()
    const rawKey = String(id).replace('hidden-', '')
    const targetIndex = groupedHiddenRewards.value.findIndex(
      h => `hidden-${hiddenItemKey(h)}` === targetId || h.id === rawKey || h.roomId === rawKey
    )
    if (targetIndex >= 0 && hiddenVirtualGrid.value?.scrollToItem) {
      await hiddenVirtualGrid.value.scrollToItem(targetIndex, { align: 'center' })
      await nextTick()
    }
  }

  const el = document.getElementById(targetId)
  if (!el || !await waitForRenderableTarget(el)) return

  el.classList.add('highlight-section')
  // 路由弹窗退场和懒加载图片都可能在首次定位后改变布局，短时间内复核并校正落点。
  for (const delay of [0, 120, 280, 520]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay))
    if (route.query.id !== id || !el.isConnected) break
    alignTargetInViewport(el)
  }
  setTimeout(() => el.classList.remove('highlight-section'), 2000)

  // 定位参数是一次性导航指令，消费后移除，避免关闭物品详情时再次触发相同定位。
  if (route.query.id === id) {
    const query = { ...route.query }
    delete query.id
    await router.replace({ query })
  }
}

watch(() => route.query.id, () => {
  if (!loading.value) {
    setTimeout(scrollToTarget, 100)
  }
})

watch(
  () => [route.query.tab, route.query.sub, route.query.season, route.query.type, route.query.map, route.query.status, route.query.kind, route.query.q],
  () => {
    if (routeTabsReady.value) applyTabsFromRoute()
  }
)

watch(
  [currentMainCat, currentSubCat, currentExchangeCat, currentHiddenType, currentHiddenCat, currentHiddenStatus, currentEncounterKind, searchQuery],
  () => syncTabsToRoute()
)

const getIcon = (typeId) => {
  trackItemData()
  const item = getCachedItem(typeId)
  if (item && item.img) {
    return getImageUrl(`/Common_ItemIcon/${item.img}.webp`)
  }
  // 兜底用项目通用占位图（此前写的 /ui/default_item.svg 在仓库中从未存在，属长期 404）
  return getImageUrl('/ui/visibility-off.svg')
}

const getTierBand = (tier) => {
  const name = tier?.name || ''
  if (name.includes('灰羽')) return '1'
  if (name.includes('黑羽')) return '2'
  if (name.includes('青翎')) return '3'
  if (name.includes('蓝翎')) return '4'
  if (name.includes('赤翎')) return '5'
  if (name.includes('白翼')) return '6'
  const id = Number(tier?.id || tier?.typeOrder) || 1
  return id <= 4 ? '1' : id <= 8 ? '2' : id <= 12 ? '3' : id <= 16 ? '4' : id <= 20 ? '5' : '6'
}

const getTierIcon = (tier) => {
  const img = tier?.img || getTierBand(tier)
  return getImageUrl(`/PvpPanel_Atlas/arena_dan_${img}_s.webp`)
}

const flattenPvpItems = (groups = []) => {
  trackItemData()
  const items = []
  for (const group of groups || []) {
    const rules = group?.rules || [group]
    for (const rule of rules) {
      const typeId = rule?.typeId || group?.typeId
      if (!typeId) continue
      const item = getCachedItem(typeId) || {}
      const num = rule?.num ?? group?.num ?? rule?.min ?? rule?.max ?? 1
      items.push({
        typeId,
        num,
        name: item.name || typeId,
        icon: getIcon(typeId),
        quality: item.quality || 1
      })
    }
  }
  return items
}

const pvpExchangeTitle = (exchange) => {
  const firstReward = flattenPvpItems(exchange?.rewardItems)[0]
  return firstReward?.name || '兑换物品'
}

const pvpLimitText = (limit) => {
  if (!limit) return ''
  return limit.num ? `限购 ${limit.num} 次` : '限购'
}

const ruleLines = text => String(text || '')
  .split(/\r?\n/)
  .map(line => line.trim().replace(/^·\s*/, ''))
  .filter(Boolean)

const openItem = (typeId) => {
  const item = getCachedItem(typeId)
  if (item) {
    router.push({ query: { ...route.query, itemId: typeId } })
  }
}

// 点位预览图查看（全屏遮罩）
const prevImgModal = ref({ visible: false, url: '' })
const openPrevImg = (url) => {
  prevImgModal.value = { visible: true, url: getImageUrl(url) }
}
const closePrevImg = () => {
  prevImgModal.value.visible = false
}

</script>

<style scoped>
/* 筛选区（半透明羊皮纸面板） */
.rewards-filter-sticky {
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.control-row-1, .control-row-2, .control-row-3 {
  width: 100%;
}

.hidden-count {
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
}

.hidden-count__divider {
  padding: 0 4px;
  color: var(--border-strong);
}

/* 主内容滚动区 */
.rewards-content {
  flex: 1;
  overflow-y: auto;
  padding: 2px 0 14px 0;
  box-sizing: border-box;
  min-height: 0;
}

/* 挑战赛板块与「被隐藏物品刷新机制」统一使用 #efe2c4 底色 + --paper-soft 卡片层级 */
.rewards-content.paper-panel {
  background: var(--modal-bg, #efe2c4);
  padding: 14px;
}

.dark-mode .rewards-content.paper-panel,
.dark-theme .rewards-content.paper-panel {
  background: var(--modal-bg, #261b12);
}

.rewards-content.paper-panel.is-pvp-panel {
  --pvp-th-bg: rgba(143, 115, 81, 0.14);
  --pvp-row-even: rgba(143, 115, 81, 0.05);
  --pvp-mode-bg: rgba(143, 115, 81, 0.14);
}

.dark-mode .rewards-content.paper-panel.is-pvp-panel,
.dark-theme .rewards-content.paper-panel.is-pvp-panel {
  --pvp-th-bg: rgba(0, 0, 0, 0.24);
  --pvp-row-even: rgba(24, 17, 11, 0.35);
  --pvp-mode-bg: rgba(127, 174, 169, 0.16);
}

/* 排名/段位/战斗结算奖励：表头和列表无缝贴合外层 paper-panel 边框，消除顶部阴影缝隙与两侧留白 */
.rewards-content.is-rank-tab {
  padding: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

@media (min-width: 1025px) {
  .rewards-content.paper-panel {
    flex: 1 0 auto !important;
  }
}

.rewards-content.is-rank-tab .hidden-virtual-grid {
  flex: 1 1 auto;
  min-height: 0;
}

.hidden-virtual-grid :deep(.ui-card-grid) {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  align-content: start;
  padding-bottom: 8px;
}

.reward-list-container {
  gap: 0;
  padding-bottom: 0;
}

.hidden-virtual-grid {
  flex: 1 1 auto;
  min-height: 0;
}

.hidden-virtual-grid :deep(.ui-card-grid) {
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  align-content: start;
  padding-bottom: 8px;
}

.reward-list-container {
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 8px;
}

.th-rank {
  width: 156px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.th-reward {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding-left: 12px;
}

@media (max-width: 640px) {
  .rewards-content {
    padding-bottom: calc(88px + var(--safe-bottom, 0px));
  }

  .th-rank {
    width: 116px;
  }

  .th-reward {
    padding-left: 8px;
  }
}

.pvp-rules-container {
  width: 100%;
  padding: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pvp-rule-copy {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 8px;
  box-shadow: 0 2px 5px rgba(62, 42, 20, 0.05);
}

.pvp-rule-copy p {
  position: relative;
  margin: 0;
  padding-left: 16px;
  color: var(--text-main);
  font-size: 13.5px;
  line-height: 1.7;
}

.pvp-rule-copy p::before {
  content: '';
  position: absolute;
  top: 0.65em;
  left: 2px;
  width: 6px;
  height: 6px;
  background: var(--accent-ink);
  transform: rotate(45deg);
}

.pvp-purchase-rule {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: 10px;
  padding: 10px 14px;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-left: 3px solid var(--accent-ink);
  border-radius: 6px;
  color: var(--text-muted);
  font-size: 13px;
  font-weight: 600;
}

.pvp-purchase-rule strong {
  color: var(--text-main);
  font-weight: 700;
  text-align: right;
}

.pvp-area-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.pvp-area-rule {
  min-width: 0;
  padding: 12px 14px;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 8px;
  box-shadow: 0 2px 5px rgba(62, 42, 20, 0.05);
}

.pvp-area-rule__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 7px;
  margin-bottom: 8px;
  border-bottom: 1px dashed var(--border-faint);
}

.pvp-area-rule h4 {
  margin: 0;
  color: var(--text-main);
  font-size: 14.5px;
}

.pvp-area-rule__head span {
  padding: 1px 7px;
  border-radius: 4px;
  background: var(--pvp-mode-bg, rgba(143, 115, 81, 0.14));
  color: var(--accent-ink);
  font-size: 11.5px;
  font-weight: 700;
  text-align: right;
  white-space: nowrap;
}

.pvp-area-rule p {
  margin: 0;
  color: var(--text-main);
  font-size: 13px;
  line-height: 1.65;
}

/* 被隐藏物品 / 偶遇事件：刷新机制与探索规则 */
.hidden-rules-container {
  width: 100%;
  padding: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hidden-rule-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 768px) {
  .hidden-rule-grid {
    grid-template-columns: 1fr;
    gap: 10px;
  }
}

.hidden-rule-card {
  min-width: 0;
  padding: 14px 16px;
  background: var(--paper-soft, #e9dcc3);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
}

.hidden-rule-card--wide {
  grid-column: 1 / -1;
}

.hidden-rule-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border-faint);
}

.hidden-rule-card__head h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
}

.rule-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  font-size: 12px;
  font-weight: 700;
  border-radius: 4px;
  background: rgba(122, 154, 153, 0.18);
  color: var(--accent-ink, #2d5a57);
  white-space: nowrap;
}

.rule-badge--once {
  background: rgba(184, 134, 11, 0.16);
  color: #8c6200;
}

.rule-badge--daily {
  background: rgba(30, 144, 255, 0.14);
  color: #1a5fb4;
}

.rule-badge--hide {
  background: rgba(147, 112, 219, 0.16);
  color: #6a3ab2;
}

.rule-badge--nest {
  background: rgba(46, 139, 87, 0.15);
  color: #216e43;
}

.dark-mode .rule-badge--once,
.dark-theme .rule-badge--once {
  background: rgba(235, 180, 60, 0.2);
  color: #f3ca6b;
}

.dark-mode .rule-badge--daily,
.dark-theme .rule-badge--daily {
  background: rgba(86, 176, 255, 0.2);
  color: #82c4fa;
}

.dark-mode .rule-badge--hide,
.dark-theme .rule-badge--hide {
  background: rgba(185, 130, 255, 0.2);
  color: #d0a8ff;
}

.dark-mode .rule-badge--nest {
  background: rgba(68, 178, 116, 0.2);
  color: #7ee0a8;
}

.hidden-rule-card p {
  margin: 0;
  color: var(--text-main);
  font-size: 13.5px;
  line-height: 1.7;
}

.hidden-rule-card p strong {
  color: var(--text-main);
}

.hidden-rule-card code {
  padding: 1px 5px;
  background: rgba(0, 0, 0, 0.05);
  border-radius: 3px;
  font-family: monospace;
  font-size: 12px;
  color: var(--text-main);
}

.dark-mode .hidden-rule-card code {
  background: rgba(255, 255, 255, 0.08);
}

/* 列布局 */
.row-left {
  display: flex;
  align-items: center;
  gap: 12px;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
}

.row-right {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: flex-end;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
}

.row-right.flex-start {
  justify-content: flex-start;
}

.row-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-muted);
  white-space: nowrap;
}

.row-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
  min-width: 80px;
}

:deep(.ui-list-panel__header) {
  padding: 8px 18px;
  background: var(--pvp-th-bg, rgba(143, 115, 81, 0.14));
  color: var(--text-main);
}

:deep(.ui-list-row.is-flush) {
  padding: 10px 18px;
}

:deep(.ui-list-row.is-flush:nth-child(even)) {
  background-color: var(--pvp-row-even, rgba(143, 115, 81, 0.06));
}

:deep(.ui-list-row.is-flush) .items-flex {
  gap: 10px;
}

:deep(.ui-list-row.is-flush) .ui-reward-card {
  padding: 6px 11px 6px 7px;
  gap: 9px;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(62, 42, 20, 0.07);
}

:deep(.ui-list-row.is-flush) .ui-reward-card:hover {
  border-color: var(--accent-bright);
  box-shadow: 0 3px 8px rgba(62, 42, 20, 0.13);
}

:deep(.ui-list-row.is-flush) .ui-reward-card__icon {
  width: 42px;
  height: 42px;
}

:deep(.ui-list-row.is-flush) .ui-reward-card__icon img {
  width: 34px;
  height: 34px;
}

:deep(.ui-list-row.is-flush) .ui-list-row__main {
  width: 156px;
}

:deep(.ui-list-row.is-flush) .row-left {
  width: 100%;
  justify-content: center;
  text-align: center;
}

:deep(.ui-list-row.is-flush) .row-title {
  min-width: 0;
  text-align: center;
  font-size: 15px;
  font-weight: 700;
}

:deep(.ui-list-row.is-flush) .ui-reward-card__name {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text-main);
}

:deep(.ui-list-row.is-flush) .ui-reward-card__qty {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-ink);
}

/* 段位铭牌：沿用 --paper-soft 羊皮纸底 + 3px 左侧阶梯色条与极轻染色，柔和统一不抢戏 */
.tier-cell {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 8px;
  width: 100%;
  padding: 6px 9px 6px 8px;
  border-radius: 7px;
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-left-width: 3px;
  box-shadow: 0 1px 3px rgba(62, 42, 20, 0.06);
  box-sizing: border-box;
}

.tier-cell.is-tier-1 {
  border-left-color: #8a7f70;
}

.tier-cell.is-tier-2 {
  border-left-color: #5b5349;
}

.tier-cell.is-tier-3 {
  border-left-color: #4f8474;
  background: linear-gradient(90deg, rgba(85, 138, 122, 0.12) 0%, var(--paper-soft) 55%);
}

.tier-cell.is-tier-4 {
  border-left-color: var(--q3-text, #1768a8);
  background: linear-gradient(90deg, rgba(63, 162, 255, 0.11) 0%, var(--paper-soft) 55%);
}

.tier-cell.is-tier-5 {
  border-left-color: #b4533c;
  background: linear-gradient(90deg, rgba(196, 84, 58, 0.11) 0%, var(--paper-soft) 55%);
}

.tier-cell.is-tier-6 {
  border-left-color: var(--q5-text, #b15d00);
  background: linear-gradient(90deg, rgba(255, 182, 77, 0.16) 0%, var(--paper-soft) 55%);
}

.tier-icon {
  width: 40px;
  height: 40px;
  object-fit: contain;
  flex-shrink: 0;
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.25));
}

.tier-info {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 3px;
  min-width: 0;
}

.tier-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  line-height: 1.2;
}

.tier-cell.is-tier-4 .tier-title { color: var(--q3-text); }
.tier-cell.is-tier-5 .tier-title { color: #a13d27; }
.tier-cell.is-tier-6 .tier-title { color: var(--q5-text); }

.dark-mode .tier-cell.is-tier-5 .tier-title { color: #f0957f; }

.tier-score-pill {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(143, 115, 81, 0.15);
  color: var(--text-muted);
  white-space: nowrap;
}

/* 排名区间标签：纯文本居中，去掉外框与底色避免表格内双层套框 */
.rank-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  padding: 4px 6px;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.3;
  white-space: nowrap;
  box-sizing: border-box;
  border: none;
  background: transparent;
  color: var(--text-main);
}

.battle-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  padding: 4px 6px;
  border: none;
  background: transparent;
  box-sizing: border-box;
}

.battle-cell .row-title {
  min-width: 0;
  font-size: 14px;
  font-weight: 700;
}

.win-title {
  color: var(--q2-text);
}

.fail-title {
  color: var(--danger);
}

.battle-score-pill {
  display: inline-block;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.2;
  padding: 2px 8px;
  border-radius: 10px;
  white-space: nowrap;
}

.battle-score-pill.battle-score--win {
  background: rgba(167, 192, 55, 0.2);
  color: var(--q2-text);
  border: 1px solid rgba(167, 192, 55, 0.35);
}

.battle-score-pill.battle-score--fail {
  background: rgba(139, 0, 0, 0.12);
  color: var(--danger);
  border: 1px solid rgba(139, 0, 0, 0.3);
}

.dark-mode .battle-score-pill.battle-score--win {
  background: rgba(167, 192, 55, 0.15);
  color: #a7c037;
  border-color: rgba(167, 192, 55, 0.35);
}

.dark-mode .battle-score-pill.battle-score--fail {
  background: rgba(210, 69, 69, 0.15);
  color: var(--danger);
  border-color: rgba(210, 69, 69, 0.35);
}

.empty-reward-text {
  color: var(--text-faint);
  font-size: 13px;
  font-style: italic;
  padding-left: 4px;
}

.items-flex {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.item-group {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.item-cards-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

/* 手机端：列表行纵向堆叠 */
@media (max-width: 640px) {
  .pvp-area-grid {
    grid-template-columns: 1fr;
  }

  .pvp-purchase-rule {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .pvp-purchase-rule strong {
    text-align: left;
  }

  .ui-list-row:not(.is-flush) {
    flex-direction: column;
    align-items: stretch;
  }
  .ui-list-row:not(.is-flush) :deep(.ui-list-row__right) {
    width: 100%;
    justify-content: flex-start;
  }

  /* 手机端：挑战赛列表行改为「标题行 + 全宽奖励卡行」纵向堆叠，避免左列挤占空间导致奖励卡折行失衡 */
  .rewards-content.is-rank-tab :deep(.ui-list-panel__header) {
    display: none;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    padding: 10px 12px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-list-row__main {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .row-left {
    justify-content: flex-start;
    text-align: left;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-list-row__right {
    width: 100%;
    padding-left: 0;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .items-flex {
    width: 100%;
    gap: 6px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .item-group {
    display: contents;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-reward-card {
    padding: 5px 8px 5px 5px;
    gap: 6px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-reward-card__icon {
    width: 32px;
    height: 32px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-reward-card__icon img {
    width: 26px;
    height: 26px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-reward-card__name {
    font-size: 12px;
  }

  .rewards-content.is-rank-tab :deep(.ui-list-row.is-flush) .ui-reward-card__qty {
    font-size: 11px;
  }

  .tier-cell {
    gap: 8px;
    padding: 5px 10px 5px 8px;
  }

  .tier-icon {
    width: 28px;
    height: 28px;
  }

  .tier-info {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    flex: 1;
    gap: 8px;
  }

  .tier-title {
    font-size: 13.5px;
  }

  .tier-score-pill {
    font-size: 11px;
    padding: 1px 7px;
  }

  .rank-badge {
    justify-content: flex-start;
    width: auto;
    padding: 0;
    font-size: 13.5px;
  }

  .battle-cell {
    flex-direction: row;
    justify-content: flex-start;
    width: auto;
    gap: 8px;
    padding: 0;
    border: none;
    background: transparent;
  }

  .battle-cell .row-title {
    font-size: 13.5px;
  }

  .battle-score-pill {
    font-size: 11px;
    padding: 1px 7px;
  }
}

/* 锚点高亮 */
.highlight-section {
  border-color: var(--gold) !important;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--gold) 72%, transparent) !important;
}

/* 被隐藏的物品 */
.hidden-list-row {
  background-color: var(--paper-soft) !important;
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
  transition: border-color 0.2s ease, background-color 0.2s ease, opacity 0.2s ease;
}

.hidden-list-row.is-collected {
  border-color: rgba(122, 154, 153, 0.6);
  background-color: var(--paper-hover, #dfd0b2) !important;
  opacity: 0.85;
}

.dark-mode .hidden-list-row {
  background-color: var(--paper-soft) !important;
  border-color: var(--border-soft);
}

.dark-mode .hidden-list-row.is-collected,
.dark-theme .hidden-list-row.is-collected {
  border-color: rgba(122, 154, 153, 0.5);
  background-color: #3b2d20 !important;
}

.hidden-row-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.hidden-row-head :deep(.ui-collection-toggle) {
  flex-shrink: 0;
}

.hidden-row-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main);
  min-width: 0;
}

.hidden-row-info {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
}

.collect-tip {
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-muted);
}

/* 隐藏点位来源类型标签（书籍 / 偶遇），场景宝箱为默认不显示标签 */
.source-label {
  display: inline-block;
  padding: 0 6px;
  font-size: 12px;
  line-height: 1.5;
  border-radius: 3px;
  color: var(--accent-ink, #7a4a1f);
  background: var(--accent-soft, rgba(160, 110, 50, 0.14));
}

.hidden-prev-img {
  display: block;
  width: 100%;
  max-width: 520px;
  aspect-ratio: 16 / 9;
  margin: 6px auto 0;
  border-radius: 4px;
  border: 1px solid var(--border-faint);
  cursor: zoom-in;
  object-fit: contain;
  background: rgba(217, 198, 166, 0.62);
}

/* 育室槽位消耗：对齐全站词条/挑战赛暖羊皮纸层级（--modal-bg 外卡 + --paper-soft 内栏） */
.slot-cost-row {
  background-color: var(--modal-bg, #efe2c4) !important;
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.dark-mode .slot-cost-row {
  background-color: var(--modal-bg, #261b12) !important;
  border-color: var(--border-soft);
}

.slot-cost-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--text-main);
  margin-bottom: 4px;
}

.slot-costs-grid-layout {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 16px;
  width: 100%;
}

@media (max-width: 720px) {
  .slot-costs-grid-layout {
    grid-template-columns: 1fr;
  }
}

.slot-column-card {
  background: var(--paper-soft);
  border: 1px solid var(--border-soft);
  border-radius: 6px;
  padding: 14px 16px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  min-width: 0;
}

.slot-column-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  margin: 0 0 12px;
  color: var(--text-main);
  border-bottom: 1px solid var(--border-soft);
  padding-bottom: 8px;
}

.slot-title-icon {
  width: 20px;
  height: 20px;
  object-fit: contain;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.15));
}

.slot-cost-list-item {
  display: grid;
  grid-template-columns: 72px 100px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  padding: 8px 4px;
  border-bottom: 1px solid rgba(143, 115, 81, 0.14);
  font-size: 13px;
  line-height: 1.6;
  border-radius: 4px;
  transition: background-color 0.15s ease;
}

.slot-cost-list-item:hover {
  background-color: rgba(143, 115, 81, 0.08);
}

.slot-cost-list-item:last-child {
  border-bottom: none;
}

.slot-times-label {
  color: var(--text-main);
  font-weight: 700;
  white-space: nowrap;
}

.slot-level-req {
  color: var(--accent-ink, #2f4a49);
  font-size: 11px;
  font-weight: 600;
  text-align: center;
  background: rgba(122, 154, 153, 0.16);
  border: 1px solid rgba(122, 154, 153, 0.32);
  padding: 2px 4px;
  border-radius: 4px;
  white-space: nowrap;
}

.slot-cost-badge {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  font-size: 13px;
}

.dark-mode .hidden-prev-img {
  background: rgba(35, 26, 17, 0.62);
}

.dark-mode .slot-column-card {
  background: var(--paper-soft);
  border-color: var(--border-soft);
}

.dark-mode .slot-level-req {
  background: rgba(122, 154, 153, 0.22);
  color: var(--accent-bright, #7a9a99);
  border-color: rgba(122, 154, 153, 0.45);
}

@media (max-width: 600px) {
  .slot-cost-list-item {
    grid-template-columns: 78px 106px minmax(0, 1fr);
    gap: 6px;
    padding: 7px 4px;
  }
}

.mini-coin-icon {
  width: 16px;
  height: 16px;
  object-fit: contain;
}

</style>
