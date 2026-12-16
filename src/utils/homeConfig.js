/**
 * 首页内容数据层。
 *
 * 职责：
 *   1. 从 `GET /api/home-config` 拉取可配置内容（公告 / 海报 / 图鉴 / 工具 / 角色 / 底栏）
 *   2. 拉不到时回落到 `DEFAULT_*` 常量
 *   3. 把 D1 行的扁平结构整理成视图需要的形状
 *
 * 🔴 兜底是硬要求：首页是站点入口，API 抖动不能导致整页空白。
 *    各板块独立回落，一个板块失败不影响其它板块。
 *
 * 🔴 **`DEFAULT_*` 是 2026-11-02 从生产 D1 导出的真实配置快照**，
 *    不是占位文案。改后台内容后若希望离线兜底也跟上，
 *    重新导出一次并替换下面六个常量即可（见 docs/context/technical/HOME_CONTENT.md）。
 *
 * 数据口径见 docs/context/technical/HOME_CONTENT.md。
 */

import { getApiBaseUrl } from './env.js'
import { ENABLE_GACHA_SIMULATOR, isDisabledFeatureRoute } from '../config/featureFlags.js'

/** 海报默认值（生产 D1 `home_banners` 快照，按 sortOrder） */
export const DEFAULT_BANNERS = [
  {
    id: 'banner-v120',
    title: '欢迎来到深渊之歌',
    desc: '来吧，工匠大人。\n深渊的风，已经静候您多时了。',
    tagText: '欢迎',
    tagClass: 'teal',
    subTag: '',
    btnText: '查看游戏简介',
    image: '/images/banners/home-banner-3.webp',
    bgColor: '#1a3832',
    blendStart: 'rgba(26, 56, 50, 0.95)',
    actionType: 'notice',
    actionValue: 'official-1'
  },
  {
    id: 'banner-gacha',
    title: '荒野计费测试现已开始',
    desc: '「荒野测试」开测在即\n全新角色登场、全新魔物上线、 全新角色时装、限时秘境挑战「洛莉安的幽夜古堡」',
    tagText: '荒野计费测试',
    tagClass: 'red',
    subTag: '付费测试',
    btnText: '前往查看详细',
    image: '/images/banners/home-banner-1.webp',
    bgColor: '#3a2416',
    blendStart: 'rgba(58, 36, 22, 0.95)',
    actionType: 'external',
    actionValue: 'https://www.taptap.cn/moment/864080934587075947?group_id=973894'
  },
  {
    id: 'banner-sims',
    title: '深渊大书院交流群现已创建',
    desc: '深渊大书院交流群现已创建\n欢迎各位契约者前往沟通交流',
    tagText: '大书院交流群',
    tagClass: 'info',
    subTag: '沟通交流',
    btnText: '前往加群',
    image: '/images/banners/home-banner-2.webp',
    bgColor: '#382216',
    blendStart: 'rgba(56, 34, 22, 0.95)',
    actionType: 'external',
    actionValue: 'https://qun.qq.com/universal-share/share?ac=1&authKey=AV%2BTocfcp1TtVCSa1tqSAvCFZDeszAXWB%2B%2Bb3dnsap/5ovn5saulLXMbJM3qCcRD&busi_data=eyJncm91cENvZGUiOiI5NjMzMTg2MjUiLCJ0b2tlbiI6Ik1YNFV3UXpqMDY2a1F2VjdlbkFQNkM3aUZ5dUI0bHJzaTBnOTlqNHNpcWNlTjRyRFllcTQ2WGVVT0pBTHEwM1EiLCJ1aW4iOiIxOTY1MTYxNjQzIn0=&data=8dUiFBVNaonKdN8v0r32UaW8hIXkzXts3GcEcRSaFeobWqA_JlHP7YJuTCJC9cz1iMG-kgMC3bbMKYzVOKf0iO5goSynDZxr3ZsAWKvuS34&svctype=5&tempid=h5_group_info'
  }
]

