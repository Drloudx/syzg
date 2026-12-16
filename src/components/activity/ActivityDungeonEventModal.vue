<template>
  <UiModal
    :visible="visible"
    :title="event ? event.title : '事件详情'"
    width="760px"
    @update:visible="emit('update:visible', $event)"
  >
    <div v-if="event" class="ad-event-modal">
      <div class="ad-event-mode-bar">
        <div class="ad-event-mode-tabs" role="tablist">
          <button
            type="button"
            class="ad-mode-btn"
            :class="{ 'is-active': mode === 'interactive' }"
            @click="mode = 'interactive'"
          >交互推演</button>
          <button
            type="button"
            class="ad-mode-btn"
            :class="{ 'is-active': mode === 'all' }"
            @click="mode = 'all'"
          >全分支总览</button>
        </div>

        <div v-if="mode === 'interactive' && trail.length" class="ad-trail-crumbs" aria-label="当前推演路径">
          <template v-for="(nid, idx) in trail" :key="`${nid}-${idx}`">
            <span v-if="idx > 0" class="ad-crumb-sep">›</span>
            <button
              v-if="idx < trail.length - 1 || finishedOutcome"
              type="button"
              class="ad-crumb-btn"
              @click="jumpToTrailIndex(idx)"
            >{{ nodeLabel(nid) }}</button>
            <span v-else class="ad-crumb-current">{{ nodeLabel(nid) }}</span>
          </template>
          <template v-if="finishedOutcome">
            <span class="ad-crumb-sep">›</span>
            <span class="ad-crumb-current">事件结算</span>
          </template>
        </div>
      </div>

      <!-- 模式 A：交互推演（按游戏内节点逐层点选） -->
      <div v-if="mode === 'interactive'" class="ad-trace-wrap">
        <div v-if="currentNode" class="ad-node-box">
          <div class="ad-node-stage-row">
            <span class="ad-node-id-pill">{{ nodeLabel(currentNode.id) }}</span>
            <span class="ad-stage-step">第 {{ trail.length }} 步</span>
          </div>

          <div v-if="currentNode.image" class="ad-node-banner">
            <img :src="getImageUrl(currentNode.image)" :alt="event.title" loading="lazy" decoding="async" />
          </div>
          <p class="ad-node-text">{{ currentNode.text }}</p>

          <div v-if="!finishedOutcome" class="ad-options-list">
            <div
              v-for="opt in currentNode.options"
              :key="opt.id"
              class="ad-option-block"
            >
              <div class="ad-option-head">
                <strong class="ad-option-btn-title">{{ opt.buttonText }}</strong>
              </div>
              <div v-if="opt.buttonDesc" class="ad-option-desc-box">
                <span class="ad-option-desc-text">{{ opt.buttonDesc }}</span>
              </div>
              <div class="ad-outcomes-list">
                <button
                  v-for="(out, idx) in opt.outcomes"
                  :key="idx"
                  type="button"
                  class="ad-outcome-action"
                  @click="pickOutcome(out)"
                >
                  <span class="ad-chance-pill">{{ out.chance }}%</span>
                  <span class="ad-outcome-summary">{{ summarizeOutcome(out) }}</span>
                  <span class="ad-outcome-arrow">{{ out.nextNodeId ? '继续 →' : '查看结算 →' }}</span>
                </button>
              </div>
            </div>
          </div>

          <div v-else class="ad-finished-box">
            <div class="ad-finished-head">
              <span class="ad-finished-tag">事件结算</span>
              <span class="ad-finished-hint">本次分支推演已结束，可返回上一步尝试其他选项</span>
            </div>
            <div class="ad-outcome-detail">
              <OutcomeDetails
                :outcome="finishedOutcome"
                :preview-layer="previewLayer"
                :node-label="nodeLabel"
                @open-item="emit('open-item', $event)"
                @open-monster="(mon) => emit('open-monster', mon)"
              />
            </div>
          </div>

          <div class="ad-trace-footer">
            <button
              type="button"
              class="ad-back-step-btn"
              :disabled="trail.length <= 1 && !finishedOutcome"
              @click="stepBack"
            >← 返回上一步</button>
            <button
              type="button"
              class="ad-reset-btn"
              :disabled="trail.length <= 1 && !finishedOutcome"
              @click="resetTrace"
            >重置到起点</button>
          </div>
        </div>
      </div>

      <!-- 模式 B：全分支总览（一屏看清所有节点与产出） -->
      <div v-else class="ad-all-nodes">
        <div
          v-for="node in orderedNodes"
          :key="node.id"
          :ref="(el) => setNodeCardRef(node.id, el)"
          class="ad-all-node-card"
          :class="{ 'is-highlighted': highlightedNodeId === node.id }"
        >
          <div class="ad-all-node-head">
            <span class="ad-node-id-pill">{{ nodeLabel(node.id) }}</span>
            <p class="ad-all-node-text">{{ node.text }}</p>
          </div>
          <div v-for="opt in node.options" :key="opt.id" class="ad-all-opt">
            <div class="ad-option-head">
              <strong class="ad-option-btn-title">{{ opt.buttonText }}</strong>
            </div>
            <div v-if="opt.buttonDesc" class="ad-option-desc-box">
              <span class="ad-option-desc-text">{{ opt.buttonDesc }}</span>
            </div>
            <div class="ad-all-outcomes-wrap">
              <div v-for="(out, idx) in opt.outcomes" :key="idx" class="ad-all-outcome-row">
                <span class="ad-chance-pill">{{ out.chance }}%</span>
                <div class="ad-all-outcome-body">
                  <OutcomeDetails
                    :outcome="out"
                    :preview-layer="previewLayer"
                    :node-label="nodeLabel"
                    :omit-jump-placeholder="Boolean(out.nextNodeId)"
                    @open-item="emit('open-item', $event)"
                    @open-monster="(mon) => emit('open-monster', mon)"
                  />
                  <button
                    v-if="out.nextNodeId"
                    type="button"
                    class="ad-next-node-btn"
                    @click="scrollToNode(out.nextNodeId)"
                  >前往 {{ nodeLabel(out.nextNodeId) }} →</button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </UiModal>
