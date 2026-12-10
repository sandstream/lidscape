import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chromium, devices } from '@playwright/test'
import { readFile } from 'node:fs/promises'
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
  let browser
  try {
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
    await useLocalModules(page, { serveFiles: true })
    await page.goto(`${url}?view=map&quality=low&lang=sv&season=none`, { waitUntil: 'domcontentloaded' })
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
    await page.waitForFunction(() => !document.body.classList.contains('map-view'), null, { timeout: 30000 })
    assert.equal(await page.locator('#lights-btn').isVisible(), true)
    assert.equal(await page.locator('#camera-btn').isVisible(), true)
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
  }
})

test('changing a setting keeps the book as open as it was', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {
        constructor() { window.__lidSocket = this }
        sendAngle(angle) { this.onmessage({ data: JSON.stringify({ angle }) }) }
      }
    })
    await useLocalModules(page, { serveFiles: true })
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
  }
})

test('changing language in the map keeps the map menu visible during reload', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => { window.WebSocket = class {} })
    await useLocalModules(page, { serveFiles: true })
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if (loads++ > 0) await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.fallback()
    })
    await page.goto(`${url}?view=map&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.worldMap && document.body.classList.contains('map-view'))
    await Promise.all([page.waitForURL(/lang=en/, { waitUntil: 'commit' }), page.locator('#map-lang').selectOption('en')])
    await page.waitForSelector('#still-hud', { state: 'attached' })
    const copy = await page.evaluate(() => {
      const shadow = document.getElementById('still-hud').shadowRoot
      const map = shadow.getElementById('map-info')
      const toggle = shadow.getElementById('map-toggle')
      const mapStyle = map && getComputedStyle(map)
      const toggleStyle = toggle && getComputedStyle(toggle)
      return {
        mapVisible: Boolean(map && !map.hidden && mapStyle.display !== 'none' && mapStyle.visibility === 'visible' && Number(mapStyle.opacity) > 0 && map.getBoundingClientRect().width > 0),
        cityMenu: Boolean(shadow.getElementById('hud')),
        language: shadow.getElementById('map-lang')?.value,
        toggleText: toggle?.textContent.trim(),
        toggleVisible: Boolean(toggle && toggleStyle.display !== 'none' && toggleStyle.visibility === 'visible' && toggle.getBoundingClientRect().width > 0),
        realToggleHidden: getComputedStyle(document.getElementById('map-toggle')).visibility === 'hidden',
      }
    })
    assert.deepEqual(copy, { mapVisible: true, cityMenu: false, language: 'en', toggleText: 'Tillbaka till staden', toggleVisible: true, realToggleHidden: true })
    await page.waitForFunction(() => window.lidscape?.worldMap && !document.getElementById('still-hud'))
  } finally {
    await browser?.close()
  }
})

test('entering another city keeps the map frame while it loads', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      window.WebSocket = class {
        constructor() { window.__lidSocket = this }
        sendAngle(angle) { this.onmessage({ data: JSON.stringify({ angle }) }) }
      }
    })
    await useLocalModules(page, { serveFiles: true })
    await page.route('**/src/cities/index.js', (route) => route.fulfill({
      contentType: 'text/javascript',
      body: "import { stockholm } from './stockholm.js'; export const CITIES = [stockholm, { ...stockholm, id: 'testcity', name: 'Test City' }]; export function findCity(id) { return CITIES.find((c) => c.id === id) ?? CITIES[0] }",
    }))
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if (loads++ > 0) await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.fallback()
    })
    await page.goto(`${url}?view=map&city=stockholm&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.worldMap && document.body.classList.contains('map-view'))
    if (await page.locator('#howto').evaluate((dialog) => dialog.open)) await page.locator('#howto button').click()
    await page.evaluate(() => { window.__lidSocket.onopen(); window.__lidSocket.sendAngle(70) })
    await page.waitForFunction(() => window.lidscape.progress() < 0.45)
    const before = await page.evaluate(() => window.lidscape.progress())
    await Promise.all([page.waitForURL(/city=testcity/, { waitUntil: 'commit' }), page.locator('#map-cities button').nth(1).click()])
    await page.waitForSelector('#still', { timeout: 5000 })
    const visibleMap = await page.evaluate(() => {
      const map = document.getElementById('still-hud')?.shadowRoot?.getElementById('map-info')
      const style = map && getComputedStyle(map)
      return Boolean(map && !map.hidden && style.display !== 'none' && style.visibility === 'visible' && Number(style.opacity) > 0 && map.getBoundingClientRect().width > 0)
    })
    assert.equal(visibleMap, true)
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('still'))
    assert.ok(Math.abs((await page.evaluate(() => window.lidscape.progress())) - before) < 0.1)
  } finally {
    await browser?.close()
  }
})