/** 公告默认值（生产 D1 `notices` 快照，按 `home_notice_slots` 顺序） */
export const DEFAULT_NOTICES = {
  site: [
    {
      id: 'site-1',
      channel: 'site',
      tier: 'normal',
      title: '深渊大书院站点免责声明与服务协议',
      date: '2026-09-19',
      tagText: '置顶',
      tagClass: 'pinned',
      showInModal: 1,
      content: '<p>本站由玩家独立维护，是非官方资料站，与深渊之歌、淘气泡游戏不存在隶属关系、官方授权或商业代理关系。本站所提及的游戏名称、商标、标志、截图、游戏数据、角色立绘及相关艺术素材，其版权与所有权归各自权利人所有。<br>本网站仅提供粉丝向参考与信息整理服务。</p>'
    },
    {
      id: 'site-20261205',
      channel: 'site',
      tier: 'normal',
      title: '重磅更新：伤害计算器、皮肤/日记/活动图鉴与手机端全新改版',
      date: '2026-12-05',
      tagText: '更新',
      tagClass: 'patch',
      showInModal: 1,
      content: '<p>各位探求者，近期大书院完成了一轮大版本升级，现将主要更新整理如下：</p><h3>一、全新上线</h3><ul><li><strong>伤害计算器（实用工具 → 伤害计算）</strong>：支持 40 名角色技能、星阶、召唤物、持续伤害、魔物特性与套装词条实战测算，内置循环秒伤（DPS）、词条收益排序、A/B 方案对比与短码分享。</li><li><strong>角色皮肤、冒险日记与活动汇总</strong>：全新三大图鉴上线，可查阅全部角色皮肤、42 张已开放事件 CG，以及往期/当期活动与荒野通行手册全 78 级奖励。</li><li><strong>词条百科新增「Buff 效果」</strong>：收录全量可见 Buff 说明，支持一键跳转对应角色、魔物、装备或副本出处。</li><li><strong>魔物出战新增「排除词条」</strong>：配队时可直接屏蔽不需要的词条，筛选更精准。</li></ul><h3>二、界面与交互改版</h3><ul><li><strong>手机端全新底部快捷栏</strong>：顶栏精简为单行，底部常驻「首页 / 搜索 / 讨论 / 导航」四键，单手操作更顺手（习惯旧版顶栏或悬浮球可在「设置 → 切换菜单模式」切回）。</li><li><strong>全局搜索可直达全站功能页</strong>：顶部搜索现已支持直接搜页面名称与常用词（如「伤害计算」「培育室槽位扩建消耗」「挑战赛」等），不用再翻菜单找入口。</li><li><strong>导航分类更清晰</strong>：原配队模拟拆分为独立的「伤害计算」与「魔物出战」；原其他奖励拆出独立的「挑战赛」与「被隐藏的物品」，培育室槽位扩建消耗保留在「其他」。</li><li><strong>讨论区与个人中心升级</strong>：站内讨论区升级为左右气泡聊天流；个人中心「谁回复了我 / 我的评论」点击即可直达对应图鉴并自动定位到目标评论；新增评论草稿自动保存，优化注册人机验证与手机端输入换行体验。</li></ul><h3>三、性能与数据优化</h3><ul><li><strong>页面切换更流畅</strong>：被隐藏的物品、成就查询、词条百科、装备、探索、怪物与营地设施等长列表全面提速，减少滚动与点击卡顿。</li><li><strong>图鉴与机制校准</strong>：同步最新热更配置与事件图；隐藏点位新增大地图魔物蛋巢筛选与刷新说明；补全部分魔物特性与装备词缀的实际持续时间/冷却说明；重排营地研究树与兑换商店分类，校准物品获取途径与图纸/碎片图标。</li></ul><p>感谢各位的支持与建议，查阅中若发现疏漏欢迎在讨论区或交流群（<code>963318625</code>）反馈。</p>'
    },
    {
      id: 'site-6',
      channel: 'site',
      tier: 'normal',
      title: '版本更新：亚空回廊图鉴、遗器法盘模拟器与抽卡分析上线',
      date: '2026-11-20',
      tagText: '更新',
      tagClass: 'patch',
      showInModal: 1,
      content: '<p>近期大书院围绕活动、工具链与移动端体验完成了一轮功能扩充，现将主要更新汇总如下：</p><h3>一、全新上线</h3><ul><li><strong>活动副本「亚空回廊·特异次元」</strong>：完整收录 20 层挑战数据、关卡修正倍率与三档奖励；支持「遭遇房间池」按层预览怪物属性，以及「随机事件」交互推演（支持返回上一步）与夜之符兑换直达。</li><li><strong>遗器法盘模拟器</strong>：遗器图鉴新增法盘模拟功能，支持基础遗器必选勾选与多必选遗器均衡自动填充。</li><li><strong>抽卡分析与双端导出工具</strong>：抽卡记录分析重构为「伙伴限定 / 魔物限定 / 伙伴常规 / 魔物常规」四池体系，支持长图生成与欧非评价；开放 Windows（<code>.exe</code>）与 Android（<code>.apk</code>）抽卡导出工具。</li></ul><h3>二、体验与图鉴优化</h3><ul><li><strong>移动端菜单模式切换</strong>：支持在「设置 → 切换菜单模式」里自由切换底部、顶部或侧边悬浮球呼出方式。</li><li><strong>副本、食谱与图鉴优化</strong>：副本路线图升级 3D 节点底座与连线效果，补齐怪物头像；食谱查询更新预览图，角色图鉴完善多召唤物与元素伤害解析。</li><li><strong>数据校准</strong>：同步游戏最新热更数据，修正黑涧浴池、辛瓦特遗迹宝箱掉落与物品来源口径。</li></ul><p>感谢大家支持，如在查阅中发现数值或展示问题，欢迎前往讨论区或交流群（<code>963318625</code>）反馈。</p>'
    },
    {
      id: 'site-5',
      channel: 'site',
      tier: 'normal',
      title: '版本更新：付费测数据同步、任务前置链与幽夜古堡地图',
      date: '2026-11-13',
      tagText: '更新',
      tagClass: 'patch',
      showInModal: 1,
      content: '<p>大书院已完成游戏付费测版本的数据同步，主要更新内容如下：</p><h3>一、全新内容</h3><ul><li><strong>任务接取条件与前置任务链</strong>：修正此前部分任务接取条件误显为「无」的问题，支持战败触发、主线章节解锁、伙伴好感度门槛等条件推导；详情弹窗支持点击前置任务同页跳转。</li><li><strong>幽夜古堡与副本地图</strong>：同步更新 EX1 幽夜古堡（及 EX2 史莱姆王国）全域路线图、房间配置与亚空回廊入口，补全关卡房间波次魔物头像与 NPC 信息。</li><li><strong>新伙伴与剧情同步</strong>：同步游戏最新配置表与剧情剧本，收录德莉、斯卡莉安、洛莉安等新伙伴完整档案并解除菲娜、露库希安展示限制。</li></ul><h3>二、图鉴与工具优化</h3><ul><li><strong>魔物收益与特性表</strong>：魔物收益明确区分「银币池」与「氪金池」并去除冗余推荐；魔物「特性表格」支持独立横向滚动与 1~7 级数值对比。</li><li><strong>立绘与展示修复</strong>：优化石像鬼、加尔戈萝等魔物详情立绘与变异形态立绘回退显示。</li></ul><p>若在使用过程中发现数据疏漏，欢迎前往讨论区或交流群反馈。</p>'
    },
    {
      id: 'site-2',
      channel: 'site',
      tier: 'normal',
      title: '大书院学者讨论区交流准则',
      date: '2026-10-25',
      tagText: '社区',
      tagClass: 'gold',
      showInModal: 1,
      content: '<p>欢迎各位探求者在讨论区交流游戏体验、阵容心得。</p><p>请自觉遵守讨论区发言礼仪，共建友善、客观的游戏研究氛围。</p>'
    }
  ],
  official: [
{
      id: 'official-2',
      channel: 'official',
      tier: 'normal',
      title: '「荒野计费测试」内容一览！全新角色登场 限时秘境同步开放',
      date: '2026-11-02',
      tagText: '版本',
      tagClass: 'pinned',
      showInModal: 0,
      version: '「荒野计费测试」',
      features: ['✦ 全新角色登场', '✦ 全新魔物上线', '✦ 全新角色时装', '✦ 限时秘境挑战「洛莉安的幽夜古堡」'],
      content: '<p>荒野测试 正式定档 11.12</p><p>一、全新角色</p><p>新增德莉（5 星）、斯卡莉安（5 星）、洛莉安（5 星）、阿尔克丝（4 星）、修瓦莉（4 星）、诺姿（3 星）等伙伴。</p><p>二、全新活动：洛莉安的幽夜古堡</p><p>秘境挑战「亚空回廊」限时开启！发掘失落的遗器，嵌入强大的法盘，不断探索深入这片奇诡的秘境。可获得独特的神器、传说级装备、契约书、小屋外观等道具。</p><p>三、全新时代</p><p>新增彩虹芭菲公主·德莉（传说）、金鹿的假期·菲莉娜（传说）、阳葵田的守望者·芭杜尔（罕见）、胡萝卜小收获日·米拉贝尔（罕见）、一日侍者·米托拉（罕见）等时装。</p><p>四、全新魔物</p><p>新增圣骑士史莱姆（5 星）、洛莉安的眷属（5 星）、蜂刺骑兵（4 星）、黄金史莱姆（4 星）、粉红史莱姆（3 星）、天青史莱姆（3 星）、幽灵史莱姆（3 星）等魔物。</p><p>五、全新体验</p><p>1. 商业化内容更新：上线驿站补给凭证（月卡）、荒野通行手册（通行证），同步对付费商城进行改版优化。</p><p>2. 开放装扮系统。</p><p>3. 新增小屋外观自定义功能。</p><p>4. 上架全新家具系列。</p><p>5. 优化部分关卡难度曲线，调整关卡体验。</p><p>6. 新增万能突破魔物：新增纯白史莱姆、彩虹史莱姆，可用于任意魔物突破。</p><p>7. 新增万能回忆拼图：新增湛蓝、靛紫、灿金回忆拼图，可替代任意伙伴的对应回忆拼图，完成星阶激活。</p><p>8. 新增角色重置道具：新增成长遗忘药水，使用后即可重置角色等级与技能等级，返还经验书与元素碎片。</p><p>9. 修复若干已知问题。</p><p>注：本素材内容仅供参考，具体请以游戏内实际情况为准。<br><br><a target="_blank" rel="noopener noreferrer" class="rich-link" href="https://www.taptap.cn/moment/864080934587075947?group_id=973894">「荒野计费测试」内容一览！全新角色登场 限时秘境同步开放</a></p>'
    },
{
      id: 'official-1',
      channel: 'official',
      tier: 'normal',
      title: '游戏简介',
      date: '2026-11-01',
      tagText: '简介',
      tagClass: 'info',
      showInModal: 0,
      content: '<h2 style="line-height: 24px;"><strong>游戏简介</strong></h2><p>「那是人类得到的教训，因为人类的狂妄自负而应得的教训」<br>糟糕！<br>失忆之后坠落深渊？<br>还要当异世界的救世主？我吗？？<br>虽然听着很不妙，但我们是一款拥有治愈复古画风的蛮轻松的异世界冒险手游，旅途比您想象中悠闲得多～<br>您将扮演年轻有为却丧失记忆的工匠，因为一次意外而坠落到了深渊（Abyss）。<br>在这里，您邂逅了魔人少女——米托拉，最好的伙伴！<br>你们一起一砖一瓦搭建家园，春种秋收收获满仓；<br>招募天南海北的有趣伙伴，孵化风格各异的神奇魔物；<br>亲手锻造神器，打造专属冒险营地。<br><br>你们一起抵挡狂暴种魔物作乱，再踩着晨光往未知的区域奔跑。<br>散落在深渊间的记忆碎片，正等您慢慢拼凑；<br>沉眠在这片土地下的真相，也等待着您亲手揭开它的面纱。<br><br>来吧，工匠大人。<br>深渊的风，已经静候您多时了。</p><h2 style="line-height: 24px;"><strong>开发者的话</strong></h2><p>大家好！我们是《深渊之歌》的开发团队。在营地的篝火旁，我们怀着激动与忐忑的心情写下这封信，邀请你们一同踏入这片深邃而迷人的无主之地——“深渊”。<br><br>《深渊之歌》的核心魅力：<br><br>故事驱动，浸入深渊：<br>数百年前那场席卷卡露蒂亚的灾难余波未平，而“深渊”——这场风暴的正中心，正是故事的起点。被克里斯汀圣教军追捕的小小工匠意外坠入其中。这里环境严酷，魔物环伺，但也蕴藏着失落的历史、奇异的生灵和无尽的可能。<br><br>魔物伙伴，从敌到友：<br>从一枚“蛋”开始，孵化、培育你的魔物！培育的魔物拥有独立的技能和专属特性，能为你的组队策略带来全新维度。无论是派遣它们去获得收益，还是带着它们在荒野中披荆斩棘，它们都是你最特别的伙伴。<br><br>深度养成，自由构筑：<br>六大职业、四种元素属性，自由组建你的四人冒险小队。通过获取经验、升级技能、解锁回忆拼图，每个角色都能绽放独特光彩。别忘了给你的伙伴们送送礼，解锁他们的专属羁绊剧情和奖励！<br><br>立足荒野，建造家园：<br>从一堆篝火开始，亲手在危机四伏的深渊中开辟一隅安身之所。建造、升级、研究科技、制作材料、开垦田地、烹饪料理、摆放家具，邀请伙伴入住……这里的一切都由你规划，打造你和伙伴们的家园！<br><br>匠魂不息，锻造传说：<br>能工巧匠，亦是真正的勇者！传说级的金色装备和稀有词条，都可以用自己的双手去锻造！为伙伴量身打造契合的装备，组成套装、强化底材、洗练词条、附魔特性……工匠锤每一次的锻打，都让你离深渊的秘密更近一步。<br><br>经营有方，放置生财：<br>深渊求生，资源为王。除了亲自去野地采集，也有更轻松的方法获取材料。发出探索队让闲置的伙伴收集材料和战利品，在冒险之余配置生产计划，让种植、磨坊、轻工、锻造、制药形成产业闭环，在市场中完成订单和买卖交易，用赚取的资金购买资源或强化队伍，群英荟萃指日可待！<br><br>《深渊之歌》倾注了我们的全部热爱。我们一直梦想着创造这样一个世界：它不仅仅是冒险战斗的舞台，更是一个你能够扎根、成长、与伙伴建立深刻羁绊的家园。<br><br>准备好你的行囊，点燃营地的篝火，孵化第一枚魔物蛋，和伙伴一起举起亲手锻造的武器……在卡露蒂亚的深渊之中，你的传奇，正等待书写。让我们在篝火旁相聚，共同谱写这首属于工匠与勇者的“深渊之歌”！</p>'
    }
  ]
}

