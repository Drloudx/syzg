/**
 * 角色 Spine 4.3 骨骼动作分类、中文显示名与循环策略映射。
 *
 * 每个角色骨架内通常包含 27 ~ 46 个官方动作：
 * - 快捷栏展示 5 个高频常用动作（待机 / 行走 / 攻击 / 技能 / 胜利）
 * - 「更多动作」面板按「基础与移动 / 战斗与技能 / 营地与专属」分组列出全部动作
 */

const EXACT_LABELS = {
  idle: { label: '待机', group: 'basic', loop: true },
  idle_front: { label: '正面待机', group: 'basic', loop: true },
  idle_back: { label: '背面待机', group: 'basic', loop: true },
  idle_fight_front: { label: '战斗待机（正）', group: 'basic', loop: true },
  idle_fight_back: { label: '战斗待机（背）', group: 'basic', loop: true },
  idle_floor_front: { label: '地面待机（正）', group: 'basic', loop: true },
  idle_floor_back: { label: '地面待机（背）', group: 'basic', loop: true },
  wait: { label: '待机', group: 'basic', loop: true },
  idle_front_blink: { label: '眨眼待机', group: 'basic', loop: false, pauseMs: 1400 },
  idle_spec1: { label: '休闲小动作 1', group: 'basic', loop: false },
  idle_spec2: { label: '休闲小动作 2', group: 'basic', loop: false },
  walk: { label: '行走', group: 'basic', loop: true },
  walk_front: { label: '行走（正）', group: 'basic', loop: true },
  walk_back: { label: '行走（背）', group: 'basic', loop: true },
  walk2_front: { label: '行走 2（正）', group: 'basic', loop: true },
  walk2_back: { label: '行走 2（背）', group: 'basic', loop: true },
  walk_front3: { label: '行走 3（正）', group: 'basic', loop: true },
  run_front: { label: '奔跑（正）', group: 'basic', loop: true },
  run_back: { label: '奔跑（背）', group: 'basic', loop: true },
  run2_front: { label: '奔跑 2（正）', group: 'basic', loop: true },
  run2_back: { label: '奔跑 2（背）', group: 'basic', loop: true },
  jump: { label: '跳跃', group: 'basic', loop: false },

  attack_front: { label: '普攻（正）', group: 'combat', loop: false },
  attack_back: { label: '普攻（背）', group: 'combat', loop: false },
  attack1_front: { label: '普攻 1（正）', group: 'combat', loop: false },
  attack1_back: { label: '普攻 1（背）', group: 'combat', loop: false },
  attack2_front: { label: '普攻 2（正）', group: 'combat', loop: false },
  attack2_back: { label: '普攻 2（背）', group: 'combat', loop: false },
  attack3_front: { label: '普攻 3（正）', group: 'combat', loop: false },
  attack3_back: { label: '普攻 3（背）', group: 'combat', loop: false },
  attack_sp: { label: '特殊攻击', group: 'combat', loop: false },
  attacksp_front: { label: '特殊攻击（正）', group: 'combat', loop: false },
  attack_sp_front: { label: '特殊攻击（正）', group: 'combat', loop: false },
  attack_sp_back: { label: '特殊攻击（背）', group: 'combat', loop: false },
  attack_sp2_front: { label: '特殊攻击 2（正）', group: 'combat', loop: false },
  attack_sp2_back: { label: '特殊攻击 2（背）', group: 'combat', loop: false },
  attack_lv3: { label: '强化攻击 Lv3', group: 'combat', loop: false },
  attack_up4: { label: '强化攻击 Lv4', group: 'combat', loop: false },
  skill1: { label: '技能 1', group: 'combat', loop: false },
  skill_1: { label: '技能 1', group: 'combat', loop: false },
  skill1_up: { label: '技能 1（强化）', group: 'combat', loop: false },
  skill1_all: { label: '技能 1（完整）', group: 'combat', loop: false },
  skill1_runing: { label: '技能 1（冲刺）', group: 'combat', loop: true },
  skill1_fire: { label: '技能 1（火）', group: 'combat', loop: false },
  skill1_ice: { label: '技能 1（冰）', group: 'combat', loop: false },
  skill2: { label: '技能 2', group: 'combat', loop: false },
  skill_2: { label: '技能 2', group: 'combat', loop: false },
  skill2_up: { label: '技能 2（强化）', group: 'combat', loop: false },
  skill_sp: { label: '特殊技能', group: 'combat', loop: false },
  skill_sp2: { label: '特殊技能 2', group: 'combat', loop: false },
  jumpHit: { label: '跳劈攻击', group: 'combat', loop: false },
  block_1: { label: '格挡（起）', group: 'combat', loop: false },
  block_2: { label: '格挡（持续）', group: 'combat', loop: true },
  block_3: { label: '格挡（收）', group: 'combat', loop: false },
  recovery: { label: '恢复', group: 'combat', loop: false },
  hurt: { label: '受击', group: 'combat', loop: false },
  hurt_front: { label: '受击（正）', group: 'combat', loop: false },
  hurt_back: { label: '受击（背）', group: 'combat', loop: false },
  hurt_floor_front: { label: '地面受击（正）', group: 'combat', loop: false },
  hurt_floor_back: { label: '地面受击（背）', group: 'combat', loop: false },
  fall_hurt: { label: '坠落受击', group: 'combat', loop: false },
  nokz: { label: '眩晕受控', group: 'combat', loop: true },
  nokz_front: { label: '眩晕受控（正）', group: 'combat', loop: true },
  nokz_back: { label: '眩晕受控（背）', group: 'combat', loop: true },
  nokz_back_floor: { label: '地面受控（背）', group: 'combat', loop: true },
  die_start: { label: '倒地（起）', group: 'combat', loop: false },
  die_dying: { label: '濒死挣扎', group: 'combat', loop: true },
  die: { label: '阵亡', group: 'combat', loop: false },
  die_front: { label: '阵亡（正）', group: 'combat', loop: false },
  die_back: { label: '阵亡（背）', group: 'combat', loop: false },
  die_floor: { label: '地面阵亡', group: 'combat', loop: false },
  all_die: { label: '完全阵亡', group: 'combat', loop: false },
  win_start: { label: '胜利（起）', group: 'combat', loop: false },
  skill_win: { label: '胜利演出', group: 'combat', loop: false },
  win: { label: '胜利演出', group: 'combat', loop: false },
  win_idle: { label: '胜利待机', group: 'combat', loop: true },

  collect: { label: '采集', group: 'camp', loop: true },
  digging: { label: '挖矿', group: 'camp', loop: true },
  logging: { label: '伐木', group: 'camp', loop: true },
  help: { label: '救助', group: 'camp', loop: true },
  throw: { label: '投掷', group: 'camp', loop: false },
  communication: { label: '交谈', group: 'camp', loop: true },
  emo_happy: { label: '表情：开心', group: 'camp', loop: true },
  emo_sad: { label: '表情：难过', group: 'camp', loop: true },
  emo_scared: { label: '表情：害怕', group: 'camp', loop: true },
  emo_think: { label: '表情：思考', group: 'camp', loop: true },
  spec_dance: { label: '专属：舞蹈', group: 'camp', loop: true },
  spec_sing: { label: '专属：歌唱', group: 'camp', loop: true },
  spec_magic: { label: '专属：施法', group: 'camp', loop: false },
  spec_fly: { label: '专属：起飞', group: 'camp', loop: false },
  spec_flying: { label: '专属：飞行', group: 'camp', loop: true },
  spec_protect: { label: '专属：守护', group: 'camp', loop: true },
  spec_cure: { label: '专属：治疗', group: 'camp', loop: false },
  spec_appear: { label: '专属：现身', group: 'camp', loop: false },
  spec_change: { label: '专属：变身', group: 'camp', loop: false },
  spec_kneel: { label: '专属：跪地', group: 'camp', loop: true },
  spec_sigh: { label: '专属：叹气', group: 'camp', loop: false },
  spec_faint: { label: '专属：晕倒', group: 'camp', loop: false },
  spec_fainting: { label: '专属：昏迷', group: 'camp', loop: true },
  spec_sad: { label: '专属：伤心', group: 'camp', loop: true },
  spec_sad2: { label: '专属：伤心 2', group: 'camp', loop: true },
  spec_scared: { label: '专属：惊吓', group: 'camp', loop: true },
  spec_scared2: { label: '专属：惊吓 2', group: 'camp', loop: true },
  spec_walk: { label: '专属：行走', group: 'camp', loop: true },
  spec_run: { label: '专属：奔跑', group: 'camp', loop: true },
  spec_idle: { label: '专属：待机', group: 'camp', loop: true },
  spec_stand: { label: '专属：站立', group: 'camp', loop: true },
  weapon_anim: { label: '武器展示', group: 'camp', loop: true }
}

