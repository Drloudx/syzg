# 营地、家具、菜谱与收集

> 本文件是设施功能（含营地建筑与研究）、家具图鉴、菜谱查询、魔物收益、成就查询、货运站与日常计划的业务契约。
> 营地数值差异与研究连线的深入规则见本文件第八节。
>
> **何时读**：改动设施、营地、家具、菜谱、魔物收益、成就、货运站或日常计划时。
> **何时更新**：该领域规则变化时。**只改这一个领域文件，不要把别的领域内容搬进来。**

---

## 一、设施功能

**入口** `/facilities` · **页面** `FacilitiesView.vue` · **数据** `parsed/facilities.json`

保留设施配方，并提供营地升级、属性研究。运行时读取**同一份**产物，配方结构与追加的 `key:camp` 对象**分别校验**。

### 配方展示

- 展示材料、产物、开放档位及对应方案。
- 普通产出与锻造随机装备候选**均复用公共奖励底层**。
- 配方图标沿构建期 `recipe.output.img` 传入，**不为显示图标另请求全部物品表**。

### 配方可见性（只有一个判据）

`config/blacklist.js` 的 `isFacilityRecipeHidden`。命中条件：产出物或任一材料命中黑名单，或装备打造命中 `HIDDEN_EQUIP_TIERS`（当前 4/5 阶）。

**三处消费方必须共用它：**

| # | 消费方 | 规则 |
| --- | --- | --- |
| 1 | 设施页列表 | 用它过滤 |
| 2 | **等级筛选行** | 从**实际可见配方反推**等级，**不照抄** `mode.levels` |
| 3 | 物品详情的「查看设施 / 查看锻造台」 | 配方被隐藏时**仍展示说明**（真实配置），但**不给出「前往」** |

**为什么不能照抄 `mode.levels`**：黑名单会把某些级整级滤空（工作台 6/7 级、制药台 6 级、磨坊 4 级），照抄会留下「点了是空列表」的空按钮。

回归见 `tests/unit/facility-recipe-links.test.mjs`。

### 营地建筑

| 项 | 规则 |
| --- | --- |
| 当前 N 级的消耗、玩家等级/中心等级门槛 | 属于 **N 升 N+1** |
| 升级后效果 | 取 **N+1** |
| 末级（没有下一等级） | **不展示**残留费用 |
| 建筑 `att` | 是当前级**总加成**，**不能逐级相加** |
| 建筑 `playerAbility` | 按源码**累计** |

### 属性研究

| 项 | 规则 |
| --- | --- |
| 分组 | 采集、生产、冒险 |
| 绘树 | 按**真实前置关系** |
| 前置要求 | 有已完成记录即可，**不默认要求满级** |
| 同一研究 | 仅取**已完成等级**效果 |
| 不同研究 | 再合计 |
| **禁止** | 将每级研究效果叠加 |
| 搜索 | 保留命中节点的祖先并弱化；**计数只算命中** |
| **禁止** | 伪造账号完成状态 |
| 消耗/时间/门槛 | 取**目标级** |
| `action=formula` | 依**精确配方 ID** 关联 |
| 配置文字与数值不一致 | 按已核对源码处理，保留专题中的差异解释；**不擅自修原表或补造缺失等级** |

### URL

| 内容 | query |
| --- | --- |
| 营地（建筑或研究） | `facility=camp&mode=building|research` |
| 建筑 | 用 `building/level`，其中 `level` 是**当前级** |
| 研究 | 用 `group/research/level`，其中 `level` 是**目标级** |
| 原设施配方 | `facility/mode/level/tier/item` 保持兼容 |
| 共用 | `q` 搜索，支持 `level=all` |

材料只追加 `itemId`。