/** 公告插槽默认值（8 个位置：site 4 + official 4，null = 该位置空着） */
export const DEFAULT_NOTICE_SLOTS = {"site":["site-1","site-20261205","site-6","site-5"],"official":["official-2","official-1",null,null]}

/** 图鉴入口默认值（生产 D1 `home_links` 快照，section = core） */
export const DEFAULT_CORE_LINKS = [
  { slot: 1, title: '角色图鉴', description: '角色属性，技能，星阶\n角色互动文本', route: '/heroes', iconSource: 'nav' },
  { slot: 2, title: '怪物图鉴', description: '怪物基础属性\n怪物状态，技能释放条件', route: '/monsters', iconSource: 'nav' },
  { slot: 3, title: '任务图鉴', description: '全任务流程\n全剧情文本，支持关键词搜索', route: '/tasks', iconSource: 'nav' },
  { slot: 4, title: '副本图鉴', description: '副本路线\n商人，宝箱产出', route: '/dungeons', iconSource: 'nav' }
]

/** 实用工具默认值（生产 D1 `home_links` 快照，section = tool） */
const FALLBACK_DAMAGE_TOOL_LINK = {
  slot: 1,
  title: '伤害计算',
  description: '八步伤害公式、实战覆盖率与木桩 DPS',
  route: '/damage',
  iconSource: 'nav',
  badgeText: 'NEW',
  badgeColor: 'green'
}