</template>

<script setup>
import { computed, defineComponent, h, ref, watch } from 'vue'
import UiModal from '../ui/UiModal.vue'
import { getImageUrl } from '../../utils/env.js'

const props = defineProps({
  visible: { type: Boolean, default: false },
  event: { type: Object, default: null },
  previewLayer: { type: Object, default: null }
})

const emit = defineEmits(['update:visible', 'open-item', 'open-monster'])

const mode = ref('interactive')
const trail = ref([])
const finishedOutcome = ref(null)
const highlightedNodeId = ref('')
const nodeCardRefs = new Map()
let highlightTimer = null

const setNodeCardRef = (id, el) => {
  if (el) nodeCardRefs.set(id, el)
  else nodeCardRefs.delete(id)
}

const resetTrace = () => {
  mode.value = 'interactive'
  finishedOutcome.value = null
  trail.value = props.event?.startNodeId ? [props.event.startNodeId] : []
}

watch(() => [props.visible, props.event?.id], () => {
  if (props.visible && props.event) {
    resetTrace()
    highlightedNodeId.value = ''
  }
})

const currentNode = computed(() => {
  if (!props.event?.nodes) return null
  const id = trail.value[trail.value.length - 1] || props.event.startNodeId
  return props.event.nodes[id] || null
})

const orderedNodes = computed(() => {
  if (!props.event?.nodes) return []
  const start = props.event.startNodeId || 'node_1'
  return Object.values(props.event.nodes).sort((a, b) => {
    if (a.id === start) return -1
    if (b.id === start) return 1
    return a.id.localeCompare(b.id, undefined, { numeric: true })
  })
})

