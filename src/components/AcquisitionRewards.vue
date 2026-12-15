<template>
  <UiSection v-if="displayGroups.length || acquisition?.costs?.length" :title="title">
    <div v-if="acquisition?.costs?.length" class="acquisition-pool acquisition-pool--cost">
      <div class="acquisition-heading">
        <UiTag tone="wood">{{ costTitle }}</UiTag>
        <span class="acquisition-meta">开启前需消耗</span>
      </div>
      <div class="acquisition-grid">
        <UiRewardCard
          v-for="(cost, index) in acquisition.costs"
          :key="index"
          :rule="imageRule(cost)"
          :clickable="!!cost.target"
          @click="emit('item-click', cost)"
        />
      </div>
    </div>

    <!-- 多组独立结算总览：避免玩家误以为整箱只出 1 件 -->
    <div v-if="summaryText" class="acquisition-summary">
      {{ summaryText }}
    </div>

    <div
      v-for="(group, index) in displayGroups"
      :key="group.key || index"
      class="acquisition-pool"
      :class="{ 'acquisition-pool--fixed': group.isMergedFixed }"
    >
      <div class="acquisition-heading">
        <span v-if="group.poolIndex > 0" class="acquisition-pool-index">掉落池 {{ group.poolIndex }}</span>
        <UiTag :tone="group.tagTone">{{ group.label }}</UiTag>
        <span v-if="group.num > 1 && !group.isSelect" class="acquisition-repeat">抽取 {{ group.num }} 次</span>
        <span v-if="group.metaText" class="acquisition-meta">{{ group.metaText }}</span>
      </div>
      <div class="acquisition-grid">
        <div v-for="(rule, ruleIndex) in group.rules" :key="ruleIndex" class="acquisition-entry">
          <UiRewardCard
            :rule="imageRule(rule)"
            :clickable="!!rule.target"
            @click="emit('item-click', rule)"
          />
          <details v-if="rule.candidates?.length" class="acquisition-candidates">
            <summary class="acquisition-candidates__toggle">
              <span>可能出现的装备（{{ rule.candidates.length }}）</span>
            </summary>
            <div class="acquisition-candidates__list">
              <UiRewardCard
                v-for="(candidate, candidateIndex) in rule.candidates"
                :key="candidateIndex"
                :rule="imageRule(candidate)"
                :clickable="!!candidate.target"
                @click="emit('item-click', candidate)"
              />
            </div>
          </details>
        </div>
      </div>
    </div>
  </UiSection>
</template>

<script setup>
import { computed } from 'vue'
import { UiSection, UiTag, UiRewardCard } from './ui/index.js'
import { getImageUrl } from '../utils/env.js'
import { formatRewardGroupLabel } from '../utils/acquisitionRules.js'

const props = defineProps({
  acquisition: { type: Object, default: null },
  title: { type: String, default: '开启奖励' },
  costTitle: { type: String, default: '额外消耗' }
})
const emit = defineEmits(['item-click'])

const imageRule = rule => ({ ...rule, targetImg: rule.targetImg ? getImageUrl(rule.targetImg) : '' })

/**
 * 判断一个奖励组是否属于「100% 确定必得」：
 * - `kind === 'fixed'`
 * - 或单抽 100% 触发且池内仅 1 项且该项概率为 1（如初级药水礼盒拆成 4 个单药水组、华丽宝箱的必得银币）
 * 仅归并展示层，不改动 acquisitionRules.js 的底层概率模型。
 */
function isGuaranteedGroup(group) {
  if (!group || group.isSelect) return false
  const rules = Array.isArray(group.rules) ? group.rules : []
  if (!rules.length) return false
  if (group.kind === 'fixed') return true
  const num = group.num ?? 1
  return group.rate === 1 && num === 1 && rules.length === 1 && rules[0]?.actualProb === 1
}

function formatDisplayLabel(group) {
  const rules = Array.isArray(group.rules) ? group.rules : []
  if (!group.isSelect && group.kind !== 'fixed' && rules.length === 1 && group.rate > 0 && group.rate < 1) {
    return `${(group.rate * 100).toFixed(1)}% 概率额外获得`
  }
  return formatRewardGroupLabel(group)
}

