# 项目交接总览

> **状态**：现行。本文是**接手入口**，只回答「这是什么、从哪看起、什么不能碰」。
> 细节一律指向权威文档，不在此重复。
>
> **何时读**：第一次接手本项目、或隔了很久回来时。
> **何时更新**：目录职责、技术栈、入口命令、红线清单变化时。**不写进度**（进度看 [NOW.md](NOW.md)）。

**核对时间**：2026-12-17 ｜ **最近代码提交**：2026-12-17 推送（分支：`main`，详见 [NOW.md](NOW.md)）

---

## 一、这是什么

《深渊之歌》的**离线图鉴 Wiki**，Web + Android 双端。除评论/账号外全部是静态数据，**不连接游戏账号**。

| 项 | 值 |
| --- | --- |
| 线上 | <https://syzgwiki.top>（经 EdgeOne → Cloudflare 双层） |
| 仓库 | `Drloudx/syzg`（`main`），**`git push` 即上线** |
| 仓库目录 | `vue-myrzg/`（**不能改名**，见红线 ③） |
| 技术栈 | Vue 3.4 + Vite 8 + Vue Router（**Hash 模式**）+ Pinia + Capacitor |
| 后端 | Cloudflare Pages Functions（`functions/api/[[path]].js` 总入口 + `server/api/` 6 个无环模块）+ D1（仅评论与账号） |
| 规模 | 47 条路由 / 38 个视图 / 282 个 `src/` 源文件 / 55 个顶层数据 JSON（另含 718 个按需分片 JSON）/ 4236 张 `images/` 图（2026-12-13 实测） |

### 一句话定位每个模块

| 模块 | 一句话 |
| --- | --- |
| 图鉴（物/装/符石/角色/魔物/怪物/家具/设施/菜谱/任务/事件/副本/关卡/遗器/皮肤/日记/活动） | 把本地解包的游戏数据渲染成网页，支持按需分片加载与重型列表窗口化虚拟滚动 |
| 伤害计算 `/damage` | 1.7.15 八步伤害结算、全角色星阶/DoT/召唤物、实战覆盖率折算、血量阈值判定与词条收益试算（原 `/sims` 拆出） |
| 魔物配队 `/monster-team` | 按魔物队伍被动推荐与排除词条求解出战组合，纯前端（原 `/sims` 拆出） |
| 法盘模拟 `/fapan`（`/relics`） | 52 格八角盘自动求解装箱、十字能量辐射共鸣计算、实机正置切片与多必选遗器均衡拉满算法 |
| 招募分析 `/gacha-analysis` | 抽卡概率与水位分析、限定（伙伴/魔物）与常规四池体系、长图分享、配套 PC 导出工具（已开放导航入口） |
| 神匠之塔 `/tower` | 80 层挑战数据，每 5 层首领关卡；已用 `UiVirtualGrid` 窗口化 |
| 挑战赛 / 隐藏物品 / 培育室 (`/pvp`、`/hidden`、`/misc`) | 原 `/misc` 拆出 `/pvp`（挑战赛奖励）与 `/hidden`（被隐藏物品），`/misc` 保留培育室槽位扩建消耗并兼容重定向 |
| 招募模拟 `/gacha` | 抽卡概率模拟，纯前端（当前由 `src/config/featureFlags.js` 暂闭，直链显示占位页，保留 `/gacha/analysis`） |
| 讨论区 `/discussions` & 个人中心 | 左右气泡聊天流、图鉴评论直达与自动定位闪烁、点赞置顶与登录态实时同步 |
| 账号 | 邮箱验证码 + 密码登录，SES 发信，蛋图人机校验，离线兜底 + 在线同步 |
| 后台 `/admin/**` | 独立整屏布局，管理用户/评论/公告/首页配置与今日必做看板（需 `role >= 1`） |

---

## 二、从哪看起（按目的选一篇，别通读）

