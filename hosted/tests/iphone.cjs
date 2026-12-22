// Run with Playwright and WebKit installed, against the local preview or a built site.
// All workspace reads use the fixture and no writes reach the site.
const assert = require('node:assert/strict')
const { webkit, devices } = require('playwright')
const data = structuredClone(require('../db/initial.json'))
data.beans[0].cost = 440
data.beans[1].name = '衣索比亞特別長的名稱 水洗微批次'

async function check() {
  const browser = await webkit.launch()
  try {
    const page = await browser.newPage(devices['iPhone 14 Pro'])
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.route('**/api/workspace*', route => route.request().method() === 'GET'
      ? route.fulfill({json:{revision:1, data}})
      : route.abort())
    // A returning browser may have incompatible copies cached at these fixed URLs.
    const legacy = []
    await page.route(/\/static\/(css\/style\.css|js\/(main|beans)\.js)(\?|$)/, route => {
      legacy.push(route.request().url())
      return route.abort()
    })
    await page.goto(process.argv[2] || 'http://127.0.0.1:5173/')
    const row = page.locator('.entry.row').first()
    await row.waitFor()
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(legacy, [])
    for (const width of [320, 375, 390, 393, 430, 600, 650, 768, 1280]) {
      await page.setViewportSize({width, height:750})
      assert.equal(await page.locator('.entry.table-head').isVisible(), width > 650)
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
      const [edit, label] = await row.locator('.bean-tools button').evaluateAll(
        buttons => buttons.map(button => button.getBoundingClientRect().toJSON()))
      assert.equal(edit.y, label.y)
      assert.ok(edit.right <= label.left)
      for (const button of [edit, label]) assert.ok(button.width >= 44 && button.height >= 44)
      if (width <= 650) {
        const info = await row.locator('.bean-info').boundingBox()
        const price = await row.locator('.amount:visible').boundingBox()
        assert.ok(info.x + info.width <= price.x)
        assert.ok((await row.boundingBox()).height < 145)
      }
    }
    await page.setViewportSize({width:393, height:750})
    const name = await row.locator('strong').textContent()
    const close = () => page.locator('dialog [data-action=close]').first().click()
    await row.locator('[data-action=edit]').click()
    assert.equal(await page.locator('dialog [name=name]').inputValue(), name)
    await close()
    await row.locator('[data-action=make-label]').click()
    await page.locator('dialog #label-image[src]').waitFor()
    assert.equal(await page.locator('dialog h3').textContent(), name)
    await close()
    await row.locator('.amount:visible').click()
    await page.locator('dialog.price-dialog').waitFor()
    assert.deepEqual(errors, [])
    console.log('WebKit inventory checks passed')
  } finally {
    await browser.close()
  }
}

check().catch(error => {
  console.error(error)
  process.exitCode = 1
})
