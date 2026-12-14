/**
 * 立绘展板纯背景氛围配置（仅作用于立绘背后的羊皮纸舞台空间，不触碰立绘本体）
 */

export const PORTRAIT_AURA_PRESETS = {
  water: {
    glowCore: 'rgba(66, 152, 204, 0.10)',
    glowMid: 'rgba(104, 186, 224, 0.035)',
    colorA: 'rgba(56, 156, 206, 0.44)',
    colorB: 'rgba(136, 208, 240, 0.52)',
    accent: 'rgba(255, 255, 255, 0.72)',
    shape: 'bubble',
    count: 11,
    riseSpeed: 14,
    driftX: 5,
    swayAmp: 8,
    minSize: 3.0,
    maxSize: 7.0
  },
  fire: {
    glowCore: 'rgba(224, 112, 54, 0.09)',
    glowMid: 'rgba(242, 166, 78, 0.032)',
    colorA: 'rgba(236, 112, 58, 0.46)',
    colorB: 'rgba(248, 168, 72, 0.52)',
    accent: 'rgba(255, 242, 192, 0.78)',
    shape: 'flame',
    count: 11,
    riseSpeed: 17,
    driftX: 4,
    swayAmp: 7,
    minSize: 3.8,
    maxSize: 6.8
  },
  wind: {
    glowCore: 'rgba(72, 168, 114, 0.09)',
    glowMid: 'rgba(136, 206, 148, 0.032)',
    colorA: 'rgba(84, 174, 116, 0.46)',
    colorB: 'rgba(146, 204, 118, 0.50)',
    accent: 'rgba(236, 250, 224, 0.74)',
    shape: 'leaf',
    count: 11,
    riseSpeed: 11,
    driftX: 20,
    swayAmp: 9,
    minSize: 4.2,
    maxSize: 7.2
  },
  ground: {
    glowCore: 'rgba(186, 134, 58, 0.095)',
    glowMid: 'rgba(218, 178, 102, 0.035)',
    colorA: 'rgba(154, 114, 62, 0.44)',
    colorB: 'rgba(202, 162, 96, 0.48)',
    accent: 'rgba(232, 204, 148, 0.42)',
    shape: 'sand',
    count: 18,
    riseSpeed: 7,
    driftX: 16,
    swayAmp: 6,
    minSize: 1.2,
    maxSize: 2.5
  },
  default: {
    glowCore: 'rgba(186, 148, 86, 0.09)',
    glowMid: 'rgba(218, 188, 132, 0.035)',
    colorA: 'rgba(168, 128, 64, 0.44)',
    colorB: 'rgba(222, 188, 116, 0.54)',
    accent: 'rgba(255, 248, 224, 0.76)',
    shape: 'sparkle',
    count: 10,
    riseSpeed: 11,
    driftX: 3,
    swayAmp: 5,
    minSize: 3.4,
    maxSize: 6.6
  }
}

export function normalizeAuraElement(element) {
  if (!element) return 'default'
  const raw = String(element).trim().toLowerCase()
  if (raw === 'water' || raw === '水' || raw === '1') return 'water'
  if (raw === 'fire' || raw === '火' || raw === '2') return 'fire'
  if (raw === 'wind' || raw === '风' || raw === '3') return 'wind'
  if (raw === 'ground' || raw === 'earth' || raw === '地' || raw === '4') return 'ground'
  return 'default'
}

export function getPortraitAuraPreset(element) {
  return PORTRAIT_AURA_PRESETS[normalizeAuraElement(element)] || PORTRAIT_AURA_PRESETS.default
}

/**
 * 生成确定性背景粒子种子（偏向分布于舞台全宽并避开极端边缘）
 */
export function createAuraParticles(preset) {
  const count = preset?.count || 14
  const minSize = preset?.minSize || 2.2
  const maxSize = preset?.maxSize || 5.4
  let s = 48271
  const rand = () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
  const items = []
  for (let i = 0; i < count; i++) {
    items.push({
      xNorm: 0.05 + rand() * 0.9,
      yNorm: rand(),
      size: minSize + rand() * (maxSize - minSize),
      speedMul: 0.65 + rand() * 0.72,
      phase: rand() * Math.PI * 2,
      twinkleSpeed: 1.1 + rand() * 1.1,
      useAltColor: rand() > 0.48,
      rot: rand() * Math.PI * 2,
      rotSpeed: (rand() - 0.5) * 0.9
    })
  }
  return items
}