| 我要… | 读 |
| --- | --- |
| 知道现在做到哪、下一步做什么 | [NOW.md](NOW.md) |
| 跑起来 / 构建 / 验收 / 发布 | [RUNBOOK.md](RUNBOOK.md) |
| 定位「改某功能该看哪节」 | [PROJECT_INDEX.md](../../PROJECT_INDEX.md) |
| 目录职责 / 数据流 / 分层 | [ARCHITECTURE.md](ARCHITECTURE.md) |
| **去哪取配置表 / 剧情 / 源码 / 图片** | [DATA_SOURCES.md](DATA_SOURCES.md) |
| 某页面的业务规则 | [DOMAIN.md](DOMAIN.md) → 对应 `specs/*.md` |
| 为什么这么设计 | [DECISIONS.md](DECISIONS.md) |
| 已知故障 / 风险 | [RISKS.md](RISKS.md) |
| 迁移域名 / 动 DNS | [DOMAIN_MIGRATION.md](DOMAIN_MIGRATION.md) |
| UI 组件与布局规范 | [UI_COMPONENT_LIBRARY.md](UI_COMPONENT_LIBRARY.md) |

**深层专题**在 `docs/context/technical/`：账号、评论后端、战斗公式、配队模拟等。

> ⚠️ `docs/` 共约 1.2 MB。**不要通读**，按 [AGENTS.md](../../AGENTS.md) 的读取纪律定位章节。

---

## 三、目录骨架

```
vue-myrzg/                      ← 仓库根，目录名不能改
├─ src/
│  ├─ views/                    38 个页面
│  ├─ components/
│  │  ├─ ui/                    公共组件库（羊皮纸风格，唯一视觉来源）
│  │  ├─ heroes/ gacha/ sims/ … 业务组件
│  ├─ composables/              组合式逻辑（搜索、分页、懒加载等）
│  ├─ utils/                    纯逻辑：解析、映射、算法
│  ├─ config/                   常量（认证、黑名单、表情…）
│  └─ router/index.js           47 条路由（Hash 模式）
├─ public/
│  ├─ data/parsed/              构建产物 JSON（55 个顶层 JSON + 5 个按需分片子目录，页面读这个）
│  ├─ images/                   图片（4236 个，与业务名对应；另有 `ui/` 79 个）
│  ├─ _headers / _redirects     CF Pages 配置
├─ functions/api/               Pages Functions 总入口（[[path]].js）
├─ server/api/                  后端 6 个无环业务模块（认证、评论、管理、存储等）
├─ scripts/
│  ├─ parse/                    数据构建：raw → parsed
│  └─ dev/                      维护脚本（导入素材、审计、子集化、TapTap 打包发布…）
├─ tools/
│  └─ gacha-exporter/           抽卡记录导出工具（PC WinForms）
├─ tests/
│  ├─ unit/                     586 条单测
│  ├─ api/                      打真实端点的 smoke
│  └─ ui/                       Playwright
└─ docs/                        文档（本目录）

../游戏数据/                     ← 仓库外，唯一数据源（配置表/剧情/源码/图片/资源包）
../令牌agent勿看/                ← 仓库外，凭据。**任何情况下不读取、不列举**
```

### 数据流

```
游戏解包（../游戏数据/）
  → scripts/parse/*.mjs 解析
  → public/data/parsed/*.json（构建产物，提交进仓库）
  → src/utils/*Parser.js 读取并做字段归一化
  → src/views/*.vue 渲染
```

**原始数据不在仓库里**。要重新生成某张表，先确认 `../游戏数据/配置表/` 有源文件。

---

## 四、上手三步

```bash
npm install
npm run dev            # http://localhost:5173
```

评论/账号要另开终端（Vite 不认识 `functions/`）：

```bash
npm run dev:api        # wrangler，D1 本地
```

详见 [RUNBOOK.md](RUNBOOK.md)。

### 常用命令

