<template>
  <div class="dialog-lines paper-panel-solid">
    <div
      v-for="(line, idx) in lines"
      :key="idx"
      class="dialog-line"
      :class="{
        'option-row': line.isOption,
        'narration-row': !line.isOption && !line.speaker,
        'is-hit-line': idx === highlightLine
      }"
      :data-dialog-line="idx"
    >
      <template v-if="line.isOption">
        <span class="dialog-name is-player">小工匠</span>
        <div class="options-container">
          <div v-for="(opt, oIdx) in line.options" :key="oIdx" class="option-bubble">
            <span class="option-num">{{ oIdx + 1 }}.</span>
            <span class="option-text">{{ opt }}</span>
          </div>
        </div>
      </template>
      <template v-else>
        <span v-if="line.speaker" class="dialog-name">{{ line.speaker }}</span>
        <span class="dialog-text">{{ line.text }}</span>
      </template>
    </div>
  </div>
</template>

<script setup>
/**
 * TaskDialogLines —— 任务对话展示（典籍剧本卷轴风格）
 */
defineProps({
  lines: {
    type: Array,
    default: () => []
  },
  highlightLine: {
    type: Number,
    default: -1
  }
})
</script>

<style scoped>
.dialog-lines {
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  margin: 6px 0 2px;
  padding: 12px 14px;
  border-radius: 8px;
  border: 1px solid rgba(143, 115, 81, 0.32);
  background: rgba(248, 241, 226, 0.84);
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 60vh;
  overflow-y: auto;
  overscroll-behavior-y: auto;
  -webkit-overflow-scrolling: touch;
}
.dark-mode .dialog-lines,
.dark-theme .dialog-lines {
  background: rgba(36, 27, 19, 0.88);
  border-color: rgba(164, 130, 86, 0.3);
}
.dialog-line {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  line-height: 1.72;
  color: var(--text-main, #3e2a14);
  min-width: 0;
  text-align: left;
  text-shadow: none;
  -webkit-font-smoothing: antialiased;
}
.dialog-line.narration-row {
  padding: 4px 9px;
  border-radius: 6px;
  background: rgba(143, 115, 81, 0.08);
  color: var(--text-muted, #6b5134);
  font-style: italic;
}
.dialog-line.is-hit-line {
  padding: 5px 9px;
  margin: 0 -4px;
  border-radius: 6px;
  background: rgba(212, 160, 74, 0.22);
  border: 1px solid rgba(185, 122, 38, 0.45);
  box-shadow: 0 1px 6px rgba(185, 122, 38, 0.14);
}
.dark-mode .dialog-line.narration-row,
.dark-theme .dialog-line.narration-row {
  background: rgba(255, 240, 212, 0.05);
}
.dialog-name {
  flex: 0 0 auto;
  padding: 1px 7px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.5;
  color: #6c4514;
  background: rgba(168, 125, 52, 0.13);
  border: 1px solid rgba(168, 125, 52, 0.24);
  text-align: left;
}
.dialog-name.is-player {
  color: #f6e7c8;
  background: #4d3621;
  border-color: #4d3621;
}
.dark-mode .dialog-name,
.dark-theme .dialog-name {
  color: #ecc57d;
  background: rgba(212, 168, 86, 0.14);
  border-color: rgba(212, 168, 86, 0.28);
}
.dark-mode .dialog-name.is-player,
.dark-theme .dialog-name.is-player {
  color: #2b1d10;
  background: #d8ae66;
  border-color: #d8ae66;
}
.dialog-text {
  flex: 1;
  min-width: 0;
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: break-word;
  text-align: left;
}

.options-container {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  text-align: left;
}

.option-bubble {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  background: rgba(242, 229, 202, 0.88);
  border: 1px solid rgba(168, 125, 52, 0.36);
  border-radius: 999px;
  padding: 3px 11px;
  font-size: 12px;
  color: var(--text-main, #3e2a14);
  box-shadow: 0 1px 2px rgba(62, 42, 20, 0.08);
  text-align: left;
}

.option-num {
  font-weight: 800;
  color: #8a5a18;
  flex-shrink: 0;
}
.dark-mode .option-bubble,
.dark-theme .option-bubble {
  background: rgba(58, 44, 30, 0.92);
  border-color: rgba(212, 168, 86, 0.34);
  color: var(--text-main);
}

.dark-mode .option-num,
.dark-theme .option-num {
  color: #e9c279;
}

.option-text {
  font-weight: 600;
  min-width: 0;
  word-break: break-word;
  overflow-wrap: break-word;
}
</style>

<style>
.dark-mode .dialog-line.is-hit-line,
.dark-theme .dialog-line.is-hit-line {
  background: rgba(212, 168, 86, 0.22);
  border-color: rgba(212, 168, 86, 0.52);
  box-shadow: 0 1px 8px rgba(0, 0, 0, 0.28);
}
</style>
