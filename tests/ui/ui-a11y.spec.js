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

test('UiTabs supports WAI-ARIA aria-selected, roving tabindex, and arrow/Home/End navigation on /runes', async ({ page }) => {
  await page.goto('/#/runes')
  const tablist = page.getByRole('tablist').first()
  const tabs = tablist.getByRole('tab')
  await expect(tabs).toHaveCount(3)

  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(0)).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1')
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'false')
  await expect(tabs.nth(2)).toHaveAttribute('tabindex', '-1')

  await tabs.nth(0).focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toBeFocused()
  await expect(page.locator('.rune-plan-heading')).toBeVisible()

  await page.keyboard.press('End')
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(2)).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(0)).toBeFocused()

  await page.keyboard.press('ArrowLeft')
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(2)).toBeFocused()

  await page.keyboard.press('Home')
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(0)).toBeFocused()
})

test('UiTabs supports keyboard navigation inside hero detail modal', async ({ page }) => {
  await page.goto('/#/heroes?id=hero_019')
  const detail = page.locator('#heroModalScroll')
  await expect(detail).toBeVisible()

  const tablist = detail.locator('.ui-tabs').first()
  const tabs = tablist.getByRole('tab')
  const count = await tabs.count()
  expect(count).toBeGreaterThanOrEqual(2)

  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1')

  await tabs.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toBeFocused()

  await page.keyboard.press('Home')
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).toBeFocused()
})

test('UiSegmentedTabs supports WAI-ARIA aria-selected, roving tabindex, and arrow navigation on /dungeons', async ({ page }) => {
  await page.goto('/#/dungeons')
  const firstDungeon = page.locator('.dungeon-card, .ui-item-card').first()
  await expect(firstDungeon).toBeVisible()
  await firstDungeon.click()

  const specialSectionBtn = page.getByRole('button', { name: /特殊掉落/ })
  await expect(specialSectionBtn).toBeVisible()
  if ((await specialSectionBtn.getAttribute('aria-expanded')) === 'false') {
    await specialSectionBtn.click()
  }
  const segmented = page.locator('.special-drops__tabs .ui-segmented__scroller').first()
  await expect(segmented).toBeVisible()
  const tabs = segmented.getByRole('tab')
  await expect(tabs).toHaveCount(3)

  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'false')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '-1')

  await tabs.first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.nth(1)).toHaveAttribute('tabindex', '0')
  await expect(tabs.nth(1)).toBeFocused()

  await page.keyboard.press('ArrowLeft')
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).toBeFocused()
})

test('UiAccordion, UiFilterPill, and UiSegmentedToggle expose synchronized ARIA states', async ({ page }) => {
  await page.goto('/#/petseggs')
  const accordionBtn = page.locator('.ui-accordion__head').first()
  await expect(accordionBtn).toBeVisible()

  const controlsId = await accordionBtn.getAttribute('aria-controls')
  expect(controlsId).toBeTruthy()
  const region = page.locator(`#${controlsId}`)
  await expect(region).toHaveAttribute('role', 'region')

  const initialExpanded = await accordionBtn.getAttribute('aria-expanded')
  await expect(region).toHaveAttribute('aria-hidden', initialExpanded === 'true' ? 'false' : 'true')

  await accordionBtn.click()
  const toggledExpanded = initialExpanded === 'true' ? 'false' : 'true'
  await expect(accordionBtn).toHaveAttribute('aria-expanded', toggledExpanded)
  await expect(region).toHaveAttribute('aria-hidden', toggledExpanded === 'true' ? 'false' : 'true')

  await page.goto('/#/monster-team')
  const toggleGroup = page.getByRole('group', { name: '通用被动开关' })
  const toggleButtons = toggleGroup.locator('.seg-btn')
  await expect(toggleButtons).toHaveCount(2)
  await expect(toggleButtons.nth(0)).toHaveAttribute('aria-pressed', 'true')
  await expect(toggleButtons.nth(1)).toHaveAttribute('aria-pressed', 'false')

  await toggleButtons.nth(1).click()
  await expect(toggleButtons.nth(0)).toHaveAttribute('aria-pressed', 'false')
  await expect(toggleButtons.nth(1)).toHaveAttribute('aria-pressed', 'true')

  const firstPill = page.locator('.sim-exclude-pill').first()
  await expect(firstPill).toHaveAttribute('aria-pressed', 'false')
  await firstPill.click()
  await expect(firstPill).toHaveAttribute('aria-pressed', 'true')
})
