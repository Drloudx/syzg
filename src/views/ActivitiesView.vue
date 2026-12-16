<template>
  <div class="page-view-container activities-page">
    <!-- 顶部筛选栏：搜索 + 分类筛选胶囊 + 计数 -->
    <UiFilterPanel class="filter-panel paper-panel">
      <template #search>
        <UiSearchInput
          v-model="searchQuery"
          placeholder="搜索活动名称、奖励物品或玩法说明…"
        />
      </template>

      <UiFilterRow label="分类：">
        <UiFilterPill :active="selectedCategory === 'all'" @click="selectedCategory = 'all'">
          全部 ({{ activities.length }})
        </UiFilterPill>
        <UiFilterPill
          v-for="cat in categoryOptions"
          :key="cat.value"
          :active="selectedCategory === cat.value"
          @click="selectedCategory = cat.value"
        >
          {{ cat.label }} ({{ cat.count }})
        </UiFilterPill>

        <template #right>
          <div class="collection-counter">
            共 <span class="count-num">{{ filteredActivities.length }}</span> 个活动
          </div>
        </template>
      </UiFilterRow>
    </UiFilterPanel>

    <UiEmptyState v-if="loading" type="loading" text="正在加载活动汇总..." />
    <UiEmptyState v-else-if="error" type="error" :text="error" @retry="loadData" />

    <!-- 不透明羊皮纸主展板：一行一个活动封面横幅卡 -->
    <div v-else id="activitiesScroll" class="activities-scroll paper-panel" data-main-scroll>
      <div v-if="filteredActivities.length" class="activities-list">
        <button
          v-for="act in filteredActivities"
          :key="act.id"
          type="button"
          class="activity-card"
          :class="`is-cat-${act.category}`"
          :aria-label="`查看活动详情：${act.name}`"
          @click="openDetail(act)"
        >
          <div class="activity-card__thumb">
            <img
              :src="getImageUrl(act.coverImage || act.bannerImage || act.icon)"
              :alt="act.name"
              loading="lazy"
              decoding="async"
              @error="handleImgError"
            />
          </div>

          <div class="activity-card__content">
            <div class="activity-card__head">
              <div class="activity-card__title-group">
                <span class="activity-card__cat-pill" :class="`is-${act.category}`">
                  <span class="activity-card__cat-gem" aria-hidden="true"></span>
                  <span>{{ act.categoryLabel }}</span>
                </span>
                <strong class="activity-card__name">{{ act.name }}</strong>
              </div>
              <span class="activity-card__enter" aria-hidden="true">详情 ›</span>
            </div>

            <div v-if="act.timeText" class="activity-card__meta">
              <span class="activity-time-chip" :class="{ 'is-permanent': isPermanentTime(act.timeText) }">
                <svg class="activity-time-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" />
                  <path d="M8 4.8V8.2L10.3 9.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="activity-time-text">{{ formatActivityTime(act.timeText) }}</span>
              </span>
            </div>

            <p class="activity-card__summary">{{ act.summary }}</p>

            <div v-if="act.previewRewards?.length" class="activity-card__rewards">
              <span
                v-for="(rew, rIdx) in act.previewRewards"
                :key="`${act.id}-rew-${rIdx}`"
                class="reward-chip"
                :class="`quality-border-${rew.quality || 1}`"
                :title="rew.name"
              >
                <img
                  v-if="rew.icon"
                  :src="getImageUrl(rew.icon)"
                  :alt="rew.name"
                  loading="lazy"
                  @error="handleImgError"
                />
                <span class="reward-chip__name">{{ rew.name }}</span>
                <span v-if="rew.min" class="reward-chip__qty">×{{ formatQty(rew) }}</span>
                <span v-else-if="rew.detail" class="reward-chip__qty">{{ rew.detail }}</span>
              </span>
            </div>
          </div>
        </button>
      </div>

      <UiEmptyState v-else text="没有符合条件的活动" />
    </div>

    <UiBackToTop scroll-container="#activitiesScroll" />

    <!-- 活动详情弹窗 -->
    <UiModal
      v-model:visible="detailVisible"
      :title="selectedActivity ? selectedActivity.name : '活动详情'"
      max-width="860px"
      scroll-id="activityModalScroll"
      :z-index="2000"
      @close="closeDetail"
    >
      <div v-if="selectedActivity" class="activity-modal-body">
        <!-- 紧凑双栏 Hero 头部：实机截图 + 标签/摘要/直达链接 -->
        <div
          class="activity-hero paper-panel-solid"
          :class="{ 'is-no-media': !selectedActivity.bannerImage }"
        >
          <button
            v-if="selectedActivity.bannerImage"
            type="button"
            class="activity-hero__media"
            title="点击查看大图"
            @click="openBannerLightbox(selectedActivity)"
          >
            <img
              :src="getImageUrl(selectedActivity.bannerImage)"
              :alt="selectedActivity.name"
              loading="lazy"
              @error="handleImgError"
            />
            <span class="banner-zoom-tip" aria-hidden="true">查看大图</span>
          </button>

          <div class="activity-hero__info">
            <div class="activity-modal-badges">
              <span class="activity-card__cat-pill" :class="`is-${selectedActivity.category}`">
                <span class="activity-card__cat-gem" aria-hidden="true"></span>
                <span>{{ selectedActivity.categoryLabel }}</span>
              </span>
              <UiTag v-if="selectedActivity.purchaseInfo" tone="gold">
                售价 {{ selectedActivity.purchaseInfo.priceText }}
              </UiTag>
              <UiTag v-for="stat in heroStats" :key="stat" tone="default">{{ stat }}</UiTag>
            </div>
            <div v-if="selectedActivity.timeText" class="activity-modal-time-row">
              <span class="activity-time-chip is-hero" :class="{ 'is-permanent': isPermanentTime(selectedActivity.timeText) }">
                <svg class="activity-time-icon" viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" aria-hidden="true">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" />
                  <path d="M8 4.8V8.2L10.3 9.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                <span class="activity-time-text">{{ formatActivityTime(selectedActivity.timeText) }}</span>
              </span>
            </div>
            <p v-if="selectedActivity.detailText || selectedActivity.summary" class="activity-modal-desc">
              {{ selectedActivity.detailText || selectedActivity.summary }}
            </p>
            <div v-if="heroLinks.length" class="activity-modal-links">
              <UiButton
                v-for="link in heroLinks"
                :key="`${selectedActivity.id}-${link.path}`"
                size="sm"
                variant="secondary"
                @click="navigateTo(link)"
              >
                {{ link.label }} →
              </UiButton>
            </div>
          </div>
        </div>

        <!-- 1. 荒野通行手册专属视图 -->
        <template v-if="selectedActivity.battlePass">
          <div v-if="selectedActivity.battlePass.skin" class="bp-skin-banner paper-panel-solid">
            <div class="bp-skin-banner__info">
              <UiTag tone="gold">付费 {{ selectedActivity.battlePass.skin.unlockLevel }} 级限定皮肤</UiTag>
              <strong class="bp-skin-banner__name">
                {{ selectedActivity.battlePass.skin.heroName }} · 「{{ selectedActivity.battlePass.skin.name }}」
              </strong>
            </div>
            <UiButton
              size="sm"
              variant="secondary"
              @click="navigateTo({ path: '/skins', query: { skin: selectedActivity.battlePass.skin.skinId } })"
            >
              查看皮肤详情 →
            </UiButton>
          </div>

          <UiSection v-if="selectedActivity.battlePass.tiers?.length" title="付费档位与升级规则">
            <div class="bp-rule-strip paper-panel-solid">
              <span>每 <strong>{{ selectedActivity.battlePass.upExp }}</strong> 经验升 1 级</span>
              <span class="bp-rule-dot" aria-hidden="true">·</span>
              <span>满级 <strong>{{ selectedActivity.battlePass.maxLevel }}</strong> 级</span>
              <template v-if="selectedActivity.battlePass.buyLevelCost">
                <span class="bp-rule-dot" aria-hidden="true">·</span>
                <span>购级消耗 <strong>{{ selectedActivity.battlePass.buyLevelCost }} / 级</strong></span>
              </template>
            </div>
            <div class="bp-tier-grid">
              <div
                v-for="tier in selectedActivity.battlePass.tiers"
                :key="tier.id"
                class="bp-tier-card paper-panel-solid"
                :class="{ 'is-featured': tier.id === '98battlePass' }"
              >
                <div class="bp-tier-card__head">
                  <div class="bp-tier-card__title-wrap">
                    <strong class="bp-tier-card__name">{{ tier.name }}</strong>
                    <span class="bp-tier-card__badge">{{ tier.badge }}</span>
                  </div>
                  <span class="bp-tier-card__price">{{ tier.priceText }}</span>
                </div>
                <p class="bp-tier-card__desc">{{ tier.summary }}</p>
                <div v-if="tier.bonusRewards?.length" class="bp-tier-card__bonus">
                  <span class="bp-tier-card__bonus-label">立得附赠</span>
                  <div class="bp-tier-card__pills">
                    <button
                      v-for="r in tier.bonusRewards"
                      :key="`${tier.id}-${r.typeId}`"
                      type="button"
                      class="mini-reward-pill"
                      :class="`quality-border-${r.quality || 1}`"
                      @click="openItem(r.typeId)"
                    >
                      <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                      <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </UiSection>

          <UiSection title="满级累计总奖励">
            <template #title-end>
              <UiSegmentedToggle
                v-model="bpSummaryTrack"
                :options="bpSummaryOptions"
                aria-label="切换通行证累计奖励档位"
              />
            </template>
            <div class="act-item-grid">
              <button
                v-for="r in activeBpSummary"
                :key="`bp-${bpSummaryTrack}-${r.typeId}`"
                type="button"
                class="act-item-tile"
                :class="`is-q-${r.quality || 1}`"
                :disabled="!r.typeId"
                :title="formatTileTitle(r)"
                @click="openItem(r.typeId)"
              >
                <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                </span>
                <span class="act-item-tile__body">
                  <span class="act-item-tile__name">{{ r.name }}</span>
                  <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                </span>
              </button>
            </div>
          </UiSection>

          <UiSection :title="`等级奖励明细（1 ~ ${selectedActivity.battlePass.maxLevel} 级）`">
            <template v-if="bpHighValueCount > 0" #title-end>
              <UiSegmentedToggle
                v-model="bpLevelMode"
                :options="bpLevelFilterOptions"
                aria-label="筛选通行证等级奖励"
              />
            </template>
            <div class="bp-table-wrap paper-panel-solid">
              <div class="bp-row bp-row--head">
                <span class="bp-col-lv">等级</span>
                <span class="bp-col-track">免费档</span>
                <span class="bp-col-track">付费档</span>
              </div>
              <div
                v-for="lv in visibleBpLevels"
                :key="lv.key"
                class="bp-row"
                :class="{ 'is-highlight': lv.isHighValue, 'is-repeat': lv.repeatCount > 1 }"
              >
                <span class="bp-col-lv">
                  <span>{{ lv.levelLabel }}</span>
                  <small v-if="lv.repeatCount > 1" class="bp-col-lv-sub">每级 ×{{ lv.repeatCount }}</small>
                </span>
                <div class="bp-col-track">
                  <button
                    v-for="r in lv.freeRewards"
                    :key="`lv-${lv.key}-f-${r.typeId}`"
                    type="button"
                    class="mini-reward-pill"
                    :class="`quality-border-${r.quality || 1}`"
                    @click="openItem(r.typeId)"
                  >
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                    <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                  </button>
                </div>
                <div class="bp-col-track">
                  <button
                    v-for="r in lv.payRewards"
                    :key="`lv-${lv.key}-p-${r.typeId}`"
                    type="button"
                    class="mini-reward-pill"
                    :class="`quality-border-${r.quality || 1}`"
                    @click="openItem(r.typeId)"
                  >
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                    <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                  </button>
                </div>
              </div>
            </div>
          </UiSection>
        </template>

        <!-- 1.5 伙伴试用专属配置（固定阵容 + 敌方波次） -->
        <template v-if="selectedActivity.trialHero">
          <UiSection v-if="selectedActivity.trialHero.fixedTeam?.length" title="系统固定试用阵容">
            <div class="trial-team-grid">
              <button
                v-for="member in selectedActivity.trialHero.fixedTeam"
                :key="member.heroId"
                type="button"
                class="trial-member-card paper-panel-solid"
                @click="navigateTo({ path: '/heroes', query: { id: member.heroId } })"
              >
                <span class="trial-member-card__avatar">
                  <img
                    v-if="member.icon"
                    :src="getImageUrl(member.icon)"
                    :alt="member.name"
                    loading="lazy"
                    @error="handleImgError"
                  />
                </span>
                <span class="trial-member-card__info">
                  <strong class="trial-member-card__name">
                    {{ member.name }}
                    <span v-if="member.heroId === selectedActivity.trialHero.heroId" class="trial-member-tag">主试用</span>
                    <span v-else class="trial-member-tag is-partner">搭档</span>
                  </strong>
                  <span class="trial-member-card__meta">
                    Lv.{{ member.level }} · {{ member.star }}★ · 技能 Lv.{{ member.skillLevel }}
                  </span>
                </span>
                <span class="trial-member-card__arrow" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M6 3.5L10.5 8L6 12.5" />
                  </svg>
                </span>
              </button>
            </div>
          </UiSection>

          <UiSection v-if="selectedActivity.trialHero.waves?.length" title="试用关卡与敌方波次">
            <div class="trial-battle-card paper-panel-solid">
              <div class="trial-battle-meta">
                <span v-if="selectedActivity.trialHero.roomName" class="trial-battle-chip">
                  场地：{{ selectedActivity.trialHero.roomName }}
                </span>
                <span class="trial-battle-chip">
                  关卡等级 Lv.{{ selectedActivity.trialHero.battleLevel || 40 }}
                </span>
                <span class="trial-battle-chip">
                  共 {{ selectedActivity.trialHero.waves.length }} 波敌军
                </span>
                <button
                  v-if="selectedActivity.trialHero.gachaPool && ENABLE_GACHA_SIMULATOR"
                  type="button"
                  class="trial-battle-chip is-link"
                  :title="`前往「${selectedActivity.trialHero.gachaPool.poolName}」卡池`"
                  @click="navigateTo({ path: '/gacha', query: { kind: 'hero', pool: selectedActivity.trialHero.gachaPool.poolId } })"
                >
                  <span>关联卡池：{{ selectedActivity.trialHero.gachaPool.poolName }}</span>
                  <span class="trial-battle-chip__go">
                    前往
                    <svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M6 3.5L10.5 8L6 12.5" />
                    </svg>
                  </span>
                </button>
                <span
                  v-else-if="selectedActivity.trialHero.gachaPool"
                  class="trial-battle-chip"
                >
                  关联卡池：{{ selectedActivity.trialHero.gachaPool.poolName }}
                </span>
              </div>
              <div class="trial-wave-list">
                <div v-for="w in selectedActivity.trialHero.waves" :key="w.wave" class="trial-wave-row">
                  <span class="trial-wave-label">第 {{ w.wave }} 波</span>
                  <div class="trial-wave-enemies">
                    <button
                      v-for="en in w.enemies"
                      :key="`${w.wave}-${en.monId}-${en.name}`"
                      type="button"
                      class="trial-enemy-pill"
                      :title="`点击查看 ${en.name} 详情`"
                      @click="openMonsterDetail(en.monId, null, selectedActivity.trialHero.battleLevel || 40)"
                    >
                      <span v-if="en.icon" class="trial-enemy-pill__avatar">
                        <img :src="getImageUrl(en.icon)" :alt="en.name" loading="lazy" @error="handleImgError" />
                      </span>
                      <span class="trial-enemy-pill__name">{{ en.name }}</span>
                      <em>×{{ en.count }}</em>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </UiSection>
        </template>

        <!-- 2. 购买即得 + 累计/首通总奖励 -->
        <UiSection v-if="selectedActivity.purchaseInfo?.instantRewards?.length" title="购买即得奖励">
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.purchaseInfo.instantRewards"
              :key="`inst-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
              </span>
            </button>
          </div>
        </UiSection>

        <UiSection
          v-if="selectedActivity.totalRewards?.length && !selectedActivity.battlePass"
          :title="totalRewardsTitle"
        >
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.totalRewards"
              :key="`tot-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span v-if="r.hideCountProb && r.detail" class="act-item-tile__sub">
                  <template v-if="r.min > 1 || r.max > 1">×{{ formatQty(r) }} · </template>{{ r.detail }}
                </span>
                <span v-else class="act-item-tile__qty">
                  ×{{ formatQty(r) }}<em v-if="r.detail" class="act-item-tile__note"> · {{ r.detail }}</em>
                </span>
              </span>
            </button>
          </div>
        </UiSection>

        <!-- 2.5 活动商店限时兑换核心好礼（幽夜古堡等） -->
        <UiSection v-if="selectedActivity.exchangeHighlights?.length" title="限时兑换核心好礼">
          <div class="act-item-grid">
            <button
              v-for="r in selectedActivity.exchangeHighlights"
              :key="`ex-${r.typeId}`"
              type="button"
              class="act-item-tile"
              :class="`is-q-${r.quality || 1}`"
              :disabled="!r.typeId"
              :title="formatTileTitle(r)"
              @click="openItem(r.typeId)"
            >
              <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
              </span>
              <span class="act-item-tile__body">
                <span class="act-item-tile__name">{{ r.name }}</span>
                <span v-if="r.detail" class="act-item-tile__sub">
                  <template v-if="r.min > 1 || r.max > 1">×{{ formatQty(r) }} · </template>{{ r.detail }}
                </span>
                <span v-else class="act-item-tile__qty">×{{ formatQty(r) }}</span>
              </span>
            </button>
          </div>
        </UiSection>

        <!-- 3. 大额订单明细 -->
        <UiSection
          v-if="selectedActivity.bonusMilestone?.rewards?.length"
          :title="`累计完成 ${selectedActivity.bonusMilestone.daysRequired} 日额外总奖`"
        >
          <div class="bonus-strip paper-panel-solid">
            <div class="act-item-grid">
              <button
                v-for="r in selectedActivity.bonusMilestone.rewards"
                :key="`bonus-${r.typeId}`"
                type="button"
                class="act-item-tile"
                :class="`is-q-${r.quality || 1}`"
                :disabled="!r.typeId"
                :title="formatTileTitle(r)"
                @click="openItem(r.typeId)"
              >
                <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                </span>
                <span class="act-item-tile__body">
                  <span class="act-item-tile__name">{{ r.name }}</span>
                  <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                </span>
              </button>
            </div>
          </div>
        </UiSection>

        <UiSection v-if="selectedActivity.orders?.length" title="订单提交明细">
          <div class="order-list">
            <div v-for="order in selectedActivity.orders" :key="order.index" class="order-card paper-panel-solid">
              <div class="order-card__head">
                <span class="order-badge">{{ order.label }}</span>
              </div>
              <div class="order-card__flow">
                <div class="order-side">
                  <span class="order-side__label">提交消耗</span>
                  <div class="act-item-grid is-compact">
                    <button
                      v-for="c in order.consumes"
                      :key="`ord-${order.index}-c-${c.typeId}`"
                      type="button"
                      class="act-item-tile is-sm"
                      :class="`is-q-${c.quality || 1}`"
                      :disabled="!c.typeId"
                      :title="formatTileTitle(c)"
                      @click="openItem(c.typeId)"
                    >
                      <span class="act-item-tile__icon" :class="`quality-bg-${c.quality || 1} quality-border-${c.quality || 1}`">
                        <img :src="getImageUrl(c.icon)" :alt="c.name" loading="lazy" @error="handleImgError" />
                      </span>
                      <span class="act-item-tile__body">
                        <span class="act-item-tile__name">{{ c.name }}</span>
                        <span class="act-item-tile__qty">×{{ formatQty(c) }}</span>
                      </span>
                    </button>
                  </div>
                </div>
                <span class="order-arrow" aria-hidden="true">
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3.5 8H12.5M9 4.5L12.5 8L9 11.5" />
                  </svg>
                </span>
                <div class="order-side">
                  <span class="order-side__label">获得奖励</span>
                  <div class="act-item-grid is-compact">
                    <button
                      v-for="r in order.rewards"
                      :key="`ord-${order.index}-r-${r.typeId}`"
                      type="button"
                      class="act-item-tile is-sm"
                      :class="`is-q-${r.quality || 1}`"
                      :disabled="!r.typeId"
                      :title="formatTileTitle(r)"
                      @click="openItem(r.typeId)"
                    >
                      <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                        <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                      </span>
                      <span class="act-item-tile__body">
                        <span class="act-item-tile__name">{{ r.name }}</span>
                        <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </UiSection>

        <!-- 4. 分类型自适应步骤列表（签到多列 / 探险 24 关紧凑双列 / 社媒双栏 / 补给并排） -->
        <UiSection v-if="selectedActivity.steps?.length" :title="stepsSectionTitle">
          <!-- 4a. 世界探险等高频小条目：2列紧凑关卡行 -->
          <div v-if="stepLayoutMode === 'compact'" class="compact-step-grid">
            <div v-for="step in selectedActivity.steps" :key="step.index" class="compact-step-row paper-panel-solid">
              <button
                v-if="step.stageId && step.chapterId"
                type="button"
                class="compact-step-row__link"
                :title="`前往关卡图鉴查看 ${step.label}${step.stageName ? ` · ${step.stageName}` : ''}`"
                @click="navigateTo({ path: '/chapters', query: { chapter: step.chapterId, stage: step.stageId } })"
              >
                <span class="compact-step-row__code">{{ step.label }}</span>
                <span v-if="step.stageName" class="compact-step-row__stage">{{ step.stageName }}</span>
                <svg class="compact-step-row__icon" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M6 3.5L10.5 8L6 12.5" />
                </svg>
              </button>
              <span v-else class="compact-step-row__label">{{ step.label }}</span>
              <div class="compact-step-row__rewards">
                <button
                  v-for="(r, idx) in step.rewards"
                  :key="`st-${step.index}-${r.typeId}-${idx}`"
                  type="button"
                  class="mini-reward-pill"
                  :class="`quality-border-${r.quality || 1}`"
                  :disabled="!r.typeId"
                  @click="openItem(r.typeId)"
                >
                  <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                  <span>{{ r.name }} ×{{ formatQty(r) }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- 4b. 签到 / 累抽 / 补给 / 社媒：多列里程碑卡片网格 -->
          <div
            v-else
            class="milestone-grid"
            :class="{ 'is-dual': stepLayoutMode === 'dual' }"
          >
            <div v-for="step in selectedActivity.steps" :key="step.index" class="milestone-card paper-panel-solid">
              <div class="milestone-card__head">
                <strong class="milestone-card__title">{{ step.label }}</strong>
                <a
                  v-if="step.url"
                  :href="step.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="step-ext-link"
                >
                  前往 ↗
                </a>
              </div>
              <div class="act-item-stack">
                <button
                  v-for="(r, idx) in step.rewards"
                  :key="`st-${step.index}-${r.typeId}-${idx}`"
                  type="button"
                  class="act-item-tile is-sm"
                  :class="`is-q-${r.quality || 1}`"
                  :disabled="!r.typeId"
                  :title="formatTileTitle(r)"
                  @click="openItem(r.typeId)"
                >
                  <span class="act-item-tile__icon" :class="`quality-bg-${r.quality || 1} quality-border-${r.quality || 1}`">
                    <img :src="getImageUrl(r.icon)" :alt="r.name" loading="lazy" @error="handleImgError" />
                  </span>
                  <span class="act-item-tile__body">
                    <span class="act-item-tile__name">{{ r.name }}</span>
                    <span class="act-item-tile__qty">×{{ formatQty(r) }}</span>
                  </span>
                </button>
              </div>
            </div>
          </div>
        </UiSection>

        <!-- 5. 充值返利长规则分组说明 -->
        <template v-if="selectedActivity.ruleSections?.length">
          <UiSection
            v-for="sec in selectedActivity.ruleSections"
            :key="sec.title"
            :title="sec.title"
          >
            <div class="rule-card paper-panel-solid">
              <p
                v-for="(line, lIdx) in sec.lines"
                :key="lIdx"
                class="rule-line"
                v-html="formatRebateLine(line)"
              ></p>
            </div>
          </UiSection>
        </template>
      </div>
    </UiModal>

    <UiImageLightbox
      v-model:visible="lightboxVisible"
      :src="lightboxSrc"
      :alt="lightboxAlt"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getImageUrl, handleImageFallback } from '../utils/env.js'