const nodeLabelMap = computed(() => {
  const map = new Map()
  const start = props.event?.startNodeId || 'node_1'
  let nodeIdx = 1
  for (const node of orderedNodes.value) {
    if (node.id === start) {
      map.set(node.id, '起点')
    } else {
      nodeIdx += 1
      map.set(node.id, `节点 ${nodeIdx}`)
    }
  }
  return map
})

const nodeLabel = (id) => {
  if (!id) return ''
  return nodeLabelMap.value.get(id) || id
}

const scrollToNode = (id) => {
  const el = nodeCardRefs.get(id)
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  highlightedNodeId.value = id
  if (highlightTimer) clearTimeout(highlightTimer)
  highlightTimer = setTimeout(() => {
    highlightedNodeId.value = ''
  }, 1600)
}

const pickOutcome = out => {
  if (out.nextNodeId && props.event?.nodes?.[out.nextNodeId]) {
    trail.value = [...trail.value, out.nextNodeId]
    return
  }
  finishedOutcome.value = out
}

const jumpToTrailIndex = (idx) => {
  finishedOutcome.value = null
  trail.value = trail.value.slice(0, idx + 1)
}

const stepBack = () => {
  if (finishedOutcome.value) {
    finishedOutcome.value = null
    return
  }
  if (trail.value.length > 1) {
    trail.value = trail.value.slice(0, -1)
  }
}

const formatDeltaText = out => {
  const parts = []
  if (out.hpChangeRate) {
    const pct = Math.round(out.hpChangeRate * 100)
    parts.push(`生命 ${pct > 0 ? `+${pct}` : pct}%`)
  }
  if (out.mpChangeRate) {
    const pct = Math.round(out.mpChangeRate * 100)
    parts.push(`法力 ${pct > 0 ? `+${pct}` : pct}%`)
  }
  return parts.join(' · ')
}

const summarizeTargetHint = (nodeId) => {
  const target = props.event?.nodes?.[nodeId]
  if (!target || !Array.isArray(target.options) || target.options.length !== 1) return ''
  const onlyOpt = target.options[0]
  if (!onlyOpt?.buttonText) return ''
  return onlyOpt.buttonText
}

const summarizeOutcome = out => {
  if (out.actionType === 'changeHpMp') {
    const delta = formatDeltaText(out) || '状态调整'
    return out.nextNodeId ? `${delta}，前往 ${nodeLabel(out.nextNodeId)}` : delta
  }
  if (out.actionType === 'reward') {
    const first = out.reward?.groups?.[0]?.rules?.[0]
    const base = first ? `获得 ${first.name}` : '获得奖励'
    return out.nextNodeId ? `${base}，前往 ${nodeLabel(out.nextNodeId)}` : base
  }
  if (out.actionType === 'randomBuff') {
    const first = out.buffs?.[0]
    const isDebuff = out.buffs?.every(b => (b.tags || []).includes('减益'))
    const kind = isDebuff ? '减益' : '增益'
    return out.buffs?.length > 1 ? `随机${kind}（${out.buffs.length} 选 1）` : `获得「${first?.name || kind}」`
  }
  if (out.actionType === 'battle') return `触发战斗：${out.battleRoom?.name || '敌人'}`
  if (out.nextNodeId) {
    const hint = summarizeTargetHint(out.nextNodeId)
    return hint ? `进入 ${nodeLabel(out.nextNodeId)}（${hint}）` : `进入 ${nodeLabel(out.nextNodeId)}`
  }
  return '结束事件'
}