| 命令 | 用途 | 注意 |
| --- | --- | --- |
| `npm run dev` | 开发服务 | — |
| `npm run build` | 构建 | — |
| **`npm run verify`** | **全量校验** | **包含构建**，不是只读检查 |
| `npm run test:unit` | 单测 586 条 | — |
| `npm run test:migration` | 迁移脚本校验 | 改迁移后必跑 |
| `npm run data:build` | 数据重建 | 会连带生成配队模拟与计算器精简表 |
| `npm run fonts:subset` | 字体子集化 | 内容加字后要跑；构建时会自动剔除产物中的 8.28 MiB 全字集源文件 |
| `npm run build:taptap` / `release:taptap` | TapTap 工具箱构建/发版 | 相对路径构建与自动校验 |

> `npm run verify` 通过 ≠ 功能可用；构建成功 ≠ 用户验收。区分这四种状态：**代码完成 / 测试通过 / 安装验证 / 用户验收**。

---

## 五、🔴 不能碰的东西

完整清单在 [AGENTS.md 四、项目红线](../../AGENTS.md)。最容易踩的几条：

| # | 红线 | 后果 |
| --- | --- | --- |
| ① | **`CLOUD_URL` 编进产物** | 改它等于要求所有 Android 用户更新热更包。例外仅限「尚未发版」期间，**发版后失效** |
| ② | **旧域名 / 旧 Pages 项目是退路** | `syzg.yxzmy.top`、`myrzg.pages.dev` 不要动 |
| ③ | **`com.myrzg.assistant` 包名 + `vue-myrzg` 目录名不能改** | 已安装用户无法增量升级、本地数据丢失 |
| ④ | **`mail.yxzmy.top` 的 DNS 永久保留** | 那是 SES 已验证发信域，删了验证码就发不出 |
| ⑤ | **`AUTH_PEPPER` / `SALT_SECRET` 上线后不能改** | 前者所有人登不上；后者所有人「不存在」，且**静默** |
| ⑥ | **迁移顺序：先迁移、后推送** | 反了会让讨论区对所有人挂掉 |
| ⑦ | **不对生产库跑破坏性 SQL** | — |
| ⑧ | **图片压缩/替换需明确授权** | 询问状态**不构成**授权 |
| ⑨ | **改 D1 主键前必须导出备份** | 改一半失败会留下脏数据，且不可逆 |
| ⑩ | **改 EdgeOne / DNS 配置前先备份** | 备份在 `backups/edgeone-*.json`，API 可直接还原 |

### 每次动手前

```bash
git status     # 工作区常驻未提交改动
```

**不在本次任务范围的文件：不 stage、不提交、不改动。**

⚠️ `backups/` **未被 `.gitignore` 覆盖**，里面有两个 5 MB 的 SQL 备份。
**不要用 `git add .`**，会把它们提交进仓库。

---

## 六、这个项目特有的坑

完整清单在 [AGENTS.md 六](../../AGENTS.md)。高频的几条：

| 坑 | 表现 | 解法 |
| --- | --- | --- |
| **git 连不上 GitHub** | `curl github.com` 返回 200 但 git 失败 | 本机有代理，git 默认不走：<br>`git -c http.sslBackend=openssl -c https.proxy=http://127.0.0.1:7890 push`<br>⚠️ 代理端口不通时反而要**去掉**这两个参数重试 |
| **PowerShell 吃引号** | `node -e "..."` 里的 `[[path]]`、`$` 被解析坏 | 写成临时 `.mjs` 文件执行 |
| **`npm` 在 Windows** | 直接 `npm run` 偶发失败 | 走 `cmd.exe /c "npm run ..."` |
| **数据源同名表混放** | 顶层若混入 CDN 新版，产出**静默**不同 | 顶层单一口径（APK 版），CDN 版进 `_CDN新版/` |
| **`_redirects` 的 SPA 兜底** | 缺失文件返回 **200 + text/html**，不是 404 | 判断资源是否失效要看 `Content-Type`，不能看状态码 |
| **D1 拒绝显式事务** | 报错要求用 `state.storage.transaction()` | SQL 文件里**不写** `BEGIN/COMMIT`；D1 按批次原子执行，失败自动回滚 |
| **D1 改主键会撞** | `site-4 → site-2` 时 `site-2` 还在 | 两段式：全部搬到临时前缀 → 再全部落地，不能边搬边落地 |
| **改主键改一半** | 中途失败留下 `old-` 前缀脏数据 | 先导出备份；脚本按「幂等」写（只更新仍处于旧值的行） |