import { ENABLE_GACHA_SIMULATOR } from '../config/featureFlags.js'
import { openMonsterDetail } from '../utils/monsterModalState.js'
import { fetchWithFallback } from '../utils/request.js'
import UiBackToTop from '../components/ui/UiBackToTop.vue'
import UiButton from '../components/ui/UiButton.vue'
import UiEmptyState from '../components/ui/UiEmptyState.vue'
import UiFilterPanel from '../components/ui/UiFilterPanel.vue'
import UiFilterPill from '../components/ui/UiFilterPill.vue'
import UiFilterRow from '../components/ui/UiFilterRow.vue'
import UiImageLightbox from '../components/ui/UiImageLightbox.vue'
import UiModal from '../components/ui/UiModal.vue'
import UiSearchInput from '../components/ui/UiSearchInput.vue'
import UiSection from '../components/ui/UiSection.vue'
import UiSegmentedToggle from '../components/ui/UiSegmentedToggle.vue'
import UiTag from '../components/ui/UiTag.vue'

const handleImgError = handleImageFallback

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const error = ref('')
const activities = ref([])
const searchQuery = ref('')
const selectedCategory = ref(typeof route.query.cat === 'string' && route.query.cat ? route.query.cat : 'all')

const detailVisible = ref(false)
const selectedActivity = ref(null)
const bpSummaryTrack = ref('free')
const bpLevelMode = ref('all')