/** 渲染单条结果详情（支持奖励物品点击、Buff 展示、战斗怪物点击）。 */
const OutcomeDetails = defineComponent({
  name: 'OutcomeDetails',
  props: {
    outcome: { type: Object, required: true },
    previewLayer: { type: Object, default: null },
    nodeLabel: { type: Function, default: (id) => id },
    omitJumpPlaceholder: { type: Boolean, default: false }
  },
  emits: ['open-item', 'open-monster'],
  setup(p, { emit: innerEmit }) {
    return () => {
      const out = p.outcome
      const nodes = []

      if (out.actionType === 'changeHpMp') {
        const text = formatDeltaText(out)
        if (text) nodes.push(h('span', { class: 'ad-effect-pill' }, text))
      }

      if (out.actionType === 'reward' && out.reward) {
        const rewardPills = []
        for (const cur of out.reward.currencies || []) {
          rewardPills.push(h('span', { class: 'ad-reward-chip' }, `${cur.label} ×${cur.num}`))
        }
        for (const grp of out.reward.groups || []) {
          for (const rule of grp.rules || []) {
            const countText = rule.min === rule.max ? `×${rule.min}` : `×${rule.min}~${rule.max}`
            rewardPills.push(
              h('button', {
                type: 'button',
                class: `ad-reward-chip is-clickable q-${rule.quality || 1}`,
                onClick: () => innerEmit('open-item', rule.typeId)
              }, [
                rule.icon ? h('img', {
                  src: getImageUrl(`/images/Common_ItemIcon/${rule.icon}.webp`),
                  alt: rule.name,
                  class: 'ad-chip-icon'
                }) : null,
                h('span', `${rule.name} ${countText}`)
              ])
            )
          }
        }
        if (out.layerLimits?.length) {
          const limitStr = out.layerLimits
            .map(l => `${l.minLayer === l.maxLayer ? `第${l.minLayer}层` : `第${l.minLayer}~${l.maxLayer}层`}限${l.limit}次`)
            .join(' / ')
          rewardPills.push(h('span', { class: 'ad-limit-note' }, limitStr))
        }
        nodes.push(h('div', { class: 'ad-chip-row' }, rewardPills))
      }

      if (out.actionType === 'randomBuff' && out.buffs?.length) {
        if (out.buffs.length > 1) {
          nodes.push(h('div', { class: 'ad-buff-pool-note' }, `以下 ${out.buffs.length} 项随机抽取 1 项：`))
        }
        nodes.push(
          h('div', { class: 'ad-buff-list' }, out.buffs.map(b =>
            h('div', { class: 'ad-buff-row' }, [
              b.icon ? h('img', {
                src: getImageUrl(`/images/CombatPanel_Atlas/${b.icon}.webp`),
                alt: b.name,
                class: 'ad-buff-icon'
              }) : null,
              h('div', { class: 'ad-buff-copy' }, [
                h('strong', `${b.name}${b.roomNum ? `（持续 ${b.roomNum} 房）` : ''}`),
                b.desc ? h('span', b.desc) : null
              ])
            ])
          ))
        )
      }

      if (out.actionType === 'battle' && out.battleRoom) {
        const rounds = out.battleRoom.rounds || []
        const layerAtk = p.previewLayer?.scaleAtk || 1
        const layerHp = p.previewLayer?.scaleHp || 1
        nodes.push(
          h('div', { class: 'ad-battle-box' }, [
            h('div', { class: 'ad-battle-title' }, `触发战斗 · ${out.battleRoom.name}`),
            ...rounds.map((wave, wi) =>
              h('div', { class: 'ad-wave-row' }, [
                h('span', { class: 'ad-wave-idx' }, `第 ${wi + 1} 波：`),
                ...wave.map(mon =>
                  h('button', {
                    type: 'button',
                    class: 'ad-mon-pill',
                    onClick: () => innerEmit('open-monster', {
                      ...mon,
                      levelScale: Number(((mon.monScaleAtk || 1) * layerAtk).toFixed(4)),
                      levelScaleHp: Number(((mon.monScaleHp || 1) * layerHp).toFixed(4))
                    })
                  }, [
                    h('img', {
                      src: getImageUrl(`/images/HeadIconAtals/${mon.icon || 'avatar_Mon_001'}.webp`),
                      alt: mon.name,
                      class: 'ad-mon-avatar'
                    }),
                    h('span', mon.name),
                    mon.count > 1 ? h('span', { class: 'ad-mon-cnt' }, `×${mon.count}`) : null
                  ])
                )
              ])
            )
          ])
        )
      }

      if (!nodes.length && !p.omitJumpPlaceholder) {
        nodes.push(h('span', { class: 'ad-effect-pill' }, out.nextNodeId ? `进入 ${p.nodeLabel(out.nextNodeId)}` : '无附加效果'))
      }

      return nodes.length ? h('div', { class: 'ad-outcome-details-wrap' }, nodes) : null
    }
  }
})
</script>

