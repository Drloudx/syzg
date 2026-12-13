-- 评论功能 D1 表结构
-- 应用：wrangler d1 execute myrzg-comments --file=./schema.sql --remote
-- 设计依据见 docs/technical/COMMENTS_BACKEND.md 第四节。
--
-- 全部使用 IF NOT EXISTS，可重复执行（幂等）。
-- 注意：D1 的写入按「行」计费，索引写入也算行。本文件只建 2 个索引，
-- 新增索引前请先读方案 2.2 节，确认仍在免费额度内。

-- 评论主表
CREATE TABLE IF NOT EXISTS comments (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  page_key   TEXT    NOT NULL,            -- 'item:30047'
  parent_id  INTEGER DEFAULT NULL,        -- 引用式回复：被回复那条评论的 id（NULL = 普通评论，一期预留、2026-10-04 启用）
  nick       TEXT    NOT NULL,
  email_hash TEXT    DEFAULT NULL,        -- SHA-256，绝不留明文邮箱
  body       TEXT    NOT NULL,
  status     INTEGER NOT NULL DEFAULT 1,  -- 1 正常 / 0 待审 / 2 已隐藏（软删除）
  created_at INTEGER NOT NULL,            -- Unix 秒
  ip_hash    TEXT    NOT NULL,            -- SHA-256(ip + 服务端盐)，仅限流与追溯
  ua_hash    TEXT    DEFAULT NULL,
  token_hash TEXT    DEFAULT NULL,        -- 浏览器自删令牌的 SHA-256；明文只回给浏览器一次
  review_reason TEXT DEFAULT NULL,        -- 命中的审核词表类别（'外链'/'赌博'…），干净为 NULL
  -- 🔴 与上一列**不是一回事**：`review_reason` 是系统**自动**判定的命中类别，
  --    这一列是管理员**手动**填写的"为什么把它转回待审"（可空）。
  --    两者可同时存在，所以是两列而不是复用一列。
  --    语义是"当前为什么在待审队列里"：放行/隐藏后由服务端清空，历史另有 admin_audit。
  review_note   TEXT DEFAULT NULL,
  avatar     TEXT    DEFAULT NULL,        -- 头像 ID（如 avatar_pet_006），路径由 avatarCatalog.json 查
  page_label TEXT    DEFAULT NULL,        -- 评论所在页面的人话名字（如「银币」），发表时随评论存下
  -- 🔴 账号体系（2026-10-05）：评论挂在 users 上。
  --    可空 —— 账号体系**之前**的匿名评论不该被硬塞一个归属。
  --    ⚠️ 这一列**必须写进建表语句**，不能只留下面那条注释形式的 ALTER：
  --    本文件末尾要建 `idx_comments_user ON comments(user_id)`，
  --    全新库上那一列若不存在，索引会直接报 `no such column: user_id`，
  --    整个文件从这里断掉（D1 执行文件时一条失败就中止后续）。
  --    这个是"迁移演练"在旧 schema 副本上跑时顺带发现的。
  user_id    INTEGER DEFAULT NULL,
  -- 最后一次被管理员处理的时间（2026-10-09）。作者据此收到"你的评论被处理了"通知。
  --
  -- 未读数与「谁回复了我」**同一套机制**：只用一个时间戳当基准
  -- （`users.moderation_read_at`），不建通知表。
  --
  -- ⚠️ 只在 `status` **真的变化**时写，不是每次提交都写 ——
  --    否则重复点"隐藏"会把时间一直往后推，作者会反复收到通知。
  moderated_at INTEGER DEFAULT NULL
);