const lightboxVisible = ref(false)
const lightboxSrc = ref('')
const lightboxAlt = ref('')

const CATEGORY_ORDER = [
  { value: 'limited', label: '限时版本' },
  { value: 'pass', label: '通行手册' },
  { value: 'journey', label: '契约者旅途' },
  { value: 'permanent', label: '常驻周期' }
]

const categoryOptions = computed(() => {
  const counts = new Map()
  for (const act of activities.value) {
    counts.set(act.category, (counts.get(act.category) || 0) + 1)
  }
  return CATEGORY_ORDER
    .map(c => ({ ...c, count: counts.get(c.value) || 0 }))
    .filter(c => c.count > 0)
})

const filteredActivities = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return activities.value.filter(act => {
    if (selectedCategory.value !== 'all' && act.category !== selectedCategory.value) return false
    if (!q) return true
    const rewardNames = [
      ...(act.previewRewards || []).map(r => r.name),
      ...(act.totalRewards || []).map(r => r.name),
      ...(act.exchangeHighlights || []).map(r => r.name),
      ...(act.battlePass?.freeSummary || []).map(r => r.name),
      ...(act.battlePass?.paySummary || []).map(r => r.name)
    ]
    const hay = [
      act.name,
      act.categoryLabel,
      act.timeText,
      act.summary,
      act.detailText,
      ...rewardNames
    ].filter(Boolean).join(' ').toLowerCase()
    return q.split(/\s+/).every(part => hay.includes(part))
  })
})