<style scoped>
.ad-event-modal {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ad-event-mode-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.ad-event-mode-tabs {
  display: inline-flex;
  padding: 3px;
  border-radius: 999px;
  background: var(--ad-ev-tab-track, rgba(139, 108, 72, 0.14));
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.32));
  gap: 3px;
}

.ad-mode-btn {
  padding: 5px 14px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-main, #3e2a14);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.ad-mode-btn:hover:not(.is-active) {
  background: var(--ad-ev-btn-hover, rgba(139, 108, 72, 0.1));
}

.ad-mode-btn.is-active {
  background: var(--ad-ev-active-bg, #4e3422);
  color: var(--ad-ev-active-color, #fff6e8);
  border-color: var(--ad-ev-active-border, #4e3422);
}

.ad-trail-crumbs {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  font-size: 12px;
  color: var(--text-muted);
}

.ad-crumb-sep {
  opacity: 0.6;
}

.ad-crumb-btn {
  padding: 2px 6px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ad-ev-arrow-color, #8b5a2b);
  font-size: 12px;
  cursor: pointer;
}

.ad-crumb-btn:hover {
  background: var(--ad-ev-btn-hover, rgba(139, 108, 72, 0.12));
  text-decoration: underline;
}

.ad-crumb-current {
  padding: 2px 7px;
  border-radius: 4px;
  background: var(--ad-ev-chance-bg, rgba(139, 90, 43, 0.14));
  color: var(--text-main, #3e2a14);
  font-weight: 700;
}

.ad-node-box,
.ad-all-node-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  border-radius: 8px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.34));
  background: var(--ad-ev-card-bg, rgba(232, 218, 193, 0.9));
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.ad-all-node-card.is-highlighted {
  border-color: var(--ad-ev-highlight-border, #9b6428);
  box-shadow: 0 0 0 2px var(--ad-ev-highlight-ring, rgba(155, 100, 40, 0.26));
}

.ad-node-stage-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ad-stage-step {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

.ad-node-banner {
  align-self: center;
  max-width: 100%;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid rgba(143, 115, 81, 0.28);
}

.ad-node-banner img {
  display: block;
  width: auto;
  max-width: 100%;
  max-height: 220px;
  height: auto;
  object-fit: contain;
}

.ad-node-text,
.ad-all-node-text {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--text-main);
}

.ad-options-list,
.ad-all-nodes {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ad-option-block,
.ad-all-opt {
  padding: 12px 13px;
  border-radius: 8px;
  border: 1px solid var(--border-soft, rgba(139, 108, 72, 0.3));
  background: var(--ad-ev-opt-bg, rgba(224, 208, 180, 0.72));
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.ad-option-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ad-option-btn-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-main, #3b2410);
}

.ad-option-desc-box {
  padding: 7px 11px;
  border-radius: 6px;
  background: var(--ad-ev-desc-bg, rgba(249, 241, 224, 0.85));
  border: 1px solid var(--ad-ev-desc-border, rgba(155, 118, 72, 0.34));
  line-height: 1.55;
}

.ad-option-desc-text {
  font-size: 13px;
  color: var(--ad-ev-desc-text, #422b16);
  font-weight: 500;
}

.ad-outcomes-list,
.ad-all-outcomes-wrap {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-soft, rgba(139, 108, 72, 0.28));
}

.ad-outcome-action {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 11px;
  border-radius: 6px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.38));
  background: var(--ad-ev-action-bg, rgba(242, 232, 211, 0.92));
  color: var(--text-main, #3e2a14);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.ad-outcome-action:hover {
  border-color: var(--ad-ev-highlight-border, #8b5a2b);
  background: var(--ad-ev-action-hover-bg, rgba(249, 241, 224, 0.98));
}

.ad-chance-pill {
  flex-shrink: 0;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ad-ev-chance-bg, rgba(139, 90, 43, 0.16));
  color: var(--ad-ev-chance-color, #6f451f);
  font-size: 12px;
  font-weight: 700;
}

.ad-outcome-summary {
  flex: 1;
  font-weight: 500;
}

.ad-outcome-arrow {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--ad-ev-arrow-color, #8b5a2b);
  font-weight: 600;
}

.ad-finished-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--border-soft, rgba(139, 90, 43, 0.35));
  background: var(--ad-ev-opt-bg, rgba(226, 211, 184, 0.82));
}

.ad-finished-head,
.ad-all-node-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ad-finished-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.ad-all-node-head {
  justify-content: flex-start;
  align-items: flex-start;
  flex-wrap: nowrap;
}

.ad-finished-tag,
.ad-node-id-pill {
  padding: 2px 9px;
  border-radius: 4px;
  background: var(--ad-ev-active-bg, #4e3422);
  color: var(--ad-ev-active-color, #fff6e8);
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.ad-trace-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--border-soft, rgba(143, 115, 81, 0.28));
}

.ad-reset-btn,
.ad-back-step-btn {
  padding: 6px 14px;
  border-radius: 6px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.45));
  background: var(--ad-ev-btn-bg, rgba(242, 232, 211, 0.95));
  color: var(--text-main, #3e2a14);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, opacity 0.15s ease;
}

.ad-reset-btn:hover:not(:disabled),
.ad-back-step-btn:hover:not(:disabled) {
  border-color: var(--ad-ev-highlight-border, #8b5a2b);
  background: var(--ad-ev-action-hover-bg, rgba(249, 241, 224, 0.98));
}

.ad-reset-btn:disabled,
.ad-back-step-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.ad-all-outcome-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.ad-all-outcome-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

.ad-next-node-btn {
  display: inline-flex;
  align-items: center;
  padding: 3px 10px;
  border-radius: 6px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.4));
  background: var(--ad-ev-action-bg, rgba(242, 232, 211, 0.9));
  color: var(--ad-ev-arrow-color, #7a4a1d);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.ad-next-node-btn:hover {
  border-color: var(--ad-ev-highlight-border, #8b5a2b);
  background: var(--ad-ev-action-hover-bg, rgba(249, 241, 224, 0.98));
}

:deep(.ad-outcome-details-wrap) {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
}

:deep(.ad-buff-pool-note) {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

:deep(.ad-effect-pill) {
  display: inline-flex;
  align-self: flex-start;
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--ad-ev-effect-bg, rgba(78, 122, 92, 0.14));
  color: var(--ad-ev-effect-color, #2f5b3f);
  font-size: 12px;
  font-weight: 600;
}

:deep(.ad-chip-row) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

:deep(.ad-reward-chip) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 12px;
  border: 1px solid var(--border-soft, rgba(143, 115, 81, 0.34));
  background: var(--ad-ev-chip-bg, rgba(238, 226, 202, 0.82));
  color: var(--text-main, #3e2a14);
  font-size: 12px;
}

:deep(.ad-reward-chip.is-clickable) {
  cursor: pointer;
}

:deep(.ad-reward-chip.is-clickable:hover) {
  border-color: #8b5a2b;
}

:deep(.ad-chip-icon) {
  width: 18px;
  height: 18px;
  object-fit: contain;
}

:deep(.ad-limit-note) {
  font-size: 12px;
  color: var(--text-muted);
}

:deep(.ad-buff-list) {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

:deep(.ad-buff-row) {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 9px;
  border-radius: 6px;
  background: var(--ad-ev-action-bg, rgba(242, 232, 211, 0.85));
  border: 1px solid var(--border-soft, rgba(139, 108, 72, 0.28));
}

:deep(.ad-buff-icon) {
  width: 24px;
  height: 24px;
  object-fit: contain;
  flex-shrink: 0;
}

:deep(.ad-buff-copy) {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

:deep(.ad-buff-copy span) {
  color: var(--text-muted);
}

:deep(.ad-battle-box) {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border-radius: 6px;
  background: var(--ad-ev-battle-bg, rgba(168, 56, 48, 0.06));
  border: 1px solid var(--ad-ev-battle-border, rgba(168, 56, 48, 0.18));
}

:deep(.ad-battle-title) {
  font-size: 12px;
  font-weight: 700;
  color: var(--ad-ev-battle-color, #8f2c24);
}

:deep(.ad-wave-row) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

:deep(.ad-wave-idx) {
  font-size: 12px;
  color: var(--text-muted);
}

:deep(.ad-mon-pill) {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px 2px 4px;
  border-radius: 999px;
  border: 1px solid var(--border-soft, rgba(139, 108, 72, 0.3));
  background: var(--ad-ev-mon-bg, rgba(255, 252, 245, 0.92));
  font-size: 12px;
  color: var(--text-main);
  cursor: pointer;
}

:deep(.ad-mon-pill:hover) {
  border-color: #8b5a2b;
}

:deep(.ad-mon-avatar) {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  object-fit: cover;
}

:deep(.ad-mon-cnt) {
  font-weight: 700;
  color: var(--ad-ev-mon-cnt, #7c4820);
}

@media (max-width: 600px) {
  .ad-all-node-head {
    flex-direction: column;
  }

  .ad-trace-footer {
    justify-content: stretch;
  }

  .ad-trace-footer .ad-back-step-btn,
  .ad-trace-footer .ad-reset-btn {
    flex: 1;
    text-align: center;
  }
}
</style>

<style>
.dark-mode,
.dark-theme {
  --ad-ev-tab-track: rgba(255, 240, 210, 0.08);
  --ad-ev-btn-bg: rgba(62, 46, 32, 0.94);
  --ad-ev-btn-hover: rgba(216, 175, 86, 0.14);
  --ad-ev-active-bg: #7a5832;
  --ad-ev-active-color: #fff6e8;
  --ad-ev-active-border: #b88a3a;
  --ad-ev-card-bg: rgba(46, 34, 24, 0.94);
  --ad-ev-opt-bg: rgba(58, 43, 30, 0.84);
  --ad-ev-desc-bg: rgba(36, 26, 18, 0.72);
  --ad-ev-desc-border: rgba(216, 175, 86, 0.28);
  --ad-ev-desc-text: #f0e2c8;
  --ad-ev-highlight-border: #d8af56;
  --ad-ev-highlight-ring: rgba(216, 175, 86, 0.28);
  --ad-ev-action-bg: rgba(68, 50, 35, 0.9);
  --ad-ev-action-hover-bg: rgba(86, 63, 44, 0.96);
  --ad-ev-chance-bg: rgba(216, 175, 86, 0.18);
  --ad-ev-chance-color: #e2b86b;
  --ad-ev-arrow-color: #d8af56;
  --ad-ev-effect-bg: rgba(94, 166, 118, 0.18);
  --ad-ev-effect-color: #9ed9b1;
  --ad-ev-chip-bg: rgba(62, 46, 32, 0.88);
  --ad-ev-battle-bg: rgba(196, 64, 43, 0.14);
  --ad-ev-battle-border: rgba(226, 128, 112, 0.35);
  --ad-ev-battle-color: #f3a195;
  --ad-ev-mon-bg: rgba(66, 49, 34, 0.9);
  --ad-ev-mon-cnt: #e5b963;
}
</style>