test('a paused animation frame does not prevent the app from starting after a setting change', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
      if (sessionStorage.getItem('lidscape.still')) window.requestAnimationFrame = () => 0
    })
    await useLocalModules(page, { serveFiles: true })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/), page.locator('#variant').selectOption('christmas')])
    await page.waitForFunction(() => window.lidscape?.progress, null, { timeout: 15000, polling: 100 })
    assert.equal(await page.evaluate(() => document.getElementById('variant').value), 'christmas')
  } finally {
    await browser?.close()
  }
})

test('a setting still changes if the previous frame cannot be captured', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
      HTMLCanvasElement.prototype.toDataURL = () => { throw new DOMException('Capture blocked', 'SecurityError') }
    })
    await useLocalModules(page, { serveFiles: true })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit', timeout: 5000 }), page.locator('#variant').selectOption('christmas')])
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('still-hud'))
    assert.equal(await page.locator('#variant').inputValue(), 'christmas')
  } finally {
    await browser?.close()
  }
})

test('a failed module load shows a retry action after a setting change', { timeout: 180000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
    })
    await useLocalModules(page, { serveFiles: true })
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if ([2, 4].includes(++loads)) return route.abort('failed')
      return route.fallback()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit' }), page.locator('#variant').selectOption('christmas')])
    const error = page.getByRole('alert')
    await error.waitFor({ timeout: 5000 })
    assert.match(await error.textContent(), /kunde inte laddas/i)
    assert.equal(await page.locator('#still-hud').count(), 0)
    assert.equal(await page.locator('#reload-status').count(), 0)
    assert.equal(await page.locator('#still').isVisible(), true)
    assert.equal(await page.locator('#about-btn').isVisible(), false)
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Försök igen')
    await page.keyboard.press('Tab')
    assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'about-btn')
    await page.getByRole('button', { name: 'Försök igen' }).click()
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('still-hud'), null, { timeout: 60000 })
    assert.equal(await page.locator('#variant').inputValue(), 'christmas')

    // The first load has no saved frame. It still needs a useful error and retry.
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=en`, { waitUntil: 'domcontentloaded' })
    await error.waitFor({ timeout: 5000 })
    assert.match(await error.textContent(), /could not load/i)
    await page.getByRole('button', { name: 'Try again' }).click()
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('load-error'), null, { timeout: 60000 })
  } finally {
    await browser?.close()
  }
})

test('a module initialization error shows a retry action', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
    })
    await useLocalModules(page, { serveFiles: true })
    let loads = 0
    await page.route('**/src/city.js', (route) => {
      if (++loads === 2) return route.fulfill({ contentType: 'text/javascript', body: "export function buildCity() {}\nthrow new Error('Fixture initialization error')" })
      return route.fallback()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit' }), page.locator('#variant').selectOption('christmas')])
    const error = page.getByRole('alert')
    await error.waitFor({ timeout: 5000 })
    assert.match(await error.textContent(), /kunde inte laddas/i)
    await page.getByRole('button', { name: 'Försök igen' }).click()
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('still-hud'))

    // A later unrelated error must not replace an already running scene.
    const laterError = page.waitForEvent('pageerror')
    await page.evaluate(() => { setTimeout(() => { throw new Error('Fixture late error') }) })
    assert.match((await laterError).message, /Fixture late error/)
    assert.equal(await page.locator('#load-error').count(), 0)

    // The existing WebGL explanation must not be replaced by the generic error.
    const noWebgl = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await noWebgl.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...args)
      }
    })
    await useLocalModules(noWebgl, { serveFiles: true })
    await noWebgl.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await noWebgl.locator('#no-webgl').waitFor()
    assert.equal(await noWebgl.locator('#load-error').count(), 0)
  } finally {
    await browser?.close()
  }
})

test('a startup error remains actionable when the welcome dialog was open', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => { window.WebSocket = class {} })
    await useLocalModules(page, { serveFiles: true })
    const source = await readFile(new URL('./main.js', import.meta.url), 'utf8')
    const start = 'setupHowTo({ t, lang, theme, variants })'
    assert.ok(source.includes(start))
    let loads = 0
    await page.route('**/src/main.js', (route) => {
      if (++loads === 1) return route.fulfill({ contentType: 'text/javascript', body: source.replace(start, `${start}\nthrow new Error('Fixture after welcome dialog')`) })
      return route.fallback()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    const error = page.getByRole('alert')
    await error.waitFor({ timeout: 5000 })
    assert.equal(await page.locator('#howto').evaluate((dialog) => dialog.open), false)
    await page.getByRole('button', { name: 'Försök igen' }).click()
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('load-error'))
  } finally {
    await browser?.close()
  }
})

test('a recoverable startup error clears when the first frame succeeds', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper'])) } catch {}
      window.WebSocket = class {}
    })
    await useLocalModules(page, { serveFiles: true })
    const source = await readFile(new URL('./main.js', import.meta.url), 'utf8')
    const marker = '\nrequestAnimationFrame(frame)'
    const index = source.lastIndexOf(marker)
    assert.ok(index > 0)
    const signal = "\nwindow.dispatchEvent(new ErrorEvent('error', { message: 'Fixture recoverable error', error: new Error('Fixture recoverable error') }));\nwindow.__errorWasShown = Boolean(document.getElementById('load-error'));"
    const instrumented = source.slice(0, index) + signal + source.slice(index)
    await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: instrumented }))
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress && window.__errorWasShown && !document.getElementById('load-error'), null, { timeout: 8000 })
    assert.equal(await page.locator('#about-btn').isVisible(), true)
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('load-failed')), false)
  } finally {
    await browser?.close()
  }
})

test('a delayed module offers retry and clears the error if it later loads', { timeout: 120000 }, async () => {
  let browser
  let releaseModule
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
      const schedule = window.setTimeout
      window.setTimeout = (callback, delay, ...args) => schedule(callback, delay === 30000 ? 200 : delay, ...args)
    })
    await useLocalModules(page, { serveFiles: true })
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if (++loads === 2) await new Promise((resolve) => { releaseModule = resolve })
      return route.fallback()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit' }), page.locator('#variant').selectOption('christmas')])
    const error = page.getByRole('alert')
    await error.waitFor({ timeout: 5000 })
    assert.match(await error.textContent(), /kunde inte laddas/i)
    assert.equal(await page.locator('#reload-status').count(), 0)
    releaseModule()
    releaseModule = undefined
    await page.waitForFunction(() => window.lidscape?.progress && !document.getElementById('load-error'), null, { timeout: 60000 })
    assert.equal(await page.locator('#about-btn').isVisible(), true)
  } finally {
    releaseModule?.()
    await browser?.close()
  }
})

test('a setting change shows the last frame and menu until the new scene draws', { timeout: 120000 }, async () => {
  let browser
  try {
    browser = await chromium.launch({ headless: true, args: ['--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader'] })
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.addInitScript(() => {
      try { localStorage.setItem('lidscape.howto', JSON.stringify(['paper', 'paper+christmas'])) } catch {}
      window.WebSocket = class {}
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
    await useLocalModules(page, { serveFiles: true })
    // Slow the scene code after the reload, as a slow Mac or network would.
    let loads = 0
    await page.route('**/src/city.js', async (route) => {
      if (loads++ === 1) await new Promise((resolve) => setTimeout(resolve, 2000))
      await route.fallback()
    })
    await page.goto(`${url}?city=stockholm&theme=paper&quality=low&lang=sv`, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.lidscape?.progress)
    await Promise.all([page.waitForURL(/variant=christmas/, { waitUntil: 'commit' }), page.locator('#variant').selectOption('christmas')])

    await page.waitForSelector('#still')
    assert.equal(await page.locator('#reload-status').getAttribute('role'), 'status')
    assert.match(await page.locator('#reload-status').textContent(), /laddar/i)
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
    assert.equal(await page.locator('#reload-status').count(), 0)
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
    assert.deepEqual(groups, [['Städer', ['stockholm']], ['Motiv', ['formula1', 'bricks']]])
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

test('the season picker follows the date, and a chosen season or occasion changes the picture', { timeout: 120000 }, async () => {
  const { withPage } = await import('./browser.test-support.js')
  await withPage(5192, '?quality=low&lang=en&city=stockholm&progress=1&season=autumn&variant=halloween', null, async (page, errors) => {
    await page.waitForFunction(() => window.lidscape?.worldMap)
    assert.equal(await page.locator('#season').inputValue(), 'autumn')
    assert.equal(await page.locator('#variant').inputValue(), 'halloween')
    assert.deepEqual(await page.locator('#season option').allInnerTexts(), ['Follow the date', 'Spring', 'Summer', 'Autumn', 'Winter', 'No season'])
    assert.deepEqual(await page.locator('#variant option').allInnerTexts(), ['No occasion', 'Christmas', 'Halloween', 'Snow globe'])
    await page.locator('#season').selectOption('winter')
    await page.waitForURL(/season=winter/)
    await page.waitForFunction(() => window.lidscape?.worldMap)
    assert.equal(await page.locator('#season').inputValue(), 'winter')
    assert.equal(await page.locator('#theme-settings label').count(), 1, 'winter shows a snow slider')
    assert.deepEqual(errors, [])
  })
  await withPage(5193, '?quality=low&lang=en&city=stockholm&progress=1', null, async (page, errors) => {
    await page.waitForFunction(() => window.lidscape?.worldMap)
    assert.equal(await page.locator('#season').inputValue(), 'auto')
    assert.deepEqual(errors, [])
  })
  await withPage(5194, '?quality=low&lang=en&city=stockholm&progress=1&season=winter&variant=christmas', null, async (page, errors) => {
    await page.waitForFunction(() => window.lidscape?.worldMap)
    assert.equal(await page.locator('#theme-settings label').count(), 1, 'winter and Christmas share one snow slider')
    assert.deepEqual(errors, [])
  })
})