const bpSummaryOptions = computed(() => {
  const bp = selectedActivity.value?.battlePass
  if (!bp) return []
  return [
    { value: 'free', label: `免费档 (${bp.freeSummary?.length || 0})` },
    { value: 'pay', label: `付费档 (${bp.paySummary?.length || 0})` }
  ]
})

const activeBpSummary = computed(() => {
  const bp = selectedActivity.value?.battlePass
  if (!bp) return []
  return bpSummaryTrack.value === 'pay' ? (bp.paySummary || []) : (bp.freeSummary || [])
})

function bpLevelSignature(lv) {
  const sig = list => (list || []).map(r => `${r.typeId}:${r.min}-${r.max}`).join(',')
  return `${sig(lv.freeRewards)}|${sig(lv.payRewards)}`
}

// 归并通行证末尾连续完全相同的循环等级（例如 S0 的 Lv.51~78）
const groupedBpLevels = computed(() => {
  const levels = selectedActivity.value?.battlePass?.levels || []
  if (!levels.length) return []
  const lastSig = bpLevelSignature(levels[levels.length - 1])
  let repeatStart = levels.length - 1
  while (repeatStart > 0 && bpLevelSignature(levels[repeatStart - 1]) === lastSig) {
    repeatStart -= 1
  }
  const hasTailRepeat = levels.length - repeatStart >= 3
  const head = hasTailRepeat ? levels.slice(0, repeatStart) : levels
  const rows = head.map(lv => ({
    key: `lv-${lv.level}`,
    level: lv.level,
    levelLabel: `Lv.${lv.level}`,
    repeatCount: 1,
    isHighValue: Boolean(lv.isHighValue),
    freeRewards: lv.freeRewards,
    payRewards: lv.payRewards
  }))
  if (hasTailRepeat) {
    const first = levels[repeatStart]
    const last = levels[levels.length - 1]
    rows.push({
      key: `lv-${first.level}-${last.level}`,
      level: first.level,
      levelLabel: `Lv.${first.level}~${last.level}`,
      repeatCount: levels.length - repeatStart,
      isHighValue: true,
      freeRewards: first.freeRewards,
      payRewards: first.payRewards
    })
  }
  return rows
})

