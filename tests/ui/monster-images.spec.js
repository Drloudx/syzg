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

test('handbook and special summon images load from their shared resources', async ({ page }, testInfo) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const cases = [
    ['055', '/images/PicHandBookPanel_Atlas/colect_mon_055.webp'],
    ['Mon055StoneMon', '/images/model-previews/obj_mon055.webp'],
    ['069_jianci', '/images/model-previews/obj_mon069__smallfront.webp'],
    ['056_5_shd', '/images/model-previews/fig_02a1__010.webp'],
    ['003SummonMon', '/images/Common_ItemIcon/item_10043.webp'],
    ['013_baby', '/images/PicHandBookPanel_Atlas/colect_mon_013_s.webp']
  ]
  for (const [id, file] of cases) {
    await page.goto(`/#/monsters?id=${id}`)
    const portrait = page.locator('.portrait-img')
    await expect(portrait).toBeVisible()
    await expect(portrait).toHaveAttribute('src', new RegExp(file.replaceAll('.', '\\.')))
    await expect.poll(() => portrait.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
    if (['Mon055StoneMon', '069_jianci', '003SummonMon'].includes(id)) {
      await page.locator('.portrait-section').screenshot({ path: testInfo.outputPath(`${id}.png`) })
    }
  }
  expect(errors).toEqual([])
})
