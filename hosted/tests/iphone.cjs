// Run with Playwright and WebKit installed, against the local preview or a built site.
// All workspace reads use the fixture and no writes reach the site.
const assert = require('node:assert/strict')
const { webkit, devices } = require('playwright')
const data = structuredClone(require('../db/initial.json'))
data.beans[0].cost = 440
data.beans[1].name = '衣索比亞特別長的名稱 水洗微批次'
data.labels = [{id:'old-label', bean:data.beans[0], date:'2026-11-01', saved:'2026-11-02'}]

async function check() {
  const browser = await webkit.launch()
  try {
    const page = await browser.newPage(devices['iPhone 14 Pro'])
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const writes = []
    await page.route('**/api/workspace*', route => {
      if (route.request().method() === 'GET') return route.fulfill({json:{revision:1, data}})
      writes.push(route.request().method())
      return route.abort()
    })
    await page.addInitScript(() => {
      window.shared = []
      Object.defineProperty(navigator, 'canShare', {value:() => true})
      Object.defineProperty(navigator, 'share', {value:async ({files}) => {
        window.shared.push(files[0].type)
      }})
    })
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
    assert.equal(await page.locator('[data-action=save-label]').count(), 0)
    await close()
    await row.locator('.amount:visible').click()
    await page.locator('dialog.price-dialog').waitFor()
    await close()
    const click = action => page.locator(`[data-action="${action}"]:visible`).first().click()
    async function download(action, extension) {
      const [file] = await Promise.all([page.waitForEvent('download'), click(action)])
      assert.ok(file.suggestedFilename().endsWith(extension))
      assert.equal(await file.failure(), null)
    }
    await page.locator('nav a[href="#labels"]').click()
    await page.locator('.layout summary').click()
    assert.equal(await page.locator('[data-dim=gapY]').inputValue(), '1.6')
    assert.match(await page.locator('#stock-summary').textContent(), /上 10.3 \/ 下 8.9/)
    const preset = page.locator('#preset')
    assert.deepEqual(await preset.locator('option:enabled').evaluateAll(opts => opts.map(o => o.value)), ['top', 'bottom'])
    await preset.selectOption('bottom')
    assert.match(await page.locator('#stock-summary').textContent(), /上 8.9 \/ 下 10.3/)
    await page.locator('[data-dim=top]').fill('9.6')
    await click('language')
    assert.equal(await preset.inputValue(), 'custom')
    assert.equal(await page.locator('[data-dim=top]').inputValue(), '9.6')
    await click('language')
    await download('calibrate', 'L2437-calibration.pdf')
    await click('default-stock')
    assert.equal(await preset.inputValue(), 'top')
    await page.locator('.layout summary').click()
    await page.locator('nav a[href="#beans"]').click()
    await click('make-label')
    await page.locator('#date').fill('2026-12-10')
    await download('png', '.png')
    await download('rotated', '_90.png')
    await click('share-label')
    await page.waitForFunction(() => window.shared.length === 1)
    await click('queue')
    await page.locator('.paper-proof').waitFor()
    assert.equal(await page.locator('[data-action=saved-labels]').count(), 0)
    assert.equal(await page.locator('[data-batch-date]').inputValue(), '2026-12-10')
    assert.equal(await page.locator('[data-qty]').inputValue(), '55')
    if (!await page.locator('#preset').isVisible()) await page.locator('.layout summary').click()
    await page.locator('#preset').selectOption('bottom')
    await download('pdf', '.pdf')
    await click('share-sheet')
    await page.waitForFunction(() => window.shared.length === 2)
    assert.deepEqual(await page.evaluate(() => window.shared), ['image/png', 'application/pdf'])
    assert.deepEqual(writes, [])
    assert.deepEqual(errors, [])
    console.log('WebKit inventory and temporary label checks passed')
  } finally {
    await browser.close()
  }
}

check().catch(error => {
  console.error(error)
  process.exitCode = 1
})