const bpHighValueCount = computed(() => groupedBpLevels.value.filter(lv => lv.isHighValue).length)

const bpLevelFilterOptions = computed(() => {
  const total = groupedBpLevels.value.length
  return [
    { value: 'all', label: `全部 (${total})` },
    { value: 'highlight', label: `仅看重点 (${bpHighValueCount.value})` }
  ]
})

const visibleBpLevels = computed(() => {
  if (bpLevelMode.value === 'highlight') {
    return groupedBpLevels.value.filter(lv => lv.isHighValue)
  }
  return groupedBpLevels.value
})

// 若通行手册已配有专属皮肤横幅，则顶部 Hero 不再重复展示同一条 /skins 入口按钮
const heroLinks = computed(() => {
  const act = selectedActivity.value
  const links = act?.links || []
  if (act?.battlePass?.skin) {
    return links.filter(link => link.path !== '/skins')
  }
  return links
})

function isPermanentTime(raw) {
  return /常驻/.test(String(raw || ''))
}

function formatActivityTime(raw) {
  const text = String(raw || '').trim()
  if (!text) return ''
  return text
    .replace(/^开放(?:日期|时间)\s*[：:]\s*/, '')
    .replace(/\s*到\s*/g, ' ~ ')
    .replace(/(\d+月\d+日)\s*-\s*(\d+月\d+日)/g, '$1 ~ $2')
}

const totalRewardsTitle = computed(() => {
  const act = selectedActivity.value
  if (!act) return '全部累计可获奖励'
  if (act.trialHero) return '首通奖励'
  if (act.steps?.length > 1 || act.orders?.length) return '全部累计可获奖励'
  return '活动首通与通货产出'
})

const stepLayoutMode = computed(() => {
  const id = selectedActivity.value?.id
  if (id === 'battleRewardList') return 'compact'
  if (id === 'dailySupply') return 'dual'
  if (id === 'socialMedia') return 'social'
  return 'grid'
})

const stepsSectionTitle = computed(() => {
  const id = selectedActivity.value?.id
  if (id === 'battleRewardList') return `关卡通关奖励（共 ${selectedActivity.value?.steps?.length || 0} 关）`
  if (id === 'dailySupply') return '每日领取时段'
  if (id === 'socialMedia') return '关注渠道与奖励'
  return '档位与奖励明细'
})

const heroStats = computed(() => {
  const act = selectedActivity.value
  if (!act) return []
  const stats = []
  if (act.battlePass?.maxLevel) stats.push(`满级 ${act.battlePass.maxLevel} 级`)
  if (act.battlePass?.buyLevelCost) stats.push(`购级 ${act.battlePass.buyLevelCost}/级`)
  if (act.trialHero?.fixedTeam?.length) stats.push(`固定阵容 ${act.trialHero.fixedTeam.length} 人`)
  if (act.trialHero?.waves?.length) stats.push(`Lv.${act.trialHero.battleLevel || 40} · ${act.trialHero.waves.length} 波`)
  if (act.orders?.length) stats.push(`共 ${act.orders.length} 笔订单`)
  if (act.id === 'battleRewardList' && act.steps?.length) stats.push(`共 ${act.steps.length} 关`)
  else if (act.steps?.length > 1) stats.push(`共 ${act.steps.length} 档`)
  if (act.exchangeHighlights?.length) stats.push(`限时兑换 ${act.exchangeHighlights.length} 项`)
  return stats
})

function formatQty(r) {
  return r.min === r.max ? r.min : `${r.min}~${r.max}`
}

