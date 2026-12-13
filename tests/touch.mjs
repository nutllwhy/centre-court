import assert from 'node:assert/strict'
import { chromium, devices } from 'playwright-core'

const url = new URL(process.argv[2] || '../docs/index.html', import.meta.url)
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []

async function open(options, target = url, init) {
  const page = await browser.newPage({
    ...options,
    offline: target.protocol === 'file:',
  })
  page.on('pageerror', e => errors.push(String(e)))
  if (init) await page.addInitScript(init)
  const response = await page.goto(target.href, { timeout: 60000 })
  if (target.protocol !== 'file:') assert.equal(response.status(), 200)
  assert.ok(await page.locator('#wait').isHidden(), 'Game did not start')
  return page
}

async function checkLayout(page, touch) {
  assert.equal(await page.locator('#drive').isVisible(), touch, 'Touch serve button')
  assert.equal(await page.locator('#stick').isVisible(), touch, 'Thumbstick')
  assert.equal(await page.locator('#prompt').isVisible(), !touch, 'Space key prompt')
  if (touch) {
    assert.equal(await page.locator('#hName').textContent(), '抛球')
    assert.ok(await page.evaluate(() => {
      const r = document.querySelector('#drive').getBoundingClientRect()
      return r.bottom <= innerHeight && r.right <= innerWidth &&
        !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#drive')
    }), 'Serve button must be on screen and tappable')
  }
}

// Only control the clock and random seed. Exercise the public UI with touch
// events, without using internal game state or the development hash.
async function rally() {
  const page = await open(devices['iPhone 13'], url, () => {
    let seed = 28312, t = 0, next
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    window.requestAnimationFrame = fn => { next = fn; return 1 }
    Object.defineProperty(performance, 'now', { value: () => t })
    window.step = (count = 1) => {
      for (let i = 0; i < count; i++) next(t += 1000 / 60)
    }
  })
  const step = n => page.evaluate(n => window.step(n), n)
  const tap = async selector => {
    const r = await page.locator(selector).boundingBox()
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2)
  }
  const until = async selector => {
    const ok = await page.evaluate(selector => {
      for (let i = 0; i < 200; i++) {
        if (document.querySelector(selector)) return true
        window.step()
      }
      return false
    }, selector)
    assert.ok(ok, 'Expected ' + selector)
  }
  await step(9)
  await checkLayout(page, true)
  await tap('#drive')
  await step(36)
  assert.equal(await page.locator('#hName').textContent(), '发球')
  assert.ok(await page.locator('#timing').isVisible())
  await tap('#drive')
  await step(10)
  assert.match(await page.locator('#banner').textContent(), /Perfect/)
  assert.equal(await page.locator('#rally').textContent(), '1')
  await until('#drive:not(.muted)')
  assert.equal(await page.locator('#rally').textContent(), '2')
  await until('#touch.green')
  await step(5)
  await tap('#drive')
  await step(16)
  assert.equal(await page.locator('#rally').textContent(), '3')
  await page.close()
  console.log('PASS: portrait touch serve, AI return and tap to hit')
}

try {
  await rally()
  const landscape = await open(devices['Pixel 7 landscape'])
  await checkLayout(landscape, true)
  const press = selector => landscape.locator(selector).tap({ timeout: 5000 })
  await press('#pause')
  await press('[data-mode="keyboard"]')
  await press('#resume')
  await checkLayout(landscape, false)
  await landscape.reload()
  await checkLayout(landscape, false)
  await press('#pause')
  await press('[data-mode="auto"]')
  await press('#resume')
  await checkLayout(landscape, true)
  await landscape.close()
  console.log('PASS: landscape touch, manual override, reload and return to automatic')

  const narrow = await open({ viewport: { width: 390, height: 664 } })
  await checkLayout(narrow, false)
  const forced = new URL(url)
  forced.searchParams.set('input', 'touch')
  await narrow.goto(forced.href, { timeout: 60000 })
  await checkLayout(narrow, true)
  await narrow.close()
  console.log('PASS: narrow desktop and forced touch link')

  const disguised = await open({ hasTouch: true }, url, () => {
    const media = window.matchMedia.bind(window)
    window.matchMedia = q => media(q.includes('pointer: coarse') ? 'not all' : q)
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 })
  })
  await checkLayout(disguised, false)
  await disguised.touchscreen.tap(400, 350)
  await checkLayout(disguised, true)
  await disguised.close()
  assert.deepEqual(errors, [])
  console.log('PASS: first finger tap switches an incorrectly detected browser')
} finally {
  await browser.close()
}
