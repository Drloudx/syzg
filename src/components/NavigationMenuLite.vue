<template>
  <NavigationMenu
    :is-open="isOpen"
    :menu-mode="menuMode"
    :is-desktop="isDesktop"
    :items="liteNavList"
    @close="emit('close')"
  />
</template>

<script setup>
import NavigationMenu from './NavigationMenu.vue'
import { ENABLE_GACHA_SIMULATOR } from '../config/featureFlags.js'

defineProps({
  isOpen: Boolean,
  menuMode: {
    type: String,
    default: 'side'
  },
  isDesktop: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['close'])

/**
 * 精简导航条目。
 *
 * 用于热更/上架版本：只保留最常看的几项，避免导航过长。
 * 条目顺序与完整导航（NavigationMenu.vue）保持一致，便于对照增删；
 * 图标沿用完整导航里的同一批（`/ui/*` 与公共图集）。
 */
const liteNavList = [
  { name: '角色图鉴', path: '/heroes', icon: '/ui/class_icon_s_zs.webp' },
  { name: '伙伴邮件', path: '/partner-mails', icon: '/ui/mail_list_new_task_pt.webp' },
  { name: '魔物图鉴', path: '/pets', icon: '/ui/colect_mon_072.webp' },
  { name: '食谱查询', path: '/recipes', icon: '/ui/item_30047.webp' },
  { name: '魔物收益', path: '/petseggs', icon: '/ui/pet_079.webp' },
  ...(ENABLE_GACHA_SIMULATOR ? [{ name: '模拟招募', path: '/gacha', icon: '/ui/item_20004.webp' }] : []),
  { name: '伤害计算', path: '/damage', icon: '/ui/item_411002.webp' },
  { name: '魔物出战', path: '/monster-team', icon: '/ui/colect_mon_077.webp' },
  { name: '成就查询', path: '/achievement', icon: '/ui/achv_icon_adv.webp' }
]
</script>
