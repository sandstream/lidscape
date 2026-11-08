import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from '@playwright/test'
import { useLocalModules } from './browser.test-support.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const url = 'http://127.0.0.1:5189/'

async function waitForServer() {
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Lidscape test server did not start')
}

test('the browser can switch views, fold the map, zoom, and open the city guide', { timeout: 120000 }, async () => {
  const server = spawn('python3', ['tools/serve.py', '5189'], { cwd: root, stdio: 'ignore' })
  let browser
  try {
    await waitForServer()
    console.log('main browser test: local server ready')
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    console.log('main browser test: Chromium launched')
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    const errors = []
    page.on('pageerror', (error) => { errors.push(error.message); console.error('main browser page error:', error.message) })
    page.on('console', (message) => { if (message.type() === 'error') console.error('main browser console error:', message.text()) })
    page.on('requestfailed', (request) => console.error('main browser request failed:', request.url(), request.failure()?.errorText))
    await page.addInitScript(() => {
      window.__openedLinks = []
      window.__TAURI__ = {
        core: { invoke: async (name, args) => {
          if (name === 'open_link') window.__openedLinks.push(args.url)
          return null
        } },
      }
      window.WebSocket = class {
        constructor() { window.__lidSocket = this }
        sendAngle(angle) { this.onmessage({ data: JSON.stringify({ angle }) }) }
      }
    })
    await useLocalModules(page)
    await page.goto(`${url}?view=map&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    console.log('main browser test: document loaded')
    await page.waitForFunction(() => window.lidscape?.worldMap)
    console.log('main browser test: Lidscape ready')
    if (await page.locator('#howto').evaluate((dialog) => dialog.open)) await page.locator('#howto button').click()
    assert.equal(await page.locator('#map-info').isVisible(), true)
    assert.equal(await page.locator('#camera-btn').isVisible(), false)
    assert.equal(await page.locator('#lights-btn').isVisible(), false)
    await page.locator('#map-zoom-in').click()
    await page.waitForFunction(() => document.getElementById('map-zoom-level').textContent === '150 %')
    await page.evaluate(() => { window.__lidSocket.onopen(); window.__lidSocket.sendAngle(15) })
    await page.waitForFunction(() => window.lidscape.worldMap.leftPage.rotation.y > 1.4)
    await page.evaluate(() => window.__lidSocket.sendAngle(105))
    await page.waitForFunction(() => Math.abs(window.lidscape.worldMap.leftPage.rotation.y) < 0.01)
    await page.locator('#map-info a').click()
    assert.deepEqual(await page.evaluate(() => window.__openedLinks), ['https://github.com/sandstream/lidscape/blob/main/CONTRIBUTING.md'])
    await page.locator('#map-cities button').first().click()
    await page.waitForFunction(() => !document.body.classList.contains('map-view'), null, { timeout: 5000 })
    assert.equal(await page.locator('#lights-btn').isVisible(), true)
    assert.equal(await page.locator('#camera-btn').isVisible(), true)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    server.kill()
  }
})

test('changing a setting keeps the book as open as it was', { timeout: 120000 }, async () => {
  const server = spawn('python3', ['tools/serve.py', '5189'], { cwd: root, stdio: 'ignore' })
  let browser
  try {
    await waitForServer()
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {
        constructor() { window.__lidSocket = this }
        sendAngle(angle) { this.onmessage({ data: JSON.stringify({ angle }) }) }
      }
    })
    await useLocalModules(page)
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await page.evaluate(() => { window.__lidSocket.onopen(); window.__lidSocket.sendAngle(105) })
    await page.waitForFunction(() => window.lidscape.progress() > 0.99)
    await Promise.all([page.waitForURL(/variant=christmas/), page.locator('#variant').selectOption('christmas')])
    await page.waitForFunction(() => window.lidscape?.progress)
    // Before the sensor answers again, the book must not fall back to almost closed.
    assert.ok(await page.evaluate(() => window.lidscape.progress()) > 0.99)
  } finally {
    await browser?.close()
    server.kill()
  }
})

test('a setting change shows the last frame and menu until the new scene draws', { timeout: 120000 }, async () => {
  const server = spawn('python3', ['tools/serve.py', '5189'], { cwd: root, stdio: 'ignore' })
  let browser
  try {
    await waitForServer()
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      // Building the scene blocks the page, so the last frame must be on screen
      // before main.js starts. Its first WebGL call marks that start.
      new MutationObserver((records, observer) => {
        const image = document.getElementById('still')
        if (!image) return
        observer.disconnect()
        image.decode().then(() => requestAnimationFrame(() => setTimeout(() => { window.__stillPainted = true })))
      }).observe(document, { childList: true, subtree: true })
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (...args) {
        window.__stillAtStart ??= document.getElementById('still') ? Boolean(window.__stillPainted) : 'none'
        return getContext.apply(this, args)
      }
    })
    await useLocalModules(page)
    // Slow the scene code after the reload, as a slow Mac or network would.
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if (loads++ === 1) await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.continue()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit' }), page.locator('#variant').selectOption('christmas')])

    await page.waitForSelector('#still')
    const during = await page.evaluate(() => {
      const copy = document.getElementById('still-hud').shadowRoot
      const image = document.getElementById('still')
      return {
        ready: Boolean(window.lidscape?.progress),
        imageLoaded: image.complete && image.naturalWidth > 0,
        imageCovers: image.getBoundingClientRect().width === innerWidth && image.getBoundingClientRect().height === innerHeight,
        copyVariant: copy.getElementById('variant').value,
        copyThemes: copy.getElementById('theme').options.length,
        copyVisible: copy.getElementById('hud').getBoundingClientRect().height > 100,
        realHud: getComputedStyle(document.getElementById('hud')).visibility,
      }
    })
    assert.deepEqual(during, { ready: false, imageLoaded: true, imageCovers: true, copyVariant: 'christmas', copyThemes: during.copyThemes, copyVisible: true, realHud: 'hidden' })
    assert.ok(during.copyThemes > 1)

    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('still') && !document.getElementById('still-hud'))
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('hud')).visibility), 'visible')
    assert.equal(await page.locator('#variant').inputValue(), 'christmas')

    // Without a slow network, the frame must still reach the screen before the
    // new page starts to build its scene.
    await Promise.all([page.waitForURL(/theme=monet/), page.locator('#theme').selectOption('monet')])
    await page.waitForFunction(() => window.lidscape?.progress)
    assert.equal(await page.evaluate(() => window.__stillAtStart), true)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    server.kill()
  }
})

test('on a phone the menus fold into one button and the tilt steers the book', { timeout: 120000 }, async () => {
  const server = spawn('python3', ['tools/serve.py', '5189'], { cwd: root, stdio: 'ignore' })
  let browser
  try {
    await waitForServer()
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const context = await browser.newContext({ ...devices['iPhone 15 Pro Max'] })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper'])) } catch {}
      window.WebSocket = class { constructor() {} close() {} }
      window.DeviceOrientationEvent.requestPermission = async () => 'granted'
    })
    await useLocalModules(page)
    await page.goto(`${url}?city=stockholm&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    // iOS needs a tap for the tilt, so the menu starts open with that button.
    assert.equal(await page.locator('#hud').isVisible(), true)
    await page.locator('#tilt-btn').tap()
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 60, gamma: 0 })))
    await page.waitForFunction(() => window.lidscape.progress() > 0.95)
    assert.equal(await page.locator('#hud').isVisible(), false)
    // The menu fades after four idle seconds on a computer; on a phone it opens solid.
    await page.waitForFunction(() => document.getElementById('hud').classList.contains('idle'), null, { timeout: 10000 })
    await page.locator('#menu-btn').tap()
    assert.equal(await page.locator('#hud').isVisible(), true)
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('hud')).opacity), '1')
    // The same button turns the tilt off and on again.
    assert.equal(await page.locator('#tilt-btn').textContent(), 'Sluta styra med telefonen')
    await page.locator('#tilt-btn').tap()
    assert.equal(await page.locator('#progress').isDisabled(), false)
    assert.equal(await page.locator('#tilt-btn').textContent(), 'Styr med telefonen')
    await page.locator('#tilt-btn').tap()
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 60, gamma: 0 })))
    assert.equal(await page.locator('#progress').isDisabled(), true)
    await page.locator('#menu-btn').tap()
    await page.locator('#menu-btn').tap()
    await page.touchscreen.tap(300, 200)
    assert.equal(await page.locator('#hud').isVisible(), false)
    await page.locator('#map-toggle').tap()
    await page.waitForFunction(() => document.body.classList.contains('map-view'))
    assert.equal(await page.locator('#map-info').isVisible(), false)
    await page.locator('#menu-btn').tap()
    assert.equal(await page.locator('#map-info').isVisible(), true)
    // In the map only fingers move the map: the fold slider is gone and the
    // tilt holds the book open, even with the phone flat.
    assert.equal(await page.locator('#map-progress').isVisible(), false)
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 0, gamma: 0 })))
    await page.waitForTimeout(500)
    assert.ok(await page.evaluate(() => window.lidscape.progress()) > 0.95)
    // Two fingers spreading apart zoom the map in.
    await page.touchscreen.tap(300, 200)
    await page.waitForFunction(() => window.lidscape.flight() === 1, null, { timeout: 20000 })
    const touch = await context.newCDPSession(page)
    const points = (d) => [{ x: 215 - d, y: 400, id: 0 }, { x: 215 + d, y: 400, id: 1 }]
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(20) })
    for (let d = 25; d <= 60; d += 5) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(d) })
      await page.waitForTimeout(40)
    }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForFunction(() => window.lidscape.worldMap.root.scale.x > 2.5, null, { timeout: 10000 })
      .catch(async (error) => { throw new Error(`${error.message}; zoom ${await page.locator('#map-zoom-level').textContent()}`) })
    // Back to the city the map stays open while it shows, and the tilt takes
    // the book over only once the city is back.
    await page.evaluate(() => dispatchEvent(Object.assign(new Event('deviceorientation'), { beta: 30, gamma: 0 })))
    await page.locator('#map-toggle').tap()
    const { lowest, smallest, cardShown } = await page.evaluate(() => new Promise((resolve) => {
      const { city, worldMap } = window.lidscape
      const card = worldMap.cityMarkers.get('stockholm').group
      let lowest = 1
      let smallest = 1
      let cardShown = false
      const watch = () => {
        if (window.lidscape.flight() < 0.5) return resolve({ lowest, smallest, cardShown })
        lowest = Math.min(lowest, window.lidscape.progress())
        if (city.root.visible) smallest = Math.min(smallest, city.root.scale.x)
        cardShown ||= card.visible && city.root.visible
        requestAnimationFrame(watch)
      }
      watch()
    }))
    assert.ok(lowest > 0.95, `the map folded to ${lowest} on the way back`)
    // The city grows out of its own small card on the map, which gives way to it.
    // The pinch left the map zoomed in, so the card is larger than at 100 %.
    assert.ok(smallest < 0.25, `the city started at ${smallest} of its size`)
    assert.equal(cardShown, false)
    await page.waitForFunction(() => window.lidscape.flight() === 0, null, { timeout: 20000 })
    assert.ok(Math.abs(await page.evaluate(() => window.lidscape.city.root.scale.x) - 1) < 1e-6)
    await page.waitForFunction(() => Math.abs(window.lidscape.progress() - 1 / 3) < 0.05)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    server.kill()
  }
})