建筑数值差异与研究连线见本文件[第八节](#八营地数值差异与研究连线)。

---

## 二、家具图鉴

**入口** `/furniture` · **页面** `FurnitureView.vue` · **数据** `parsed/furniture.json`

构建期由 `furnitureData` 联结 `homeItem/item/gameSetting/consume/playerInit/condition/task/roomObj` 与 `RoomObj/_metrics.json`。
展示按图鉴规则筛出的**静态家具**，**不读取服务器解锁和库存**。

| 项 | 规则 |
| --- | --- |
| 一级/二级分类 | 取 `homeItem.objType`；界面自动隐藏 0 件空二级分类（如「地毯」） |
| `homeItem.category` | 原样保存在 `sourceTags`，表示**来源**；`*风` 条目同步归入 `placement.styleTags` |
| 搜索 | 名称、ID、描述、外观、风格、功能说明、图纸、材料 |
| 筛选与排序 | 品质、默认/按系列双排序（按原表 ID 前缀归组）；放置区域、摆放特性、风格系列、家具图纸收于「更多筛选」 |
| 列表 | 虚拟网格；卡片取轻量的 `BuildItem` UI 缩略图，角标展示 `w×h`、多外观数与图纸标记 |
| 详情展台 | `FurnitureShowcase.vue` 按需加载高清 `RoomObj` 场景图，支持 2/4 向翻转与多外观切换；大图查看传 `maxUpscale=2.2` 防小件过拉发糊 |
| 装饰值（`dec`） | 按 `BuildPanel.cs:1099` 为场景摆放负荷占用（营地初始 `100`、随营地中心升至 `250`；房间与培育室固定 `60`；功能建筑 `0`） |
| 详情信息 | 三宫格规格（占地 / 装饰值 / 库存上限）、摆放特性、功能设施直达、来源与条件、本体及当前外观独立描述、制作材料、外观列表、图纸 |
| `playerInit` | 只是**初始配置量** |
| 默认外观 | 依据 `FurnitureData.GetDefaltHomeItemSkin`；不在 `skin` 对象写 `roomObj` 键 |

源码显式排除项与本站按「废稿」语义过滤的条目**要区分**；**不能宣称**静态全集等同客户端账号已解锁列表。

### 图纸关联

只沿 `useAction=unlockHomeItem/unlockHomeItemSkin → useActionPara.homeItems[].typeId/skin[]` 建立关系。

- 纯关系层**保留原始关联**；黑名单在组装可见图鉴时应用。
- **不凭同名或皮肤编号猜关系**。

### 开放条件

读取 `rules[].type/para/need`，各项**全部 AND 后再应用 `reverse`**；任务条件补可读名称和步骤。
`condition.desc` **只存为 `configNote`**，不冒充真实条件。

### 图标

| 类型 | 取图 |
| --- | --- |
| 普通图纸 | 基础家具 UI 图 |
| 皮肤图纸 | 指定皮肤 UI 图 |
| 缺图 | **统一占位** |

**禁止**回退基础家具、**禁止**用 `roomObj.viewData[].img` 场景立绘替代 —— 以免把缺失外观展示成另一件家具。

### 来源文案的展示层伪装

`furnitureData.SOURCE_DISPLAY_ALIAS` 将个别来源关键词替换为中性词（当前 `通行证 → 未知`），**只作用于**「来源标记」与「获取方式」的展示文本。

- 原始 `homeItem.tip`、`sourceTags` 与来源链路**完整保留**；清空该表即可恢复。
- **这是刻意的展示层行为，不是缺数据。**
- `tests/ui/furniture.spec.js` 断言伪装生效，**改动该表会使用例失败**。

### 交互

`id` 打开家具详情；其中图纸/材料只追加 `itemId`。
物品图纸也能按**精确外键**跳回家具；关闭内层物品仍保留家具详情与位置。

---

## 三、食谱查询

**入口** `/recipes` · **页面** `RecipesView.vue` · **数据** `parsed/recipes.json`

构建期关联 `menu/item/buff/gameSetting`。**不在缺产物时回退原表重建。**
（根路由 `/` 重定向的是 `/items`，不是这里。）

| 项 | 规则 |
| --- | --- |
| 展示 | 标签、搜索、料理卡片；食材、料理效果及获取方式 |
| 图标 | 优先用已关联 `item.img` |
| 材料组装 | 通用食材和具体材料**一律**由 `buildRecipeIngredients` 组装；物品详情复用同样结果 |
| 料理预览 | **只在 `PREVIEW_AVAILABLE_IDS` 登记时出现**，使用对应 `recipes` 图片（`public/images/recipes/`）；未登记**不猜测**文件存在 |
| Buff 说明 | 用清洗后的纯文本 |

### 来源

依据 `RECIPE_SOURCE_CONFIG` 的实际类型：

| 类型 | 定位 |
| --- | --- |
| 成就 | `id/q` |
| 任务 | `task` |

任务名称与[任务图鉴](QUESTS_AND_EVENTS.md)保持一致；**不能只用模糊文本搜索冒充具体任务关系**。

### URL

`tag/q` 双向筛选，`id/q` 可定位高亮。成品详情使用 `itemId`，图片预览使用公共全局弹窗；关闭后**保留筛选和列表位置**。

---

## 四、魔物收益

**入口** `/petseggs` · **页面** `PetsEggsView.vue` · **数据** `parsed/pet-eggs.json`

构建期由 `petEggsData` 从魔物与卡池配置提取基础售价、喂养经验、孵化时间与卡池归属等指标。

| 项 | 规则 |
| --- | --- |
| 筛选 | 银币/氪金池、星级、「卖/喂/按需选择」 |
| 卡池归属 | 银币消耗池归「银币池」，其余开放蛋池（特别/御卫/古堡等）合并去重归「氪金池」 |
| 可选显示列 | 时间、银币、经验、单位时间收益、比值、建议 |
| 列顺序 | 由 `allFields` **固定**；点击表头切换升降序 |
| `R=sellPrice/exp` | 为了取得**一点基础喂养经验**所放弃的银币 |
| 建议阈值 | 由 `PetsEggsView` 维护 |
| 比较范围 | 默认只比较**新孵化个体基础指标** |
| 孵化时间 | 在同一个体卖/喂比较中会**约掉**，只用于比较孵化优先级 |
| **不在本页计算** | 变异、突破、培养后的价值 |

> `R` **不是**官方兑换率，也**不是**对所有玩家都最优的处置策略。

URL 支持 `pool/tag/q`，`id` 打开详情。
筛选与收益列**不要误写成**魔物图鉴的培养状态。

---

## 五、成就查询

**入口** `/achievement` · **页面** `AchievementView.vue` · **数据** `parsed/achievements.json`

成就条件、奖励、物品名称及前后置关系**均在构建期关联**。

| 项 | 规则 |
| --- | --- |
| 筛选 | 分类、搜索、本地收集状态 |
| 搜索范围 | 名称、描述、奖励名 |
| 货币图标 | 使用共享奖励映射 |
| 条件生成 | 由客户端实际读取的 `achiAction + para` 生成 |
| 复杂目标 | 剧情、指定副本、魔物类别、战斗事件**保留完整配置文案**；**不能退化**为「完成指定任务」而丢掉目标 |
| `unlock/next` | 转成「解锁前置/完成后解锁」的成就名称；**不暴露**内部任务、战斗或奖励编号 |
| 成就链可点击 | 前置/后续渲染为按钮，点击切换详情；目标被黑名单隐藏时给明确提示 |
| 成就链建图 | 🔴 用**全集**（排除 `alwaysHide`）建 `previous/next` 图，黑名单只在**卡片展示层**过滤 |
| `des` 与 `requirementText` | 仅在**实质不同**时单独显示「描述」区（归一化后不等） |
| `alwaysHide` | 章节宝箱、检查项**不进入**展示产物 |
| 收集开关 | 更新 `collectedAchievementIds`，**只表示本地标记**；**不能**据此显示游戏账号完成或领取 |

- 🔴 成就链**不能用黑名单过滤后的集合建图**：14 条黑名单成就被剔除后，穿过它们的边全部丢失（实测 12 处断链，如 10802→10803、20204→20205→20206）。
- 🔴 `reward` 键可能带前导空格（如 20206 的 `" achievementlv2_20201"`），查表前必须 `.trim()`，否则奖励为空。
- 🔴 86 条成就里 75 条 `des` 与 `requirementText` 完全相同，10 条仅「累积/累计」「5/5名」措辞差异 —— 判据用归一化比较，否则会多出 85 个重复「描述」区。
- 筛选行标签**不能**留调试残留（曾为「分类1：」）。

### URL

`status/category/q` 双向同步；`id/q` 定位并高亮卡片，**不统一解释为详情弹窗**。奖励通过 `itemId` 打开。

- 🔴 `?id=` 指向黑名单隐藏的成就时给明确提示（「属于隐藏内容……」），原实现静默找不到。

---

## 六、货运站

**入口** `/freight` · **页面** `FreightView.vue` · **数据** `parsed/freight.json` · **构建** `scripts/parse/freight.mjs` · **素材** `public/images/FreightPanel_Atlas/`（导入脚本 `scripts/dev/import-freight-atlas.mjs`）

市场、订单、货运站规则三块用 `?tab=` 寻址；筛选一律进 URL：`q`、`tier`、`kind`。

### 数据来源

| 项 | 原表 | 用途 |
| --- | --- | --- |
| 市场货品 | `market.json` | 基础价、库存上限、补货周期、可买/可卖 |
| 委托订单 | `newOrder.json` | 要什么货、报酬倍率、NPC 台词与立绘 |
| 物品名/图标/品质/售价 | `item.json` | 市场与订单共用 |
| 货运站等级 | `homeLevel.json` 的 `carriage` | Lv1~3 载重加成与营地中心门槛 |
| 载重与时间基数 | `playerAbilityInit.json` | 6 项 `orderWeight` 等 |
| 每日订单奖励 | `reward.json` 的 `carriage01` | 800 银币 |

### 价格档位（`FreightMarketItemTemp.cs:51-99`）

`step = (priceMax − priceMin) / 5 = 0.16`，**严格大于**阈值才升级：

| 档位 | 判定 | 精灵 |
| --- | --- | --- |
| 极高 | `priceScale > 1.24` | `cart_price_max` |
| 高价 | `> 1.08` | `cart_price_high` |
| 持平 | `> 0.92` | `cart_price_ori` |
| 低价 | `> 0.76` | `cart_price_low` |
| 极低 | 其余（`≥ 0.6`） | `cart_price_min` |

**档位只属于市场**。`FreightOrderItemTemp.cs` 的字段是 `conf / infoObj / emptyObj / descLabel / charTex / titleLabel / itemBag / itemBag1 / moneyLabel / btn / conditionObj / timeLabel` —— 没有 `priceBg` / `priceType`；报酬就是 `moneyLabel` 上一个纯数字（`"+" + (int)(...)`）。所以订单页**不提供**档位筛选。

### 市场卡片排版

| 项 | 规则 |
| --- | --- |
| 卡片布局 | 两行网格：行 1 = 图标 + 名称/徽章/主价签/库存，行 2 = 5 档对照跨满整卡宽度 |
| 行高 `1fr auto` | 第一行吸收剩余高度、第二行贴底；不加则同排两卡「有无库存行」会让档位对比错开约 20px |
| 名称行 | 名称 + 品质徽章 + 买入/卖出徽章同一行 |
| 徽章配色 | **只有品质徽章**用品质色（`UiTag` 的 `badge-N`）；买入 / 卖出走 `UiTag` 默认灰 |
| 主价签 | 用 `cart_price_*` 整条精灵（64×28，箭头已画在图里），内放银币 `item_00001` + 数字 |
| 九宫格写法 | `border-width: 0 24px 0 8px`。写 `border: 24px` 会真的占掉上下各 24px 把内容盒压成 0；`border-image-width` 只改绘制宽度 |
| 价格文案 | 主价签旁写「价格范围 low ~ high」，不写「可能」，避免被读成概率 |
| 5 档对照 | **不用**价签重复（箭头 24 + 银币 17，5 条并排必然压字），改用箭头字形 + 数字 |
| 5 档数值 | `round(基价 × (该档下界 + 该档上界) / 2)`，即该档区间中值；**不是**当前价，悬停显示该档完整区间 |
| 档位选中态 | **只靠档位名变色**（`--accent-ink`）；底色 0.07→0.09，**不加描边**。加重底色或 inset 描边会让 5 格像被框住 |
| 库存与补货 | **只在 `buyIn = true` 时显示**，位置在卡片底部一行小字 |

**为什么 `buyIn=false` 不显示库存**：`FreightMarketItemTemp.Init(typeId, num, haveNum, isBuy)` 的 `haveNum` 是市场当前存货，只在买入列表有意义；源码对 `isBuy && !marketItemConf.buyIn` 直接置遮罩，该货品市场根本不进货。标它的 `maxNum` / `addNum` 是编出来的信息（51 件里 20 件属此类）。

### 与游戏的不一致：只有区间，没有当前价

`priceScale` 是服务端下发（`FreightServerData.freightMarketData`），配置表里没有。页面**不显示当前价**，只给「基础价 × 档位阈值」的区间与该档代表价。

| 禁止 | 依据 |
| --- | --- |
| 把某档当成当前价格显示 | 没有数据源 |
| 用 `priceRandomArea` 前端随机生成「当前价」 | 那是推算值，不是游戏真值 |
| 把档位筛选写成排除条件 | 每档对每件货都成立，它用于查看该档价格 |

### 订单卡排版（按 FreightOrderItemTemp 预制体复刻）

卡片 **376×280**，卡底用 `cart_order_botm`（与预制体 `info` 的 UITexture 尺寸一致）。所有子元素按容器宽度百分比定位，坐标来自预制体的 NGUI Transform：

| 元素 | 预制体坐标 | 换算 | 说明 |
| --- | --- | --- | --- |
| 卡底 | `info` UITexture 376×280 | — | `cart_order_botm` |
| 附言 | Label 288×18 @(-172,123) | left 16 / top 17 | 左上，半透明浅底保证压在人像上可读 |
| 名称 | Label 200×22 @(69,79) | left 257 / top 61 | 右上 |
| NPC 立绘 | UITexture 256×256 @(-176,0) | left 12 | 宽度铺满、高度自动、**贴价格条上沿**，允许向上溢出 |
| 货品格 | Grid 100×100 @(69,2) | left 258 / top 138 | 两格横排，第二格右移 100 |
| 价格条 | `cart_order_price` 376×56 @(0,-84) | left 0 / top 224 | 卡底通栏 |
| 银币 | `item_00001` 36×36 @(-145,-84) | left 25 / **6.65%** | 左边缘 = 188−145−18，不是中心点 |
| 报酬 | MoneyLabel @(-123,-85) 150×20 | left 65 | `"+" + reward` |
| 库存不足 | ConditionLabel @(70,-85) 120×20 | left 258 | 红色，条件不满足时显示 |
| 删除按钮 | `cart_del` 52×64 @(162,112) | left 324 / top −4 | 压在卡角，**上半截在卡外** |

**换算规则**：NGUI 以画布中心为原点、Y 向上 → CSS `left = 188 + x`、`top = 140 − y`；尺寸取预制体的 w×h。

**两条踩过的坑**：

| 坑 | 现象 | 解法 |
| --- | --- | --- |
| 银币按中心点定位 | 图标压住数字 | 用**左边缘**（减去半个图标宽 18px） |
| `object-fit: contain` + 固定 height | 立绘被压成整张缩略图，遮住附言 | 改 `width` 铺满 + `height: auto` + `bottom` 对齐 |

**素材导入**：`cart_del` 等订单卡精灵在 `scripts/dev/import-freight-atlas.mjs` 的 `ATLAS_SPRITES` 清单里，漏加会导致按钮静默不显示（背景图 404 不报错）。

### 订单报酬（`FreightOrderItemTemp.cs:90`）

`reward = (int)(Σ(item.sellPrice × items[].num) × orderValue + baseValue)` —— **向下取整**。40 条订单实际区间 **447 ~ 1393**。

### 等级加成逐级累加

源码 `CampResearchData.RefreshPlayerAbilityInitData` 用 `for (i = 1; i <= 等级; i++)` 累加，所以 Lv3 的 `orderWeight` 是 **15**（0+5+10），不是表里写的 10；加基础 20 得满级 **35**。页面同时给 `gain`（本级新增）与 `total`（累计生效）。

### URL

| 参数 | 取值 |
| --- | --- |
| `tab` | `market`（默认）/ `orders` / `rules` |
| `q` | 空格=且、`、`=或 |
| `tier` | `max` / `high` / `ori` / `low` / `min`（**仅市场**，订单无档位） |
| `kind` | `buyIn` / `sellOut`（仅市场） |

切页签清空 `tier` 与 `kind`，避免 URL 留无效键。

### 验证

`tests/unit/freight.test.mjs`（8 条）守档位边界、区间换算、报酬公式、等级累加与标量配置。

---

## 七、日常计划

**入口** `/daily` · **页面** `DailyView.vue` · **数据** `parsed/daily.json` · **构建** `scripts/parse/daily.mjs` · **素材** `public/images/DailyWorkPanel/`（导入脚本 `scripts/dev/import-daily-atlas.mjs`）

计划 → 子关卡 → 关卡详情三层钻取，层级用 URL 表达。

### 数据来源

| 项 | 原表 | 用途 |
| --- | --- | --- |
| 计划与子关卡 | `dailyWork.json` 的 `plans` | 7 组计划（含限时），各带 `battle` / `img` / `condition` |
| 周分配 | `dailyWork.json` 的 `weekPlans` | 按星期 0~6 给出各计划次数 |
| 限时活动 | `dailyWork.json` 的 `event` | 起止日期与生效星期 |
| 关卡 | `battle.json` | 等级、时长、说明、`reward` |
| 房间与怪物 | `room.json` 的 `battleData.monRounds` | 怪物在房间里，不在 battle 上 |
| 怪物资料 | `mon.json` | 名字 / 图标 / 品质 |
| 结算掉落 | `reward.json` | `exp` / `money` / `items` |
| 解锁条件 | `condition.json` | `rules[]` 规则数组 |

### 三条按源码口径处理的硬约束

| # | 约束 | 依据 |
| --- | --- | --- |
| 1 | **怪物取 `typeId`，不是 `monId`** | `monId` 是关卡内实例 uid（`BattleManager` 当 uid 用，如 `"mon144"`），`typeId` 才是类型（如 `"007"`）。`monId` 在 `mon.json` 里不存在 |
| 2 | **`room.json` 是扁平结构** | 顶层直接是 `{ roomTypeId: {...} }`，无 `datas` 包裹（`battle.json` / `mon.json` 有） |
| 3 | **掉落有两种 `mode`** | `item` 有 `typeId`；`equipGroup` 用 `qualityGroup` + `equipTypeGroup` + `equipLevel` 描述装备池，**没有具体 id 与图标** |

### 解锁条件必须可跳转

`condition.json` 的 `rules[]` 两种类型，前端各给一个链接：

| 类型 | 参数 | 名称来源 | 跳转 | 文案 |
| --- | --- | --- | --- | --- |
| `passTask` | `para.typeId` + `para.step` | `task.json` 的 `name` | `/tasks?task=<id>` | `step < 0` → 「完成『xxx』任务」；`step >= 0` → 「『xxx』推进至第 N 步」 |
| `passBattle` | `para.battles[]` | `battle.json` 的 `name` | `/dungeons?battle=<id>` | 「通关 xxx」 |

**必须显示名称，不能只显示 id**：`m_2_1` → 「破损的营地」、`c5_6_a` → 「5-6 冰棱台地」。查不到时退回 id 作兜底，不编造名字。

**任务说「完成」、关卡说「通关」** —— 两者语义不同。依据源码 `ExtentionMethod.CheckConditions` 的 `case "passTask"`：

```csharp
if (passTasks.CheckDicCnt(taskTypeId)) flag5 = true;              // 整条任务已完成
else if (当前步骤 > num2 && num2 >= 0) flag5 = true;              // 推进到第 num2 步之后
```

`step < 0` 时第二个分支因 `num2 >= 0` 不成立，等价于「只认整条完成」，故文案用「完成」。

### 装备池不给图标也不可点击

`equipGroup` 是「某品质 + 某类型 + 某等级」的装备池，具体装备由游戏掉落表随机决定，构建期无法确定。页面显示为「普通装备 · equip11001 · Lv1」，不编具体物品名、不给图标、不跳物品详情。

### 并行路线副本

部分子关卡在原表是**并行/分支地图**，不是多个独立房间，走一条路线只经过其中一部分。

| 项 | 规则 |
| --- | --- |
| 数据来源 | `battle.layers[].layerDatas[].map` 的 `levelRoom`（节点坐标）+ `link`（连线）+ `startRoomId` |
| 判定 | `daily.mjs` 的 `buildDailyRoutes`：`links ≥ nodes`（存在环）即 `parallelMap=true`；线性单路边数恒为节点数-1 |
| 现状 | `plan_4`（巡山采药）3 个：`daily_herb_1` 药草山林 / `daily_herb_2` 岩壁山路 / `daily_herb_3` 湿地湖边（菱形双路）；其余 16 个为线性 |
| 渲染 | `parallelMap` 关卡用 `DungeonRouteMap`（`fit` 自适应）+ 提示「并行路线，每次只经过其中一条」；点节点在下显示该房间波次/采集，未选显示空态 |
| 节点对齐 | 节点 `id` 即房间 `roomId`；节点名取房间卡 `rooms[].name`（如「药草山林 3」），不显示原表房间别名（如「林地入口」） |
| 线性关卡 | `parallelMap=false`，维持原「全部 / 房间N」选项卡，不渲染地图 |

### URL

| 参数 | 取值 |
| --- | --- |
| `plan` | 计划 typeId（`plan_1`…`plan_6`、`doubleExp`） |
| `stage` | 子关卡 battleId（如 `daily_exp_1`） |
| `q` | 空格=且、`、`=或 |
| `type` | 计划类型筛选 |
| `day` | 刷新日筛选（0=周日） |

展开计划时清空 `stage`，避免留下不属于当前计划的关卡。

### 验证

`tests/unit/daily.test.mjs`（7 条）守：怪物 typeId 解析、55 种怪物全覆盖、三层结构、解锁链接格式、周分配 7 天、掉落两种 mode、经验本与游戏一致（战斗笔记 item_20016 ×15 + exp 80）。

---

## 八、营地数值差异与研究连线

> 本节是[营地数值差异与研究连线]的深入规则；主规范见本文件前面的领域小节。

`/facilities` 保留原设施配方，并提供营地升级和属性研究；这是配置图鉴，不模拟账号升级、研究队列或已完成状态。

### 数据与职责

`scripts/parse/facilities.mjs → facilityData/campFacilityData → parsed/facilities.json`。原配方数组末尾追加 `key:camp` 对象，`resourceSchemas` 校验两种结构，浏览器不重读原表。固定奖励复用公共解析，配方图标沿构建期 `recipe.output.img` 传入，不另加载物品全表。

`FacilitiesView` 管页签与路由，`CampFacilitiesPanel` 管建筑/研究，`CampResearchTree` 与 `campResearchLayout` 管节点和连线。图片来自 `UI_Atlases/CampCenterPanel_Atlas`，使用项目 `public/images/CampCenterPanel/`。

### 路由协议

| 内容 | query |
| --- | --- |
| 营地建筑 | `facility=camp&mode=building&building=<建筑>&level=<当前级>` |
| 研究树/详情 | `facility=camp&mode=research&group=<分类>&research=<项目>&level=<目标级>` |
| 原设施配方 | `facility/mode/level/item`，保留旧 `tier` |
| 共用 | `q` 搜索，`level=all` 全部等级，奖励/材料只追加 `itemId` |

建筑来源用当前级，`upgrade.toLevel` 才是目标级；研究用目标级。有效 `research` 显示详情，返回树清除项目/等级并保留分类。营地未指定有效等级显示第一级，无建筑时取过滤首项；配方定位优先，不覆盖已有目标。筛选 replace，跨建筑/配方/家具 push；只有目标等级实际存在才生成跳转。

### 数据规则与依据

原始输入：`homeLevel`、`campResearch`、`roomBuild`、`consume`、`condition`、`task`、`reward`、`item`、`homeItem`，以及现有设施配方所需表。更新原表前按同步工具预览核对版本。

1. `CampBuildUpGradeUI.Refresh` 和 `FurnitureData.GetSysCampLevel`：当前等级 N 的 `consume/playerLevel/centerLevel` 对应 N 升 N+1；效果读取 N+1。末级即便仍有费用字段，也不生成下一次升级。
2. `homeLevel_center1` 的配置备注明确为营地中心 1 升 2 奖励，挂在当前 1 级；`homeLevel_center2` 挂在当前 3 级，对应升 4 级。奖励字段和升级消耗一起归入 `upgrade`。
3. `FurnitureData.SetHomeLevelAttr`：建筑 `att` 是当前等级的总加成，不能逐级相加。
4. `CampResearchData.RefreshPlayerAbilityInitData`：建筑 `playerAbility` 从 1 级累计到当前级；同一研究只取当前已完成等级的 `actionPara`，不同研究再相加。
5. `CampResearchItemUI.RefreshState`：前置研究要求存在已完成记录，并非要求前置满级；页面显示前置 1 级。
6. `CampResearchUpGradeUI`：研究消耗、时间、玩家等级和设施等级都取目标等级；效果展示沿用 `des + addDes`。
7. 研究 `action=formula` 沿精确配方 ID 关联现有设施配方，不用物品名猜测。`action=none` 的采集产量研究仍保留原表说明，不伪造 `playerAbility`。
8. 建筑开放条件复用家具条件解析器，读取实际条件规则与任务名称，不展示 `condition.desc` 内部备注。
9. 建筑 `roomBuild.camp.decMax + campDecMaxChange` 为该级装饰上限；不累计各级 `campDecMaxChange`。

### 内部配置差异

这些是维护核对信息，不作为页面提示、测试标记或来源状态显示：

| 项目 | 差异与处理 |
| --- | --- |
| 营地中心 5 级 | 文案写 175→200，但 `campDecMaxChange=200`，基础上限 100，源码实际读取结果是 300；6 级则为 225。页面使用数值字段，不擅自修原表。 |
| 货运站 3 级 | 文案写加成 5→10，但 2 级 `orderWeight=5`、3 级 `orderWeight=10` 按源码逐级累加，实际总加成为 15。页面显示累计加成。 |
| 伤口处理、快速搭建 | `addDes` 是 4%/8%/12%，`actionPara` 是 0.4/0.8/1.2，倍率单位与文案不能直接等同。页面保留游戏研究说明，不把原始数字另乘 100 显示。 |
| 破甲战术、元素克制 | 两项研究的 9/10 级要求中心 8 级，而建筑表最高中心 7 级。保留研究条件，但不生成中心 8 级链接，也不补造等级数据。 |
| 最高级残留费用 | 中心 7、锻造台 9 等末级仍有 consume/门槛字段，源码在不存在下一等级时屏蔽升级。本页同样不显示这些费用。 |

### 配方可见性（单一判据）

原设施配方的可见性由 `config/blacklist.js` 的 `isFacilityRecipeHidden` 统一决定，判据两条：产出物或任一材料命中黑名单；装备打造模式下命中 `HIDDEN_EQUIP_TIERS`（当前 4/5 阶）。三处消费方必须共用它，不能各写一份：

1. `FacilitiesView` 的配方列表；
2. **等级筛选行**——从实际可见配方反推可见等级，不照抄 `mode.levels`。黑名单会把某些级整级滤空（工作台 6/7 级、制药台 6 级、磨坊 4 级），照抄会留下「点了是空列表」的空按钮；
3. 物品详情的「查看设施 / 查看锻造台」与「获取途径」的设施来源——配方被隐藏时**仍展示配方说明**（它是真实配置），但**不渲染「前往」**，否则会跳到空列表。

回归：`tests/unit/facility-recipe-links.test.mjs` 直接用 `public/data/parsed/` 的随包产物断言「凡被隐藏的配方都不被当成可达目标」，判据与设施页分叉时立即报错。

### 展示与交互

- 筛选顺序为搜索、三类页签、筛选、计数；`section-tabs` 保持筛选与正文同级，纸色只放正文，加载/错误时仍保留入口。切页签使用 `resolveScrollTarget`，材料详情返回保留状态。
- 建筑卡选择当前建筑，等级下展示当前/升级后外观、效果、条件、材料、奖励和开放配方；满级只显示当前效果。多档桌面两列、手机单列。
- 桌面营地正文纸面自动填满筛选区下方的剩余高度，展开/收起后短内容仍与两侧栏底边齐平；长内容沿页面滚动，不使用固定筛选高度补偿。手机继续使用正文内部滚动。
- 研究按采集/生产/冒险分组，仅沿真实 prerequisite 连线。搜索保留命中节点的祖先并淡化祖先，计数只算命中；空图安全处理，循环依赖报错，不伪造节点账号状态。布局由关系计算，不冒称原 prefab 坐标复刻。
- 节点与连线尺寸共用 `CAMP_RESEARCH_NODE`，原底板与图标保持比例。研究树从左向右展开，手机只在树内横滑，首次定位起点；桌面拖动超过阈值才捕获指针，拖动松开不误点节点，键盘仍可操作。

### 验证与发布

专项入口：`tests/unit/camp-facilities.test.mjs`、`tests/unit/camp-research-layout.test.mjs`、`tests/ui/camp-facilities.spec.js`。检查当前/目标级、前置研究、末级费用、原配方及来源、物品详情返回、明暗主题和手机树起点。发布同步设施产物与新增素材，构建写产物时不并发跑读取同目录的回归；实际结果写当日日志。