export const DEFAULT_TOOL_LINKS = [
  ENABLE_GACHA_SIMULATOR
    ? { slot: 1, title: '模拟招募', description: '欢迎游戏抽卡概率、欧非鉴定器', route: '/gacha', iconSource: 'nav', badgeText: 'HOT', badgeColor: 'red' }
    : FALLBACK_DAMAGE_TOOL_LINK,
  { slot: 2, title: '魔物出战推荐', description: '实现属性收益最大化', route: '/monster-team', iconSource: 'nav', badgeText: 'NEW', badgeColor: 'green' },
  { slot: 3, title: '魔物收益速查', description: '各魔物蛋孵化时间、银币收益与经验收益全览', route: '/petseggs', iconSource: 'nav', badgeText: '111' },
  { slot: 4, title: '食谱查询', description: '食材组合、战斗增益 Buff', route: '/recipes', iconSource: 'nav' }
]

/** 核心角色默认值（生产 D1 `home_heroes` 快照；只存 heroId + tip，其余运行时 join heroes.json） */
export const DEFAULT_HEROES = [
  { slot: 1, heroId: 'hero_053', tip: '范围伤害/残血收割' },
  { slot: 2, heroId: 'hero_049', tip: '范围伤害 /高伤爆发 ' },
  { slot: 3, heroId: 'hero_027', tip: '范围伤害 / 高效清场' },
  { slot: 4, heroId: 'hero_036', tip: '范围水伤 / 易伤，控制' }
]

