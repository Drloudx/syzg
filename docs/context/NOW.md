# NOW —— 当前状态与断点

> 接续工作时**先读这一份**。它只保留当前目标、阻塞与下一步。
> 历史过程在 [开发日志](../history/dev-logs)；长期规则在 [AGENTS.md](../../AGENTS.md)。
> 状态直接修订，不追加矛盾快照。
>
> **何时读**：接续任务、排期或需要知道"现在做到哪了"时。
> **何时更新**：状态实质变化时（完成一项、新增阻塞、改变下一步）。**不写"本轮又做了什么"。**

**核对时间**：2026-12-17 ｜ **最近代码提交**：已推送 `origin/main`（物品详情获取途径升级与通用资源汇总瘦身、任务图鉴奖励搜索与剧情命中滚动定位修复） ｜ **分支**：`main`

---

## 一、当前状态

| 项 | 值 |
| --- | --- |
| 线上域名 | `https://syzgwiki.top`（**已上线 2026-10-21**；经 EdgeOne → Cloudflare 双层，详见 [DOMAIN_MIGRATION](DOMAIN_MIGRATION.md) §九） |
| 仓库 | `Drloudx/syzg`（`main`） |
| 部署 | Cloudflare Pages 项目 `syzg`，推送即上线 |
| 后端 | `functions/api/[[path]].js`（总入口）+ `server/api/`（6 模块）+ D1 `syzg-comments`（2026-12-13 由 `myrzg-comments` 迁移完成，旧库已留本地归档并删除） |
| 数据源版本 | **1.7.15 付费测 (cdnVer 38)**；热更配置表（63 张）、剧情（675 条清单 / 新增 376 + 变更 51 已解密）、源码（2681 .cs，匹配 CDN `A0A4112C`）、Addressables/图片（`2026-11-24` CDN 258 个变更包已拉取）已同步 |
| 单测 | `npm run test:unit` 607 项全绿；`npm run test:migration` 118/118 全绿；`npx vite build` 通过 |
| 最近重点修复 | 物品详情「获取途径」移除原表 `origin` 兜底闪现并升级为双列网格 + 数量徽标 + 一键展开/收起 + 站内直达跳转，剔除 24 条未开放 `sp2` 秘境事件泄露并合并 16 处连续楼层区间，将银币/营地经验值/2 种经验手记/2 种铸晶石共 6 种通用资源收口为大类汇总（`item-sources.json` `475.9 KB → 405.2 KB`）；任务图鉴新增全量奖励搜索（含第 5 项及步骤奖励）、`搜索范围：全部 / 仅奖励 / 仅剧情`、命中分层排序与暖金高亮，并修复剧情命中只展开不滚动内层 `.dialog-lines` 的定位 Bug 及补充命中行高亮 |
| 已知未修 | 6 项，见 [HANDOVER 十、当前遗留](HANDOVER.md#十当前遗留2026-12-10-核对)；蜘蛛头冠幼体数量异常等反馈已提交 |
| 本轮新增遗留 | 家具图标缺 125 个（沿袭 11-09）；`pet_101` 青铜迷迷可变异模型官方缺失（非本项目可修）；`item_10122/10123/30055/30056` 2026-11-24 图集暂无 |

### 本次推送（2026-12-17，详见 [2026-12-17 开发汇总](../history/dev-logs/2026-12/2026-12-17.md)）

- **物品详情「获取途径」修复、数据瘦身与 UI 升级**：
  - [ItemDetailModal.vue](../../src/components/ItemDetailModal.vue) 改为严格互斥四态并移除 `itemOrigin` 兜底块与无效死按钮，根治加载期闪现未翻译内部 ID；常规分组保持默认折叠，新增顶部概览与「全部展开/收起」、手风琴数量徽标、桌面端 2 列网格、单组超 12 条溢出折叠及胶囊式 `前往 ▸`（补齐 `tower` / `activity` / `signIn` / `pack` 站内直达）。
  - [supplementalItemSources.js](../../src/utils/supplementalItemSources.js) 剔除 24 条未开放 `sp2` 秘境事件泄露并将 16 处长楼层串合并为连续区间（如 `第 2～15 层`）；[searchData.js](../../src/utils/searchData.js) 将银币、营地经验值、前辈/精英冒险家手记、破碎/稳定铸晶石共 6 种通用资源收口为 `type: 'summary'` 大类汇总（补齐任务奖励与货运站订单，前端 2 列平铺不展开），[item-sources.json](../../public/data/parsed/item-sources.json) 降至 `405.2 KB`（`-70.7 KB`）。
- **任务图鉴奖励搜索、范围切换与剧情命中滚动定位修复**：
  - [taskParser.js](../../src/utils/taskParser.js) 为 [tasks-list.json](../../public/data/parsed/tasks-list.json) 补全 `reward.totalCount` 与溢出/步骤奖励索引 `rewardExtra`（Gzip 仅 `+1.7 KB`）；[TasksView.vue](../../src/views/TasksView.vue) 支持搜索全部任务奖励，新增 `搜索范围：全部 / 仅奖励 / 仅剧情`（同步 `?scope=`）、按命中相关性置顶排序与暖金琥珀色「奖励命中」展示条。
  - 修复 `revealDialogHit()` 未滚动内层 `.dialog-lines` 容器导致命中台词停在顶部的缺陷，并在 [TaskDialogLines.vue](../../src/components/TaskDialogLines.vue) 新增 `highlightLine` 暖金高亮命中台词行。
- **验证**：5 组相关单测 `52 / 52` 通过、`npx vite build` 通过（`17.01s`）、`git diff --check` 通过。

### 本次推送（2026-12-16 晚 ~ 12-17 凌晨，详见 [2026-12-16 开发汇总](../history/dev-logs/2026-12/2026-12-16.md)）

- **角色/魔物/怪物动态动作下架与模拟招募暂闭（可按需分别一键恢复）**：
  - 新增 [manage-offline-assets.mjs](../../scripts/dev/manage-offline-assets.mjs) 将 `188` 个外放素材（`59.17 MB`：`spine` 组 `127` 套 `.sbp` + `gacha` 组 `61` 个抽卡专属文件）带 SHA-256 校验清单归档至 `../vue-myrzg备份-资源/offline-assets-20261216/` 并移出 `public/`；重建 [pets.json](../../public/data/parsed/pets.json) 与 [monsters.json](../../public/data/parsed/monsters.json) 清空 `spine` 绑定，[gacha.mjs](../../scripts/parse/gacha.mjs) 回退备份目录查存在性保持 `gacha.json` 不变。
  - 新增 [featureFlags.js](../../src/config/featureFlags.js)（`ENABLE_ENTITY_SPINE = false`、`ENABLE_GACHA_SIMULATOR = false`、`ENABLE_DESIGNER_FORMULAS = false`、`ENABLE_GLOSSARY_FORMULA_DIAGRAMS = false`、`ENABLE_NIGHTMARE_TRIAL = false`、`ENABLE_SP2_DUNGEON_CONTENT = false`）与 [FeatureUnavailableView.vue](../../src/views/FeatureUnavailableView.vue)，统一屏蔽 `/gacha` 全站入口（含首页默认及线上 D1 卡片自动过滤并以「伤害计算」补位、全局搜索、导航、活动页、物品详情跳转、404 快捷入口），保留 `/gacha/analysis`；直链 `/#/gacha` 显示「模拟招募暂未开放」占位页；角色/皮肤/魔物/怪物无缝回退静态模型图与图鉴立绘。
- **取消部分公式展示、隐藏未开放内容与词条百科方案 A 重构**：
  - [glossaryEncyclopedia.js](../../src/config/glossaryEncyclopedia.js)、[GlossaryView.vue](../../src/views/GlossaryView.vue) 与 [FreightView.vue](../../src/views/FreightView.vue) 取消部分公式展示（收起 5 条纯公式条目、去公式化保留攻速 `+300%` / 冷却 `50%` / 穿透 `100%` 等实用上限、隐藏货运站报酬公式；`/damage` 伤害计算器不动），并隐藏未开放的「噩梦试炼」19 条词条（57 条 `nt_*` 原表 Buff）与 `sp2` 瓦希什塔秘境异变「自愈」。
  - 补齐 `public/images/CombatPanel_Atlas/` 缺失的 `11` 张 `28×28` Buff 图标（`7.72 KB`）；按方案 A 重构词条百科为四大精炼板块（`异常与状态 40` 含「重伤」与 8 条怪物异变 + `战斗属性 10` + `核心机制 7` + `职业被动 9` 源自 `raw/general.json` `jobPaBuffConfDes` 并配职业纹章与角色直达，总计 `66` 条，`glossary.json` `514 KB → 187 KB`，`search-index.json` `1241 KB → 1137 KB`），移除当前 `onlyHelpOnce=true` 下不触发的「轻伤」，并按 `MonSpecialBuff.cs` 校准 7 条精英怪物异变数值（活性 10 秒 / 地刺每 3 次攻击 / 震颤 1 秒眩晕 / 电涌 5 秒 / 灼热 3 次普攻与燃烧 / 风暴 4 秒冷却）；[buffParser.js](../../src/utils/buffParser.js) 与 [buffSourceIndex.js](../../src/utils/buffSourceIndex.js) 按 C# 源码校准护盾比例、伤害转化生命、受击承伤、双防削减及触发时机文案（同步刷新 8 位近卫角色与 `heroes.json` / `heroes-list.json` / `monsters.json`）。
- **活动秘境事件弹窗升级与冒险日记词条核查**：
  - [ActivityDungeonEventModal.vue](../../src/components/activity/ActivityDungeonEventModal.vue) 将内部节点 ID（`node_*`）映射为「起点 / 节点 2 / 节点 3…」，顶栏改为可点击路径面包屑并将「返回上一步」「重置到起点」移至交互推演底部操作栏，全分支总览支持点击「前往 节点 N →」平滑滚动高亮，将局内选项说明（`buttonDesc`）提升至选项标题正下方独立高亮羊皮纸说明条（去「局内描述」徽标）；全量核查 10 个秘境事件 Buff（15/16 参数完全一致，「祝福：嗜血」依约保留官方原文不额外加注）。
  - 只读核查 `/diary?tab=word` 全部 47 条词条（`CT001~CT028`）与 14 本书籍（36 张书页）：经 `raw/condition.json`、`raw/task.json` 主线链（`m_00_0 → m_3_13`）及 `ExtentionMethod.cs` 核实，全部可在序章～第三章正常解锁（含 `CT004` 经序章支线 `s_0_6` 解锁、`CT028` 随 `m_3_12` 完成解锁），无第四、五章剧透。
- **验证与待核实**：
  - 词条/开关/货运站/动态动作 5 组单测 `35 / 35` 通过、`activity-dungeons.test.mjs` `3 / 3` 通过；`npx vite build` 通过（`24.47s`，`resource-manifests` 图片版本 `4,440` 条，验证 `dist/images/gacha`、`dist/images/spine` 不存在且 `.sbp` 计数为 `0`）；`git diff --check` 通过。
  - 待核实项：`tests/ui/combat-rules.spec.js` 与 [ActivityDungeonEventModal.vue](../../src/components/activity/ActivityDungeonEventModal.vue) 的 Playwright 浏览器端交互回归尚未执行。

### 本次推送（2026-12-16，详见 [2026-12-16 开发汇总](../history/dev-logs/2026-12/2026-12-16.md)）

- **物品详情（[ItemDetailModal.vue](../../src/components/ItemDetailModal.vue)）与可开启礼盒/宝箱（[AcquisitionRewards.vue](../../src/components/AcquisitionRewards.vue)）升级**：
  - [items.mjs](../../scripts/parse/items.mjs)、[furnitureData.js](../../src/utils/furnitureData.js) 与 [itemParser.js](../../src/utils/itemParser.js) 构建期预写入家具图纸 `previewImage/footprint` 与魔物蛋预览字段至 `items-extra.json`（`+20.4 KB`，首屏 `items-list.json` `0` 增量、运行期 `0` 新增表请求）。
  - 皮肤道具「战斗模型」接入异步 `HeroSpineStage` 动态骨骼；家具图纸展示 `96×76` 实景预览卡；魔物蛋升级为三宫格收益 + 孵化魔物直达卡；药水展示毒性进度条 + 三宫格；角色碎片新增角色头像直达卡与带每阶小计的星阶消耗卡；顶部头卡合并品质标签与售价并移除单行「基础信息」分段；清理残留粗左饰条与青灰虚线框；[AcquisitionRewards.vue](../../src/components/AcquisitionRewards.vue) 归并确定必得组为置顶「固定必得」，多组掉落池补齐结算摘要与分区卡。
- **魔物图鉴（`/pets`）与怪物图鉴（`/monsters`）第一期动态 Spine 4.3 展台与详情 UI 升级**：
  - 新增 [pack-creature-spines.mjs](../../scripts/dev/pack-creature-spines.mjs) 跨 Addressables 清单提取并打包 `77 / 77` 套生物 `.sbp` 至 `public/images/spine/creatures/`（`24.13 MB`，按骨架名精确匹配 `.skel/.atlas` 防止召唤物覆盖），复用 `6` 套已有角色 `.sbp`；[shared.mjs](../../scripts/parse/shared.mjs)、[pets.mjs](../../scripts/parse/pets.mjs)、[petParser.js](../../src/utils/petParser.js)、[monsters.mjs](../../scripts/parse/monsters.mjs) 与 [monsterParser.js](../../src/utils/monsterParser.js) 完成全量宠物（`42` 普通 + `22` 变异）与全量首领（`46` 正式 + `17` 额外）骨骼绑定，并修正 `042` 安瑟恩单元、`021_elite` 与 `mon_094_01` 的改模旧立绘错配。
  - [PetsView.vue](../../src/views/PetsView.vue) 与 [MonsterDetailModal.vue](../../src/components/MonsterDetailModal.vue) 升级详情顶部展台为典籍卡片并接入异步 [HeroSpineStage.vue](../../src/components/heroes/HeroSpineStage.vue)（「图鉴 / 模型」及宠物「普通 / 变异」切换、去虚线框与粗左饰条、统一高对比度元素色板）；[HeroSpineStage.vue](../../src/components/heroes/HeroSpineStage.vue) 修复同画布切换形态/皮肤误调 `dropContext()` 导致的 WebGL 丢失白屏问题，[gachaSpinePlayer.js](../../src/utils/gachaSpinePlayer.js) 与 [heroSpineAnimations.js](../../src/utils/heroSpineAnimations.js) 补齐生物皮肤容错与动作映射；[hero-spine-animations.test.mjs](../../tests/unit/hero-spine-animations.test.mjs) 覆盖全部 `208` 处绑定 / `88` 个唯一 `.sbp` 真实解析校验。
- **家具图鉴（`/furniture`）实景展示、筛选排序与详情体验升级**：
  - 新增 [extract-room-obj-sprites.mjs](../../scripts/dev/extract-room-obj-sprites.mjs) 从 AssetBundle 与 Addressables（含 `cyyd_obj_0`）全量提取 `304 / 304` 家具实景模型图至 `public/images/RoomObj/`（净增 `303` 张、`3.57 MB`）及原生尺寸索引 `_metrics.json`；[furniture.mjs](../../scripts/parse/furniture.mjs) 与 [furnitureData.js](../../src/utils/furnitureData.js) 联结 `raw/roomObj.json` 输出 `placement`、`action` 与 `skins[].sceneViews` 并重建 [furniture.json](../../public/data/parsed/furniture.json)。
  - 新增 [FurnitureShowcase.vue](../../src/components/FurnitureShowcase.vue)，更新 [FurnitureCard.vue](../../src/components/FurnitureCard.vue)、[FurnitureView.vue](../../src/views/FurnitureView.vue) 与 [UiImageLightbox.vue](../../src/components/ui/UiImageLightbox.vue)：支持高清实景图、2/4 向预加载防闪烁锁高旋转（含真实背面）、多外观切换、`maxUpscale=2.2` 防小件放大发糊、默认/按系列双排序、可折叠「更多筛选」、手机端滚动提示与留白收紧、完整皮肤描述展示，并按 `BuildPanel.cs` 修正「装饰值」为摆放负荷上限占用语义。
- **任务剧情搜索索引确定性构建**：
  - [taskParser.js](../../src/utils/taskParser.js) 与 [check-task-data.mjs](../../scripts/dev/check-task-data.mjs) 移除 `dialog-search/{1..4}.json` 与 `task-unresolved.json` 的动态 `generatedAt` 字段，[task-dialog-search.test.mjs](../../tests/unit/task-dialog-search.test.mjs) 补充回归锁死确定性输出。

### 本次推送（2026-12-15，详见 [2026-12-15 开发汇总](../history/dev-logs/2026-12/2026-12-15.md)）

- **导航调整与遗器/任务/成就/活动多页典籍 UI 升级**：
  - [navRoutes.js](../../src/config/navRoutes.js) 与 [NavigationMenu.vue](../../src/components/NavigationMenu.vue) 将「遗器图鉴」移至「符石图鉴」下方；[RelicsView.vue](../../src/views/RelicsView.vue) 与 [RelicBoardSimulator.vue](../../src/components/relics/RelicBoardSimulator.vue) 完成典籍风格改造、移除效果框左侧竖条并在「自定义拥有量」补充 `Lv.1` 属性加成。
  - [blacklist.js](../../src/config/blacklist.js) 放行被「黑森林」误拦的伐木成就 `10803`「黑森林毁灭者」并刷新 [search-index.json](../../public/data/parsed/search-index.json)（可见成就 `72` 条，核对 `AchievementPanelUI.cs` 一致）；[TasksView.vue](../../src/views/TasksView.vue)、[TaskDialogLines.vue](../../src/components/TaskDialogLines.vue) 与 [AchievementView.vue](../../src/views/AchievementView.vue) 统一升级为胡桃木暖金典籍排版（深木菱形分类标、放大去框八角盾、修复堆叠行空白与进度条/阶段链）。
  - [activities.mjs](../../scripts/parse/activities.mjs)、[activities.json](../../public/data/parsed/activities.json)、[ActivitiesView.vue](../../src/views/ActivitiesView.vue) 与 [batch3-activities.test.mjs](../../tests/unit/batch3-activities.test.mjs) 补齐荒野通行手册 ¥68/¥98/¥30 三档付费对比、`100 氪金/级` 购级规则与 `Lv.51~78（每级 ×28）` 循环折叠；伙伴试用补充系统固定阵容、敌方波次（配圆形怪物头像与点击弹出怪物详情）及 UP 卡池直达；世界探险挑战匹配 `23 / 24` 主线关卡点击直达。
- **嵌套弹窗叠层根治、空态分级与评论交互精简**：
  - [MonsterDetailModal.vue](../../src/components/MonsterDetailModal.vue) `:z-index` 升至 `4500`，[UiButton.vue](../../src/components/ui/UiButton.vue) 取消过渡 `visibility`，[UiModal.vue](../../src/components/ui/UiModal.vue) 对被覆盖同层后代停用过渡时长，根治弹窗叠加时底层按钮延迟 140ms 穿层残影。
  - [UiEmptyState.vue](../../src/components/ui/UiEmptyState.vue) 在大地图列表页采用不透明羊皮纸寻卷卡片，[CommentsPanel.vue](../../src/components/CommentsPanel.vue) 与 [SimsView.vue](../../src/views/SimsView.vue) 显式 `:card="false"` 保持原版无框星芒样式；[CommentComposer.vue](../../src/components/CommentComposer.vue) 移除发评后底部 3 秒「已发布 / 查看」跳动提示。

### 本次推送（2026-12-14，详见 [2026-12-14 开发汇总](../history/dev-logs/2026-12/2026-12-14.md)）

- **页面设置弹窗、卡片光栅三档与立绘背景属性氛围**（`a2461979` 及后续收口提交）：[PageSettingsModal.vue](../../src/components/PageSettingsModal.vue) 与 [pagePreferences.js](../../src/utils/pagePreferences.js) 提供卡片光栅三档切换（`立体景深 / 锐利整卡 / 关闭`）与「立绘背景氛围（`氛围光尘 / 关闭`）」开关；[PortraitAuraLayer.vue](../../src/components/heroes/PortraitAuraLayer.vue) 与 [portraitAuraConfig.js](../../src/utils/portraitAuraConfig.js) 在不改变立绘原生 `<img>` 尺寸与清晰度的前提下叠加克制的水/火/风/地手绘风格背景氛围层。
- **全站 Spine 4.3 升级、50 套 `.sbp` 角色/皮肤动态模型与旧版 4.0 清理**（`f3bfb1ba` 之后）：`@esotericsoftware/spine-{webgl,canvas}` 升至 `4.3.13`，抽卡演出 3 套与全角色/男主/7 套皮肤共 `50` 套骨骼打包为 `25.88 MB` `.sbp` 混淆包（[spineBundleCodec.js](../../src/utils/spineBundleCodec.js)、[pack-hero-spines.mjs](../../scripts/dev/pack-hero-spines.mjs)），补齐 `hero_047` 模型并归档移除旧版 4.0 `public/images/gacha/spine/heroes/`（`130` 文件、`18.92 MB`）；[HeroSpineStage.vue](../../src/components/heroes/HeroSpineStage.vue) 统一接入角色详情与皮肤舞台（动作分组浮层、`1×/0.5×` 变速、防裁切平滑取景、防闪白与脚底水印）。
- **立绘与模型水印体系重打**（`f3bfb1ba` 及后续智能贴合更新）：从 `1.7.15` 4.3 骨骼重导出无水印 `chara/Q`（41 张，含 `hero_047`）与 `skin-models`（7 张）并归档至同级备份目录；[apply-watermarks.py](../../scripts/dev/apply-watermarks.py) 升级立绘分支为下半身实体重叠扫描（`≥ 75%` 覆盖），重打 90 张立绘（`18.94 MB → 18.81 MB`，均值重叠 `95.7%`）。

### 本次推送（2026-12-13）

- **全站典籍羊皮纸 UI 升级、3D 炫彩光栅卡体系与角色/魔物展示精修（详情见 [2026-12-13 开发汇总](../history/dev-logs/2026-12/2026-12-13.md)）**：
  - **全局材质与双侧栏**（`58476370` / `9e4cf77d` / `2b8c3ea8`）：统一 `--surface-panel-bg` / `--surface-side-bg` 典籍羊皮纸材质与 `6px` 克制圆角、`1400px` 三列比例与顶栏右侧快捷搜索；左栏升级为书脊章节耳标（`图鉴 / 探索 / 工具 / 其他 / 全部`）+ 全部总览面板并修复 `/partner-mails` 左耳标裁切；右栏升级为手账流式讨论、嵌条交流群与居中吉祥物伴读栏（高对比深胡桃木弹窗按钮）；[UiBackToTop.vue](../../src/components/ui/UiBackToTop.vue) 收敛为桌面/手机双模式并修复未挂载弹窗容器导致的双按钮叠放。
  - **3D 炫彩光栅卡与魔物卡框去底影**（`3a8aa377` / `03fa293d`）：新增 [useHoloCard.js](../../src/composables/useHoloCard.js) 与 [holo-card.css](../../src/assets/holo-card.css) 统一接入 [HeroesView.vue](../../src/views/HeroesView.vue)、[SkinsView.vue](../../src/views/SkinsView.vue) 与 [PetsView.vue](../../src/views/PetsView.vue)（顶部 `:root` 支持单文件一键切换方案 A/B，当前生效方案 A，待设计确认）；魔物 3/4/5★ 卡框通过纯 CSS SVG `mask-image` 抠除原图底部黑影条与 4★ 杂线（零改原图）并将立绘居中至 `top: 15%`。
  - **高稀有槽位光泽、筛选控件与角色立绘展板**（`03fa293d` / `779c75c4`）：[UiItemCard.vue](../../src/components/ui/UiItemCard.vue) 补齐 `q4~q6` 悬停克制扫光与图标微放大（保持深色盒模型零位移）；[theme.css](../../src/assets/theme.css)、[UiFilterPill.vue](../../src/components/ui/UiFilterPill.vue)、[UiFilterRow.vue](../../src/components/ui/UiFilterRow.vue)、[UiSearchInput.vue](../../src/components/ui/UiSearchInput.vue)、[UiSegmentedToggle.vue](../../src/components/ui/UiSegmentedToggle.vue) 及装备/魔物/遗器页统一胡桃木分段切换；[HeroesView.vue](../../src/views/HeroesView.vue) 立绘/模型展板升级为实底 `立绘 | 模型` 分段开关（主角 `hero_001` 手机端性别切换移至右下角并同步 [protagonist-portraits.spec.js](../../tests/ui/protagonist-portraits.spec.js)）、去除 Q 版模型糊影并加入细内框线与属性水彩底韵；清理 [App.vue](../../src/App.vue) 过期注释（`+11/-97` 行）并同步 `4539` 字字体子集。
  - **验证与后续交接**：`npm run test:unit` **586/586**、`dark-mode-layout.spec.js` **28/28**、`npx vite build` 均通过；后续需按设计定稿确认光栅卡 A/B 预设，并同步更新 [sidebar-mascot.spec.js](../../tests/ui/sidebar-mascot.spec.js)（新版弹窗内暂停按钮与 `aria-label`）及 [protagonist-portraits.spec.js](../../tests/ui/protagonist-portraits.spec.js) 的异步公告弹窗关闭等待。

### 本次推送（2026-12-10）

- **资源减重、加载居中与滚动监听降噪（详情见 [2026-12-10 开发汇总](../history/dev-logs/2026-12/2026-12-10.md)）**：
  - [App.vue](../../src/App.vue) 收窄桌面端吸顶裁切 `MutationObserver` 触发范围，过滤 `[data-main-scroll]` 内部非 `.ui-modal-host` 节点变更；
  - 清理 `public/images/test/` 并对 `public/images/model-previews/` 完成去重与按需精简（`461` 张/`26.85 MB` → `87` 张无图鉴覆盖及特例 WebGL 渲染图/`4.01 MB`），保持 [monsterParser.js](../../src/utils/monsterParser.js) `PicHandBookPanel_Atlas` 第一优先与 [MonsterDetailModal.vue](../../src/components/MonsterDetailModal.vue) 图鉴/模型框尺寸平衡，收口 [monsterModelMap.js](../../src/utils/monsterModelMap.js) 与 [monster-model-map.test.mjs](../../tests/unit/monster-model-map.test.mjs)；
  - [UiEmptyState.vue](../../src/components/ui/UiEmptyState.vue)、[UiModal.vue](../../src/components/ui/UiModal.vue) 与 [HeroesView.vue](../../src/views/HeroesView.vue) 修复详情弹窗与角色技能页签内加载态/错误态贴左或吸顶未居中问题；
  - [theme.css](../../src/assets/theme.css)、[vite.config.js](../../vite.config.js)、[pack-taptap.mjs](../../scripts/dev/pack-taptap.mjs) 与 [verify.mjs](../../scripts/dev/verify.mjs) 从 `dist/` 与 TapTap 离线产物剔除 `8.28 MiB` 全字集源字体（`public/fonts/` 源字体保留供 `fonts:subset` 使用），重跑 `npm run fonts:subset -- --apply` 同步 `4537` 字符子集，`npm run test:unit` 586/586、`npx vite build`、`npm run build:taptap` 全部通过。

### 本次推送（2026-12-08）

- **全站加载态、首页骨架屏、UI 无障碍及伤害计算器升级（详情见 [2026-12-08 开发汇总](../history/dev-logs/2026-12/2026-12-08.md)）**：
  - [UiEmptyState.vue](../../src/components/ui/UiEmptyState.vue)、[HomeView.vue](../../src/views/HomeView.vue)、[App.vue](../../src/App.vue)、[router/index.js](../../src/router/index.js)、[theme.css](../../src/assets/theme.css) 与 [UiItemCard.vue](../../src/components/ui/UiItemCard.vue) 落地星盘整屏 Loading、`compact` 紧凑加载态、羊皮纸骨架屏、顶栏路由进度条与四角暗铜铆钉；
  - 新增 [useTablist.js](../../src/composables/useTablist.js) 并统一 [UiTabs.vue](../../src/components/ui/UiTabs.vue)、[UiSegmentedTabs.vue](../../src/components/ui/UiSegmentedTabs.vue)、[UiAccordion.vue](../../src/components/ui/UiAccordion.vue)、[UiFilterPill.vue](../../src/components/ui/UiFilterPill.vue) 与 [UiSegmentedToggle.vue](../../src/components/ui/UiSegmentedToggle.vue) 的 WAI-ARIA 状态与键盘导航（[ui-a11y.spec.js](../../tests/ui/ui-a11y.spec.js) 8/8 通过）；
  - [heroStarsDamage.js](../../src/utils/heroStarsDamage.js)、[damageDoTAndSummons.js](../../src/utils/damageDoTAndSummons.js)、[damageDps.js](../../src/utils/damageDps.js) 与 [damageEffects.js](../../src/utils/damageEffects.js) 补齐全部战斗向星阶（78→115）、装备词条分段选择与「溃敌」单目标机制，[DamageView.vue](../../src/views/DamageView.vue) + [DamageCalculatorPanel.vue](../../src/components/sims/DamageCalculatorPanel.vue) 落地顶部吸顶紧凑结果栏与魔物特性描述展示（`npm run test:unit` 582/582、`damage-calculator.spec.js` + `damage-equip-effects.spec.js` 4/4、`sticky-clip.spec.js -g /damage` 2/2 全部通过）。

### 本次推送（2026-12-06）

- **伤害计算器（`/damage`）实战覆盖率、血量阈值与被动触发联动（详情见 [2026-12-06 开发汇总](../history/dev-logs/2026-12/2026-12-06.md)）**：
  - [damageEffects.js](../../src/utils/damageEffects.js)、[heroStarsDamage.js](../../src/utils/heroStarsDamage.js)、[damageDps.js](../../src/utils/damageDps.js) 与 [DamageCalculatorPanel.vue](../../src/components/sims/DamageCalculatorPanel.vue) 完成「下次普攻强化」与周期/冷却型 Buff 实战覆盖率折算（「实战覆盖率 / 满覆盖峰值」双模式切换及 `DC2:` 分享码持久化）、自身/目标当前血量（强限 `1% ~ 100%`）互斥判定与一键跳转、18 个无冷却伤害被动按各自机制联动计算（仅受击触发类保留手动间隔）及相应 UI 排版精修；
  - 补充 [damage-calculator.test.mjs](../../tests/unit/damage-calculator.test.mjs) 单元测试，`npm run test:unit` 579 / 579 全通过、`npx vite build` 通过。

### 本次推送（2026-12-05）

- **移动端导航、讨论区聊天流、路由拆分、虚拟化与全站体验升级（详情见 [2026-12-05 开发汇总](../history/dev-logs/2026-12/2026-12-05.md)）**：
  - [App.vue](../../src/App.vue)、[GlobalSearchBox.vue](../../src/components/GlobalSearchBox.vue)、[MenuModeModal.vue](../../src/components/MenuModeModal.vue)、[navPreferences.js](../../src/utils/navPreferences.js) 与 [useGlobalSearch.js](../../src/composables/app/useGlobalSearch.js) 完成移动端 `48px` 单行顶栏 + 4 键底栏（含老用户 `navPrefsVersion = '2'` 一次性迁移至底部快捷栏）、Spotlight 搜索与全站页面/别名检索、`alwaysHide` 成就过滤；
  - [DiscussionsView.vue](../../src/views/DiscussionsView.vue)、[CommentsPanel.vue](../../src/components/CommentsPanel.vue)、[CommentComposer.vue](../../src/components/CommentComposer.vue)、[AccountModal.vue](../../src/components/AccountModal.vue) 与 [commentRoute.js](../../src/utils/commentRoute.js) 完成讨论区左右气泡聊天流、图鉴楼中楼护眼配色与防跳动锚点、个人中心名片/返回键与全 10 类图鉴评论直达自动定位；
  - 全站羊皮纸 UI 与弹窗滚动统一精修（含 [UiModal.vue](../../src/components/ui/UiModal.vue)、[AdminView.vue](../../src/views/AdminView.vue) 及 7 个后台面板与 [useAdminPagination.js](../../src/composables/useAdminPagination.js) 移动端底栏/紧凑分页），[SimsView.vue](../../src/views/SimsView.vue) + [simsSolver.js](../../src/utils/simsSolver.js) 新增「排除词条」筛选；
  - 拆分 `/sims` 为 `/damage`（[DamageView.vue](../../src/views/DamageView.vue)）+ `/monster-team`（`SimsView.vue`），拆分 `/misc` 为 `/pvp`（[PvpView.vue](../../src/views/PvpView.vue)）+ `/hidden`（[HiddenItemsView.vue](../../src/views/HiddenItemsView.vue)），保留 `/misc` 展示「培育室槽位扩建消耗」并保留 `?tab=pvp|hidden` / `?id=hidden-*` 跳转；6 个重型列表升级为 `UiVirtualGrid` 窗口化渲染、[FacilitiesView.vue](../../src/views/FacilitiesView.vue) 接入 15 条分批懒加载；
  - 账号人机弹窗内报错、点击顺序角标 `1/2/3` 与撤回，注册校验自动滚回报错字段、实时密码未达标原因提示与协议勾上移，评论区登录闭环自动关窗、手机软键盘回车换行防误发与图鉴发评 3 秒轻提示/查看定位；修复 [CommentsPanel.vue](../../src/components/CommentsPanel.vue)（经 [commentMerge.js](../../src/utils/commentMerge.js)）讨论区刷新与登录/切号/退出/改资料时 `mine` 与 `ownedIds` 实时同步；
  - `/damage` 词条边际收益改为默认展开并支持手动输入试算增量（[DamageCalculatorPanel.vue](../../src/components/sims/DamageCalculatorPanel.vue) / [damageDps.js](../../src/utils/damageDps.js)），修复 [theme.css](../../src/assets/theme.css) 深色遮罩 `body::after` 在手机端 `48px` 顶栏下方的浅色漏光，[index.html](../../index.html) 分享描述改用「Wiki」，同步更新 [notice.json](../../public/data/notice.json) 与 [homeConfig.js](../../src/utils/homeConfig.js) 离线公告快照。

### 本次推送（2026-12-04）

- **新增角色皮肤、冒险日记与活动汇总三大图鉴页，并同步完成体验增强与冷链修复（详情见 [2026-12-04 开发汇总](../history/dev-logs/2026-12/2026-12-04.md)）**：
  - [SkinsView.vue](../../src/views/SkinsView.vue)、[skins.mjs](../../scripts/parse/skins.mjs) 与 [supplementalItemSources.js](../../src/utils/supplementalItemSources.js) 落地 `/skins` 页面并去除商城来源重复；
  - [DiaryView.vue](../../src/views/DiaryView.vue)、[diary.mjs](../../scripts/parse/diary.mjs) 与 [extract-open-cgs.py](../../scripts/dev/extract-open-cgs.py) 落地 `/diary` 及 `42` 张已开放事件 CG；
  - [ActivitiesView.vue](../../src/views/ActivitiesView.vue)、[activities.mjs](../../scripts/parse/activities.mjs) 与 [extract-activity-assets.py](../../scripts/dev/extract-activity-assets.py) 落地 `/activities` 及 `12` 张实机裁剪 WebP；详情弹窗采用双栏 Hero、紧凑品质物品砖（去 `"必定获得"`）、按活动类型自适应的多列/横向排布与荒野通行手册全 `78` 级奖励直出表；
  - 评论草稿自动保存（[commentDrafts.js](../../src/utils/commentDrafts.js) / [CommentComposer.vue](../../src/components/CommentComposer.vue)）、全局搜索历史与入口扩展（[GlobalSearchBox.vue](../../src/components/GlobalSearchBox.vue) / [searchData.js](../../src/utils/searchData.js)）、[App.vue](../../src/App.vue) 修复 `/#/monsters?id=` 延迟挂载冷链并补充 [tower-and-monster-forms.test.mjs](../../tests/unit/tower-and-monster-forms.test.mjs) 回归。

### 本地已提交待推送（2026-11-26）

- **物品「获取途径」对齐商城上架清单与秘境真实名称（`0258a1d5` 之后）**：
  - [exchangeData.js](../../src/utils/exchangeData.js) 抽取 `resolveExchangeSubLabel` 与 `isRelicDungeonOpen` 并供 [searchData.js](../../src/utils/searchData.js) 共用，`ex01` 在物品来源与搜索索引均映射为「亚空回廊·特异次元」（`sub` 保留 `ex01` 维持跳转定位），同时过滤未开放秘境 `ex02`；
  - [supplementalItemSources.js](../../src/utils/supplementalItemSources.js) 按 `packDisplay` 与 `shop` 在售清单校验 `itemExchange.category` 含「商城」的条目，剔除已下架的 `pack_jiaju02`（玫瑰葬礼制作图包）与孤立 `bke`/`payke` 条目，并补全在售家具礼包的具体包名；同步更新 [source-completion.test.mjs](../../tests/unit/source-completion.test.mjs)。
- **家具图鉴来源映射、图纸卷轴图标与 SP2 隐藏同步（`0258a1d5`）**：
  - [gameMappings.js](../../src/utils/gameMappings.js) `SOURCE_TAG_NAMES` 补齐 `sp1 → 幽夜古堡`、`sp2 → 黏滑溪谷`、`c5商店 → 霜烬平原商店`；
  - [furnitureData.js](../../src/utils/furnitureData.js) 与 [furniture.mjs](../../scripts/parse/furniture.mjs) 补全 `s_sp1_*` / `sp_*` 任务、`sp1_area1_*` 场景房间、`成就id：*` 成就名称及裸 `market*` 商店购买的解析，清空 `furniture.json` 内可见条目的未映射 ID；
  - [FurnitureView.vue](../../src/views/FurnitureView.vue) 详情「家具图纸」改用 `getItemImageUrl` 显示 `Common_ItemIcon` 官方卷轴图（4 张缺图回退 `BuildItem`）；[blacklist.js](../../src/config/blacklist.js)、[FurnitureView.vue](../../src/views/FurnitureView.vue) 与 [searchData.js](../../src/utils/searchData.js) 联合过滤 `14` 件 SP2 专属家具与 `item_50203` 图纸（`239 → 225` 件）。
- **事件图 `e_12.webp` 替换为 `2026-11-24` CDN 成图（`df6be87a`）**：
  - 备份旧版草图至 `../vue-myrzg备份-资源/event-e_12-20261126/e_12.webp`（`35588 B`，SHA-256 `f31c6bf26aae5ebe30d88bb0f1e5350e8d3f8f2e32fa46996c1e1c926143a203`），替换写入新版 [e_12.webp](../../public/images/event/e_12.webp)（`36656 B`，SHA-256 `3795a1f9719fcfda5387335e3cd58b7c8e75ab48c58eedecb5a9814c0b100e42`）。
- **属性研究树与详情布局优化、契约/碎片/家具制作图图标修复、2026-11-24 CDN 剧情与图集同步（`a0f13a8d` / `9d60a534` 及后续碎片修复）**：
  - [campResearchLayout.js](../../src/utils/campResearchLayout.js)、[CampResearchTree.vue](../../src/components/facilities/CampResearchTree.vue) 与 [CampFacilitiesPanel.vue](../../src/components/facilities/CampFacilitiesPanel.vue) 将研究树节点缩放至 `240×72`（`columnGap +28`、`rowGap +12`）并恢复细横向滚动条，研究详情默认展示全部等级、桌面端 `minmax(268px, 1fr)` 两栏、移动端 `返回研究树` 置入标题行；
  - 从 `2026-11-24` CDN `Common_ItemIcon_Atlas` 补齐 `item_chara027.webp`（`指名契约书：梅莉莉`），[itemParser.js](../../src/utils/itemParser.js) 与 [items.mjs](../../scripts/parse/items.mjs) 改为制作图优先使用 `Common_ItemIcon` 官方卷轴图（`229/233`）、在 `stripItemDetailFields` 保留 `homeItemUnlocks[0].icon` 供 `item_50066/50071/50072/50076` 回退 `BuildItem`，同时保留角色碎片 `useActionPara.heros[0].heroTypeId` 使 `/items` 列表 `35` 个角色碎片恢复渲染 `HeroInfoPanel_Atlas/chara*_p.webp` 头像；同步更新 [ITEMS_AND_EQUIPMENT.md](specs/ITEMS_AND_EQUIPMENT.md)、[acquisition-rules.test.mjs](../../tests/unit/acquisition-rules.test.mjs) 与 `public/data/parsed/**`。
- **`/facilities` 营地升级 UI 布局重构（`e43064f2`）**：
  - [CampFacilitiesPanel.vue](../../src/components/facilities/CampFacilitiesPanel.vue) 将建筑与等级选择迁入顶部 `UiFilterPanel`，建筑简介横幅对齐 `.facility-intro`，`.camp-level-grid` 改为 `minmax(460px, 1fr)` 自适应单列宽卡、`.camp-upgrade-stage` 改为对称嵌框子卡片并在移动端切换上下排布，开放配方与联动跳转统一为 `.camp-recipe-chip` 材质徽章。

### 本次推送（2026-11-24）

- **`/relics` 法盘模拟器默认核心遗器调整**：
  - [RelicBoardSimulator.vue](../../src/components/relics/RelicBoardSimulator.vue#L496) 将 `selectedCoreIds` 默认选中由 `['core_101']`（`幽夜大弓`）改为 `['core_107', 'core_102', 'core_104', 'core_103']`（`雷鸣杖冠`、`涓流长卷`、`虚空圣杯`、`圣辉御盾`）。
- **同步 `cdnVer 38` 最新热更配置表与解析产物（`6341c4b0`）**：
  - 从 `../游戏数据/配置表`（`clientVersion: "1.7.15"`、`cdnVer: "38"`、63 张表）同步 `raw/`（`+1 / ~24`，新增 `raw/mon_新数值.json`）并运行 `npm run data:build`，更新 `public/data/parsed/**`（154 个文件）、`sims.json` 与 `damage-calc.json`。
- **魔物被动特性补充实机持续时间与冷却卡片**：
  - 新增 [petTraitMechanics.js](../../src/utils/petTraitMechanics.js) 与单测 [pet-trait-mechanics.test.mjs](../../tests/unit/pet-trait-mechanics.test.mjs)，在 [PetsView.vue](../../src/views/PetsView.vue) `.skill-des-box` 下方渲染与装备 `item_443002` 同款补充卡片（`.trait-mechanics-card`），保持官方原描述不变，补齐 `pet_09304`（10 秒）、`pet_06204`（20 秒）、`pet_07904`（20 秒）、`pet_09604`（8 秒）与 `pet_10004`（15 秒内置冷却）。

### 本次推送（2026-11-23）

- **`/gacha` 卡池记录弹层与时装商店样式对齐**：
  - [GachaTipPanel.vue](../../src/components/gacha/GachaTipPanel.vue) 移除「记录查询」右下角「深度抽卡分析 >」跳转键并将返回键 `.tip-panel__close` 对齐至 `(687, 335)`（与卡池关闭钮同位）；
  - [UiExchangeTrade.vue](../../src/components/ui/UiExchangeTrade.vue) 保持时装立绘贴边与底部绿色托盘（`#4b5226` + `shop_skin_tray.webp`），将价格栏底部椭圆阴影改为通栏平直深色横带、价格文字色修正为 `#f8eedc`。
- **`/gacha` 卡池外层 UI 锚点、视觉资产与文本配色对齐（`794a8d81`）**：
  - 补齐「古堡贩卖」（`pet:4ce:5`）立绘 [gacha_pet104.webp](../../public/images/gacha/gacha_pet104.webp)，并从 `device_20261113` 同步限时卡池底板 `gacha_page_sp` 与选中高光 `gacha_page_on`（橙金外框＋右侧菱形标记）及对应 `324×84` 切片；
  - [gacha.mjs](../../scripts/parse/gacha.mjs) 与 [gacha.json](../../public/data/parsed/gacha.json) 输出 `assets.bg`，[GachaPoolPanel.vue](../../src/components/gacha/GachaPoolPanel.vue) 在 `公主招募` / `幽夜招募` 启用专属背景并隐藏默认木桌，按 `HeroPoolPanel.prefab` 的 `1534×750` `UIAnchor`/`UIRect` 对齐四周控件（保留右上 `.sound-btn`）、修正 `幽夜之影 洛莉安` 与 `兑换商店` 重叠、同步按钮与页签倒计时字体色，[gacha.css](../../src/assets/gacha.css) 加宽货币槽至 `162px`（底牌 `154×28`），[gachaLayout.js](../../src/utils/gachaLayout.js) 与 [GachaTipPanel.vue](../../src/components/gacha/GachaTipPanel.vue) 统一蛋池 UP 菱形头像路径及 `76×76` 尺寸。

### 本次推送（2026-11-22）

- **装备可携带效果「魔爪」（`equip_305`）机制补充卡片**：
  - [equipSummonMechanics.js](../../src/utils/equipSummonMechanics.js)、[itemParser.js](../../src/utils/itemParser.js) 与 [ItemDetailModal.vue](../../src/components/ItemDetailModal.vue) 在保持官方原始描述不变的前提下，在词缀说明下方独立展示 `.affix-summon-card` 机制补充卡片，标注低血量触发的 `20%` 吸血实际持续 `10 秒`、源码判定条件为 `≤ 40%`、物理攻击 `+10%` 整场常驻（`item_443002` 等）。
- **隐藏点位收录地图魔物蛋巢、驻足聆听 / 偶遇事件拆分与刷新机制校准**：
  - [hiddenRewardsData.js](../../src/utils/hiddenRewardsData.js)、[searchData.js](../../src/utils/searchData.js) 与 [RewardsView.vue](../../src/views/RewardsView.vue) 新增大地图野外魔物蛋巢筛选（`?type=nest`，前 3 章共 `19` 个点位，不收录副本蛋巢），修正 `rate < 1` 单规则稀有蛋概率展示（`概率 2%`）；`驻足聆听 / 偶遇事件` 隐藏已收集状态栏并拆分 `事件：全部 / 驻足聆听 / 偶遇事件`（`?kind=`）；「刷新机制」页按源码校准同区 `lt_pool_*` / `oy_pool_*` 独立双池、`WeatherEffect` 昼夜周期种子、次日 `04:00` 重置与地图蛋巢双房间 `50%` 轮换规则，同步更新 [QUESTS_AND_EVENTS.md](specs/QUESTS_AND_EVENTS.md) 与 [verify.mjs](../../scripts/dev/verify.mjs)。
- **词条百科「Buff 效果」全量索引与全局搜索出处跳转**：
  - [buffSourceIndex.js](../../src/utils/buffSourceIndex.js) 补全 `pet.skillSp` 魔物特性、已实装装备套装、符石、装备词缀、开放中活动秘境/事件、遗器、职业通用被动（如射手 `猎人标记`）与副本石像祝福出处，按可见性/黑名单过滤隐藏套装、未开放秘境 `sp2` 与隐藏角色专属 Buff；
  - [glossaryData.js](../../src/utils/glossaryData.js)、[searchData.js](../../src/utils/searchData.js) 与 [GlossaryView.vue](../../src/views/GlossaryView.vue) 新增 `buffs` 页签（`296` 条，配 `useLazyList` 分批渲染），支持从顶部全局搜索直达对应 Buff 详情及一键跳转角色/魔物/装备/符石/秘境/遗器/副本页面（`glossary.json` `554.4 KB` / Gzip `87.7 KB`，`search-index.json` `1079.5 KB` / Gzip `186.1 KB`）。
- **任务图鉴与剧情全文搜索索引按需拆分**：
  - [taskParser.js](../../src/utils/taskParser.js)、[tasks.mjs](../../scripts/parse/tasks.mjs) 与 [TasksView.vue](../../src/views/TasksView.vue) 将列表初始加载切换为精简 `tasks-list.json`（`531.5 KB` / Gzip `45.7 KB`，较原 `tasks.json` `1805.4 KB` / Gzip `213.0 KB` 降超 7 成），详情弹窗按需拉取 `parsed/tasks/<id>.json`（`515` 份）；剧情搜索按主分类拆分 `parsed/dialog-search/<type>.json`（`1~4` 号包分别为 `1633.2 / 893.0 / 61.3 / 591.2 KB`），特定分类下仅懒加载对应分片。
- **伤害计算器交互与机制校准（`134acbba`）**：
  - 星阶卡片点开查详与独立启用按键、圣骑士史莱姆（`pet_106`）全召唤物增益、纯召唤顶部直出卡片、乌尔勒 `06503` 扫射 7 跳校准、阿娜洛洁 2 星「追偿利息」与 `04303`/`04304` 修正已随 `134acbba` 推送上线。

### 本次推送（2026-11-21）

- **角色伤害计算器完整化与公式校准（`/#/sims?tab=damage`，交接详档：[DAMAGE_CALCULATOR.md](technical/DAMAGE_CALCULATOR.md)）**：
  - 独立预解析脚本 [build-damage-calc-data.mjs](../../scripts/dev/build-damage-calc-data.mjs) 生成精简数据集 `public/data/parsed/damage-calc.json`（`578.5 KB`，`40` 名角色含 `img`、`baseAtkSpeed`、`talentSkills` 与 `160` 枚 `starSkills` / `121` 个可见怪物形态 / `1~101` 级 `levelStrength` / `35` 条战斗特效）；
  - 机制校准与扩展：[heroMechanics.js](../../src/utils/heroMechanics.js) 清零 40 名角色被动 `pending`（18 个直伤被动校准 `form`/`crit`/`elements`/`segments`）；[damageEffects.js](../../src/utils/damageEffects.js) 接入 22 种魔物特性（`Lv.1~7`；含 `pet_106` 圣骑士史莱姆按 `PetBuff_10604` 同步增益召唤师与全部友方召唤物）、8 项可见套装特效与 5 项可见装备特技（按 `isBlacklisted` 与 `isEquipTierHidden` 剔除隐藏/4~5 阶装备）；[heroStarsDamage.js](../../src/utils/heroStarsDamage.js) 覆盖全 160 枚星阶并接入召唤系星阶（乌尔勒 `06505`/`06508`、德莉 `06005`/`06006`、安娜 `02907`/`02908`、贝拉多娜 `02606`/`02608`）；[damageDoTAndSummons.js](../../src/utils/damageDoTAndSummons.js) 与 [damageDps.js](../../src/utils/damageDps.js) 实现通用 DPS 循环（+300% 攻速上限、50% 冷缩上限、DoT 多跳完整总伤，按 `Hero065Skill2.cs` 校准乌尔勒 `06503` 对单静止扫射为 `7` 跳、召唤物独立继承输出、自动稳态循环 / 自定义爆发轴）、词条边际收益排序、A/B 基准对比与 `DC2:` 无服务端差量短码分享；[damageCalculator.js](../../src/utils/damageCalculator.js) 补入普攻标签增伤 `tagDamAdd` 与分段 `ignoreDef` / `allowCrit` / `realCrit`；
  - 页面与口径修正：[DamageCalculatorPanel.vue](../../src/components/sims/DamageCalculatorPanel.vue)、[MonsterDetailModal.vue](../../src/components/MonsterDetailModal.vue)、[RoomContentList.vue](../../src/components/RoomContentList.vue)、[ActivityDungeonsView.vue](../../src/views/ActivityDungeonsView.vue)、[TowerView.vue](../../src/views/TowerView.vue) 与 [monsterModalState.js](../../src/utils/monsterModalState.js) 统一修正怪物双防不受房间 `levelScale` 缩放并将关卡修正文案从「攻防」改为「攻击」；星阶区增加同技能风格的直出属性说明栏（`.dc-star-detail-box`），纯召唤技能在顶部 `.dc-result-grid` 直接渲染召唤单次普攻 / 单轮总期望 / 折算秒伤卡片，默认与重置值设为等级 `50` / 双攻 `4500` / 暴击 `10%` / 暴伤 `155%`，并加入「面板直抄 / 二区增伤」明确分栏、综合 DPS 卡、多段八步白盒切换、基准 A 对比与 `localStorage`/URL 短码分享。
- **官方客户端异常反馈文档**：
  - 补齐 `docs/feedback/` 下 1.7.15 物/魔穿透未除 100 异常分析，以及 [营地研究_野营篝火回蓝失效与药水道具冷却及物理穿透异常分析.md](../feedback/营地研究_野营篝火回蓝失效与药水道具冷却及物理穿透异常分析.md)。
- **大表按需拆分、请求超时与图鉴 UI 优化**：
  - 将 `items.json`（`2,844 KB`）拆出 `equips.json`（`186 KB`）、`items-list.json`（`660 KB`）、`items-meta.json`（`2 KB`）、`items-extra.json`（`1,877 KB`）；将 `heroes.json`（`3,082 KB`）拆出 `heroes-list.json`（`601 KB`）、`partner-mails.json`（`250 KB`）与 40 份单角色详情 `heroes/<id>.json`，同步更新所有图鉴入口与弹窗懒加载逻辑；
  - 默认资源请求超时放宽至 `25s` 并区分超时/版本过期/断网提示；魔物图鉴新增「技能 / 队伍被动」表格分栏；遗器法盘折叠开关升级为实体按钮条。

### 本次推送（2026-11-20）

- **装备随机词条体系、图鉴容器/间距统一与词条百科八步公式重构**：
  - 装备图鉴（`EquipsView.vue`、`ItemDetailModal.vue`、`EquipRandomAttrPanel.vue`、`itemParser.js`、`gameMappings.js`）补全随机词条池速查与详情面板（词条品质白~橙默认橙 × 1~10 级），对齐 `lan.json` 属性译名与 `%` 单位，柔化 `UiFilterPill` / `theme.css` 1~6 档品质胶囊配色，URL 双向同步筛选参数，图标模式套用 `.paper-panel` 并保持 `PC 7 列 / 手机 5 列`。
  - 物品图鉴（`ItemsView.vue`）同步接入 `.paper-panel` 羊皮纸容器并收紧间距；角色与魔物图鉴（`HeroesView.vue`、`PetsView.vue`）因原图卡框特性保留地图透底并微调卡片间隙。
  - 词条百科 `mech_damage_flow`（`glossaryEncyclopedia.js`、`GlossaryView.vue`、`COMBAT_FORMULAS.md`）按 1.7.15 源码（`DamageResolver.cs` / `CombatPanel.cs`）核对刷新八步流水线、补齐第三步 `X₂ = X₁ × 实际承伤比`、修正吸血/防穿/暴击/元素抗性口径、改用单层衬线数学分式与深色变量适配，修复弹窗黑名单来源一致性和等级压制表红绿数值优先级覆盖，重建 `glossary.json` 与搜索索引。
- **活动副本（亚空回廊·特异次元）独立页面与数据链路落地**：
  - 新增 `scripts/dev/import-relic-dungeon-assets.mjs`（导入 18 张 WebP，`570.4 KB`）与 `scripts/parse/activityDungeons.mjs`（产出 `public/data/parsed/activity-dungeons.json`，`198 KB`），按 `activityList` 隐藏未定档 `sp2`。
  - 新增 `/activity-dungeons`（`ActivityDungeonsView.vue` + `ActivityDungeonEventModal.vue`）：「层级挑战」（`UiVirtualGrid` 窗口化）、遭遇房间池（按层预览关卡修正）、随机事件交互推演（全流程「返回上一步」）、夜之符兑换与玩法机制；打通 `ItemDetailModal` `relicFirst`/`relicClear`/`relicExplore`/`relicEvent` 跳转。
  - 修复点击物品详情传入字符串 `itemId` 导致空白的问题，改为先经 `fetchItemData()` 取完整对象。
- **神匠之塔兑换对齐与移动端导航切换**：
  - 「幻象立方兑换」与「夜之符兑换」统一去掉「中心」二字，按钮落在 `.filter-extra-bar` 说明文字下方左侧，弹窗卡片样式对齐并统一亮度。
- **首页「今日必做」看板、食谱页与设施页优化**：
  - 移除武僧火锅/果香肉酱通心粉已过时 `craftNote` 并重建 `recipes.json`，同步优化 `RecipesView.vue` 卡片排版与留白。
  - 首页公告栏右侧改为后台可配的「今日必做」打卡看板（复用 `home_blocks` `section='daily'`，无需库迁移），同步调整公告柔和标签、交流群底部反馈条、海报沉稳角标及后台 `AdminHomePanel` / `AdminNoticeEditPanel` / `AdminNoticesPanel`。
  - 设施功能页（`FacilitiesView.vue`）补充 `武器`/`防具`、`材料`/`道具`、`恢复`/`强化`/`加工` 分类筛选，补齐 `paper-panel` 纸面容器与桌面端双列工坊卡片、阶位分类胶囊及品质概率胶囊。
  - `App.vue` + `MenuModeModal.vue` 新增 `navTriggerMode`（默认 `'header'` 顶部直接导航，可选 `'floating'` 侧边悬浮球）。
  - 副本图鉴 `DungeonRouteMap.vue` 3D 节点底座、边线包边、`RoomContentList.vue` `detailsOnly` 精简、以及 `monsterIconMap.js` 大小写规范化与多级头像兜底一并收录。

### 本次推送（2026-11-19）

- **招募分析（抽卡记录分析）四池体系重构与长图保存全量对齐**：
  - **四分类体系落地**：拆分为 `hero_limited`（伙伴限定）、`pet_limited`（魔物限定）、`hero_standard`（伙伴常规）、`pet_standard`（魔物常规）；
  - **命名与状态机规范**：魔物蛋池更名为【魔物限定】（独立 UP/歪判定与保底跟踪）；特别贩售更名为【魔物常规】（常驻池体系）；
  - **三大指标卡片重构**：【伙伴】（出卡数/歪 + UP平均）、【魔物】（出卡数/歪 + UP平均）、【常规】（伙伴/魔物 + 5星平均，点击默认切至角色常规）；
  - **长图保存（Canvas）同步**：指标与双色数值绘制对齐，药丸色彩与限定池歪标记（New变红/纯歪）100% 对齐；斑马纹倾角统一为 `-45deg`、密度步长 18px；
  - **硬编码清理与昵称规范**：彻底移除 `loadSavedData()` 中强行将“云汐渚梦”重写为“探险家”的历史拦截逻辑；默认昵称统一规范为“小小工匠”；UID 零硬编码，未录入保持“未录入”；
  - **本地提交**：`1c8f68ee`、`88a3e909`、`7eef3e97`、`75c67b31`、`83a8cf3b`、`1d74bc8c`。未推送。

- **抽卡导出工具双端落地（桌面 `.exe` + Android 免 Root `.apk`）**：
  - **桌面端协议直连与多设备兼容**：`GachaExporterGui.cs` 支持多 ADB 设备按模拟器加权优选、`Code=100` 自动退避重试与醒目重抓提示条、高 DPI 清晰字体、全量读取 `489`/`28` 玩家头像与昵称。
  - **Android 免 Root 导出端完成**：新增 `tools/gacha-exporter-android/`（基于 `VpnService` 本地 TUN 拦截 + 同源 TCP 协议直连），编译输出 `public/tools/深渊之歌抽卡导出工具.apk`（`3,614,599 B`），与 `public/tools/深渊之歌抽卡导出工具.exe`（`87,552 B`）共同托管于 `public/tools/`。
  - **数据口径与导航后台完善**：三端统一过滤 `pet:2` / `pet:4` 银币池；补齐 `avatarCatalog.json`（`111` 个头像）并校准 36 抽保底欧非评价与釉色徽章；新增「抽卡分析」放大镜卷轴图标 `public/ui/item_20004_analysis.webp` 并正式开放全站导航，顶栏简写为「抽卡分析 / 深渊之歌wiki」，修复后台 `AdminHomePanel.vue` 裸 `fetch('/data/parsed/heroes.json')` 受 `immutable` 缓存导致新角色缺失问题。
  - **提交范围**：含 `1c8f68ee`、`88a3e909`、`7eef3e97`、`75c67b31`、`83a8cf3b`、`1d74bc8c`、`59efc5b2`、`e9745fe7`、`7611d625`、`ef0d2bb4`、`a06a5f22`、`da8d29e8` 及导航开放与后台缓存修复提交。

### 本次推送（2026-11-18）

- **法盘模拟器与遗器图鉴全量上线与实机对标重构**：
  - **棋盘与切片实机还原**：实现 8×7 矩形八角盘（四角切角镂空，1~30 级 22~52 格动态开启）；提取官方实机专用切片正立竖置渲染，解决 45° 倾斜问题；
  - **多核心联合共鸣算法重构**：对标 `SpRelicPanel.cs` 权威规则，实现十字能量区最小边缘触碰策略与多核心跨区域共享；消解点击顺序影响，确保共鸣 100% 达成；
  - **遗器图鉴与交互规范**：无边框纯净元素大图标（22px）、大括号消除与加成高亮、卡片属性主题渐变底色、等级筛选与效果/罗马数字角标动态联动；
  - **库存与全局限制**：支持全局单品上限（默认 4 件）及精细化单品限制。
- **官方第 3 次热更数据全量同步与解密**：
  - 运行时热更包版本更新至 `codeVersion: 53A8B2B890B44C33604DAA6029316138`，`Assembly-CSharp.dll` 扩充至 6,259,712 B；
  - ilspycmd 全量反编译更新源码至 `游戏数据/源码/Assembly-CSharp/`（2,673 个 `.cs`，净增 3 个类定义）；
  - 解密提取 56 张配置表，比对同步 22 张变动/新增表（含全新表 `equipSuit`、`packCharge`、`relicInfo`）至 `游戏数据/配置表/` 与 `vue-myrzg/raw/`；
  - 解密同步 670 个剧情 asset 至 `游戏数据/剧情/`；
  - 完成前端 `npm run data:build` 全量数据刷新，单测 `npm run test:unit` 490 项全绿。
- **官方重大修复核实**：
  - 比对新反编译源码 `RoomCreateController.cs`，确认官方彻底移除了 plant 采集物 GameObject 改名代码，关卡小麦无法采集的 Bug 已被官方正式修复！
- **料理台自由制作与食谱冲突 Bug 定位**：
  - 分析确认 `CookData.cs` 严格小于算法导致 `item_30040`（武僧火锅）与 `item_30042`（果香通心粉）被排在前面的同级菜谱（山野风干肉、香炸酥肉）100% 拦截的根因；
  - 在 [docs/feedback/](file:///E:/Desktop/html/myrzg/vue-myrzg/docs/feedback) 产出 Markdown 与 Word 格式的专业反馈报告。

### 本次推送（2026-11-17）

- **召唤机制与元素伤害重构**：8 位召唤角色的技能与召唤物普攻准确输出元素与伤害类型；机制栏统一规范与卡片化排版。
- **物品图鉴装备职业筛选与强化滑块**：大类选定装备时增加职业过滤；弹窗支持拉取强化配置回显强化拉条。
- **撤回抽卡分析导航入口**：防止未完成功能在生产导航菜单中提前暴露。
- **魔物图鉴突破消耗口径修复 + 字号**、**隐藏点位预览图重构（hidden_points）**、**日常计划并行路线副本地图化**：详见 [2026-11-17 开发日志](../history/dev-logs/2026-11/2026-11-17.md)。
- 同步提交积压未推的工作区成果（2026-11-16 数据重拉与实机素材、装备词缀召唤物、探索/日常奖励预估、事件图鉴等）。**抽卡记录分析模块未完成，仍保留本地未提交**。

### 本次推送（2026-11-16）

- **食谱查询系统与实机素材更新（2026-11-16 深夜）**：
  - 页面名称全站统一更名为「食谱查询」；
  - 基于实机图鉴文档批量生成全部 28 款料理的高画质 WebP 预览图，归入新目录 `public/images/recipes/` 并保持向下兼容；
  - 4 大通用食材分类校准为「肉类 / 蔬菜 / 水果 / 菌菇」；
  - 美味炖菜来源文案修正为「完成成就「战场美食家」获取」；
  - 果香肉酱通心粉、武僧火锅标注无法直接烹饪的专属制作提示条，任务来源条文字与边框调整为跟随料理名称墨水色（`var(--text-main)`）。

- **官方第 2 次热更同步与辛瓦特遗迹宝箱修复（2026-11-16 晚）**：
  - 官方推热更包（`codeVersion: 638AB76C8289BF2E64CA91081AC436A7`，`Assembly-CSharp.dll` 6,245,888 B）。
  - 修复辛瓦特遗迹银箱子配置：`room.json` 中的 `xwtyj_baoxiangA_2b` 由假箱子占位符 `baoxiang212` 修正为正式银宝箱 `baoxiang312`（`caijiHide: false`），彻底消除碎岩护胸（`item_443001`）在此处的虚假掉落；吞噬者权杖（`item_441003`）在遗迹银箱子中保留正式出处（5.6%）。
  - 同步 13 张变动/新增配置表（`battle`, `buff`, `skill`, `room`, `condition`, `consume`, `itemExchange`, `loginServer`, `pvp`, `task`, `skillTrigger` 及新增 `playerInit`, `formula`）。
  - 全量反编译新源码至 `游戏数据/源码/Assembly-CSharp/`（2670 个 `.cs`），完成前端 `npm run data:build` 全量构建，单测 468 项全绿。

- **黑水浴池金箱子修正与数据源全量同步（2026-11-16 下午）**：
  - 官方第 1 次热更修复黑水浴池（黑涧浴池）地图箱子配置：`room.json` 的 `hjyc_baoxiangA_1`、`hjyc_baoxiangA_4`、`hjyc_baoxiangA_7` 中，箱子对象 `obj1077` 由 `baoxiang313`（前水洞金箱）修正为 `baoxiang323`（后刺蛇金箱），魔爪异变臂铠（`item_443002`）金箱子恢复产出（综合概率 11.1%，银箱子 5.6%）。
  - `rebuild-derived-raw.mjs` 联动增强：`dungeonBattleRooms.json` 同步刷新 `spObj`，消除原表采集物与宝箱变更无法透传至派生表的盲区。
  - `游戏数据/` 权威源同步更新：Config 51 张、GAoNano 341 份、`Assembly-CSharp.dll`（6,238,720 B）与源码（反编译 2669 个 .cs）。

- **探索图鉴（`/events?tab=explore`）**：
  - 探索区域奖励区重构为统一的 `RewardPools` 货架布局，标题更名为「预估探索奖励」，接入「概率明细」按钮。
  - 主材项根据独立抽取轮数展示累计预估区间（如木材 `80~120`）；候选池物品基于二项分布核心波动（$\mu \pm 1.25\sigma$）展示单次探索常见产出范围（如小麦 `3~7`、亚麻 `1~4`）。
  - 「概率明细」弹窗（`breakdown = true`）与外部货架彻底分层：明细内还原底层单抽原始区间（如木材单次 `40~60`、小麦单次 `1`），并自动清除冗余的均等概率占位，杜绝多轮叠加倍数误解。
  - 探索点位与遭遇敌人标签添加 `.event-map-tags` 弹性包裹容器，消除 0px 贴边粘连。
- *排除项*：抽卡记录分析相关路由与组件严格保留在本地，暂不上线。

- **工具链改源**：`游戏数据/工具/common.py` 的 `CDN_BASE` → `resources.myrzg.com/myrzg/update_dyd`（旧源停 1.6.6）。
- **数据全量重拉**：Addressables 14239 资源 → 配置表 149 张 / 剧情 3572 / 图片切片 / 源码 2663 .cs；新角色卡面/碎片图集从**未索引 bundle** 导出（catalog 漏登记 HeroGachaShowPanel/InfoPanel）。
- **招募**：新角色 Q版小人 Spine 补齐（Npc_030/032/047/060/061/069/071）；骨架缺 `win/win_idle` 的角色加动画兜底；恢复 `exchangeCosts`（契约书×1 或 神晶×200 的兑换链）；默认改四测、**删除三测卡池、全部改由原表生成**（costs/bonus 从 consume/reward 出，不再依赖 gacha-baseline）；魔物池 4测=特别贩售→御卫贩售→古堡贩售→常规贩售，活动蛋池货币条同特别贩售；阿迪拉解除隐藏。
- **角色图鉴**：多召唤物支持（德莉「征号召令」近战+远程两种）+ 召唤物自身技能 + 分裂单位数值展示。
- **怪物图鉴**：移除 `time`(triType 1)「每隔约X秒」释放条件（与技能 CD 冲突，如蛛丝拉取 cd15 vs AI 12s），保留冷却+攻击次数/受击次数/血量/死亡条件；数据六项全量核验 0 不符。

`npm run test:unit` **468/468**、`npm run verify` 全通过。**未提交**（ahead 60 不变，等官方 12 号新版本后统一处理）。

> 早前未推送 docs 提交 `da38f02f` 仍在队列。

### 上次已推送

2026-11-06 已推送 `1db0deb9` 至 `80b6050d`（神匠之塔与弹层审计）、
`3bb3edfa`/`5e54529a`/`b3a6d8f9`/`174c6b27`/`01f7c4ee`/`48071694`（公告、日常布局、加载态、缓存），
以及 `2430a118`~`b05f66c6`（切页滚动条与后台加载态）。

- `/tower` 页面 + `scripts/parse/tower.mjs` + 幻象立方兑换中心 + 渐进式懒加载与视口隔离优化。
- 装置模型（`tower1_damaged` / `tower1_protected`）专属切片头像与立绘镜像 + 安瑟恩单元图标纠正。
- 非图鉴怪物详情弹窗支持（`buildExtraMonsterData`）与关卡特殊机制（增援/坚守/减伤破盾）。
- **塔与怪物弹层审计修复（2026-11-05 第二轮）**：桌面端懒加载失效（P0）、`/monsters` 双弹层、crazy 变体空弹窗、首通奖励与图标改读表、`tower.json` 接入 manifest 校验。
- 详见 [2026-11-05 日志](../history/dev-logs/2026-11/2026-11-05.md)、[2026-11-04 日志](../history/dev-logs/2026-11/2026-11-04.md) 与 [DUNGEONS_AND_CHAPTERS](specs/DUNGEONS_AND_CHAPTERS.md) §五。

### 最近完成的

- **数据源升级 1.7.15 + 角色图鉴扩容**（2026-11-09，未提交）：付费测独立 CDN
  `resources.myrzg.com/myrzg/update_dyd`；配置表 146 张、剧情 3572 份、源码 2662 个 `.cs` 全部更新；
  新增 `4B_提取Addressables.py` 适配 Addressables 布局；角色图鉴 39→47 条（可见 34→42，净增 8 个）；
  怪物图鉴图片 122→236 张；修 5 处解析器 bug（怪物立绘取值、召唤物误判、孤儿关卡、掉落来源、
  第 0 步）。单测 442/442、verify 全通过。见 [2026-11-09 日志](../history/dev-logs/2026-11/2026-11-09.md)。
- **首页加载态与切页滚动条治理**（2026-11-06，`b05f66c6`）：首页五段加载态与成品等高
  （公告 262 / 核心图鉴 188 / 实用工具 201 / 契约者 308 / 底栏 206），契约者展示改为始终渲染；
  切页滚动位置与高度合并为一次提交；后台子导航排除前台加载态；
  首页配置加会话缓存、角色区改读 `hero-summary.json`（1959 KB → 3.5 KB）。
  见 [2026-11-06 日志](../history/dev-logs/2026-11/2026-11-06.md)。
- **神匠之塔 / 怪物详情弹层审计修复**（2026-11-05，已推送）：`/tower` 桌面端 `IntersectionObserver` 误把 `#towerScroll` 当 root 导致只出 24 层；`/monsters` 移除页面内重复弹层实例（评论请求 2→1 次、消除重复 DOM id）；怪物形态改为按 id 定位且强制保留打开目标，修复 4 个 crazy 变体空白弹窗（日常 10/10 恢复）；首通奖励与全部图标/文案改由 `tower.json` 读表输出。列表已换成 `UiVirtualGrid` 窗口化：卡片 80→15、`<img>` 787→158、DOM 节点 13350→1787。见 [2026-11-05 日志](../history/dev-logs/2026-11/2026-11-05.md) 第二轮。
- **神匠之塔页面（`/tower`）**（2026-11-05，已推送）：80层挑战关卡卡片流、每 5 层「首领」关卡结构化展示多轮累计挑战限制、波次前缀中文规范（第 N 波）、幻象立方兑换中心弹窗（古卷温润色调与加粗限购标签）、`content-visibility: auto` + 底部哨兵分批懒加载彻底解决滑动卡顿。
- **全局非图鉴怪物详情弹窗与关卡机制**（2026-11-04，`8fc62c5e`）：全站点击任意非图鉴怪（如治安队员、埃迪蒂、人贩子等）呼出 `MonsterDetailModal`，默认初始等级自动对齐推荐等级；房间特殊机制（增援/坚守/减伤破盾）结构化展示；修复非编号怪 ID 误判岩石怪正则 Bug。
- **首页内容可配置化 + 公告模块**（2026-11-01 起，已推送）：首页海报/公告/图鉴入口/核心角色/底栏改由后台维护（D1 5 张表 + 公告插槽表）。公告拆出独立管理页（列表卡片式 + 一页一条编辑页），正文改用 Tiptap 所见即所得编辑器产出 HTML。规则见 [HOME_CONTENT.md](technical/HOME_CONTENT.md)，过程见 [2026-11-02 日志](../history/dev-logs/2026-11/2026-11-02.md)。
- **图片处理工具**（2026-11-02，已推送）：`图片处理工具.exe`（项目根，23 KB）+ `scripts/dev/image-tool-cli.mjs`。支持拖拽/选文件夹批量把 PNG·JPEG 转 WebP，输出到同目录并保留原图。exe 只做界面，编码走项目里已装的 sharp。见 [tools/image-tool/README.md](../../tools/image-tool/README.md)。
- **配队模拟页**（2026-10-28，已推送）：新增 `/sims`，选 4 名角色 → 按魔物**队伍被动**推荐出战组合。三块：出战队伍（4 槽位 + 3 颗点亮标记）、魔物搭配（智能推荐 / 自组查看双模式）、角色选择。智能推荐穷举 `C(32,3)=4960` 得**真最优解**；「排除通用被动」默认开启（通用 7 个对谁都生效，不排除会白占 3 个位）。不新增构建产物，运行时从 `heroes.json` / `pets.json` 提取。规则与踩坑见 [2026-10-28 日志](../history/dev-logs/2026-10/2026-10-28.md)。
- **召唤物属性展示**（2026-10-17，`f6f0cd92`）：角色技能详情「战斗机制」面板新增 `召唤物 / 继承比例 / 固定属性 / 加成规则` 四行，覆盖 6 个召唤物（乌尔勒两个浮游炮、贝拉多娜吸血蝙蝠、安娜火/风精灵、露帕·萝特水精灵、迈妮娅反击假人）。口径按源码核实：**只继承物攻/魔攻/物防/魔防/生命 5 项**，攻速/暴击/爆伤/穿透取自怪物配置表；`noAtk=1` 的召唤物不显示攻速、改为「攻击方式」说明。新增 `tests/unit/summon-mechanics.test.mjs`（9 条）。
- **副本 + 成就三处订正**（2026-10-17，`e07a1610`）：副本推荐等级改为游戏面板显示值（`instance.battles[].level`，原用 `battleLevel` 致 29/40 关与游戏不符）；成就链改用**全集**建图（黑名单只过滤卡片展示），修复 12 处断链；成就 20206 的 `reward` 键带前导空格，查表前 `.trim()`。
- **四页面审计修复**（2026-10-17，`f98df3fa`）：
  - 任务：接取条件改以 `rules` 为准（41 条不再透出策划备注）；委托奖励支持 `min~max` 区间（11 条）；`unlockTasks` 按 `close` 过滤；废弃地名剥离；移除「（passStage 不显示）」内部措辞；奖励图标兜底；后续/解锁任务**可点击跳转**；`?task=` 冷链接与前进后退统一口径；筛选 watch 保留共享 query 键。
  - 成就：链可点击、`des` 仅在实质不同时显示、「分类1：」改「分类」、`?id=` 指向隐藏成就给提示。
  - 怪物：筛选（`place`/`label`/`element`/`q`）进 URL；480px 列数 `4 → 2`（原比 768px 的 3 列还多）。
  - 副本：详情缓存加 LRU 上限 12 + key 带构建版本；`<768px` 单列；黑名单统一为 `isDungeonHidden()`。
- **兑换页刷新规则样式对标赛事规则**（2026-10-15）：兔子商人与种子兑换的刷新规则页对标 `/misc` 赛事规则规范重构，刷新规则采用菱形标点说明行（`.exchange-rule-copy`），商品池与解锁条件采用双列卡片网格（`.exchange-area-grid` + `.exchange-area-rule`），外层面板补齐 `flex: 1` 与桌面 `flex: 1 0 auto`，实现高度与左右两侧完全平齐。Playwright 与单测通过。
- **挑战赛奖励样式统一与段位图标补齐**（2026-10-15）：段位奖励、战斗结算与排名奖励对齐，统一重构为 `UiListPanel flat` + `UiListRow flush` 一体化羊皮卷列表；从图集 `PvpPanel_Atlas` 提取转换无损 WebP 羽翼素材（45px），段位左侧渲染羽翼图标与深色金字积分胶囊。子集字体重新覆盖 4292 字，`npm run verify` 全量通过。
- **深色模式两处布局位移修复**（2026-10-15，`873b2535`）：两处根因不同，都出在 Vue scoped 写法上。
  - ① 整页右下位移（宽 +10、高 +6）：`:global(.dark-mode) X` 写法错误 —— `dark-mode`
    类加在 **`html`** 上，而 `:global()` 只保护括号内那截、**后面的部分被丢弃**，
    编译出**裸 `.dark-mode`** + `!important` → 命中 `html` 与 `.app-container`。
    修 13 个文件、112 处（改成普通 `.dark-mode X`）。
  - ② 物品卡网格上移 4px：深色规则改了**盒模型** —— 卡名浅色 `border: 4px` +
    `padding: 1px 2px`，深色写成 `1px` / `2px 4px` → 净高 −4px。
  - 新增 `tests/ui/dark-mode-layout.spec.js`（6 条）守两类判据：几何不变 + 盒模型不变。
  - ⚠️ 中途一次错误尝试已撤回：用 `box-shadow: inset` 代替边框会在圆角上画出多余方框。
- **`rate_limits` 补过期桶清理**（2026-10-15，`44cadcff`）：`auth_codes` / `captchas` /
  `sessions` 都有清理，`rate_limits` 漏了。🔴 小时桶（末尾 10 位）与日桶（末尾 8 位）
  **必须分开判** —— 用同一个 `substr(-10)` 比较会在跨月份时漏清；`authcd:`（发码冷却）
  末尾不是时间戳，**必须排除**。单测 11/0。
- **后台管理一批改动**（2026-10-14，5 个提交）：评论列表**批量彻底删除**（与「批量隐藏」
  明确区分）、用户管理**两套编号命名**（用户编号 `public_no` / 用户 ID `users.id`）、
  **审计放开给所有管理员**（仍只读）、足迹改正序 + 相对时间、自建类别可删、
  概览统计缓存（TTL 5 分钟）、去掉档位条数（原占单页成本 91%~99%）、
  分页索引（第 11 步迁移）、点用户行出遮罩与挤窄中栏的修复。
- **评论后台一批改动**（2026-10-11）：批量多选、审核词表超管可维护、按命中词/待审原因筛、
  词表导出导入、封禁理由、评论被处理通知（作者侧红点）、「只看管理员」筛选、
  用户列表评论数可点进去、违禁药并入违禁品。
- `81a227b9` 魔物蛋池分享改为截图，并按设备分流（手机分享 / 电脑下载）
- `a3839170` 招募结果分享改为截图合成，与游戏行为一致
- `7393ed79` 评论模块 P1（表情最近使用 / 新消息浮条）
- `4e9089ee` 清理根目录残留并加防复发规则
- `d39aa009` 吸顶裁切改用显式标记，失败不再静默，并加回归护栏
- `bbe5f7ee` **文档体系重构为 `context/` + `history/` 两分法**，并加状态字段纪律
- `263ac070` 修正隐藏地区的主线任务漏出（章节序号未映射成地区名）
- `f8e16929` 剧情索引加载失败时自动重试，提示改为可操作文案
- **后台权限体系改造**（2026-10-07，6 个提交）
  - `1afd9ad3` 后台改按账号角色鉴权，加超管/管理员分级与操作审计
  - `772dd7cf` 设置菜单加后台入口，仅管理员可见
  - `c4adc7f1` 评论定位不到首屏时显示上下文卡片
  - `0130c730` 后台闸门居中、身份条精简为昵称、登录预取密码盐
  - `32d47c79` 评论操作列加「转待审」
  - 关键决策见 [DECISIONS.md](DECISIONS.md) §六
- `5f8083ec` 加 CSP 与 HSTS 响应头；密码盐改为每用户独立随机

---

## 二、下一步（按优先级）

| 优先级 | 事项 | 前置 / 原因 |
| --- | --- | --- |
| ~~**P0**~~ | ~~生产 D1 执行第 10 步迁移（`users.replies_read_id`）~~ | **2026-10-11 已完成**（先执行迁移、后推送，红线第 6 条）。核对：列已存在、2 个用户 `replies_read_at` 为空保持 NULL、0 条凭空多出未读 |
| **P1** | 发 Android 热更包 | 暂缓（Android 端后续再处理） |
| ~~**P2**~~ | ~~账号体系 M8 真机复测~~ | **2026-12-13 已完成**（华为 nova 7 SE 5G 活力版 / Android 10 / `1080×2400` 实测 `/#/privacy` 与 `/#/m8-unknown-fallback-test` 404 兜底路由及 `syzg.yxzmy.top` 301 跳转，顺手修复 404 卡片短屏顶部徽章裁切） |
| ~~**P2**~~ | ~~收尾旧域名~~ | **2026-12-13 已完成**：`syzg.yxzmy.top` 已在 EdgeOne 配置 301 跳转至 `https://syzgwiki.top`（实测 301 保留路径与参数）；`myrzg.yxzmy.top` 保留「已迁移」引导页；**`mail.yxzmy.top` 的 DNS 永久保留** |
| ~~**P2**~~ | ~~D1 库名统一为 `syzg-comments`~~ | **2026-12-13 已完成**（导出 `myrzg-comments` → 新建 `syzg-comments` 并导入校验 16 表 0 差异 → 执行第 14 步迁移 → 切换 Pages 生产 D1 绑定与 `wrangler.toml`，旧库暂留作退路） |
| **P3** | 首页 HTML 边缘缓存 | 配 EdgeOne 节点缓存 TTL（如 10 分钟）可把大陆首页从 ~1.9s 压到 ~0.5s，代价是发版后手刷缓存 |
| **P3** | 探索区域卡片观感 | 风景图（440×280）塞进正方形 slot 只占中间 68%，四周露出品质框。**已定位，未改** |
| **P3** | 深色模式下**其余页面**的观感复核 | 只验过"切换不产生位移"与盒模型不变（`dark-mode-layout.spec.js` 覆盖物品页/角色页/符石页/怪物收益）。**各页面深色下的配色对比度没有系统复核过** —— 深色适配是外部工具做的，只做了抽查 |
| **P3** | `:global()` 写法纪律 | 本次踩到的坑：`<style scoped>` 里写 `:global(X) Y` 会编译出**裸 X**，配 `!important` 会污染 `html`。全仓已清零，但**没有 lint 守住**，将来可能重现。可用一条单测扫描 `src/**/*.vue` 源码里的 `:global(...)` 后面是否还有选择器片段 |
| **P3** | 任务 D4 之外的审计待核实项 | 副本 `c4_d1_2` 名称（两表文案不同，产物取 `instance` 已符合源码，**非缺陷**）、`dungeonmjcsc` 图标复用 `map_fb_aseyj`（原表配错，无可靠替代图）、成就 20303-20310 共用 reward 键（需对照 `Config_decrypted` 确认） |
| **P3** | 召唤物「加成规则」可再补充 | 当前只写「继承 5 项 + 全体加成生效」。若玩家常问「宠物特性/套装是否生效」，可补一条「宠物被动不作用于召唤物」（依据 `BattleManager.cs:7604` 的 `if (unit.summonUnit) continue`） |
| **P3** | `游戏数据/配置表/diary.json` 无法被 `sync-raw` 同步 | 源表含裸控制字符 + 尾随逗号，非合法 JSON。**当前无数据偏差**（与 `raw/` 副本逐字一致），风险在将来。见 [RISKS](RISKS.md) 故障 25 |

> **已不再需要**（2026-10-07 完成，保留一行便于追溯）：
> · 收口文档体系重构 —— `bbe5f7ee` 已提交
> · 跑 `check-csp.mjs` 验证线上 CSP —— 本地 9 场景零违规，生产实测 398 张图零坏图、零违规

### 评论 / 讨论模块未做的功能

| 优先级 | 事项 | 前置 / 原因 |
| --- | --- | --- |
| ~~P1~~ | ~~草稿保留 + 失败重试~~ | **已完成并加固（2026-12-13）**：`commentDrafts.js` + `CommentComposer.vue` 已在讨论区与详情页生效，补充 `pagehide`/`beforeunload` 落盘与单测 `comment-drafts.test.mjs` |
| ~~P2~~ | ~~回复提醒全局化~~ | **已完成（2026-12-13）**：`idx_comments_parent` 已建；`/api/auth/me` 与登录返回 `unread`，顶栏账号按钮展示未读红点并节流刷新 |
| ~~P2~~ | ~~链接自动识别~~ | **已完成（2026-12-13）**：`commentLinks.js` + `EmoticonText.vue` 仅识别 `http/https` 并带 `rel="noopener noreferrer nofollow"`，引用按钮内关闭防嵌套 |
| ~~P2~~ | ~~举报入口~~ | **已完成（2026-12-13）**：第 14 步迁移 `comment_reports` + `POST /api/comments/report` + 后台「用户举报」处置队列 |
| P3 | 连续同一人消息合并、未读分隔线 | 纯观感 |
| P3 | 楼中楼长列表虚拟化、消息搜索 | 现在 20 条/页 + 自动加载，几百条以内没问题 |

> **已完成**（2026-10-09，`7393ed79`，原先列在这里）：
> · 「↓ N 条新消息」浮条（上翻看历史时来新消息不打断阅读，点击落底并清零，零请求）
> · 表情「最近使用」分区（只对黄豆包生效，上限 7 个，存 `myrzg:emoticon-recent`）
>

> **已不再需要**（2026-10-07 完成）：点引用行跳到未加载的父评论 ——
> 「去看看」定位不到首屏时已改为显示**上下文卡片**（被回复的那条 + 回复本身，
> 恒定 1 次请求），见 `c4adc7f1`。

### 后台 / 权限模块未做的功能

| 优先级 | 事项 | 触发条件 |
| --- | --- | --- |
| ~~P2~~ | ~~后台接口限流~~ | **已完成（2026-12-13）**：`checkAdminRateLimit` 按管理员账号读写分离（默认读 600 / 写 120 次/小时，可环境变量覆盖）并纳入 `pruneExpiredRateLimits` 清理 |
| P3 | 会话管理面板（列出/踢下线） | 有第二个用户后才有意义；成本很低（走 `idx_sessions_user`） |
| P3 | 评论按页面类型筛选的**二级筛选** | 现在有 `pageKind` 横排按钮；页面多起来后可加二级 |

> **已完成**：概览页计数缓存（`ba73d442` + `1b67e209`，模块级 5 分钟 TTL + 写路径主动失效，
> 见 `src/config/adminStatsCache.js`）；档位条数移除（原占单页成本 91%~99%）；
> 后台分页索引（迁移第 11 步）。

---

## 三、已知未修问题

| 问题 | 状态 |
| --- | --- |
| ~~`DIV.pet-diamond__glow` 背景图在分享合成器 `bgOnly` 分支加载失败~~ | **2026-10-11 已定位并修复**：不是加载失败，是背景分支只认 `url()` 正则、遇到 `radial-gradient` 直接早退。已加渐变绘制支路，见当日开发日志第五节。蛋池分享图辉光区域由「0 像素」变为「6424 像素」 |
| ~~深色模式自身问题~~ | **2026-10-15 已修复并上线**：切换按钮已恢复（`App.vue` 的 `showThemeToggle = true`）；「切深色后页面右下位移」「物品卡上移」两处已修（见第一节），并加 `tests/ui/dark-mode-layout.spec.js` 6 条回归。⚠️ 各页面深色**配色**观感仍未系统复核 |
| 关卡内部房间路线图 | `battle.layers[].map` 同构于副本，**尚未渲染** |
| 讨论区面板高度魔数 | `calc(--vh100 - … - 190px)` 是推算值，在 1025 宽时与其他视口差 12px。要动它必须先在 1025 / 1161 / 1440 三视口复核 |
| 移动端极端小屏（< 360px） | 复杂概率文本的字号与排版待微调 |
| 怪物 Buff / 异常状态数值 | `raw/buff.json` 含完整定义，可落地为独立模块 |
| **黑名单对"提到地名"的误伤** | 序章 2 条任务（`main_0_04` / `main_0_04_q`「前往驿站」）因**描述里含「黑森林」**被隐藏，而它实际发生在求生者草原。**属旧逻辑，非回归**；用户 2026-10-07 决定**先不动**（改 `desc` 参与匹配会影响全站所有页面） |
| 剧情台词提到隐藏地区 | 搜剧情时能看到「黑森林」等词（如伙伴好感度任务 `fav_hero_025_1`）。**刻意不处理**：数据里**没有**"该剧情属于哪个地区"的字段（`unlockTasks` / `condition` / `startLocation` 全空），按文本匹配必然误伤。判据是**任务归属**，不是"台词提到" |
| `hil-sequence.spec.js:119` 偶发 | 2026-10-08 多次全量红绿交替，单跑全绿。**根因未定位** —— 已排除布局位移、渲染未提交、几何余量不足，以及右栏 reflow（详见 [RISKS.md](RISKS.md) 第四节与当日开发日志） |
| `app-shell.spec.js:82` 稳定失败 | 2026-10-14 发现：断言 `.side-panel` 带 `corner-nails`，但源码里那个类只施加于 `.side-body`（`NavigationMenu.vue` L18 `'corner-nails': !isDesktop`），`.side-panel` 从来没有过。**要么测试断言写错了元素，要么当初就该给面板加角钉** —— 需人判定意图。已用 `git stash` 复跑证明与前述改动无关 |
| `sidebar-mascot.spec.js` 9 条失败 | 2026-10-14 发现：`.sidebar-mascot` 内的按钮（「切换吉祥物角色」「暂停希尔待机动画」）点击超时。已用 `git stash` 把相关改动全部移出后复跑，**失败数不变（9）** —— 证明与深色模式修复无关，属既有问题。**根因未定位** |
| `runes.spec.js` `invalid payload shows retry and recovers` 失败 | 2026-10-14 发现：等不到「重试」按钮。同样用 `git stash` 复跑证明与深色修复无关。**根因未定位** |

---

## 三·补 本次会话交接（2026-11-11 夜 ~ 11-12 凌晨，全部未提交）

### 新建 / 修改的文件

| 文件 | 改动 |
| --- | --- |
| `游戏数据/工具/common.py` | `CDN_BASE`/`UPDATE_BASE` → `https://resources.myrzg.com/myrzg/update_dyd`（旧 `myrzx2.cdn.comiai.com` 停 1.6.6） |
| `游戏数据/配置表/petPool.json`、`petPoolTime.json` | 从模拟器热更 Config 重新解密覆盖（补 pool5 圣经贩售，共 5 池） |
| `scripts/parse/gacha.mjs` | 删三测（`HERO_POOLS`/`PET_POOLS` 仅留 4ce）；`costs`/`bonus` 改由原表 `consume`/`reward` 生成；补 `buildExchangeCosts`（契约书/氪金/神晶兑换链）；魔物池 4 池顺序；删 `readBaseline`/`readThreeCePool` 死代码 |
| `src/views/GachaView.vue` | `era` 固定 `'4ce'`；删 `selectEra` 与切换逻辑；`syncToRoute` 不再按 kind 删 era；默认四测 |
| `src/components/gacha/GachaPoolPanel.vue` | 移除「切换卡池」下拉（模板/CSS/prop/emit）；`upAvatar` pet 分支返回成体魔物 `colect_mon_XXX`；`.up-slot__icon` 84px contain |
| `src/components/gacha/GachaTipPanel.vue` | 概率详情 `upAvatar` 同改；`.tip-up-slot__icon` 84px |
| `src/utils/gachaCurrency.js` | 货币条判据：池名含「特别」**或** 有 `exchangeCosts.gachaKeExchangeRate` → 券/氪金/神晶 |
| `src/utils/gachaSpinePlayer.js` | `play()` 加动画兜底（缺 `win/win_idle` 时回退 `idle_front` 循环） |
| `src/utils/heroMechanics.js` | 新增 `resolveSummonConfigs`（收集所有 `*SummonData`，兼容多召唤） |
| `src/utils/heroParser.js` | 技能/天赋改用 `resolveSummonConfigs` → `summons` 数组；`attachSummonSkills` 附召唤物自身技能 + 分裂单位 `split` |
| `src/views/HeroesView.vue` | 多召唤物渲染 + 自身技能/分裂单位行；`.mechanics-label` 列宽 58→76（移动端 52→68） |
| `src/utils/monsterParser.js` | `extractSkillTriggerConditions` **移除 time(triType1) 释放条件**（与 CD 冲突）；保留攻击次数/受击/血量/死亡 |
| `src/config/blacklist.js` | 解除 `hero_047` 阿迪拉隐藏 |
| `tests/unit/gacha-sim.test.mjs` | 引用改 4ce 池；池名单去 3ce；UP 保底 hero_064→hero_060 |
| `tests/unit/source-completion-followup.test.mjs` | pet_098 由新池获来源，移出"无来源" |
| `tests/unit/partner-mails.test.mjs` | hero_047 解除隐藏，不再断言其邮件消失 |
| `docs/history/dev-logs/2026-11/2026-11-11.md` | 追加 22:00~02:05 各节 |
| `public/data/parsed/*`、`public/images/*`、`public/fonts/*` | 数据产物 + 新角色图集/Spine + 蛋池封面 + 字体子集（4517 字） |

### 检查结果（本次已通过）

- `npm run test:unit` **468 / 468**；`npm run verify` **exit 0**（含 build）。
- 招募页实拍：默认四测（公主/幽夜/常规）、消耗「契约书×1 或 神晶×200」、新角色 Q版小人可动、魔物池 4 池顺序与货币条正确。
- 角色图鉴 hero_060：两种召唤物属性 + 自身技能 + 分裂数值全部显示。
- 怪物图鉴数据核验（对照 fileMon/mon/skill/ai）：覆盖 75/75、冷却/伤害/基础属性/血量条件/攻击次数六项 **0 不符**。

### 待核实 / 待补（不阻塞）

1. **古堡(圣经)贩售封面 `gacha_pet104` 大图**：在 APK 未索引压缩 bundle，反复 grep 未命中；暂用 `gacha_egg0` 回退。<br>解法：`游戏数据` 下按 `_big.txt`（500KB+ bundle 列表）逐个 `UnityPy` 读 `Texture2D` 名 `gacha_pet104`，命中后导出到 `public/images/gacha/gacha_pet104.webp`。
2. **068 魔爪巨蟒「冲刺」血量阶梯（90/75/60/45/30/15%）**：当前全源（APK/热更/1.6.1 归档）查无此配置，属旧数据特有；用户决定不补。若将来要补需按游戏截图手工加 special override。
3. **时间类释放条件**：已按用户方案 A 从怪物图鉴移除（原「每隔约X秒」与技能 CD 冲突）。若日后要恢复"释放频率"信息，需先解决 CD 与 AI `noCd` 口径的展示矛盾。
4. 数据源全量重拉涉及大量 `public/data/**`、`public/images/**` 未提交改动（约 1400+ 文件），提交前需确认与另一会话的 `PetsView.vue` 等改动不冲突。

---

## 四、证据入口

| 要确认什么 | 跑 / 读 |
| --- | --- |
| 工作区实际改动 | `git status --short`、`git diff` |
| 是否与远端同步 | `git status -sb`、`git log origin/main..HEAD --oneline` |
| 当前 HEAD 内容 | `git show --stat HEAD` |
| 最近一笔**代码**提交 | `git log --oneline -1 -- . ':(exclude)docs'`（`NOW.md` 记的就是它）。⚠️ `-1` 必须在 pathspec **之前**，写在最后会退化成列出全部 |
| 全量验收 | `cmd.exe /c "npm run verify"`（**含构建**，不是只读检查） |
| CSP 是否误伤 | `npm run build` 后 `node scripts/dev/check-csp.mjs`（或 `npm run csp:check`） |
| 线上缓存头 | `npm run cdn:check`（只读、需网络，**不进 verify**） |
| 线上两域名是否都活着 | `node scripts/dev/scratch/probe-domain.mjs` |
| 生产接口健康 | `node --no-warnings tests/api/production-smoke.mjs`（18 条，只读） |
| 后台权限矩阵 | `node --no-warnings tests/api/admin-roles.mjs`（**164** 条，需 `npm run dev:api`） |
| 剧情上下文接口 | `node --no-warnings tests/api/comment-context.mjs`（21 条） |
| 迁移演练 | `npm run test:migration`（**67** 条） |
| 单测 | `npm run test:unit`（**468** 条） |
| **深色模式是否引入位移** | `npx playwright test tests/ui/dark-mode-layout.spec.js --project=desktop`（6 条，守几何不变 + 盒模型不变） |
| 后台 UI | `npx playwright test tests/ui/admin.spec.js`（**58** 条） |

---

## 五、本文件的维护

- **状态实质变化时更新**，不追加"本轮又做了什么"的流水账。
- 完成的条目从「下一步」移除；有长期价值的过程写进当日 [开发日志](../history/dev-logs)。
- 本文件**不复制** RUNBOOK 的命令说明、DECISIONS 的理由、RISKS 的故障解法，只给指针。
