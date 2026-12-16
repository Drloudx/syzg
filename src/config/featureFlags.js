/**
 * 功能阶段性上下架的唯一集中开关。
 *
 * 恢复流程（配合 `scripts/dev/manage-offline-assets.mjs`）：
 *   1. 恢复模拟招募（公测开放时）：
 *        - 运行 `node scripts/dev/manage-offline-assets.mjs --restore --scope=gacha`
 *        - 将 `ENABLE_GACHA_SIMULATOR` 改为 `true`
 *   2. 恢复角色/皮肤/魔物/怪物动态动作：
 *        - 运行 `node scripts/dev/manage-offline-assets.mjs --restore --scope=spine`
 *        - 将 `ENABLE_ENTITY_SPINE` 改为 `true`
 *        - 运行 `npm run data:build` 重建 `pets.json` 与 `monsters.json` 的生物 Spine 绑定
 */

/** 是否开放角色、皮肤、魔物与怪物的动态 Spine 骨骼动作展示（关闭时自动回退静态模型图/图鉴立绘） */
export const ENABLE_ENTITY_SPINE = false

/** 是否开放模拟招募页面（`/gacha`）；关闭时保留抽卡分析（`/gacha/analysis`） */
export const ENABLE_GACHA_SIMULATOR = false

/** 是否展示部分计算公式与换算系数（影响词条百科公式条目/规则文案及货运站报酬公式；修改后需重跑 `npm run data:build`） */
export const ENABLE_DESIGNER_FORMULAS = false

/** 是否在词条百科「伤害计算流程与结算顺序」中展示可展开的图示公式与解析卡片 */
export const ENABLE_GLOSSARY_FORMULA_DIAGRAMS = false

/** 是否展示尚未开放的「噩梦试炼」相关词条（修改后需重跑 `npm run data:build`） */
export const ENABLE_NIGHTMARE_TRIAL = false

/** 是否展示尚未开放的「瓦希什塔秘境（sp2）」相关词条（如秘境敌人异变「自愈」；修改后需重跑 `npm run data:build`） */
export const ENABLE_SP2_DUNGEON_CONTENT = false

/**
 * 判断某个站内路径/链接是否指向当前已屏蔽的功能路由。
 * 精准匹配 `/gacha`（含 `?query` / `#hash`），避免误伤 `/gacha/analysis`。
 */
export function isDisabledFeatureRoute(routeOrUrl) {
  if (ENABLE_GACHA_SIMULATOR) return false
  const raw = String(routeOrUrl || '').trim()
  if (!raw) return false
  const normalized = raw.replace(/^#/, '')
  return /^\/gacha(?:\/)?(?:[?#]|$)/.test(normalized)
}