-- 增量迁移（建库时已含上面字段则可忽略；D1 不支持 ADD COLUMN IF NOT EXISTS，
-- 重复执行会报 "duplicate column name"，属预期，不影响已有数据）：
--   ALTER TABLE comments ADD COLUMN token_hash TEXT DEFAULT NULL;
--   ALTER TABLE comments ADD COLUMN review_reason TEXT DEFAULT NULL;
--   ALTER TABLE comments ADD COLUMN review_note TEXT DEFAULT NULL;
--   ALTER TABLE comments ADD COLUMN avatar TEXT DEFAULT NULL;
--   ALTER TABLE comments ADD COLUMN page_label TEXT DEFAULT NULL;
--   ALTER TABLE comments ADD COLUMN user_id INTEGER DEFAULT NULL;   -- 账号体系，见下
--
-- ⚠️ 这几条**只是留给"老库补列"的备忘**，默认注释掉。上面建表语句里已经包含它们，
--    全新库不需要跑。真正要给老库补列时，用按依赖顺序拆好的三步脚本：
--      scripts/sql/2026-10-05-auth-schema.sql    (建表 + 不依赖新列的索引)
--      scripts/sql/2026-10-05-auth-columns.sql   (加列)
--      scripts/sql/2026-10-05-auth-indexes.sql   (建依赖新列的索引)
--
-- 回复（2026-10-04）**不需要迁移**：直接用建表时就预留的 `parent_id`。
-- 引用式回复（不是楼中楼）——被回复的内容通过自连接按主键读出来，
-- 所以**不需要** `parent_id` 上的索引，也不需要新的表。设计见方案第五章「回复」。
--
-- 说明：`email_hash` 列保留但不再使用（2026-10-02 起头像改为选游戏头像，
-- 不再用邮箱哈希拼 Gravatar——那需要把标识发给第三方，与"不存明文邮箱"自相矛盾，
-- 且国内用户基本没有 Gravatar 账号，拿到的是随机几何图）。
-- 保留列而不 DROP：SQLite 删列代价高，且历史数据留着无害。

-- 列表查询：按 page_key + status 过滤、created_at 倒序
CREATE INDEX IF NOT EXISTS idx_comments_page
  ON comments(page_key, status, created_at DESC);

-- 列表查询：按 page_key + status 过滤、**id 倒序**（2026-10-15）。
--
-- 🔴 为什么必须有这一条（而不是只用上面那条）：
--    所有评论列表查询都是 `WHERE page_key = ? AND status = 1 ORDER BY id DESC LIMIT 21`。
--    上面那条索引的尾列是 `created_at`，**与 `ORDER BY id DESC` 不匹配** ——
--    它虽能定位"该页的行"，却无法用来满足排序。
--
--    而本地库（与生产同构）**从未跑过 ANALYZE**、没有 `sqlite_stat1`；
--    在缺少统计信息时规划器改选
--      `SEARCH comments USING INDEX idx_comments_status_id (status=?)`
--    沿 (status, id DESC) 从最大 id 往下逐行扫、用 page_key 过滤，凑够 21 条才停。
--
-- 后果：打开一个**一条评论都没有**的页面时永远凑不够 21 条 →
--      必须扫完整张 status=1 索引 = **全站评论数**。
--
-- 实测（30,000 条评论的实验库，按真实 EXPLAIN QUERY PLAN 计数）：
--      打开热点页（有评论）  33 行 ｜ 打开空页（无评论）27,000 行
--      新增本索引后：热点页 21 行 ｜ 空页 **0** 行（其余查询全部持平，回退项 0）
--
-- 🔴 严重性不在"评论多少"，而在它与**页面数量**相乘：
--    `CommentsPanel` 挂在 9 处图鉴页且**挂载即请求**（`if (props.pageKey) load()`），
--    而全站页面键是**千级**（物品 816 / 任务 315 / 家具 141 / 怪物 52 / 角色 34 …），
--    绝大多数页面零评论。日消耗 ≈ 日浏览量 × 全站评论数。
--    D1 免费版读额度 5,000,000 行/天，超限直接报错（非限速）→ 讨论区全员挂掉。
--
-- 为什么不直接改上面那条：`created_at` 正被概览「7 日趋势」借道当覆盖索引
--    （带 skip-scan）。改成 id 会让那条查询退化成 `SCAN comments`。
--    新增则两条查询各自走对的索引。
CREATE INDEX IF NOT EXISTS idx_comments_page_id
  ON comments(page_key, status, id DESC);