### 首页「加载态与成品等高」

首页各段（公告、核心图鉴、实用工具、契约者展示、底部两栏）的 `min-height` **必须等于成品高度**，否则「加载态 → 真内容」会把整页撑高 400+ px，滚动条跟着变。

| 🔴 约束 | 原因 |
| --- | --- |
| `min-height` 写在 **section** 上，不写在 `.core-indexes-grid` / `.tools-grid` | grid 默认 `align-items: stretch`，会把卡片一起拉高（实测 188→233） |
| 断点媒体查询必须写在基础规则**之后** | 同权重后写覆盖先写，放前面会被 `min-height: 206px` 盖掉 |
| 契约者展示**不能**用 `v-if` 按内容有无显隐 | 该块 308px，中途消失会让下方整体上移 300+ px |

### 路由切换加载态

| 🔴 约束 | 原因 |
| --- | --- |
| **不要用 `<Suspense>`** | vue-router 在赋 `Component` **之前**就 `await` 完 `import()`，fallback 永不触发 |
| `afterEach` **不能**立刻关 `routeNavigating` | 它在 t≈10ms 触发，而布局变化在 t≈105ms，开关只活 8ms |
| **不要用** `overflow: hidden` 藏滚动条 | 滚动条会整根移除再重建，表现为「消失一下又出现」，比原跳变更怪 |
| 后台路由一律不显示前台加载态 | 后台是独立整屏布局，覆盖层会浮在前台地图壳上 |

### EdgeOne 排障（2026-11-06 实测）

站点配置为 **`Area: overseas` + `PlanType: plan-free`**，这决定了以下能力**全部不可用**：

| 能力 | 状态 | 报错 |
| --- | --- | --- |
| 大陆加速 `AccelerateMainland` | ❌ | `套餐包不支持中国大陆加速配置` |
| 智能路由 `SmartRouting` | ❌ | `当前套餐不支持智能加速配置` |
| 改 L7 规则缓存 | ❌ | **原样回写都报 `FailedOperation.InvalidParam`**（无写权限） |
| 站点级缓存 | ✅ 可改 | 但被 L7 规则的 `FollowOrigin` 覆盖，HTML 仍每次回源 |

**关键结论**：`index.html` 的 `Cache-Control: no-cache` 由 Cloudflare Pages 强制，加上 L7 规则不可改 → **HTML 必然每次跨境回源**。这就是部分国内用户 `ERR_CONNECTION_RESET` 的成因。

**大陆加速的真正前提**（不是升级套餐就能解决）：

1. 域名完成 ICP 备案
2. 站点 `Area` 为 `Chinese mainland`（创建时定死，`overseas` 改不了）
3. 套餐含大陆加速能力

备案又要求有国内服务器 → **小站性价比极低，不建议投入**。

**回滚**：配置备份在 `backups/edgeone-*.json`，用 TEO API `ModifyZoneSetting` 逐字段还即可。

---

## 七、改动怎么验证

**检查范围 = 改动半径**，不做全项目审计。

| 改动范围 | 必要检查 |
| --- | --- |
| 纯文档 | 相对链接、UTF-8、核对时间 |
| 配置 / 解析 | 对应单测、原表完整性、相关产物 |
| 页面交互 | 桌面/手机场景、筛选/空态、前进后退 |
| 构建 / 发布 | 完整输入再生成、生产构建、离线回退 |

**收尾动作顺序**：改完 → 范围匹配的验证通过 → 写当日开发日志 → 同步权威文档 → 再提交。

---

## 八、约定

| 项 | 约定 |
| --- | --- |
| 编码 | 统一 **UTF-8**。不用 `Set-Content`/`Out-File`（会 GBK 乱码或加 BOM） |
| 写文件 | 用编辑工具或 Node `fs.writeFileSync(..., 'utf8')` |
| 提交信息 | 见 [CONTRIBUTING.md](CONTRIBUTING.md) |
| 开发日志 | `docs/history/dev-logs/YYYY-MM/YYYY-MM-DD.md`，按日汇总 |
| 状态字段 | 功能上线/废弃后，**同一个改动里**同步文档头部的状态与核对时间 |
| 单一权威 | 每类事实只有一个来源，其他位置写摘要 + 链接 |

