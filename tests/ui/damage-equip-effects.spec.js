import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/home-config*', route => route.fulfill({
    json: {
      ok: true,
      notices: [
        { id: 'off-1', channel: 'official', tier: 'normal', title: 'test', date: '2026-01-01', content: '', showInModal: 0 }
      ]
    }
  }))
  await page.route('**/data/notice.json*', route => route.fulfill({ json: { notices: [] } }))
})

test('/damage supports 幽界薄雾（含4阶2技能减CD）与溃敌/泼溅等装备特技词条结算', async ({ page }) => {
  const errors = []
  page.on('pageerror', err => errors.push(err.message))

  await page.goto('/#/damage')
  await expect(page.locator('.dc-hero-name')).toBeVisible({ timeout: 30_000 })

  const equipGroup = page.locator('.dc-effect-group', { hasText: '装备 / 专属词条特效' })
  await expect(equipGroup).toBeVisible()

  for (const name of ['弱毒', '闪电', '水刃', '疾影', '溃敌', '泼溅', '幽界薄雾']) {
    await expect(equipGroup.locator('.dc-effect-chip-name', { hasText: name })).toBeVisible()
  }

  // 1. 勾选「幽界薄雾」，默认 4 阶满级并缩减 2 技能 CD，切到 3 阶后 CD 恢复原冷缩口径
  const mistWrap = equipGroup.locator('.dc-effect-chip-wrap', { hasText: '幽界薄雾' })
  await mistWrap.locator('.dc-effect-chip-btn').click()
  const tierGroup = mistWrap.getByRole('group', { name: '装备阶数' })
  await expect(tierGroup.getByRole('button', { name: '4阶(满)' })).toHaveAttribute('aria-pressed', 'true')

  const skill2Row = page.locator('.dc-dps-row', { hasText: '浮游烈焰' })
  const cdTextTier4 = await skill2Row.innerText()
  expect(cdTextTier4).toContain('（原')

  await tierGroup.getByRole('button', { name: '3阶' }).click()
  await expect(tierGroup.getByRole('button', { name: '3阶' })).toHaveAttribute('aria-pressed', 'true')
  const cdTextTier3 = await skill2Row.innerText()
  expect(cdTextTier3).not.toContain('（原')

  await tierGroup.getByRole('button', { name: '4阶(满)' }).click()

  // 2. 勾选「溃敌」与「泼溅」，验证单发提示与 DPS 装备特技占比条及独立明细行
  await equipGroup.locator('.dc-effect-chip-btn', { hasText: '溃敌' }).click()
  await equipGroup.locator('.dc-effect-chip-btn', { hasText: '泼溅' }).click()

  await expect(page.locator('.dc-next-normal-note', { hasText: '附带装备触发段' })).toContainText('溃敌')
  await expect(page.locator('.dc-dps-share-legend .is-equip')).toContainText('装备特技')
  await expect(page.locator('.dc-dps-row', { hasText: '溃敌' })).toBeVisible()
  await expect(page.locator('.dc-dps-row', { hasText: '泼溅' })).toBeVisible()

  // 3. 勾选「疾影」，层数切换行落在卡片下方，风格与幽界薄雾/蛇鳞守护者一致
  const quickShadowWrap = equipGroup.locator('.dc-effect-chip-wrap', { hasText: '疾影' })
  await quickShadowWrap.locator('.dc-effect-chip-btn').click()
  const stackGroup = quickShadowWrap.getByRole('group', { name: '叠加层数' })
  await expect(stackGroup.getByRole('button', { name: '4层(满)' })).toHaveAttribute('aria-pressed', 'true')
  await stackGroup.getByRole('button', { name: '2层' }).click()
  await expect(stackGroup.getByRole('button', { name: '2层' })).toHaveAttribute('aria-pressed', 'true')

  // 4. 出战魔物特性选择弹窗展示各魔物特性描述且不显示等级调节控件
  await page.getByRole('button', { name: '选择出战魔物特性' }).click()
  const petCard = page.locator('.dc-mon-pick-card--pet', { hasText: '角布林' })
  await expect(petCard).toBeVisible()
  await expect(petCard.locator('.dc-pet-pick-desc')).toContainText('普通攻击')
  await expect(petCard.locator('select')).toHaveCount(0)
  await page.locator('.ui-modal-overlay.is-teleported .ui-modal-window').last().getByRole('button', { name: '关闭' }).click()

  // 5. 顶部结果卡吸顶宿主、滚动吸顶位置与收起/展开指标开关
  const stickyCard = page.locator('[data-sticky-filter] .dc-result-card')
  await expect(stickyCard).toBeVisible()
  await expect(stickyCard.locator('.dc-result-grid')).toBeVisible()
  await page.locator('.dc-columns').scrollIntoViewIfNeeded()
  const box = await stickyCard.boundingBox()
  expect(box && box.y >= 0 && box.y < 140).toBeTruthy()
  await stickyCard.getByRole('button', { name: /收起指标/ }).click()
  await expect(stickyCard.locator('.dc-result-grid')).toBeHidden()
  await expect(stickyCard.locator('.dc-sticky-collapsed-nums')).toContainText('DPS')
  await stickyCard.getByRole('button', { name: /展开指标/ }).click()
  await expect(stickyCard.locator('.dc-result-grid')).toBeVisible()

  expect(errors).toEqual([])
})