const displayGroups = computed(() => {
  const rawGroups = Array.isArray(props.acquisition?.groups) ? props.acquisition.groups : []
  if (!rawGroups.length) return []

  const fixedRules = []
  const otherGroups = []

  for (const group of rawGroups) {
    if (isGuaranteedGroup(group)) {
      fixedRules.push(...(group.rules || []))
    } else {
      otherGroups.push(group)
    }
  }

  const result = []
  if (fixedRules.length) {
    result.push({
      key: 'fixed-merged',
      isMergedFixed: true,
      isSelect: false,
      num: 1,
      poolIndex: 0,
      tagTone: 'gold',
      label: '固定必得',
      metaText: fixedRules.length > 1 ? `全部获得 · 共 ${fixedRules.length} 项` : '开启必得',
      rules: fixedRules
    })
  }

  const showPoolIndex = otherGroups.length > 1
  otherGroups.forEach((group, idx) => {
    const rules = Array.isArray(group.rules) ? group.rules : []
    const isChance = !group.isSelect && group.kind !== 'fixed' && group.rate > 0 && group.rate < 1
    let tagTone = 'gold'
    if (group.isSelect) tagTone = 'accent'
    else if (isChance) tagTone = 'default'

    result.push({
      key: `pool-${idx}`,
      isMergedFixed: false,
      isSelect: Boolean(group.isSelect),
      num: group.num ?? 1,
      rate: group.rate,
      poolIndex: showPoolIndex ? idx + 1 : 0,
      tagTone,
      label: formatDisplayLabel(group),
      metaText: rules.length > 1 ? `共 ${rules.length} 项` : '',
      rules
    })
  })

  return result
})

const summaryText = computed(() => {
  if (displayGroups.value.length < 2) return ''
  const parts = []
  const fixedGroup = displayGroups.value.find(g => g.isMergedFixed)
  const guaranteedPools = displayGroups.value.filter(g => !g.isMergedFixed && !g.isSelect && !(g.rate > 0 && g.rate < 1))
  const chancePools = displayGroups.value.filter(g => !g.isMergedFixed && !g.isSelect && g.rate > 0 && g.rate < 1)
  const selectPools = displayGroups.value.filter(g => g.isSelect)

  if (fixedGroup) parts.push(`固定必得 ${fixedGroup.rules.length} 项`)
  if (guaranteedPools.length) parts.push(`必抽随机池 ${guaranteedPools.length} 组`)
  if (chancePools.length) parts.push(`概率触发池 ${chancePools.length} 组`)
  if (selectPools.length) parts.push(`自选 ${selectPools.length} 组`)
  if (!parts.length) return ''
  return `以下各组独立结算：${parts.join(' + ')}`
})
</script>

<style scoped>
.acquisition-summary {
  margin-bottom: 10px;
  padding: 7px 12px;
  border-radius: 6px;
  background: var(--paper-soft, #eadcc3);
  border: 1px solid var(--border-faint, rgba(143, 115, 81, 0.34));
  color: var(--text-muted, #6b5134);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.5;
}

.acquisition-pool {
  margin-bottom: 12px;
  padding: 10px 12px 12px;
  border-radius: 8px;
  background: rgba(143, 115, 81, 0.08);
  border: 1px solid var(--border-faint, rgba(143, 115, 81, 0.32));
}

.acquisition-pool:last-child {
  margin-bottom: 0;
}

:global(.dark-mode) .acquisition-pool,
:global(.dark-theme) .acquisition-pool {
  background: rgba(255, 255, 255, 0.035);
  border-color: rgba(164, 130, 86, 0.26);
}

.acquisition-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  margin-bottom: 9px;
  padding-bottom: 7px;
  border-bottom: 1px solid var(--border-faint, rgba(143, 115, 81, 0.22));
  font-size: 13px;
}

.acquisition-pool-index {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 4px;
  background: rgba(66, 51, 38, 0.12);
  color: var(--text-main, #3e2a14);
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.5;
}

:global(.dark-mode) .acquisition-pool-index,
:global(.dark-theme) .acquisition-pool-index {
  background: rgba(239, 224, 191, 0.12);
  color: var(--text-main);
}

.acquisition-repeat {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-ink, #557574);
}

:global(.dark-mode) .acquisition-repeat,
:global(.dark-theme) .acquisition-repeat {
  color: var(--accent-bright, #9ec9c5);
}

.acquisition-meta {
  margin-left: auto;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted, #6b5134);
}

.acquisition-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
  gap: 8px;
}

.acquisition-entry {
  min-width: 0;
}

.acquisition-candidates {
  margin-top: 6px;
  font-size: 12.5px;
}

.acquisition-candidates__toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.42));
  background: var(--paper-soft, #eadcc3);
  color: var(--text-main, #3e2a14);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
  user-select: none;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.acquisition-candidates__toggle::-webkit-details-marker {
  display: none;
}

.acquisition-candidates__toggle::before {
  content: '▸';
  font-size: 10px;
  color: var(--text-muted, #6b5134);
  transition: transform 0.15s ease;
}

.acquisition-candidates[open] > .acquisition-candidates__toggle::before {
  transform: rotate(90deg);
}

.acquisition-candidates__toggle:hover {
  border-color: rgba(168, 125, 52, 0.78);
}

.acquisition-candidates__list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 6px;
}

@media (max-width: 640px) {
  .acquisition-pool {
    padding: 9px 9px 10px;
  }

  .acquisition-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
  }

  .acquisition-meta {
    margin-left: 0;
  }
}
</style>