/** 底部两栏默认值（生产 D1 `home_blocks` 快照） */
export const DEFAULT_BLOCKS = {
  guide: {
    title: '大书院交流',
    subtitle: '占位',
    rows: [{ tag: '交流', label: '大书院讨论区', text: '全站自由发言，交流玩法心得' }, { tag: '勘误', label: '数据校准', text: '遇到数值错误或文本缺失可在讨论区反馈' }, { tag: '群号', label: '大书院群', text: '交流群 963318625，一起探索深渊秘境' }]
  },
  help: {
    title: '新人攻略',
    subtitle: '占位',
    rows: [{ tag: '攻略', label: '占位1', text: '占位1' }, { tag: '攻略', label: '占位2', text: '占位2' }, { tag: '攻略', label: '占位3', text: '占位3' }]
  }
}

/** 今日必做默认值（home_blocks.section = 'daily' 未配置时的前端兜底，也供后台「恢复默认」复用） */
export const DEFAULT_DAILY_BLOCK = {
  title: '今日必做',
  rows: [
    { id: 'checkin', kind: 'regular', label: '签到打卡', hint: '活动/月卡', route: '' },
    { id: 'commission', kind: 'regular', label: '每日委托', hint: '', route: '' },
    { id: 'activity', kind: 'regular', label: '活跃奖励', hint: '', route: '' },
    { id: 'daily_plan', kind: 'regular', label: '日常计划', hint: '', route: '/daily' },
    { id: 'challenge', kind: 'regular', label: '挑战赛', hint: '', route: '' },
    { id: 'tower', kind: 'regular', label: '神匠之塔', hint: '', route: '/tower' },
    { id: 'seeds', kind: 'regular', label: '种子购买', hint: '', route: '' },
    { id: 'freight', kind: 'regular', label: '货运贸易和订单', hint: '', route: '/freight' },
    { id: 'meal_tea', kind: 'meal', label: '领取下午茶', windowText: '12:00 ~ 23:59', startHour: 12, endHour: 24, icon: 'tea' },
    { id: 'meal_dinner', kind: 'meal', label: '领取晚宴', windowText: '18:00 ~ 23:59', startHour: 18, endHour: 24, icon: 'dinner' }
  ]
}

