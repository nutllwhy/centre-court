import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.argv[2] || new URL('../docs/index.html', import.meta.url).href
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    offline: url.startsWith('file:'),
  })
  const errors = [], requests = []
  page.on('pageerror', error => errors.push(String(error)))
  page.on('request', r => {
    if (r.resourceType() !== 'document' && !r.url().startsWith('data:')) requests.push(r.url())
  })

  // Keep shot timing independent of the test machine's rendering speed.
  await page.addInitScript(() => {
    let seed = 28312, t = 0, next
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    window.requestAnimationFrame = fn => { next = fn; return 1 }
    Object.defineProperty(performance, 'now', { value: () => t })
    window.step = (count = 1) => {
      for (let i = 0; i < count; i++) next(t += 1000 / 60)
    }
  })
  const response = await page.goto(url)
  if (!url.startsWith('file:')) assert.equal(response.status(), 200)
  assert.deepEqual(errors, [])
  const step = count => page.evaluate(n => window.step(n), count)
  const waitFor = async selector => {
    const found = await page.evaluate(selector => {
      for (let i = 0; i < 300; i++) {
        if (document.querySelector(selector)) return true
        window.step()
      }
      return false
    }, selector)
    assert.ok(found, 'Timed out waiting for ' + selector)
  }
  const rally = async () => Number(await page.locator('#rally').textContent())
  await step(9)
  assert.ok(await page.locator('#wait').isHidden())
  await page.keyboard.press('Space')
  await step(36)
  await page.keyboard.press('Space')
  await step(8)
  assert.match(await page.locator('#banner').textContent(), /Perfect/i)
  assert.equal(await rally(), 1)
  await page.evaluate(() => {
    for (let i = 0; i < 180 && Number(document.querySelector('#rally').textContent) < 2; i++) window.step()
  })
  assert.equal(await rally(), 2)
  await page.mouse.move(580, 300)
  await page.mouse.down()
  await waitFor('#power.go:not([hidden])')
  await step(8)
  await page.mouse.up()
  // Allow 400 ms from the first green cue to physical contact, plus one frame.
  await step(17)
  assert.equal(await rally(), 3)

  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#modal').isVisible())
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#modal').isHidden())
  await waitFor('#watch:not([hidden])')
  await page.keyboard.press('r')
  await step(16)
  assert.ok(await page.locator('#film').isVisible())
  await page.keyboard.press('Space')
  await step(2)
  assert.ok(await page.locator('#film').isHidden())
  assert.deepEqual(errors, [])
  assert.deepEqual(requests, [])
  console.log('PASS: serve, AI return, drive, pause, replay and no external assets')
} finally {
  await browser.close()
}