### 文档分层

```
README.md              项目做什么、怎么用
AGENTS.md              长期规则（读取纪律、写入纪律、红线）
NOW.md                 当前状态与断点（会频繁变）
docs/context/*.md      领域权威（架构、路由、决策、风险…）
docs/context/specs/    业务规则（按领域分 7 篇，单篇 ≤25 KB）
docs/context/technical/ 深层专题
docs/history/dev-logs/  过程归档（不改写）
```

---

## 九、接手时的三条建议

**① 先跑一次 `npm run verify`**
它包含构建，能在不动代码的前提下暴露环境问题（缺依赖、字体未子集化、产物不一致）。

**② 看 `NOW.md` 的「已知未修问题」，别急着修**
有些是刻意留着的历史包袱，动之前先看 `RISKS.md` 里有没有对应记录。

**③ 动数据前先确认源在不在**
`public/data/parsed/` 是**产物**。要改数据，改 `scripts/parse/` 后重跑 `npm run data:build`，别手改 JSON —— 下次构建会被覆盖。

---

## 十、当前遗留（2026-12-10 核对）

以下问题**已确认存在但暂未解决**，接手时不必重新排查：

### 1. 部分国内用户打不开站点（`ERR_CONNECTION_RESET`）

| 项 | 内容 |
| --- | --- |
| 现象 | 特定网络下浏览器报「无法访问此网站，连接已重置」 |
| 已排除 | 站点资源、证书链、DNS 解析、TLS 版本（TLS1.2/1.3 均正常） |
| 根因 | EdgeOne 站点为 `overseas` + `plan-free`，国内用户跨境回源美国（MIA/IAD），HTML 因 `no-cache` **每次必回源** |
| 为何修不了 | 大陆加速需 ICP 备案；备案需国内服务器；2 核 2G 带宽仅撑约 1 并发，性价比极低 |
| 临时对策 | 打不开的用户改走 `https://syzg.pages.dev`（内容与主域名 ETag 一致，但 Cloudflare 直连、较慢） |