-- 后台分页与管理聚合用（2026-10-13）。
-- 后台新增的「按状态分页」与「状态计数」都按 status 过滤，此前只有
-- idx_comments_page(page_key, status, …) 可借路，但**首列是 page_key**，
-- 不带 page_key 的查询用不上它 → 退化为全表扫。
-- 实测（本地库 ~3.2k 行 comments）：加索引后 status 分页从 SCAN 变 SEARCH，
-- 状态计数也从全表扫变覆盖索引扫。评论量上来后这条差距会线性放大。
CREATE INDEX IF NOT EXISTS idx_comments_status_id
  ON comments(status, id DESC);

-- 限流按小时桶 UPSERT，避免每次留言新增一行
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket  TEXT    NOT NULL,               -- 'ip:<sha256>:<YYYYMMDDHH>'
  counter INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket)
);

-- ============================================================
-- 账号体系（2026-10-05）
-- 设计依据见 docs/technical/ACCOUNT_SYSTEM.md（22 项决策在 §14.1）
-- ============================================================

-- 用户主表
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  public_no      INTEGER NOT NULL UNIQUE,     -- 对外展示的 5 位编号（10000 起，顺次递增、公开）
  email          TEXT    NOT NULL,            -- 明文：要发信，且用户要能看见/换自己的邮箱
  email_hash     TEXT    NOT NULL UNIQUE,     -- HMAC-SHA256(SALT_SECRET, normalize(email))，查询与去重
  nick           TEXT    NOT NULL UNIQUE,     -- 昵称**全站唯一**
  avatar         TEXT    DEFAULT 'at001_0',   -- 默认「希尔（女主）」；复用评论的头像 ID 体系
  -- 密码：只存 verifier 的派生值，**永远不存密码，也不存 verifier 本身**
  verifier_hash  TEXT    NOT NULL,            -- HMAC-SHA256(AUTH_PEPPER, verifier)
  -- 🔴 密码盐**必须存下来**，不能每次从邮箱现算。
  --    原因：盐是按邮箱派生的（salt = HMAC(SALT_SECRET, 'salt:'+邮箱)），
  --    而"换邮箱"会换掉邮箱 —— 现算的话盐就变了，用户**换完邮箱再也登不上**
  --    （库里存的 verifier_hash 是按旧盐算的）。
  --    这个 bug 是端到端测试跑出来的：单测每个函数都对，连起来才暴露。
  --    盐不是秘密（它本来就随 /api/auth/salt 公开返回），所以明文存没问题。
  pw_salt        TEXT    NOT NULL DEFAULT '', -- 注册时客户端实际用的那个盐
  pw_algo        TEXT    NOT NULL,            -- 'client-pbkdf2-sha256'（将来换服务端 KDF 时改这里）
  pw_iters       INTEGER NOT NULL,            -- 600000，如实记录，便于将来判断是否需要迁移
  pepper_ver     INTEGER NOT NULL DEFAULT 1,  -- AUTH_PEPPER 轮换预留
  status         INTEGER NOT NULL DEFAULT 1,  -- 1 正常 / 2 封禁 / 3 已注销（软删除）
  -- 后台角色。0 普通 / 1 管理员 / 2 超级管理员。
  -- 🔴 默认 0：新库里**没有任何管理员**，超管由手工 SQL 设出（见
  --    scripts/sql/2026-10-07-admin-role.sql 末尾）。绝不做"第一个注册的自动当管理员"
  --    —— 那是竞态漏洞，谁先注册谁当。
  role           INTEGER NOT NULL DEFAULT 0,
  -- 「回复我的」未读基准。🔴 存**评论 id**，不存时间：`comments.created_at` 只有秒级
  --    精度，"标已读"与"收到回复"同秒时 `S > S` 为假 → 提醒被静默吞掉。id 严格单调，无此问题。
  --    `replies_read_at` 是旧的时间基准，已废弃，仅作回填来源保留（见
  --    scripts/sql/2026-10-09-replies-read-id.sql），代码不再读写。
  replies_read_at INTEGER DEFAULT NULL,       -- ⚠️ 已废弃（2026-10-09），代码不再读写
  replies_read_id INTEGER DEFAULT NULL,       -- 读到的最大评论 id（NULL/0 = 全未读）
  moderation_read_at INTEGER DEFAULT NULL,    -- 「评论被处理」未读基准（**毫秒**时间戳，另一套方案）
  created_at     INTEGER NOT NULL,
  last_login_at  INTEGER DEFAULT NULL,
  pw_changed_at  INTEGER DEFAULT NULL,
  -- 封禁理由（2026-10-09）：管理员手填、可空，**仅管理端可见**。
  -- 语义是"这个账号**当前**为什么被停用"：封禁时写入，解封时由服务端清空。
  -- 历史由 admin_audit 留存，不靠这一列。
  ban_note       TEXT    DEFAULT NULL
);
-- email_hash / nick / public_no 上的 UNIQUE 已隐含索引，不再另建。
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- 管理操作审计
--
-- 🔴 为什么必须记：引入"多个管理员"之后没有账本就无法追责 —— 谁能封号、
--    谁能彻底删用户、谁能改角色，出问题时必须能查出"是谁做的"。
--    只记**管理动作**，普通用户发评论等不进这张表。
--
-- `actor_nick` / `actor_role` 是**快照**：操作者事后改名或降级，
-- 历史记录仍应显示"当时是谁、以什么身份做的"。
CREATE TABLE IF NOT EXISTS admin_audit (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id    INTEGER NOT NULL,           -- 操作者的 users.id（内部 id，不外露）
  actor_nick  TEXT    NOT NULL,
  actor_role  INTEGER NOT NULL,
  action      TEXT    NOT NULL,           -- ban | unban | user_delete | comment_hide
                                          -- | comment_show | comment_delete | role_set
  target_type TEXT    NOT NULL,           -- user | comment
  target_id   INTEGER NOT NULL,
  detail      TEXT    DEFAULT NULL,       -- 如角色变更 "1 -> 2"、评论正文摘要
  created_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_audit_time  ON admin_audit(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_audit_actor ON admin_audit(actor_id, created_at DESC);

-- 转待审「常用选项」（2026-10-09）
--
-- 后台「转待审」时给管理员几个**点一下就填**的常用原因，由**超管**维护
-- （普通管理员只读）；自由输入仍然保留。
--
-- 为什么独立成表而不是塞进 KV 设置表：这是**有序列表**且要逐条增删。
-- 塞 KV 就得"读出来改再写回去"，两个管理员同时编辑会互相覆盖；
-- 独立表天然按行存、按 `sort_order` 排序，没有读改写竞态。
CREATE TABLE IF NOT EXISTS review_note_presets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  text       TEXT    NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,   -- 小的排前面（界面按此顺序出 chip）
  created_at INTEGER NOT NULL
);

-- 同一句文案不该出现两次；由数据库兜底，不指望调用方每次去重
CREATE UNIQUE INDEX IF NOT EXISTS idx_review_note_presets_text ON review_note_presets(text);

-- ---------------------------------------------------------------
-- 审核词表：超管可维护的自定义关键词（2026-10-09）
--
-- 采用「**代码基线 + 数据库叠加**」：`src/config/commentBlocklist.js` 里的类别正则
-- 永远在代码里兜底，这里只存**超管额外加的关键词**（普通词，非正则）。
--
-- 🔴 为什么不让超管在网页里编辑正则：
--   1. 写错一个字符 → `new RegExp` 抛错 → `POST /api/comments` 全站 500；
--   2. 回溯爆炸 → Workers CPU 超限，评论发不出去。
--   库里存普通关键词，运行时**转义**后拼进正则，这两类事故都不可能出现。
--
-- 🔴 为什么不把基线整表搬进库：库读不到 / 迁移没跑时，
--   基线在代码里 → 基础防护照旧生效；全搬进库则等于**库一有问题就不审核**。
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS review_keywords (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  text       TEXT    NOT NULL,            -- 普通关键词（非正则）；匹配时会被转义
  category   TEXT    NOT NULL,            -- 命中原因（如「赌博」）；可为基线没有的新类别
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_review_keywords_text ON review_keywords(category, text);
CREATE INDEX IF NOT EXISTS idx_review_keywords_category ON review_keywords(category);

-- 只存**被显式停用**的类别，没记录 = 启用（避免"读出来改再写回"的并发覆盖）
CREATE TABLE IF NOT EXISTS review_category_flags (
  category   TEXT    PRIMARY KEY,
  created_at INTEGER NOT NULL
);

-- 邮箱验证码（短命、可重发）
--
-- 🔴 为什么**不**用 (email_hash, purpose) 做主键 + UPSERT 覆盖：
--   邮件到信时间是 **3 秒 ~ 5 分钟**，重发时两封会**乱序到达**（新码先到、旧码后到）。
--   若"重发即作废旧码"，用户打开先到的那封旧邮件输码会**无辜失败**。
--   所以允许同一 (邮箱, 用途) **最多 3 个有效码并存**，用 id 自增做主键。
CREATE TABLE IF NOT EXISTS auth_codes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  email_hash TEXT    NOT NULL,
  purpose    TEXT    NOT NULL,        -- 'register' | 'password' | 'email_change'
  code_hash  TEXT    NOT NULL,        -- HMAC-SHA256(AUTH_PEPPER, code)；不存明文
  expires_at INTEGER NOT NULL,        -- 10 分钟
  created_at INTEGER NOT NULL
);
-- 校验时取该 (邮箱, 用途) **最近 3 条未过期**记录逐一比对；命中即删除该组合的全部记录。
-- 尝试次数**不存这里**，按**邮箱维度**记到 rate_limits（bucket = 'authfail:<email_hash>'）。
--
-- 🔴 为什么 code_hash 必须带 pepper，不能是裸 SHA-256：
--   验证码只有 6 位数字 = 100 万种可能。拿到库的人把 000000~999999 全算一遍 SHA-256
--   是**毫秒级**的事——对这么小的空间，裸哈希基本等于没哈希。
--   带 pepper 后，pepper 只存在 Worker 环境变量、**不在库里**，光偷到 D1 备份也破不了。
CREATE INDEX IF NOT EXISTS idx_auth_codes_lookup
  ON auth_codes(email_hash, purpose, created_at DESC);

-- 人机验证（蛋点选）。与 auth_codes 同一套模式
CREATE TABLE IF NOT EXISTS captchas (
  id         TEXT    PRIMARY KEY,   -- 随机 token；前端拿到的就是 captchaId
  answer     TEXT    NOT NULL,      -- HMAC-SHA256(AUTH_PEPPER, 正确实例序号序列)
  expires_at INTEGER NOT NULL,      -- 3 分钟
  created_at INTEGER NOT NULL
);
-- 校验后**无论对错都立即删除该行**（一次性）——所以**不需要 attempts 计数**：
-- 「错 1 次即整题作废」，没有"同题内重试"这回事。

-- 会话
CREATE TABLE IF NOT EXISTS sessions (
  token_hash   TEXT    PRIMARY KEY,   -- SHA-256(token)；明文只在登录响应里给一次
  user_id      INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL,      -- 30 天，滑动过期
  created_at   INTEGER NOT NULL,
  last_seen_at INTEGER DEFAULT NULL,
  ua_hash      TEXT    DEFAULT NULL,
  ip_hash      TEXT    DEFAULT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

-- 「已登录活跃用户（DAU）」按时间区间统计（2026-10-13）。
-- 后台概览的双环饼图要算「今日/昨日活跃账号数」，条件是
-- `last_seen_at >= ?` 或 `created_at >= ?`。此前 sessions 上只有
-- idx_sessions_user，两个时间列都没有索引 → 走 `SCAN sessions USING INDEX idx_sessions_user`
-- 即**扫全部会话**（索引全扫，不是定位）。
-- 🔴 这个代价随**累计会话数**增长，而 sessions 只增不减（30 天过期由查询条件过滤，
-- 行不会立刻消失）—— 属于会慢慢变贵的典型。
-- 实测（本地库 ~2.3k 行 sessions）：加索引后扫描行数从「全部会话」降到「区间内命中的会话」。
CREATE INDEX IF NOT EXISTS idx_sessions_last_seen ON sessions(last_seen_at);
CREATE INDEX IF NOT EXISTS idx_sessions_created  ON sessions(created_at);

-- 评论挂账号
-- `user_id` 已经在**上面的建表语句里**（不能只留注释形式的 ALTER，理由见那一处）。
-- 给老库补列用 `scripts/sql/2026-10-05-auth-columns.sql`。
--
-- ⚠️ 下面两条索引**推翻了本文件早先的结论**。第 34~36 行原写"不需要 parent_id 上的索引"，
--    那是只考虑"按主键读父评论"的方向。现在新增了「我的评论」与「谁回复了我」两个功能，
--    **两个方向都要查**（按 user_id 找评论；按 parent_id 找子回复），所以两个索引都需要。
--    评论量极小，索引写入成本可忽略。
CREATE INDEX IF NOT EXISTS idx_comments_user   ON comments(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);

-- ============================================================
-- 首页内容（2026-11-01，迁移第 12 步）
-- 设计依据：docs/context/technical/HOME_CONTENT.md
-- 把首页 6 个板块从 HomeView.vue 的硬编码搬到库，由后台（超管）维护。
-- 建表语句与 scripts/sql/2026-11-01-home-content.sql 必须保持一致
-- （tests/migration/rehearse.mjs 会逐表比对列集合）。
-- ============================================================

-- 公告：站点 (site) 与官方 (official) 合并，channel 区分
CREATE TABLE IF NOT EXISTS notices (
  id             TEXT PRIMARY KEY,
  channel        TEXT NOT NULL,                    -- 'site' | 'official'
  tier           TEXT NOT NULL DEFAULT 'normal',   -- 'pin' 固定项 | 'normal' 滚动项（仅表示性质，不用于首页定位）
  slot           INTEGER,                          -- 历史字段，首页定位已改由 home_notice_slots 承担
  title          TEXT NOT NULL,
  content        TEXT,
  date           TEXT,
  tag_text       TEXT,
  tag_class      TEXT,
  version        TEXT,                             -- official 专用
  features_json  TEXT,                             -- official 专用
  source_url     TEXT,
  show_in_modal  INTEGER NOT NULL DEFAULT 0,       -- 1 = 有新内容时自动弹窗（官方恒为 0）
  is_active      INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT,
  updated_at     TEXT
);
CREATE INDEX IF NOT EXISTS idx_notices_channel
  ON notices(channel, is_active, tier, date DESC);
-- 公告管理页与「取最近 N 条」走这个索引（2026-11-01，第 13 步）
CREATE INDEX IF NOT EXISTS idx_notices_recent
  ON notices(channel, is_active, date DESC);

-- 首页公告区的 8 个插槽（本站 4 + 官方 4）。
-- 公告本身是内容仓库，首页显示是「展示选择」——两者分表后，
-- 想把三个月前的老公告挂到位置 2 只需改这里，不动公告自身。
-- notice_id 为 NULL 表示「未选择」，前端走动态默认（取该频道最新）。
CREATE TABLE IF NOT EXISTS home_notice_slots (
  channel    TEXT    NOT NULL,                     -- 'site' | 'official'
  slot       INTEGER NOT NULL,                     -- 1..4
  notice_id  TEXT,
  updated_at TEXT,
  PRIMARY KEY (channel, slot)
);

-- 海报轮播（数量可增减）
CREATE TABLE IF NOT EXISTS home_banners (
  id           TEXT PRIMARY KEY,
  title        TEXT NOT NULL,
  description  TEXT,
  tag_text     TEXT,
  tag_class    TEXT,
  sub_tag      TEXT,
  image_url    TEXT,
  bg_color     TEXT,
  blend_start  TEXT,
  btn_text     TEXT,
  action_type  TEXT,                              -- route | notice | external
  action_value TEXT,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  is_active    INTEGER NOT NULL DEFAULT 1,
  created_at   TEXT,
  updated_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_banners_order
  ON home_banners(is_active, sort_order);

-- 核心图鉴 (core) + 实用工具 (tool)，各固定 4 格
CREATE TABLE IF NOT EXISTS home_links (
  section      TEXT NOT NULL,                     -- 'core' | 'tool'
  slot         INTEGER NOT NULL,                  -- 1..4
  title        TEXT NOT NULL,
  description  TEXT,
  route        TEXT NOT NULL,
  query_string TEXT,
  icon_source  TEXT DEFAULT 'nav',                -- 'nav' | 'custom'
  icon_url     TEXT,
  badge_text   TEXT,
  badge_color  TEXT,
  is_active    INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (section, slot)
);

-- 核心角色（固定 4 格，只存 hero_id）
CREATE TABLE IF NOT EXISTS home_heroes (
  slot      INTEGER PRIMARY KEY,
  hero_id   TEXT NOT NULL,
  tip       TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 底部两栏（内容形态未定稿，rows_json 存行）
CREATE TABLE IF NOT EXISTS home_blocks (
  section   TEXT PRIMARY KEY,                     -- 'guide' | 'help'
  title     TEXT NOT NULL,
  subtitle  TEXT,
  rows_json TEXT,
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 评论举报（2026-12-13）
CREATE TABLE IF NOT EXISTS comment_reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  comment_id  INTEGER NOT NULL,
  reporter_id INTEGER NOT NULL,
  reason      TEXT    NOT NULL,
  detail      TEXT    DEFAULT NULL,
  status      INTEGER NOT NULL DEFAULT 0, -- 0 待处理 / 1 已处理 / 2 已忽略
  created_at  INTEGER NOT NULL,
  handled_at  INTEGER DEFAULT NULL,
  handled_by  INTEGER DEFAULT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_reports_unique
  ON comment_reports(comment_id, reporter_id);
CREATE INDEX IF NOT EXISTS idx_comment_reports_status_id
  ON comment_reports(status, id DESC);
CREATE INDEX IF NOT EXISTS idx_comment_reports_comment
  ON comment_reports(comment_id);

-- ============================================================
-- ⚠️ 以下**不是建表**，是**一次性的测试数据清理**，默认注释掉。
-- 要执行时**单独**跑，别跟着上面的建表语句一起跑：
--   wrangler d1 execute myrzg-comments --file=./scripts/sql/reset-test-comments.sql --remote
--
-- 依据：线上评论表里有 id 17~24 共 8+ 条测试评论（全在 site:general，
-- 内容是 "dawdawd" 之类），是开发期自测留下的。
-- 同时本机身份退役 → 老匿名评论的自删令牌机制（comments.token_hash）一并退役，
-- 删评论改由账号（user_id）承担。token_hash 列**保留不用**（SQLite 删列代价高，留着无害）。
-- ============================================================
-- DELETE FROM comments;
-- DELETE FROM rate_limits;