const GROUP_META = [
  { key: 'basic', title: '基础与移动' },
  { key: 'combat', title: '战斗与技能' },
  { key: 'camp', title: '营地与专属' }
]

/** 为未在精确字典中的变体动画名（如 skill1_2、attack1_front_fire、spec_dance_3）生成可读中文名 */
export function describeSpineAnimation(name) {
  if (EXACT_LABELS[name]) return { anim: name, ...EXACT_LABELS[name] }

  const lower = String(name || '').toLowerCase()
  const isLoop = /(idle|walk|run|dying|flying|fainting|nokz|dance|sing|loop)/.test(lower)

  let m = name.match(/^attack([0-9a-z]+)_(angry|front|back|lance|sling)(?:_(front|back|fire|ice|floor))?$/i)
  if (m) {
    const idx = m[1].toUpperCase()
    const tags = [m[2], m[3]].filter(Boolean).map(t => {
      const tl = t.toLowerCase()
      if (tl === 'front') return '正'
      if (tl === 'back') return '背'
      if (tl === 'fire') return '火'
      if (tl === 'ice') return '冰'
      if (tl === 'floor') return '地面'
      if (tl === 'lance') return '长矛'
      if (tl === 'sling') return '投石'
      if (tl === 'angry') return '狂怒'
      return t
    })
    return { anim: name, label: `普攻 ${idx}（${tags.join('/')}）`, group: 'combat', loop: false }
  }

  m = name.match(/^attack_(lance|sling)_(front|back)$/i)
  if (m) {
    const weapon = m[1].toLowerCase() === 'lance' ? '长矛' : '投石'
    const dir = m[2].toLowerCase() === 'front' ? '正' : '背'
    return { anim: name, label: `${weapon}攻击（${dir}）`, group: 'combat', loop: false }
  }

  m = name.match(/^skill(\d+)_([0-9a-z]+)$/i)
  if (m) {
    const suffix = m[2].toLowerCase()
    const suffixLabel = suffix === 'front' ? '（正）' : (suffix === 'back' ? '（背）' : ` - ${m[2].toUpperCase()}`)
    return { anim: name, label: `技能 ${m[1]}${suffixLabel}`, group: 'combat', loop: false }
  }

  m = name.match(/^spec_dance_(\d+)$/i)
  if (m) return { anim: name, label: `专属：舞蹈 ${m[1]}`, group: 'camp', loop: true }

  m = name.match(/^spec_sing(\d+)$/i)
  if (m) return { anim: name, label: `专属：歌唱 ${m[1]}`, group: 'camp', loop: true }

  if (lower.startsWith('spec_') || lower.startsWith('emo_') || lower.startsWith('birth_')) {
    const short = name.replace(/^(spec|emo)_/i, '')
    return { anim: name, label: `专属：${short}`, group: 'camp', loop: isLoop }
  }

  if (/^(attack|zattack|skill|hurt|die|win|block)/.test(lower)) {
    return { anim: name, label: name, group: 'combat', loop: isLoop }
  }
  if (/^(idle|walk|run|jump)/.test(lower)) {
    return { anim: name, label: name, group: 'basic', loop: isLoop }
  }

  return { anim: name, label: name, group: 'camp', loop: isLoop }
}

