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
  const challenge = new URL(url)
  challenge.searchParams.set('rally', '3')
  const page = await open(devices['iPhone 13'], challenge, () => {
    let seed = 28312, t = 0, next
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async text => { window.copied = text }
    } })
    Object.defineProperty(navigator, 'share', { value: async data => { window.shared = data.url } })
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
  const touch = await page.context().newCDPSession(page)
  const hold = async (selector, frames) => {
    const r = await page.locator(selector).boundingBox()
    const finger = { id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] })
    await step(frames)
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  const until = async selector => {
    const ok = await page.evaluate(selector => {
      for (let i = 0; i < 400; i++) {
        if (document.querySelector(selector)) return true
        window.step()
      }
      return false
    }, selector)
    assert.ok(ok, 'Expected ' + selector)
  }
  await step(9)
  await checkLayout(page, true)
  assert.match(await page.locator('#goal').textContent(), /3 拍/)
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
  // React after 217 ms, then leave the finger down for another 100 ms.
  // The tap should register even when lift is past the contact window.
  await step(13)
  await hold('#drive', 6)
  await step(16)
  assert.equal(await page.locator('#rally').textContent(), '3')
  console.log('PASS: portrait touch serve, AI return and tap to hit')
  await until('#goal.achieved')
  await until('#watch:not([hidden])')
  const best = await page.locator('#rally').textContent()
  await tap('#pause')
  await tap('#share')
  const shot = () => page.locator('#code').getAttribute('src')
  const code = await shot()
  assert.ok(code.startsWith('data:image/png;base64,'))
  assert.ok(await page.evaluate(() => !window.shared && !window.copied))
  await tap('#copyLink')
  assert.equal(await page.evaluate(() => window.copied), 'https://nutllwhy.github.io/centre-court/?rally=' + best)
  await tap('#qrMode')
  assert.notEqual(await shot(), code)
  await tap('#sendLink')
  assert.equal(await page.evaluate(() => window.shared), 'https://nutllwhy.github.io/centre-court/')
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('#invite').isHidden())
  assert.ok(await page.locator('#modal').isVisible())
  await tap('#audioChoice')
  await tap('[data-level="-1"]')
  await page.reload()
  await step(6)
  await tap('#pause')
  assert.equal(await page.locator('#personalBest').textContent(), '本机最长回合  ' + best + ' 拍')
  assert.match(await page.locator('#audioChoice').textContent(), /关/)
  assert.equal(await page.locator('[data-level="-1"]').getAttribute('aria-pressed'), 'true')
  await tap('#resume')
  console.log('PASS: challenge, separate link and QR choices, stored record and preferences')

  await tap('#quick')
  await tap('#practice')
  await step(2)
  assert.ok(await page.locator('#goal').isHidden())
  for (let n = 1; n <= 3; n++) {
    await until('#touch.green')
    await step(12)
    await tap(n === 3 ? '#chop' : '#drive')
    await until('#marks b.hit:nth-child(' + n + ')')
  }
  await until('#drive.wide:not(.muted)')
  assert.equal(await page.locator('#hName').textContent(), '开始比赛')
  await tap('#drive')
  await step(3)
  assert.equal(await page.locator('#format').textContent(), '单局快打')
  assert.equal(await page.locator('#rally').textContent(), '0')
  assert.ok(await page.locator('#goal').isVisible())
  assert.ok(await page.locator('#goal.achieved').count() === 0)
  console.log('PASS: three warm-up returns including a slice, fresh quick match and reset challenge')

  await tap('#drive')
  await step(15)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await step(70)
  assert.ok(await page.locator('#modal').isVisible())
  await tap('#resume')
  await step(3)
  assert.equal(await page.locator('#hName').textContent(), '抛球')
  await tap('#drive')
  await step(12)
  await tap('#drive')
  await step(24)
  assert.match(await page.locator('#banner').textContent(), /早/)
  await tap('#drive')
  await step(3)
  assert.equal(await page.locator('#hName').textContent(), '二发')
  await hold('#drive', 36)
  await step(12)
  assert.match(await page.locator('#banner').textContent(), /Perfect/)
  assert.equal(await page.locator('#rally').textContent(), '1')
  await page.close()
  console.log('PASS: safe interruption, early fault, skipping the wait and hold-release serve')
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
  await disguised.reload()
  await disguised.locator('#practice').tap()
  assert.ok(await disguised.locator('#drive').isVisible())
  await disguised.locator('#warmBoard').waitFor({ state: 'visible', timeout: 2500 })
  await disguised.close()
  console.log('PASS: first finger tap switches an incorrectly detected browser')

  const quick = new URL(url)
  quick.searchParams.set('quick', '1')
  quick.searchParams.set('rally', 'invalid')
  const restricted = await open({ ...devices['iPhone 13'], viewport: { width: 320, height: 480 } }, quick, () => {
    Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('Storage disabled') } })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  assert.equal(await restricted.locator('#quick').getAttribute('aria-pressed'), 'true')
  assert.ok(await restricted.locator('#goal').isHidden())
  const hint = await restricted.locator('#msg').boundingBox()
  const button = await restricted.locator('#drive').boundingBox()
  assert.ok(hint.y + hint.height < button.y)
  await restricted.locator('#pause').tap()
  await restricted.locator('#audioChoice').tap()
  await restricted.evaluate(() => {
    HTMLCanvasElement.prototype.toDataURL = () => { throw new Error('Export disabled') }
  })
  await restricted.locator('#share').tap()
  assert.ok(await restricted.locator('#code').isHidden())
  await restricted.locator('#copyLink').tap()
  assert.equal(await restricted.locator('#manualCopy').inputValue(), 'https://nutllwhy.github.io/centre-court/?quick=1')
  await restricted.close()
  assert.deepEqual(errors, [])
  console.log('PASS: small viewport, invalid challenge, storage unavailable and manual link fallback')
} finally {
  await browser.close()
}