test('a motif flies to the world map and back without a card of its own', { timeout: 120000 }, async () => {
  const server = spawn('python3', ['tools/serve.py', '5189'], { cwd: root, stdio: 'ignore' })
  let browser
  try {
    await waitForServer()
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => { window.WebSocket = class {} })
    await useLocalModules(page)
    await page.goto(`${url}?city=formula1&progress=1&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.flight)
    if (await page.locator('#howto').evaluate((dialog) => dialog.open)) await page.locator('#howto button').click()
    const groups = await page.locator('#city optgroup').evaluateAll((list) => list.map((g) => [g.label, [...g.children].map((o) => o.value)]))
    assert.deepEqual(groups, [['Städer', ['stockholm']], ['Motiv', ['formula1', 'bricks', 'lantern']]])
    assert.equal(await page.locator('#city').inputValue(), 'formula1')
    await page.locator('#map-toggle').click()
    await page.waitForFunction(() => window.lidscape.flight() === 1)
    assert.equal(await page.locator('#map-toggle .map-toggle-text').textContent(), 'Tillbaka till motivet')
    assert.match(await page.locator('#map-cities').innerText(), /Motiv[\s\S]*Formel 1/)
    await page.locator('#map-cities button', { hasText: 'Formel 1' }).click()
    await page.waitForFunction(() => window.lidscape.flight() === 0)
    assert.equal(await page.evaluate(() => window.lidscape.city.root.scale.x), 1)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    server.kill()
  }
})