/**
 * 构建角色动态模型的快捷按钮（最多 5 个高频项）与完整分组列表。
 * @param {string[]} animNames 骨架实际拥有的动画名列表
 */
export function buildHeroSpineActions(animNames) {
  const unique = [...new Set((animNames || []).filter(Boolean))]
  const set = new Set(unique)
  const pick = (...names) => names.find(n => set.has(n)) || ''

  const defaultIdle = pick('idle_front', 'idle', 'idle_floor_front', 'wait', 'win_idle') || unique[0] || ''
  const winIdle = pick('win_idle') || defaultIdle

  const quick = []
  const pushQuick = (key, label, anim, loop, returnTo) => {
    if (!anim) return
    quick.push({ key, label, anim, loop, returnTo })
  }

  pushQuick('idle', '待机', defaultIdle, true, defaultIdle)
  pushQuick('walk', '行走', pick('walk_front', 'run_front', 'walk'), true, defaultIdle)
  pushQuick('attack', '攻击', pick('attack1_front', 'attackA_front', 'attack2_front', 'attack_front', 'attack_lance_front', 'attack_sling_front', 'attack_sp'), false, defaultIdle)
  pushQuick('skill', '技能', pick('skill1', 'skill1_front', 'skill1_all', 'skill1_1', 'skill2', 'skill2_front', 'skill_1', 'attack_sp'), false, defaultIdle)
  pushQuick('win', '胜利', pick('skill_win', 'win'), false, winIdle)
  // 若缺少技能或胜利（魔物/宠物骨骼多无胜利演出），依次用受击、阵亡补足快捷栏
  if (quick.length < 5) {
    pushQuick('hurt', '受击', pick('hurt_front', 'hurt', 'hurt_floor_front', 'hit_front'), false, defaultIdle)
  }
  if (quick.length < 5) {
    pushQuick('die', '阵亡', pick('die', 'die_front', 'die_floor', 'all_die'), false, defaultIdle)
  }

  const buckets = { basic: [], combat: [], camp: [] }
  for (const name of unique) {
    const info = describeSpineAnimation(name)
    const isWinOnce = name === 'win' || name === 'skill_win' || name === 'win_start'
    buckets[info.group].push({
      key: `anim:${name}`,
      anim: name,
      label: info.label,
      loop: info.loop,
      pauseMs: info.pauseMs || 0,
      returnTo: info.loop ? name : (isWinOnce ? winIdle : defaultIdle)
    })
  }

  const groups = GROUP_META
    .map(g => ({ key: g.key, title: g.title, items: buckets[g.key] }))
    .filter(g => g.items.length > 0)

  return {
    defaultIdle,
    totalCount: unique.length,
    quick,
    groups
  }
}