export function formatDailyMealWindow(startHour, endHour) {
  const s = Math.min(23, Math.max(0, Math.trunc(Number(startHour) || 0)))
  const e = Math.min(24, Math.max(1, Math.trunc(Number(endHour) || 24)))
  const startStr = `${String(s).padStart(2, '0')}:00`
  const endStr = e >= 24 ? '23:59' : `${String(e).padStart(2, '0')}:00`
  return `${startStr} ~ ${endStr}`
}

/** 把 `home_blocks` 的 `daily` 行整理成视图使用的结构（过滤非法空条目） */
export function resolveDailyBlock(rawBlock) {
  const source = rawBlock && Array.isArray(rawBlock.rows) && rawBlock.rows.length
    ? rawBlock
    : DEFAULT_DAILY_BLOCK
  const title = String(source.title || '').trim() || DEFAULT_DAILY_BLOCK.title
  const regular = []
  const meals = []
  for (const [idx, row] of (source.rows || []).entries()) {
    const label = String(row?.label || '').trim()
    if (!label) continue
    const id = String(row?.id || `daily_${idx + 1}`).trim()
    if (row?.kind === 'meal') {
      const startParsed = Number(row?.startHour)
      const endParsed = Number(row?.endHour)
      const startHour = Number.isFinite(startParsed) ? Math.min(23, Math.max(0, Math.trunc(startParsed))) : 12
      const endHour = Number.isFinite(endParsed) ? Math.min(24, Math.max(1, Math.trunc(endParsed))) : 24
      meals.push({
        id,
        kind: 'meal',
        label,
        startHour,
        endHour,
        windowText: String(row?.windowText || '').trim() || formatDailyMealWindow(startHour, endHour),
        icon: row?.icon === 'dinner' ? 'dinner' : 'tea'
      })
    } else {
      const route = String(row?.route || '').trim()
      regular.push({
        id,
        kind: 'regular',
        label,
        hint: String(row?.hint || '').trim(),
        route: route.startsWith('/') && !route.startsWith('//') ? route : ''
      })
    }
  }
  return { title, regular, meals }
}