function formatTileTitle(r) {
  if (!r) return ''
  const parts = [r.name]
  if (r.min !== undefined && r.max !== undefined) parts.push(`×${formatQty(r)}`)
  if (r.detail) parts.push(r.detail)
  return parts.filter(Boolean).join(' · ')
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatRebateLine(line) {
  const safe = escapeHtml(line)
  return safe
    .replace(/(【[^】]+】)/g, '<strong class="rule-em">$1</strong>')
    .replace(/(\d+(?:\.\d+)?%)/g, '<strong class="rule-em">$1</strong>')
    .replace(/(\d+\s*(?:天|元))/g, '<strong class="rule-em">$1</strong>')
}

function openDetail(act, syncQuery = true) {
  if (!act) return
  selectedActivity.value = act
  bpSummaryTrack.value = 'free'
  bpLevelMode.value = 'all'
  detailVisible.value = true
  if (syncQuery && route.query.id !== act.id) {
    router.push({ query: { ...route.query, id: act.id } })
  }
}

function closeDetail() {
  detailVisible.value = false
  selectedActivity.value = null
  if (route.path === '/activities' && route.query.id) {
    const next = { ...route.query }
    delete next.id
    router.replace({ query: next })
  }
}

function openItem(typeId) {
  if (!typeId) return
  router.push({ query: { ...route.query, itemId: typeId } })
}

function navigateTo(link) {
  if (!link?.path) return
  router.push({ path: link.path, query: link.query || {} }).finally(() => {
    detailVisible.value = false
  })
}

function openBannerLightbox(act) {
  const src = act?.coverImage || act?.bannerImage
  if (!src) return
  lightboxSrc.value = getImageUrl(src)
  lightboxAlt.value = act.name
  lightboxVisible.value = true
}

function syncFromRoute() {
  if (route.path !== '/activities') return
  const targetId = typeof route.query.id === 'string' ? route.query.id.trim() : ''
  if (!targetId) {
    detailVisible.value = false
    selectedActivity.value = null
    return
  }
  const found = activities.value.find(a => a.id === targetId)
  if (found) openDetail(found, false)
}

watch(() => route.query.id, () => {
  if (activities.value.length) syncFromRoute()
})

watch(() => route.query.cat, val => {
  const next = typeof val === 'string' && val ? val : 'all'
  if (next !== selectedCategory.value) selectedCategory.value = next
})

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    const res = await fetchWithFallback('data/parsed/activities.json')
    activities.value = Array.isArray(res?.activities) ? res.activities : []
    syncFromRoute()
  } catch (err) {
    console.error('Failed to load activities:', err)
    error.value = '活动汇总数据加载失败，请重试。'
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<style scoped>
.activities-page {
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

/* ====== 不透明羊皮纸主展板 ====== */
.activities-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px calc(20px + var(--safe-bottom, 0px));
}

@media (min-width: 1025px) {
  .activities-scroll {
    padding: 14px 16px;
  }
}

.activities-list {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ====== 单行活动海报横幅卡 ====== */
.activity-card {
  width: 100%;
  display: flex;
  align-items: stretch;
  gap: 14px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid rgba(143, 115, 81, 0.36);
  border-bottom-color: rgba(119, 91, 58, 0.5);
  background: linear-gradient(180deg, #efe3ca 0%, #e7d8b9 100%);
  box-shadow: 0 2px 6px rgba(43, 31, 21, 0.08), inset 0 1px 0 rgba(255, 250, 236, 0.55);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
}

.activity-card:hover {
  transform: translateY(-1px);
  background: linear-gradient(180deg, #f4ead4 0%, #ecdcc0 100%);
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 5px 14px rgba(43, 31, 21, 0.14), inset 0 1px 0 rgba(255, 252, 240, 0.7);
}

.dark-mode .activity-card,
.dark-theme .activity-card {
  background: linear-gradient(180deg, #3a2c1e 0%, #312418 100%);
  border-color: rgba(164, 130, 86, 0.32);
  border-bottom-color: rgba(164, 130, 86, 0.48);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.28), inset 0 1px 0 rgba(255, 230, 190, 0.08);
}

.dark-mode .activity-card:hover,
.dark-theme .activity-card:hover {
  background: linear-gradient(180deg, #433323 0%, #382a1c 100%);
  border-color: rgba(218, 178, 106, 0.72);
}

.activity-card__thumb {
  position: relative;
  width: 192px;
  aspect-ratio: 16 / 10;
  flex-shrink: 0;
  border-radius: 7px;
  overflow: hidden;
  border: 1px solid rgba(110, 82, 48, 0.45);
  background: #231911;
  box-shadow: inset 0 0 0 1px rgba(255, 244, 214, 0.12);
}

.activity-card__thumb img {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
  transition: transform 0.25s ease;
}

.activity-card:hover .activity-card__thumb img {
  transform: scale(1.03);
}

/* 与任务图鉴同源的深胡桃木菱钻类型徽牌：置前左对齐，纵向一列直观辨识活动类型 */
.activity-card__cat-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 9px 2px 8px;
  border-radius: 999px;
  background: linear-gradient(180deg, #423326 0%, #2d2219 100%);
  border: 1px solid rgba(196, 160, 102, 0.34);
  box-shadow: 0 1px 3px rgba(38, 24, 12, 0.22), inset 0 1px 0 rgba(255, 240, 212, 0.12);
  color: #efe0bf;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.5;
  letter-spacing: 0.4px;
  white-space: nowrap;
  flex-shrink: 0;
}

.dark-mode .activity-card__cat-pill,
.dark-theme .activity-card__cat-pill {
  background: linear-gradient(180deg, #2b2017 0%, #1e150e 100%);
  border-color: rgba(214, 178, 114, 0.36);
  color: #f3e4c3;
}

.activity-card__cat-gem {
  width: 7.5px;
  height: 7.5px;
  border-radius: 1.5px;
  transform: rotate(45deg);
  flex-shrink: 0;
  background: linear-gradient(135deg, #f3d7ad 0%, #c19563 100%);
  box-shadow: 0 0 4px rgba(213, 178, 130, 0.5);
}

.activity-card__cat-pill.is-limited .activity-card__cat-gem {
  background: linear-gradient(135deg, #ffc45e 0%, #e57f1f 100%);
  box-shadow: 0 0 4px rgba(243, 161, 59, 0.55);
}

.activity-card__cat-pill.is-pass .activity-card__cat-gem {
  background: linear-gradient(135deg, #e599ff 0%, #9b4dca 100%);
  box-shadow: 0 0 4px rgba(188, 108, 232, 0.55);
}

.activity-card__cat-pill.is-journey .activity-card__cat-gem {
  background: linear-gradient(135deg, #6ef0e8 0%, #24a9a8 100%);
  box-shadow: 0 0 4px rgba(53, 199, 196, 0.55);
}

.activity-card__content {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 0;
}

.activity-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.activity-card__title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.activity-card__name {
  font-size: 16px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text-main);
}

/* 醒目活动时间行（独立左对齐，限时暖金高亮、常驻素雅温润） */
.activity-card__meta,
.activity-modal-time-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.activity-time-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
  color: #7c4a0d;
  background: rgba(214, 152, 52, 0.17);
  border: 1px solid rgba(190, 128, 34, 0.42);
}

.activity-time-chip.is-hero {
  padding: 3px 10px;
  font-size: 12.5px;
}

.activity-time-chip.is-permanent {
  color: #5e472b;
  background: rgba(143, 115, 81, 0.13);
  border-color: rgba(143, 115, 81, 0.3);
  font-weight: 600;
}

.activity-time-icon {
  display: block;
  flex-shrink: 0;
  opacity: 0.9;
}

.dark-mode .activity-time-chip,
.dark-theme .activity-time-chip {
  color: #f4cd84;
  background: rgba(218, 162, 68, 0.18);
  border-color: rgba(218, 162, 68, 0.4);
}

.dark-mode .activity-time-chip.is-permanent,
.dark-theme .activity-time-chip.is-permanent {
  color: #d8c29e;
  background: rgba(196, 162, 112, 0.14);
  border-color: rgba(196, 162, 112, 0.28);
}

.activity-card__enter {
  flex-shrink: 0;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid rgba(143, 115, 81, 0.38);
  background: rgba(246, 236, 216, 0.75);
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted, #6b5134);
  transition: background-color 0.16s ease, color 0.16s ease, border-color 0.16s ease;
}

.dark-mode .activity-card__enter,
.dark-theme .activity-card__enter {
  background: rgba(44, 33, 22, 0.85);
  border-color: rgba(182, 146, 98, 0.34);
  color: #e4cfa9;
}

.activity-card:hover .activity-card__enter {
  background: #4d3621;
  border-color: #4d3621;
  color: #f6e7c8;
}

.dark-mode .activity-card:hover .activity-card__enter,
.dark-theme .activity-card:hover .activity-card__enter {
  background: #d8ae66;
  border-color: #d8ae66;
  color: #2a1c0f;
}

.activity-card__summary {
  margin: 0;
  font-size: 12.8px;
  line-height: 1.5;
  color: var(--text-muted);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.activity-card__rewards {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.reward-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 5px;
  border: 1px solid var(--border-soft);
  background: var(--modal-bg, #efe2c4);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-main);
  max-width: 260px;
  min-width: 0;
}

.dark-mode .reward-chip,
.dark-theme .reward-chip {
  background: #281d13;
}

.reward-chip img {
  width: 18px;
  height: 18px;
  object-fit: contain;
  flex-shrink: 0;
}

.reward-chip__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.reward-chip__qty {
  color: var(--accent-ink, #557574);
  font-weight: 700;
  flex-shrink: 0;
}

.dark-mode .reward-chip__qty,
.dark-theme .reward-chip__qty {
  color: var(--accent-bright, #93b3b2);
}

@container (max-width: 560px) {
  .activity-card {
    flex-direction: column;
    gap: 10px;
    padding: 10px;
  }

  .activity-card__thumb {
    width: 100%;
  }
}

/* ====== 详情弹窗 & 自适应活动模块 ====== */
.activity-modal-body {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.activity-modal-body :deep(.ui-section) {
  margin-bottom: 0;
}

/* 紧凑双栏 Hero */
.activity-hero {
  display: grid;
  grid-template-columns: minmax(240px, 300px) minmax(0, 1fr);
  gap: 16px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--border-soft);
  align-items: start;
}

.activity-hero.is-no-media {
  grid-template-columns: minmax(0, 1fr);
}

.activity-hero__media {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
  cursor: zoom-in;
  background: #231911;
  box-shadow: 0 3px 10px rgba(43, 31, 21, 0.18);
  transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease;
}

.activity-hero__media:hover {
  transform: translateY(-1px);
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 6px 16px rgba(43, 31, 21, 0.24);
}

.activity-hero__media img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 11;
  object-fit: cover;
}

.banner-zoom-tip {
  position: absolute;
  right: 8px;
  bottom: 8px;
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid rgba(255, 236, 195, 0.45);
  background: rgba(25, 18, 13, 0.76);
  color: #fff4d8;
  font-size: 11px;
  font-weight: 600;
  pointer-events: none;
}

.activity-hero__info {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.activity-modal-badges,
.activity-modal-links {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.activity-modal-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.68;
  color: var(--text-main);
}

@container (max-width: 600px) {
  .activity-hero {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }

  .activity-hero__media img {
    max-height: 230px;
  }
}

/* 紧凑品质物品砖 */
.act-item-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(182px, 100%), 1fr));
  gap: 8px;
}

.act-item-grid.is-compact {
  grid-template-columns: repeat(auto-fill, minmax(min(148px, 100%), 1fr));
  gap: 6px;
}

.act-item-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.act-item-tile {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px;
  border-radius: 7px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  color: var(--text-main);
  font: inherit;
  text-align: left;
  cursor: pointer;
  min-width: 0;
  transition: transform 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
}

.act-item-tile.is-sm {
  padding: 5px 8px;
  gap: 7px;
}

.act-item-tile:hover:not(:disabled) {
  transform: translateY(-1px);
  border-color: rgba(168, 125, 52, 0.78);
  box-shadow: 0 3px 10px rgba(43, 31, 21, 0.12);
}

.act-item-tile:disabled {
  cursor: default;
  opacity: 0.92;
}

.dark-mode .act-item-tile,
.dark-theme .act-item-tile {
  background: rgba(45, 34, 23, 0.85);
}

.act-item-tile__icon {
  width: 38px;
  height: 38px;
  border-radius: 6px;
  border: 1.5px solid var(--border-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.act-item-tile.is-sm .act-item-tile__icon {
  width: 32px;
  height: 32px;
}

.act-item-tile__icon img {
  width: 30px;
  height: 30px;
  object-fit: contain;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.25));
}

.act-item-tile.is-sm .act-item-tile__icon img {
  width: 24px;
  height: 24px;
}

.act-item-tile__body {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.32;
  gap: 1px;
}

.act-item-tile__name {
  font-size: 12.8px;
  font-weight: 700;
  color: var(--text-main);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.act-item-tile.is-sm .act-item-tile__name {
  font-size: 12.2px;
}

.act-item-tile__qty {
  font-size: 12px;
  font-weight: 700;
  color: #7c4f13;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dark-mode .act-item-tile__qty,
.dark-theme .act-item-tile__qty {
  color: #ecc57d;
}

.act-item-tile__note {
  font-style: normal;
  font-weight: 500;
  color: var(--text-muted);
}

.act-item-tile__sub {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 通行手册皮肤亮点横幅 & 等级表 */
.bp-skin-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 14px;
  padding: 10px 14px;
  border-radius: 9px;
  border: 1px solid rgba(186, 134, 48, 0.48);
  background: linear-gradient(90deg, rgba(226, 168, 66, 0.16), rgba(226, 168, 66, 0.04));
}

.bp-skin-banner__info {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.bp-skin-banner__name {
  font-size: 14px;
  color: var(--text-main);
}

/* 通行证付费档位与升级规则 */
.bp-rule-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding: 8px 12px;
  margin-bottom: 10px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  font-size: 12.5px;
  color: var(--text-muted);
}

.bp-rule-strip strong {
  color: var(--text-main);
  font-weight: 700;
}

.bp-rule-dot {
  opacity: 0.45;
}

.bp-tier-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 10px;
}

.bp-tier-card {
  padding: 11px 13px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}

.bp-tier-card.is-featured {
  border-color: rgba(186, 134, 48, 0.56);
  background: linear-gradient(180deg, rgba(226, 168, 66, 0.12), rgba(226, 168, 66, 0.03));
}

.bp-tier-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.bp-tier-card__title-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.bp-tier-card__name {
  font-size: 13.5px;
  font-weight: 800;
  color: var(--text-main);
  line-height: 1.3;
}

.bp-tier-card__badge {
  display: inline-flex;
  align-self: flex-start;
  padding: 1px 7px;
  border-radius: 999px;
  border: 1px solid rgba(168, 125, 52, 0.36);
  background: rgba(214, 162, 68, 0.14);
  font-size: 11px;
  font-weight: 700;
  color: #7c4f13;
}

.dark-mode .bp-tier-card__badge,
.dark-theme .bp-tier-card__badge {
  color: #ecc57d;
  background: rgba(212, 168, 86, 0.14);
}

.bp-tier-card__price {
  flex-shrink: 0;
  font-size: 16px;
  font-weight: 800;
  color: #8c5212;
  font-variant-numeric: tabular-nums;
}

.dark-mode .bp-tier-card__price,
.dark-theme .bp-tier-card__price {
  color: #f0c97e;
}

.bp-tier-card__desc {
  margin: 0;
  font-size: 12.2px;
  line-height: 1.55;
  color: var(--text-muted);
}

.bp-tier-card__bonus {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
}

.bp-tier-card__bonus-label {
  font-size: 11.2px;
  font-weight: 700;
  color: var(--text-muted);
}

.bp-tier-card__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

/* 伙伴试用专属视图 */
.trial-team-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: 10px;
}

.trial-member-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--border-soft);
  text-align: left;
  cursor: pointer;
  font: inherit;
  color: inherit;
  transition: border-color 0.15s ease, transform 0.15s ease;
}

.trial-member-card:hover {
  border-color: rgba(168, 125, 52, 0.78);
  transform: translateY(-1px);
}

.trial-member-card__avatar {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  overflow: hidden;
  border: 2px solid rgba(186, 134, 48, 0.55);
  background: var(--paper-soft, #efe2c4);
  flex-shrink: 0;
}

.trial-member-card__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.trial-member-card__info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.trial-member-card__name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 800;
  color: var(--text-main);
}

.trial-member-tag {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 700;
  background: rgba(214, 162, 68, 0.2);
  border: 1px solid rgba(168, 125, 52, 0.42);
  color: #7c4f13;
}

.trial-member-tag.is-partner {
  background: rgba(143, 115, 81, 0.14);
  border-color: rgba(143, 115, 81, 0.32);
  color: var(--text-muted);
}

.dark-mode .trial-member-tag,
.dark-theme .trial-member-tag {
  color: #ecc57d;
}

.dark-mode .trial-member-tag.is-partner,
.dark-theme .trial-member-tag.is-partner {
  color: var(--text-muted);
}

.trial-member-card__meta {
  font-size: 12px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.trial-member-card__arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: rgba(168, 125, 52, 0.12);
  color: #8c5212;
  flex-shrink: 0;
}

.dark-mode .trial-member-card__arrow,
.dark-theme .trial-member-card__arrow {
  color: #ecc57d;
}

.trial-battle-card {
  padding: 11px 13px;
  border-radius: 9px;
  border: 1px solid var(--border-soft);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.trial-battle-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.trial-battle-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  font-size: 11.8px;
  font-weight: 700;
  color: var(--text-main);
}

.trial-battle-chip.is-link {
  gap: 6px;
  font: inherit;
  font-size: 11.8px;
  font-weight: 700;
  border-color: rgba(168, 125, 52, 0.52);
  background: rgba(214, 162, 68, 0.16);
  color: #7c4f13;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
}

.trial-battle-chip.is-link:hover {
  background: rgba(214, 162, 68, 0.28);
  border-color: rgba(168, 125, 52, 0.82);
  transform: translateY(-1px);
}

.trial-battle-chip__go {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding-left: 6px;
  border-left: 1px solid rgba(168, 125, 52, 0.35);
  font-size: 11.2px;
  font-weight: 800;
}

.dark-mode .trial-battle-chip,
.dark-theme .trial-battle-chip {
  background: rgba(54, 41, 28, 0.85);
}

.dark-mode .trial-battle-chip.is-link,
.dark-theme .trial-battle-chip.is-link {
  background: rgba(212, 168, 86, 0.16);
  color: #ecc57d;
}

.dark-mode .trial-battle-chip.is-link:hover,
.dark-theme .trial-battle-chip.is-link:hover {
  background: rgba(212, 168, 86, 0.28);
}

.trial-wave-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.trial-wave-row {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr);
  gap: 8px;
  align-items: center;
  padding-top: 6px;
  border-top: 1px dashed var(--border-faint, rgba(143, 115, 81, 0.25));
}

.trial-wave-row:first-child {
  padding-top: 0;
  border-top: 0;
}

.trial-wave-label {
  font-size: 12px;
  font-weight: 800;
  color: var(--text-muted);
  white-space: nowrap;
}

.trial-wave-enemies {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.trial-enemy-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px 3px 4px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: rgba(246, 236, 215, 0.78);
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-main);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease, transform 0.14s ease;
}

.trial-enemy-pill:hover {
  border-color: rgba(168, 125, 52, 0.8);
  background: rgba(246, 236, 215, 1);
  transform: translateY(-1px);
}

.trial-enemy-pill__avatar {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  overflow: hidden;
  border: 1px solid rgba(168, 125, 52, 0.45);
  background: rgba(44, 33, 24, 0.14);
  flex-shrink: 0;
}

.trial-enemy-pill__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.trial-enemy-pill__name {
  line-height: 1.2;
}

.trial-enemy-pill em {
  font-style: normal;
  font-weight: 700;
  color: #8c5212;
}

.dark-mode .trial-enemy-pill,
.dark-theme .trial-enemy-pill {
  background: rgba(54, 41, 28, 0.85);
}

.dark-mode .trial-enemy-pill:hover,
.dark-theme .trial-enemy-pill:hover {
  background: rgba(68, 52, 35, 0.96);
}

.dark-mode .trial-enemy-pill em,
.dark-theme .trial-enemy-pill em {
  color: #ecc57d;
}

.bp-table-wrap {
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  overflow: hidden;
}

.bp-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr) minmax(0, 1fr);
  gap: 8px;
  padding: 8px 12px;
  align-items: center;
  border-top: 1px solid var(--border-faint, rgba(143, 115, 81, 0.22));
}

.bp-row--head {
  border-top: 0;
  font-size: 12.2px;
  font-weight: 700;
  color: var(--text-muted);
  background: rgba(135, 107, 72, 0.14);
}

.bp-row.is-highlight {
  background: rgba(180, 130, 50, 0.08);
}

.bp-row.is-repeat {
  background: rgba(180, 130, 50, 0.12);
}

.bp-col-lv {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main);
  font-variant-numeric: tabular-nums;
}

.bp-col-lv-sub {
  font-size: 10.5px;
  font-weight: 600;
  color: #8c5212;
}

.dark-mode .bp-col-lv-sub,
.dark-theme .bp-col-lv-sub {
  color: #ecc57d;
}

.bp-col-track {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

@container (max-width: 520px) {
  .bp-row {
    grid-template-columns: 70px minmax(0, 1fr) minmax(0, 1fr);
    gap: 6px;
    padding: 7px 8px;
  }
}

.mini-reward-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 5px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  color: var(--text-main);
  font: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  max-width: 100%;
  text-align: left;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.mini-reward-pill:hover:not(:disabled) {
  border-color: rgba(168, 125, 52, 0.78);
  transform: translateY(-1px);
}

.mini-reward-pill:disabled {
  cursor: default;
}

.dark-mode .mini-reward-pill,
.dark-theme .mini-reward-pill {
  background: rgba(54, 41, 28, 0.85);
}

.mini-reward-pill img {
  width: 16px;
  height: 16px;
  object-fit: contain;
  flex-shrink: 0;
}

/* 大额订单对照卡 */
.bonus-strip {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(180, 130, 50, 0.42);
  background: rgba(255, 182, 77, 0.08);
}

.order-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.order-card {
  container-type: inline-size;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.order-card__head {
  display: flex;
  align-items: center;
  margin-bottom: 8px;
}

.order-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-soft);
  background: var(--paper-soft, #efe2c4);
  font-size: 12px;
  font-weight: 700;
  color: var(--text-main);
}

.dark-mode .order-badge,
.dark-theme .order-badge {
  background: rgba(54, 41, 28, 0.9);
}

.order-card__flow {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) 28px minmax(0, 1fr);
  gap: 10px;
  align-items: center;
}

.order-side {
  min-width: 0;
}

.order-side__label {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  margin-bottom: 5px;
}

.order-arrow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  border: 1px solid rgba(168, 125, 52, 0.36);
  background: rgba(246, 236, 215, 0.85);
  color: #7c4f13;
}
.order-arrow svg {
  display: block;
}

.dark-mode .order-arrow,
.dark-theme .order-arrow {
  background: rgba(54, 41, 28, 0.9);
  border-color: rgba(212, 168, 86, 0.36);
  color: #ecc57d;
}

@container (max-width: 540px) {
  .order-card__flow {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }

  .order-arrow {
    justify-self: center;
    margin-top: 0;
    transform: rotate(90deg);
  }
}

/* 里程碑多列卡片网格（签到 / 累抽 / 补给 / 社媒） */
.milestone-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
  gap: 10px;
}