相关证据与回滚方式见 [六、EdgeOne 排障](#edgeone-排障2026-11-06-实测)。

### 2. `www.syzgwiki.top` 无 DNS 记录

主域有解析、`www` 没有。带 `www` 访问会直接失败。
**未修复**：需在 DNSPod 添加 `www` CNAME → `syzgwiki.top.eo.dnse3.com`。

### 3. 首屏 `IMAGE_VERSIONS` 体积

| 项 | 数据 |
| --- | --- |
| 现状 | 资源版本清单共 4,440 条图片哈希（下架 188 个 Spine/Gacha 外放素材并补齐 11 张 Buff 图标后实测，2026-12-17） |
| 可优化 | ① 把 `IMAGE_VERSIONS` 从首屏按需拆分；② 若未来文件数接近 2 万，无需 R2，可先合并零散剧情 JSON（省约 `2,600` 文件）或新建独立免费 Pages 静态资源子域（如 `img.syzgwiki.top` 配 `_headers` CORS） |
| 未做原因 | 收益有限（不解决「打不开」），且改动涉及图片版本校验逻辑，有风险 |

### 4. `backups/` 未完全纳入 `.gitignore`

`.gitignore` 仅排除了 `backups/backup-local-*.sql`，目录内历史归档与 SQL 备份仍可能被 `git add .` 误提交；严禁使用 `git add .`。

### 5. 皮肤/变异模型官方数据缺失（2026-11-11 核对）

| 项 | 内容 |
| --- | --- |
| 现象 | 魔物图鉴中「青铜迷迷可」（`pet_101`）的变异形态与常规形态外观一致 |
| 根因 | `pet_101.variants[0].skin = "change_A"`，但骨架 `Mon_101` 只有 `default` 皮肤（无 `change_A`，其它魔物是 `changeA` 且无下划线）。`PicHandBookPanel.LoadPetSpineModel` 按 `variant.skin` 设皮肤，皮肤不存在时 Spine 静默回退 default |
| 性质 | **游戏客户端本身如此，非 Wiki 缺陷**；图集 `PicHandBookPanel_Atlas` 也无 `colect_mon_101_a` 变异图 |
| 现行处理 | 变异图缺失的魔物（当前仅 pet_101）回退显示本体图，不加缺失提示 |
| 皮肤模型 | `skin060a`（彩虹芭菲公主）骨架 `Npc_060_1` 为全项目唯一 Spine 4.3.23，资源在 `official-1.7.15.apk` 的 Addressables（非 `资源包/res`）；导出需 `triangleRendering=true` 才画头发/裙摆 mesh 附件。详见 [2026-11-11 日志](../history/dev-logs/2026-11/2026-11-11.md) |

### 6. 家具图鉴缺 125 个实机切片图标 & 部分新图集暂缺

解密配置表含有 125 件家具无对应切片，`item_10122/10123/30055/30056` 在 2026-11-24 CDN 图集中暂无图片，目前回退显示默认占位符。

---

## 十一、近期重点交付（2026-11-10 ~ 12-17）

过程详见 [开发日志汇总](../history/dev-logs/)。

| 类别 | 模块 | 核心交付 |
| --- | --- | --- |
| 检索与来源体验 | 物品详情获取途径升级 & 任务图鉴奖励搜索（12-17） | 物品详情移除 `itemOrigin` 兜底闪现，升级手风琴数量徽标、全部展开/收起、桌面双列网格、单组超 12 条折叠与 `tower/activity/signIn/pack` 直达跳转；剔除 24 条未开放 `sp2` 秘境事件泄露并合并 16 处秘境楼层区间；将银币、营地经验值、2 种经验手记与 2 种铸晶石共 6 种通用资源收口为 `summary` 大类平铺（`item-sources.json` `475.9 KB → 405.2 KB`）。任务图鉴支持全量主/步骤奖励搜索（`tasks-list.json` Gzip `+1.7 KB`）、`搜索范围：全部 / 仅奖励 / 仅剧情`、命中置顶排序与暖金高亮，并修复剧情命中双层滚动定位与命中台词行高亮。 |
| 开关与内容治理 | 动态动作下架、取消部分公式展示、词条百科重构与秘境事件升级（12-16 ~ 12-17） | 新增集中开关 `src/config/featureFlags.js` 与归档还原脚本 `manage-offline-assets.mjs`，将 188 个 Spine/Gacha 外放素材（59.17 MB）带校验清单归档移出并暂闭 `/gacha`（保留 `/gacha/analysis`）；取消词条与货运站部分公式展示（保留攻速 `+300%`、冷却 `50%` 等实用上限，`/damage` 不动）并隐藏未开放「噩梦试炼」与 `sp2` 异变「自愈」；词条百科重构为四大精炼板块（`异常与状态 40` / `战斗属性 10` / `核心机制 7` / `职业被动 9`，共 66 条），补齐 11 张缺失 Buff 图标并按 C# 源码校准 `buffParser.js` 与 7 条精英怪物异变；升级 `ActivityDungeonEventModal.vue` 节点可读命名、面包屑与底部操作栏及局内选项高亮条。 |
| 图鉴动态与实景 | 家具 / 魔物 / 怪物 / 物品详情升级（12-15 ~ 12-16） | 家具图鉴提取全部 `304 / 304` 张 `RoomObj` 高清实景图并上线防闪烁锁高 2/4 向旋转展台、系列排序与真实负荷占用语义；魔物与怪物第一期打包 `77` 套生物 Spine 4.3 `.sbp` + 复用 `6` 套角色包（覆盖全量宠物与全量首领），修复 `HeroSpineStage` 同画布切换 `dropContext()` 白屏与 `042` 安瑟恩单元等改模立绘错配；物品详情升级皮肤动态 Spine、图纸实景卡、魔物蛋预览、药水毒性条、角色碎片直达与 `AcquisitionRewards` 必得归并/多池分区；完成遗器/任务/成就/活动典籍 UI 升级与弹窗叠层残影根治；任务剧情索引移除动态时间戳实现确定性构建。 |
| 视觉与交互 | 典籍羊皮纸 UI 与 3D 光栅卡 | 统一 `1400px` 三列典籍羊皮纸材质与顶栏搜索、左栏书脊耳标与全部总览浮层、右栏手账流式讨论/伴读区与双模式回到顶部（修复双层叠放）；新增 `useHoloCard.js` + `holo-card.css` 为角色/皮肤/魔物图鉴统一接入 3D 炫彩光栅卡（顶部 `:root` 单文件切换 A/B 预设），魔物 3/4/5★ 卡框纯 CSS 遮罩去底影并居中立绘；补齐高稀有槽位悬停扫光、全站胡桃木分段切换与角色详情立绘展板（实底 `立绘 \| 模型` 开关、属性水彩底韵与主角手机端防遮挡排版），同步 `4539` 字字体子集。 |
| 新功能 | 伤害计算器 `/damage` | 对齐 1.7.15 八步公式与全角色战斗星阶（78→115）/DoT/召唤物，落地自动/自定义循环、词条分段切换与自定义增量收益分析；完成「下次普攻强化」与周期/冷却型 Buff 实战覆盖率折算（「实战覆盖率 / 满覆盖峰值」双模式 + `DC2:` 短码）、自身/目标血量（强限 `1% ~ 100%`）互斥判定、顶部吸顶紧凑结果栏、魔物特性展示及 18 个无冷却被动联动计算。 |
| 新功能 | 图鉴新增与法盘 `/fapan` | 新增活动副本、皮肤鉴赏、冒险日记与活动汇总页，后台上线可配「今日必做」看板；法盘模拟器补全 8×7 八角盘正立实机切片、十字能量最小边缘触碰与多必选遗器轮流拉满算法。 |
| 体验与重构 | 全站导航、动效无障碍与聊天流 | 移动端 `48px` 单行顶栏 + 4 键底栏（含老用户 `navPrefsVersion = '2'` 迁移）、Spotlight 全局页面与别名搜索；统一星盘/紧凑加载态（含弹窗与技能页签双轴居中）、首页羊皮纸骨架屏、控件 WAI-ARIA 键盘导航；讨论区左右气泡聊天流、图鉴评论直达闪烁定位与蛋图人机注册闭环；拆出 `/damage`、`/monster-team`、`/pvp`、`/hidden`；全站完成深色模式适配。 |
| 性能与架构 | 数据分片、资源减重与后端拆分 | 重型图鉴升级 `UiVirtualGrid` 窗口化并收窄桌面吸顶 `MutationObserver`；拆分 `items`/`heroes`/`tasks` 为轻量列表 + 按需分片；`model-previews` 去重剪裁至 87 张无图鉴覆盖及特例高清 Spine WebGL 渲染图（`26.85 MB → 4.01 MB`，保持 `PicHandBookPanel_Atlas` 第一优先）；构建产物与 TapTap 离线包剔除 `8.28 MiB` 全字集源字体；`functions/api/[[path]].js` 拆为 6 个无环 `server/api/` 模块。 |
| 招募分析与工具 | `/gacha-analysis` & TapTap | 开放 `/gacha-analysis` 线上导航入口（四卡池体系与长图分享），完善 `tools/gacha-exporter/` 免安装抓包导出工具；新增 `build:taptap` / `release:taptap` 一键打包发版脚本。 |
| 数据更新与反馈 | cdnVer 38 数据同步 & 官方反馈 | 同步 1.7.15 付费测 cdnVer 38 热更表（63 张）、剧情（675 条）、源码（2681 `.cs`）与 2026-11-24 CDN 图集；在 [docs/feedback/](../feedback/) 归档料理冲突与 `RoomDataConfig` 遗留反馈，全量单测增至 586 项全绿。 |