/**
 * 拉取首页配置。
 *
 * 任何一步失败都回落默认值，**永不抛异常** —— 调用方不需要 try/catch。
 *
 * @param {{ fresh?: boolean }} opts fresh=true 跳过服务端 60 秒缓存
 * @returns {Promise<{banners, notices, coreLinks, toolLinks, heroes, blocks, degraded}>}
 *   degraded=true 表示至少有一个板块用了兜底值（可用于开发期提示）
 */
/**
 * 会话级缓存：同一页面生命周期内只真正请求一次。
 *
 * ## 为什么必须有
 *
 * `HomeView` 每次进入都会 `onMounted → loadHomeContent()`。原先这里**没有任何缓存**，
 * 于是「首页 → 别的页 → 回首页」会再打一次 `/api/home-config`，
 * 中间区域重新转一次圈。用户感知就是「明明有缓存，回来还要等」。
 * 浏览器 HTTP 缓存救不了：这个接口是 `Cache-Control: no-store`（评论/公告必须实时）。
 *
 * ## 为什么要缓存 Promise 而不是结果
 *
 * 缓存结果的话，并发两次调用（如快速来回切页）仍会发两个请求。
 * 缓存 Promise 天然去重：第二次直接拿到同一次请求。
 *
 * ## 失效规则
 *
 * - 只缓存在**模块作用域**：刷新页面即失效，符合「配置可能被后台改动」的预期；
 * - `opts.fresh = true` 强制绕过（后台保存后核对用）；
 * - 请求失败**不缓存**（`degraded` 结果也缓存 —— 否则断网时会反复重试，反而更慢）。
 */
let cachedRequest = null

export async function loadHomeConfig(opts = {}) {
  if (opts.fresh) {
    cachedRequest = null
  } else if (cachedRequest) {
    return cachedRequest
  }

  const request = requestHomeConfig(opts)
  if (!opts.fresh) cachedRequest = request
  return request
}

/** 供后台保存后强制刷新（避免直接操作模块变量）。 */
export function invalidateHomeConfigCache() {
  cachedRequest = null
}

/**
 * 当前是否已有缓存。
 *
 * 用途：页面组件据此决定 `loading` 初值 —— 有缓存时不该先渲染一次转圈
 * （`await` 至少走一拍微任务，那一拍就够让 5 个转圈闪出来）。
 */
export function hasHomeConfigCache() {
  return cachedRequest !== null
}