.milestone-grid.is-dual {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

@container (max-width: 520px) {
  .milestone-grid.is-dual {
    grid-template-columns: minmax(0, 1fr);
  }
}

.milestone-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.milestone-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.milestone-card__title {
  font-size: 13px;
  color: var(--text-main);
}

.step-ext-link {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid rgba(168, 125, 52, 0.36);
  background: var(--paper-soft, #efe2c4);
  font-size: 11.5px;
  font-weight: 700;
  color: #7c4f13;
  text-decoration: none;
  flex-shrink: 0;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.step-ext-link:hover {
  background: #8c5212;
  border-color: #8c5212;
  color: #fff8eb;
}

.dark-mode .step-ext-link,
.dark-theme .step-ext-link {
  background: rgba(54, 41, 28, 0.85);
  color: #ecc57d;
}

/* 世界探险 24 关紧凑 2 列列表 */
.compact-step-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: 7px;
}

.compact-step-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-soft);
  min-width: 0;
}

.compact-step-row__label {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-main);
  white-space: nowrap;
  flex-shrink: 0;
}

.compact-step-row__link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px 2px 2px;
  margin: -2px 0 -2px -2px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font: inherit;
  color: var(--text-main);
  cursor: pointer;
  min-width: 0;
  text-align: left;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.compact-step-row__link:hover {
  background: rgba(168, 125, 52, 0.14);
  color: #7c4f13;
}

.dark-mode .compact-step-row__link:hover,
.dark-theme .compact-step-row__link:hover {
  color: #ecc57d;
}

.compact-step-row__code {
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
  flex-shrink: 0;
}

.compact-step-row__stage {
  font-size: 11.8px;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.compact-step-row__icon {
  flex-shrink: 0;
  opacity: 0.65;
}

.compact-step-row__rewards {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 5px;
  min-width: 0;
}

/* 充值返利长规则说明 */
.rule-card {
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid var(--border-soft);
}

.rule-line {
  margin: 0 0 8px;
  font-size: 13.5px;
  line-height: 1.75;
  color: var(--text-main);
}

.rule-line:last-child {
  margin-bottom: 0;
}

.rule-line :deep(.rule-em) {
  color: #8c5212;
  font-weight: 700;
  padding: 0 2px;
}

.dark-mode .rule-line :deep(.rule-em),
.dark-theme .rule-line :deep(.rule-em) {
  color: #ecc57d;
}
</style>