async function requestHomeConfig(opts = {}) {
  const result = {
    banners: DEFAULT_BANNERS,
    notices: DEFAULT_NOTICES,
    /**
     * 8 个位置明细（id 数组，null = 该位置空着）。
     * 用导出的快照而不是从 DEFAULT_NOTICES 现算：现算只能得到「都填满」，
     * 而真实配置里 official 第 3、4 位是空的。
     */
    noticeSlots: {
      site: DEFAULT_NOTICE_SLOTS.site.map((id) => (id ? DEFAULT_NOTICES.site.find((n) => n.id === id) || null : null)),
      official: DEFAULT_NOTICE_SLOTS.official.map((id) => (id ? DEFAULT_NOTICES.official.find((n) => n.id === id) || null : null))
    },
    coreLinks: DEFAULT_CORE_LINKS,
    toolLinks: DEFAULT_TOOL_LINKS,
    heroes: DEFAULT_HEROES,
    blocks: DEFAULT_BLOCKS,
    daily: resolveDailyBlock(DEFAULT_DAILY_BLOCK),
    degraded: false
  }

  let data
  try {
    const url = `${getApiBaseUrl()}/api/home-config${opts.fresh ? '?fresh=1' : ''}`
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    data = await res.json()
    if (!data?.ok) throw new Error('payload not ok')
  } catch (err) {
    console.warn('[home] 配置接口不可用，使用内置默认值：', err?.message || err)
    result.degraded = true
    return sanitizeHomeConfig(result)
  }

  // ① 海报：空数组也算「无内容」，用默认值兜底避免首页没有焦点区
  if (Array.isArray(data.banners) && data.banners.length) {
    result.banners = data.banners.map((b) => ({
      id: b.id,
      title: b.title,
      desc: b.description,
      tagText: b.tagText,
      tagClass: b.tagClass,
      subTag: b.subTag,
      btnText: b.btnText,
      image: b.image,
      bgColor: b.bgColor,
      blendStart: b.blendStart,
      actionType: b.actionType || 'route',
      actionValue: b.actionValue
    }))
  } else {
    result.degraded = true
  }

  /*
   * ② 公告：按 channel 分组，**并按插槽顺序排列**。
   *
   * 后端 `/api/home-config` 返回两样：
   *   - `notices`     摊平的公告数组（已按位置顺序排好，缺位的不占位置）
   *   - `noticeSlots` 8 个位置的 id 明细（null = 该位置空着）
   *
   * 为什么要用 `noticeSlots` 重排：摊平数组丢失了「第几位是空的」这个信息。
   * 前端若只按数组顺序渲染，位置 3 留空时位置 4 会顶上来，与后台所见不符。
   * 这里按插槽重建顺序，`null` 位置原样保留，交给视图决定「跳过」还是「显示占位」。
   */
  if (Array.isArray(data.notices)) {
    const byId = new Map(data.notices.map((n) => [n.id, n]))
    const slots = data.noticeSlots

    const pickBySlots = (channel) => {
      const ids = slots?.[channel]
      if (!Array.isArray(ids)) {
        // 后端没给插槽（老版本或降级）→ 退回按数组顺序
        return data.notices.filter((n) => n.channel === channel)
      }
      return ids.map((id) => (id ? byId.get(id) || null : null))
    }

    const siteSlots = pickBySlots('site')
    const officialSlots = pickBySlots('official')

    // 视图用：过滤掉空位后的实际公告（首页列表只渲染有内容的）
    const site = siteSlots.filter(Boolean)
    const official = officialSlots.filter(Boolean)

    // 两个频道都为空才回落（单个频道为空是合法的，说明后台清空了该频道）
    if (site.length || official.length) {
      result.notices = { site, official }
      // 位置明细：null 表示该位置空着（供将来做「该位置未选择」提示用）
      result.noticeSlots = { site: siteSlots, official: officialSlots }
    } else {
      result.degraded = true
    }
  }

  // ③ 图鉴 / 工具
  if (Array.isArray(data.links)) {
    const core = data.links.filter((l) => l.section === 'core')
    const tool = data.links.filter((l) => l.section === 'tool')
    if (core.length) result.coreLinks = core
    if (tool.length) result.toolLinks = tool
  }

  // ④ 角色
  if (Array.isArray(data.heroes) && data.heroes.length) {
    result.heroes = data.heroes
  }

  // ⑤ 底栏与今日必做（共用 home_blocks 表）
  if (Array.isArray(data.blocks) && data.blocks.length) {
    const map = {}
    for (const b of data.blocks) map[b.section] = b
    result.blocks = {
      guide: map.guide || DEFAULT_BLOCKS.guide,
      help: map.help || DEFAULT_BLOCKS.help
    }
    if (map.daily && Array.isArray(map.daily.rows) && map.daily.rows.length) {
      result.daily = resolveDailyBlock(map.daily)
    }
  }

  return sanitizeHomeConfig(result)
}

/**
 * 按当前特性开关过滤已屏蔽的首页入口（覆盖默认快照与线上 D1 配置）。
 * 实用工具区为 2×2 卡片：若过滤掉 `/gacha` 后不足 4 项，则用未出现的「伤害计算」补位保持满格。
 */
export function sanitizeHomeConfig(config) {
  if (!config || ENABLE_GACHA_SIMULATOR) return config

  const filteredBanners = Array.isArray(config.banners)
    ? config.banners.filter((b) => !(b?.actionType === 'route' && isDisabledFeatureRoute(b?.actionValue)))
    : config.banners
  const coreLinks = Array.isArray(config.coreLinks)
    ? config.coreLinks.filter((l) => !isDisabledFeatureRoute(l?.route))
    : config.coreLinks
  let toolLinks = Array.isArray(config.toolLinks)
    ? config.toolLinks.filter((l) => !isDisabledFeatureRoute(l?.route))
    : config.toolLinks

  if (Array.isArray(toolLinks) && toolLinks.length < 4 && !toolLinks.some((l) => l?.route === '/damage')) {
    toolLinks = [FALLBACK_DAMAGE_TOOL_LINK, ...toolLinks]
  }

  return {
    ...config,
    banners: filteredBanners?.length ? filteredBanners : config.banners,
    coreLinks,
    toolLinks
  }
}

/**
 * 按路由 + 可选查询串拼出最终 URL。
 * 用于图鉴 / 工具的 `route` + `queryString`（后台手填，如 `tab=hidden`）。
 */
export function buildRouteTarget(route, queryString) {
  if (!route) return '/'
  const q = String(queryString || '').trim().replace(/^\?/, '')
  return q ? `${route}?${q}` : route
}
