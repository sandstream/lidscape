import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'

import { buildCity } from './city.js'
import { buildWorldMap } from './world-map.js'
import { MAP_WIDTH, MAP_HEIGHT } from './map-layout.js'
import { CITIES, findCity } from './cities/index.js'
import { MOTIFS } from './motifs/index.js'
import { THEMES, findTheme } from './themes/index.js'
import { SEASONS, OCCASIONS, findSeason, findVariant } from './variants/index.js'
import { resolveSeason } from './season.js'
import { buildPost } from './post.js'
import { allows } from './traits.js'
import { withLook, LIGHT } from './look.js'
import { setOffAxis } from './offaxis.js'
import { ambientTime, reducedMotion, stepFlight } from './motion.js'
import { connectLid } from './lid.js'
import { connectTilt } from './tilt.js'
import { createShake, connectShake } from './shake.js'
import { createTracker } from './tracking.js'
import { LANGUAGES, pickLang, local } from './lang/index.js'
import { watchUpdates } from './update.js'
import { setupHowTo } from './howto.js'
import { setupScreenSaverSettings } from './screensaver-settings.js'
import { setupWallpaperSettings } from './wallpaper-settings.js'

// After a setting change, let src/boot.js put the last frame on screen first.
await window.lidscapeStillShown

// The screen is modelled at real size: MacBook Pro 14" is about 30 × 19.5 cm.
const SCREEN_H = 19.5
const DEFAULT_EYE = { x: 0, y: 1.5, z: 55 }
const IDLE_MS = 4000

const params = new URLSearchParams(location.search)
// 'auto' until measured, then 'high' or 'low' (see measureQuality below).
let quality = params.get('quality') ?? 'auto'

// Language: ?lang=, then the viewer's last choice, then the Mac or browser.
// English when none of them is a language the page has.
const LANG_KEY = 'lidscape.lang'
let storedLang = null
try {
  storedLang = localStorage.getItem(LANG_KEY)
} catch {}
// The Mac app sets lidscapeMacLanguage (see app/src-tauri/src/lib.rs).
const lang = pickLang(params.get('lang'), storedLang, window.lidscapeMacLanguage, ...(navigator.languages ?? [navigator.language]))
const t = LANGUAGES[lang].strings
document.documentElement.lang = lang

// --- Renderer ----------------------------------------------------------------

const canvas = document.getElementById('scene')
// Without WebGL 2 nothing can draw: say so instead of showing a black window.
if (!canvas.getContext('webgl2')) {
  window.lidscapeReleaseStill?.()
  document.body.insertAdjacentHTML('beforeend', `<p id="no-webgl">${t.noWebgl}</p>`)
  throw new Error('Lidscape: WebGL 2 is not available')
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFSoftShadowMap
renderer.toneMapping = THREE.ACESFilmicToneMapping

const scene = new THREE.Scene()
scene.background = new THREE.Color('#0b1622')
const camera = new THREE.PerspectiveCamera()

// ?ldraw=local/<name>.mpd swaps a motif's model for an LDraw model kept in the
// local/ folder, which git does not track. Only that folder is allowed.
function withLocalModel(def, file) {
  if (!file || !def.model || !/^local\/[\w.-]+\.mpd$/.test(file)) return def
  // The local brick model keeps the exploded view with numbered steps.
  return { ...def, model: { ...def.model, parts: [], steps: true, ldraw: file, ldrawTurn: Math.PI } }
}

// A theme is the artistic form of the whole picture. A season (it follows the
// date unless the link says otherwise) and an occasion (Christmas, Halloween)
// are laid over it, and they combine. All come from the URL, with their settings,
// so a link or the app can set them.
const cityDef = withLocalModel(findCity(params.get('city')), params.get('ldraw'))
const theme = findTheme(params.get('theme'))
const variant = findVariant(params.get('variant'))
const season = findSeason(resolveSeason(params.get('season'), new Date(), cityDef.lat))
// The occasion comes first, so its trees and effects take the spots before the
// season's; in the light it comes last, so its sky wins over the season's.
const variants = [variant, season].filter(Boolean)
// A city may set its own light; a look can change it (src/look.js).
const sceneDef = withLook(cityDef, [season, variant])
const light = { ...LIGHT, ...sceneDef.light }
scene.add(new THREE.HemisphereLight(light.sky, light.ground, 1.25))
const moonLight = new THREE.DirectionalLight(light.key, light.keyIntensity)
moonLight.position.set(...light.keyFrom)
moonLight.castShadow = true
moonLight.shadow.mapSize.set(2048, 2048)
Object.assign(moonLight.shadow.camera, { left: -60, right: 60, top: 50, bottom: -20, near: 1, far: 200 })
moonLight.shadow.bias = -0.0005
// Cards turn through every angle as the lid moves; push the shadow lookup out
// along the normal so a face never shades itself in bands.
moonLight.shadow.normalBias = 0.05
moonLight.shadow.radius = 4
scene.add(moonLight)

// A season and an occasion can share a setting (the snow of winter and of
// Christmas), and it shows once.
const allSettings = [...theme.settings, ...variants.flatMap((v) => v.settings ?? [])].filter((s, i, all) => all.findIndex((x) => x.id === s.id) === i)
const settings = {}
for (const s of allSettings) {
  const v = Number(params.get(s.id))
  settings[s.id] = params.has(s.id) && Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, v)) : s.default
}
// Shaking the phone or the mouse stirs the snow in the snow globe.
const shake = createShake()
if (variant) connectShake(shake)
// Movement is a URL choice while Push puppet is a prototype (docs/superpowers/specs/2026-10-30-movement-research.md).
const movement = params.get('movement') === 'puppet' ? 'puppet' : 'popup'
const motion = reducedMotion(window)
const city = buildCity(sceneDef, scene, -SCREEN_H / 2, { variants, settings, shake: () => shake.energy, movement, reduceMotion: motion.reduce })
const worldMap = buildWorldMap(scene, CITIES)
let flight = params.get('view') === 'map' ? 1 : 0
let flightTarget = params.has('enter') ? 0 : flight
const cityHome = city.root.position.clone()
const mapHome = worldMap.root.position.clone()
const MAP_TILT = worldMap.root.rotation.x
// The flight between the city and the world map zooms through the city's small
// card on the map: the city shrinks into it, and grows out of it again. The
// card is MARKER_WIDTH wide; the skyline is about SKYLINE_WIDTH wide.
// A motif has no card on the map. It flies to an empty card at the map's middle.
const flightMarker = worldMap.cityMarkers.get(cityDef.id) ?? (() => {
  const group = new THREE.Group()
  const pivot = new THREE.Group()
  group.position.z = 0.09
  group.add(pivot)
  worldMap.root.add(group)
  return { group, pivot, motif: true }
})()
const isMotif = cityDef.kind === 'motif'
const MARKER_WIDTH = 1.68
const SKYLINE_WIDTH = 36
const flightParts = {
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  scale: new THREE.Vector3(),
  still: new THREE.Quaternion(),
  turn: new THREE.Matrix4(),
  shrink: new THREE.Matrix4(),
  inCard: new THREE.Matrix4(),
}
let mapZoom = 1
let mapZoomTarget = 1
const mapPan = { x: 0, y: 0 }
city.root.visible = flight < 1
worldMap.root.visible = flight > 0

// For the console and for tests: window.lidscape.scene and friends.
window.lidscape = { scene, camera, renderer, city, worldMap }

const composer = new EffectComposer(renderer)
composer.addPass(new RenderPass(scene, camera))
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.6, 0.5, 0.95)
composer.addPass(bloom)
const output = new OutputPass()
composer.addPass(output)
const post = buildPost(composer, theme, output)

let screenW = 30
function resize() {
  renderer.setSize(innerWidth, innerHeight, false)
  composer.setSize(innerWidth, innerHeight)
  post.resize(innerWidth, innerHeight)
  screenW = SCREEN_H * (innerWidth / innerHeight)
}
addEventListener('resize', resize)
resize()

// --- HUD ---------------------------------------------------------------------

const hud = document.getElementById('hud')
const slider = document.getElementById('progress')
const cameraBtn = document.getElementById('camera-btn')
const lightsBtn = document.getElementById('lights-btn')
const hint = document.getElementById('hud-hint')
const cameraPicker = document.getElementById('camera')
const mapToggle = document.getElementById('map-toggle')
const mapInfo = document.getElementById('map-info')
const mapZoomControls = document.getElementById('map-zoom')
const mapZoomLevel = document.getElementById('map-zoom-level')
const mapSlider = document.getElementById('map-progress')
const mapLidStatus = document.getElementById('map-lid-status')
const mapSelection = document.getElementById('map-selection')
const mapSelected = document.getElementById('map-selected')
const mapSelectedNote = document.getElementById('map-selected-note')
const mapNearby = document.getElementById('map-nearby')
const capitalName = (name) => name === 'Helsinki' ? t.mapHelsinki : name

// A WebView does not open target=_blank links. Send repository links through the
// app's checked browser command, including the link on the world map.
if (window.__TAURI__) {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href]')
    if (!link || !link.href.startsWith('https://github.com/sandstream/lidscape/')) return
    event.preventDefault()
    window.__TAURI__.core.invoke('open_link', { url: link.href }).catch((error) => {
      console.error('Lidscape: could not open link', error)
      hint.textContent = t.linkError
      mapLidStatus.textContent = t.linkError
    })
  })
}

const cityName = local(cityDef.name, lang)
document.getElementById('hud-title').innerHTML = t.title.replace('{city}', cityName)
document.title = `Lidscape ${cityName}`
document.getElementById('map-title').textContent = t.mapTitle
document.getElementById('map-hint').textContent = t.mapHint
mapInfo.querySelector('a').textContent = t.mapContribute
document.getElementById('map-progress-label').textContent = t.mapProgress
const mapCities = document.getElementById('map-cities')
for (const [heading, list] of [[t.cities, CITIES], [t.motifs, MOTIFS]]) {
  if (!list.length) continue
  const title = document.createElement('span')
  title.className = 'map-list-title'
  title.textContent = heading
  mapCities.append(title)
  for (const listed of list) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = local(listed.name, lang)
    button.addEventListener('click', () => enterCity(listed.id))
    mapCities.append(button)
  }
}

function refreshMapUi() {
  const on = flightTarget === 1
  const mapVisible = flight >= 0.5
  mapToggle.querySelector('.map-toggle-text').textContent = on ? (isMotif ? t.mapBackMotif : t.mapBack) : t.mapOpen
  mapToggle.setAttribute('aria-pressed', String(on))
  mapInfo.hidden = !mapVisible
  document.body.classList.toggle('map-view', mapVisible)
}

mapZoomControls.setAttribute('aria-label', t.mapZoom)
document.getElementById('map-zoom-in').setAttribute('aria-label', t.mapZoomIn)
document.getElementById('map-zoom-out').setAttribute('aria-label', t.mapZoomOut)
document.getElementById('map-zoom-reset').textContent = t.mapZoomResetShort
document.getElementById('map-zoom-reset').setAttribute('aria-label', t.mapZoomReset)

function clampMapPan() {
  const depth = (DEFAULT_EYE.z - mapHome.z) / DEFAULT_EYE.z
  // Zoomed in, the map may move until a point halfway to its edge reaches the
  // middle, also where the map is smaller than the screen, as on a phone.
  const limit = (size, view) => Math.max(0, (size * mapZoomTarget - view) / 2, size * (mapZoomTarget - 1) / 2)
  const maxX = limit(MAP_WIDTH, screenW * depth)
  const maxY = limit(MAP_HEIGHT * Math.cos(MAP_TILT), SCREEN_H * depth)
  mapPan.x = THREE.MathUtils.clamp(mapPan.x, -maxX, maxX)
  mapPan.y = THREE.MathUtils.clamp(mapPan.y, -maxY, maxY)
}

const MAP_ZOOM_MAX = 6
function setMapZoom(value) {
  mapZoomTarget = THREE.MathUtils.clamp(value, 1, MAP_ZOOM_MAX)
  clampMapPan()
  mapZoomLevel.textContent = `${Math.round(mapZoomTarget * 100)} %`
  document.getElementById('map-zoom-out').disabled = mapZoomTarget <= 1
  document.getElementById('map-zoom-in').disabled = mapZoomTarget >= MAP_ZOOM_MAX
  document.getElementById('map-zoom-reset').disabled = mapZoomTarget <= 1 && mapPan.x === 0 && mapPan.y === 0
}

// Zoom so the map point under the screen point stays where it is, as when you
// pinch toward Stockholm.
function zoomMapAt(value, clientX, clientY) {
  const before = mapZoomTarget
  setMapZoom(value)
  const depth = (DEFAULT_EYE.z - mapHome.z) / DEFAULT_EYE.z
  const x = (clientX / innerWidth - 0.5) * screenW * depth
  const y = (0.5 - clientY / innerHeight) * SCREEN_H * depth
  const ratio = mapZoomTarget / before
  mapPan.x = x - (x - mapPan.x) * ratio
  mapPan.y = y - (y - mapPan.y) * ratio
  setMapZoom(mapZoomTarget)
}

document.getElementById('map-zoom-in').addEventListener('click', () => setMapZoom(mapZoomTarget + 0.5))
document.getElementById('map-zoom-out').addEventListener('click', () => setMapZoom(mapZoomTarget - 0.5))
document.getElementById('map-zoom-reset').addEventListener('click', () => {
  mapPan.x = 0
  mapPan.y = 0
  setMapZoom(1)
})
setMapZoom(1)
addEventListener('resize', () => setMapZoom(mapZoomTarget))

function setMapUrl(on) {
  if (on) params.set('view', 'map')
  else params.delete('view')
  params.delete('enter')
  const query = params.toString()
  history.replaceState(null, '', query ? `?${query}` : location.pathname)
}

function enterCity(id) {
  mapSelection.hidden = true
  if (id !== cityDef.id) {
    params.set('city', id)
    params.set('view', 'map')
    params.set('enter', '1')
    params.set('progress', progress.toFixed(3))
    saveStill()
    location.search = params.toString()
    return
  }
  flightTarget = 0
  followView()
  refreshMapUi()
  refreshHud()
}

// The world map is moved by fingers, the mouse and the lid only. The camera
// stops there and starts again back in the city; the tilt rests meanwhile.
let cameraPaused = false
function followView() {
  if (flightTarget === 1 && input.cameraOn) {
    tracker.stop()
    input.cameraOn = false
    cameraPaused = true
  }
}
// The camera starts again when the flight back to the city has landed, so its
// start does not stall the flight.
function resumeCamera() {
  if (!cameraPaused || flightTarget !== 0 || flight !== 0) return
  cameraPaused = false
  startCamera()
}

mapToggle.addEventListener('click', () => {
  if (flight !== flightTarget) return
  flightTarget = flightTarget === 1 ? 0 : 1
  if (flightTarget === 1) {
    mapSelection.hidden = true
    mapPan.x = 0
    mapPan.y = 0
    setMapZoom(1)
    setMapUrl(true)
  }
  followView()
  refreshMapUi()
  refreshHud()
})
refreshMapUi()

// The language picker reloads the page in the new language and remembers it.
const langPicker = document.getElementById('lang')
langPicker.setAttribute('aria-label', t.lang)
for (const [code, l] of Object.entries(LANGUAGES)) langPicker.add(new Option(l.name, code, false, code === lang))
const mapLangPicker = document.getElementById('map-lang')
mapLangPicker.setAttribute('aria-label', t.lang)
for (const [code, l] of Object.entries(LANGUAGES)) mapLangPicker.add(new Option(l.name, code, false, code === lang))
// A setting reloads the page. Carry the book's position, so it does not fall back
// to almost closed and open again before the lid sensor answers.
function reloadWithSettings() {
  params.set('progress', progress.toFixed(3))
  saveStill()
  location.search = params.toString()
}

// Save the last frame and the menu for src/boot.js, which shows them until the
// new page draws. The canvas is read in the same task as a render, since the
// browser clears it after each frame.
function saveStill() {
  const hud = document.getElementById(document.body.classList.contains('map-view') ? 'map-info' : 'hud')
  // The markup does not hold the chosen values, so write them into it.
  for (const option of hud.querySelectorAll('option')) option.toggleAttribute('selected', option.selected)
  for (const input of hud.querySelectorAll('input')) {
    input.setAttribute('value', input.value)
    input.toggleAttribute('checked', input.checked)
  }
  const still = { hud: document.getElementById('map-toggle').outerHTML + hud.outerHTML }
  try {
    composer.render()
    still.image = canvas.toDataURL('image/jpeg', 0.9)
  } catch {
    // A failed frame capture must not prevent the setting from changing.
  }
  try {
    sessionStorage.setItem('lidscape.still', JSON.stringify(still))
  } catch {
    // A large window can pass the storage limit. The menu alone still helps.
    try {
      sessionStorage.setItem('lidscape.still', JSON.stringify({ hud: still.hud }))
    } catch {}
  }
}

function changeLanguage(code) {
  try {
    localStorage.setItem(LANG_KEY, code)
  } catch {}
  params.set('lang', code)
  reloadWithSettings()
}
langPicker.addEventListener('change', () => changeLanguage(langPicker.value))
mapLangPicker.addEventListener('change', () => changeLanguage(mapLangPicker.value))

// The city picker reloads the page; the URL carries the choice, so the app can set it too.
const cityPicker = document.getElementById('city')
// Cities and motifs are two groups in one menu: the page shows one of them.
cityPicker.setAttribute('aria-label', t.scene)
for (const [heading, list] of [[t.cities, CITIES], [t.motifs, MOTIFS]]) {
  if (!list.length) continue
  const group = document.createElement('optgroup')
  group.label = heading
  for (const c of list) group.append(new Option(local(c.name, lang), c.id, false, c.id === cityDef.id))
  cityPicker.append(group)
}
cityPicker.hidden = CITIES.length + MOTIFS.length < 2
cityPicker.addEventListener('change', () => {
  params.set('city', cityPicker.value)
  reloadWithSettings()
})

const themePicker = document.getElementById('theme')
themePicker.setAttribute('aria-label', t.theme)
for (const th of THEMES) themePicker.add(new Option(local(th.name, lang), th.id, false, th.id === theme.id))
themePicker.addEventListener('change', () => {
  params.set('theme', themePicker.value)
  reloadWithSettings()
})

// The season follows the date until a season, or none, is chosen.
const seasonPicker = document.getElementById('season')
seasonPicker.setAttribute('aria-label', t.season)
const chosenSeason = params.get('season')
const seasonChoice = chosenSeason === 'none' || findSeason(chosenSeason) ? chosenSeason : 'auto'
seasonPicker.add(new Option(t.seasonAuto, 'auto', false, seasonChoice === 'auto'))
for (const v of SEASONS) seasonPicker.add(new Option(local(v.name, lang), v.id, false, v.id === seasonChoice))
seasonPicker.add(new Option(t.seasonNone, 'none', false, seasonChoice === 'none'))
seasonPicker.addEventListener('change', () => {
  if (seasonPicker.value === 'auto') params.delete('season')
  else params.set('season', seasonPicker.value)
  reloadWithSettings()
})

const variantPicker = document.getElementById('variant')
variantPicker.setAttribute('aria-label', t.variant)
variantPicker.add(new Option(t.variantNone, '', false, !variant))
for (const v of OCCASIONS) variantPicker.add(new Option(local(v.name, lang), v.id, false, v.id === variant?.id))
variantPicker.addEventListener('change', () => {
  if (variantPicker.value) params.set('variant', variantPicker.value)
  else params.delete('variant')
  reloadWithSettings()
})

// A setting shows only when the city allows what it controls: no snow slider in Nairobi.
const settingsBox = document.getElementById('theme-settings')
for (const s of allSettings) {
  if (!allows(cityDef, s.requires)) continue
  const label = document.createElement('label')
  label.textContent = local(s.label, lang)
  const range = Object.assign(document.createElement('input'), { type: 'range', min: s.min, max: s.max, step: s.step })
  range.value = settings[s.id]
  range.addEventListener('input', () => {
    settings[s.id] = Number(range.value)
    params.set(s.id, range.value)
    history.replaceState(null, '', `?${params}`)
  })
  label.append(range)
  settingsBox.append(label)
}
settingsBox.hidden = !settingsBox.children.length
document.getElementById('progress-label').textContent = t.progress
for (const li of document.querySelectorAll('#hud-status li')) {
  li.querySelector('.label').textContent = t[li.dataset.source]
}

watchUpdates({ t, hud })
setupHowTo({ t, lang, theme, variants })
setupScreenSaverSettings({ t })
setupWallpaperSettings({ t, lang })

function setStatus(source, value) {
  document.querySelector(`[data-source="${source}"]`).dataset.state = value
}

// --- Inputs ------------------------------------------------------------------

const input = {
  manual: Number(params.get('progress') ?? (params.get('view') === 'map' ? 1 : 0.15)),
  lightsOn: params.get('lights') !== 'off',
  pointer: { x: 0.5, y: 0.5 },
  cameraOn: false,
}
slider.value = input.manual
mapSlider.value = input.manual
// True while the camera opens and the models load; the status dots then wait.
let cameraStarting = false

const tracker = createTracker({ screenHeight: () => SCREEN_H })
let lastGestureAt = 0

// The head moves the view relative to where it was when tracking started, so the
// scene does not jump when the camera turns on: the depth guess from iris size and
// the camera sitting above the screen would otherwise shift zoom and sky colour.
// Press C to take the current head position as the new rest position.
const CALIBRATION_FRAMES = 20
let rest = null
let restSamples = []
function headEye() {
  const e = tracker.state.eye
  if (!e) return null
  if (!rest) {
    restSamples.push(e)
    if (restSamples.length < CALIBRATION_FRAMES) return null
    const avg = (k) => restSamples.reduce((sum, s) => sum + s[k], 0) / restSamples.length
    rest = { x: avg('x'), y: avg('y'), z: avg('z') }
  }
  return {
    x: DEFAULT_EYE.x + (e.x - rest.x),
    y: DEFAULT_EYE.y + (e.y - rest.y),
    z: Math.min(85, Math.max(32, DEFAULT_EYE.z + (e.z - rest.z))),
  }
}
function recalibrate() {
  rest = null
  restSamples = []
}

const lid = connectLid(refreshHud)
// On a phone, the phone's tilt does what the lid does on a MacBook.
const tilt = connectTilt((state) => {
  refreshHud()
  // A phone has no pointer to move, so the menu closes as soon as the tilt steers.
  if (!state.connected) return
  setMenu(false)
  if (hud.contains(document.activeElement)) document.activeElement.blur()
  clearTimeout(idleTimer)
  idleTimer = setTimeout(() => hud.classList.add('idle'), IDLE_MS)
})
const tiltBtn = document.getElementById('tilt-btn')
tiltBtn.addEventListener('click', () => (tilt.connected ? tilt.disconnect() : tilt.enable()))
// On a phone the menus fold into one button. The menu starts open only when
// iOS needs a tap to let the tilt steer.
const menuBtn = document.getElementById('menu-btn')
const compact = matchMedia('(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)')
function setMenu(open) {
  document.body.classList.toggle('menu-open', open)
  menuBtn.setAttribute('aria-expanded', String(open))
  menuBtn.setAttribute('aria-label', open ? t.menuClose : t.menu)
}
menuBtn.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')))
canvas.addEventListener('pointerdown', () => { if (compact.matches) setMenu(false) })
setMenu(compact.matches && tilt.needsPermission)
// The book follows a sensor; the slider, wheel and keys then rest.
const steered = () => lid.connected || tilt.connected
window.lidscape.tracker = tracker
window.lidscape.input = input

function refreshHud() {
  setStatus('lid', steered() ? 'on' : 'off')
  document.querySelector('[data-source="lid"] .label').textContent = tilt.available && !lid.connected ? t.tilt : t.lid
  tiltBtn.hidden = !tilt.available || lid.connected || (!tilt.connected && !tilt.needsPermission && !tilt.denied && !tilt.stopped)
  tiltBtn.disabled = tilt.denied
  tiltBtn.textContent = tilt.connected ? t.tiltOff : tilt.denied ? t.tiltDenied : t.tiltOn
  setStatus('face', !input.cameraOn ? (cameraStarting ? 'wait' : 'off') : tracker.state.eye ? 'on' : 'wait')
  setStatus('hand', !input.cameraOn ? (cameraStarting ? 'wait' : 'off') : tracker.state.gesture ? 'on' : 'wait')
  slider.disabled = steered()
  mapSlider.disabled = steered()
  // With the tilt the map book stays open, so its fold slider has nothing to do.
  const mapFold = !tilt.connected || lid.connected
  mapSlider.hidden = !mapFold
  document.getElementById('map-progress-label').hidden = !mapFold
  if (lid.connected) slider.value = lid.progress ?? slider.value
  if (lid.connected) mapSlider.value = lid.progress ?? mapSlider.value
  const mapControls = lid.connected ? t.mapControlsLid : tilt.connected ? t.mapControlsTilt : t.mapControlsManual
  mapLidStatus.textContent = lid.noSensor && !tilt.connected ? t.hintNoSensor : mapControls
  lightsBtn.textContent = input.lightsOn ? t.lightsOff : t.lightsOn
  if (!cameraBtn.disabled && !cameraBtn.dataset.none) cameraBtn.textContent = input.cameraOn ? t.cameraOff : t.cameraOn
  hint.textContent = [
    flightTarget === 1
      ? mapControls
      : lid.connected ? t.hintLid : tilt.connected ? t.hintTilt : lid.noSensor ? t.hintNoSensor : t.hintManual,
    flightTarget === 0 && input.cameraOn ? (tracker.state.stalled ? t.cameraStalled : t.hintHand) : '',
    quality === 'low' ? t.hintLowQuality : '',
  ]
    .filter(Boolean)
    .join(' ')
}

slider.addEventListener('input', () => {
  input.manual = Number(slider.value)
  mapSlider.value = slider.value
})
mapSlider.addEventListener('input', () => {
  input.manual = Number(mapSlider.value)
  slider.value = mapSlider.value
})

addEventListener('wheel', (e) => {
  if (flightTarget === 1 && flight > 0.98) {
    e.preventDefault()
    zoomMapAt(mapZoomTarget * Math.exp(-THREE.MathUtils.clamp(e.deltaY, -120, 120) * 0.0012), e.clientX, e.clientY)
    return
  }
  if (steered()) return
  input.manual = Math.min(1, Math.max(0, input.manual - e.deltaY * 0.0012))
  slider.value = input.manual
  mapSlider.value = input.manual
}, { passive: false })

let gestureStartZoom = 1
addEventListener('gesturestart', (e) => {
  if (flightTarget !== 1 || flight < 0.98) return
  e.preventDefault()
  gestureStartZoom = mapZoomTarget
})
addEventListener('gesturechange', (e) => {
  if (flightTarget !== 1 || flight < 0.98) return
  e.preventDefault()
  // On a touch screen the pointer pinch below zooms; this is the Mac trackpad.
  if (mapTouches.size > 1) return
  zoomMapAt(gestureStartZoom * e.scale, e.clientX ?? innerWidth / 2, e.clientY ?? innerHeight / 2)
})

addEventListener('keydown', (e) => {
  if (e.key === 'l') toggleLights()
  if (e.key === 'c') recalibrate()
  if (steered()) return
  if (e.key === 'ArrowUp') input.manual = Math.min(1, input.manual + 0.05)
  if (e.key === 'ArrowDown') input.manual = Math.max(0, input.manual - 0.05)
  slider.value = input.manual
  mapSlider.value = input.manual
})

// Labels: a landmark under the pointer shows its name and a line of facts.
const label = document.getElementById('label')
const pointerNdc = new THREE.Vector2()
let pointerInside = false
let focus = settings[theme.post?.tiltShift?.setting] ?? 0.3
const labelRay = new THREE.Raycaster()
let shownLabel = null
let mapHit = null
// A finger leaves the pointer where it tapped. The tilt keeps moving the view,
// so a tap picks its landmark once instead of again on every frame.
let touchLabel = false
let labelPicked = false
function updateLabel() {
  if (touchLabel && labelPicked) return
  let found = null
  mapHit = null
  // The pick holds once the view could pick: the map is in, or the book is open.
  labelPicked = flight > 0.98 || (flight < 0.02 && progress > 0.85)
  if (pointerInside && flight > 0.98) {
    labelRay.setFromCamera(pointerNdc, camera)
    mapHit = worldMap.pick(labelRay)
    if (mapHit?.type === 'city') found = { name: mapHit.city.name, note: t.mapReady }
    if (mapHit?.type === 'capital') found = { name: capitalName(mapHit.name), note: `${mapHit.country} · ${t.mapMissing}` }
  } else if (pointerInside && flight < 0.02 && progress > 0.85) {
    labelRay.setFromCamera(pointerNdc, camera)
    found = city.pick(labelRay.ray)
  }
  const key = found ? `${local(found.name, lang)}|${local(found.note, lang)}` : null
  if (key !== shownLabel) {
    shownLabel = key
    if (found) {
      label.querySelector('strong').textContent = local(found.name, lang)
      label.querySelector('span').textContent = local(found.note, lang)
    }
    label.hidden = !found
  }
  canvas.style.cursor = mapHit ? 'pointer' : 'default'
}

function showCapital(hit) {
  mapSelection.hidden = false
  mapSelected.textContent = capitalName(hit.name)
  mapSelectedNote.textContent = `${hit.country} · ${t.mapMissing}`
  mapNearby.replaceChildren()
  if (hit.nearby.length < 2) return
  for (const capital of hit.nearby) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = capitalName(capital.name)
    button.setAttribute('aria-pressed', String(capital.code === hit.code))
    button.addEventListener('click', () => showCapital({ ...capital, nearby: hit.nearby }))
    mapNearby.append(button)
  }
}
// A lifted finger leaves at once; its landmark name stays until the next tap.
document.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') pointerInside = false })

let idleTimer
let mapDrag = null
let suppressMapClickUntil = 0
// Two fingers on the map pinch to zoom toward the point between them.
const mapTouches = new Map()
let pinch = null
function pinchSpan() {
  const [a, b] = [...mapTouches.values()]
  return { distance: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
canvas.addEventListener('pointerdown', (e) => {
  if (flightTarget !== 1 || flight < 0.98 || e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  if (e.pointerType === 'touch') mapTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (mapTouches.size === 2) {
    mapDrag = null
    pinch = pinchSpan()
    return
  }
  mapDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0, moved: false }
})
function endMapTouch(e) {
  mapTouches.delete(e.pointerId)
  if (!pinch || mapTouches.size > 1) return
  pinch = null
  suppressMapClickUntil = performance.now() + 300
}
addEventListener('pointermove', (e) => {
  if (pinch && mapTouches.has(e.pointerId)) {
    mapTouches.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const span = pinchSpan()
    const depth = (DEFAULT_EYE.z - mapHome.z) / DEFAULT_EYE.z
    mapPan.x += ((span.x - pinch.x) / innerWidth) * screenW * depth
    mapPan.y -= ((span.y - pinch.y) / innerHeight) * SCREEN_H * depth
    if (pinch.distance > 0) zoomMapAt(mapZoomTarget * span.distance / pinch.distance, span.x, span.y)
    pinch = span
    return
  }
  if (mapDrag?.id === e.pointerId) {
    const dx = e.clientX - mapDrag.x
    const dy = e.clientY - mapDrag.y
    mapDrag.x = e.clientX
    mapDrag.y = e.clientY
    mapDrag.distance += Math.abs(dx) + Math.abs(dy)
    mapDrag.moved = mapDrag.distance > 4
    if (mapDrag.moved) {
      const depth = (DEFAULT_EYE.z - mapHome.z) / DEFAULT_EYE.z
      mapPan.x += (dx / innerWidth) * screenW * depth
      mapPan.y -= (dy / innerHeight) * SCREEN_H * depth
      setMapZoom(mapZoomTarget)
    }
  }
  trackPointer(e)
})
// A finger that taps without moving sends no pointermove, so a press places
// the pointer too.
addEventListener('pointerdown', trackPointer)
function trackPointer(e) {
  pointerInside = !hud.contains(e.target) && !mapToggle.contains(e.target) && !mapInfo.contains(e.target)
  touchLabel = e.pointerType === 'touch'
  labelPicked = false
  pointerNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  label.style.transform = `translate(${Math.min(e.clientX + 14, innerWidth - label.offsetWidth - 8)}px, ${e.clientY + 16}px)`
  // A mouse stands in for the head. A finger only points, so the view holds
  // still under it.
  if (e.pointerType !== 'touch') {
    input.pointer.x = e.clientX / innerWidth
    input.pointer.y = e.clientY / innerHeight
  }
  hud.classList.remove('idle')
  clearTimeout(idleTimer)
  idleTimer = setTimeout(() => hud.classList.add('idle'), IDLE_MS)
}
canvas.addEventListener('pointerup', (e) => {
  endMapTouch(e)
  if (mapDrag?.id !== e.pointerId) return
  if (mapDrag.moved) suppressMapClickUntil = performance.now() + 300
  mapDrag = null
})
canvas.addEventListener('pointercancel', (e) => {
  endMapTouch(e)
  mapDrag = null
})
canvas.addEventListener('click', (e) => {
  if (performance.now() < suppressMapClickUntil) return
  if (flight < 0.99 || flightTarget !== 1) return
  pointerNdc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1)
  labelRay.setFromCamera(pointerNdc, camera)
  const hit = worldMap.pick(labelRay)
  if (hit?.type === 'city') enterCity(hit.city.id)
  else if (hit?.type === 'capital') showCapital(hit)
  else mapSelection.hidden = true
})

function toggleLights() {
  input.lightsOn = !input.lightsOn
  refreshHud()
}
lightsBtn.addEventListener('click', toggleLights)

// The camera picker shows when the Mac has more than one camera, and remembers
// the choice. Without a choice the Mac's own camera is used (see camera.js).
const CAMERA_ITEM = 'lidscape.camera'
function savedCamera() {
  try {
    return localStorage.getItem(CAMERA_ITEM)
  } catch {
    return null
  }
}

async function fillCameraPicker() {
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  cameraPicker.replaceChildren(...cameras.map((c, i) => new Option(c.label || `${t.camera} ${i + 1}`, c.deviceId, false, c.deviceId === tracker.state.camera)))
  cameraPicker.hidden = !input.cameraOn || cameras.length < 2
}
cameraPicker.setAttribute('aria-label', t.camera)
navigator.mediaDevices?.addEventListener?.('devicechange', () => input.cameraOn && fillCameraPicker())

// A new theme, city, variant or language reloads the page. The camera stays on
// across that reload, but not when the app or the tab is opened again.
const CAMERA_ON_ITEM = 'lidscape.cameraOn'
function rememberCamera(on) {
  try {
    if (on) sessionStorage.setItem(CAMERA_ON_ITEM, '1')
    else sessionStorage.removeItem(CAMERA_ON_ITEM)
  } catch {}
}

async function startCamera() {
  cameraBtn.disabled = true
  cameraBtn.textContent = t.cameraLoading
  cameraStarting = true
  refreshHud()
  try {
    await tracker.start(savedCamera(), () => { cameraBtn.textContent = t.cameraModels })
    recalibrate()
    input.cameraOn = true
    rememberCamera(true)
  } catch (err) {
    console.error('Lidscape: camera failed', err)
    hint.textContent = `${t.cameraError}: ${err.message}`
    tracker.stop()
  } finally {
    cameraStarting = false
    cameraBtn.disabled = false
    await fillCameraPicker().catch(() => {})
    refreshHud()
  }
}

cameraPicker.addEventListener('change', () => {
  try {
    localStorage.setItem(CAMERA_ITEM, cameraPicker.value)
  } catch {}
  tracker.stop()
  input.cameraOn = false
  startCamera()
})

// A pointer resting on the button starts the model download a moment early.
cameraBtn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !input.cameraOn) tracker.preload() })
cameraBtn.addEventListener('click', () => {
  if (!input.cameraOn) return startCamera()
  tracker.stop()
  input.cameraOn = false
  rememberCamera(false)
  cameraPicker.hidden = true
  refreshHud()
})

// A Mac without a camera gets a plain answer on the button instead of an error.
navigator.mediaDevices
  ?.enumerateDevices()
  .then((devices) => {
    if (devices.some((d) => d.kind === 'videoinput')) return
    cameraBtn.disabled = true
    cameraBtn.dataset.none = 'true'
    cameraBtn.textContent = t.noCamera
  })
  .catch(() => {})

try {
  if (sessionStorage.getItem(CAMERA_ON_ITEM)) {
    if (flight !== 0) cameraPaused = true
    else startCamera()
  }
} catch {}

refreshHud()

// --- Loop --------------------------------------------------------------------

const eye = { ...DEFAULT_EYE }
let progress = input.manual
window.lidscape.progress = () => progress
window.lidscape.flight = () => flight
let lights = input.lightsOn ? 1 : 0
const clock = new THREE.Clock()
let hudTick = 0

// Quality: measure frames 60 to 180 after start. A Mac that cannot hold about 45
// frames a second drops to one pixel per point, no shadows and no bloom, and says
// so. ?quality=low or ?quality=high skips the measurement.
const QUALITY_SLOW_MS = 22
const frameTimes = []
function lowerQuality() {
  quality = 'low'
  renderer.setPixelRatio(1)
  resize()
  moonLight.castShadow = false
  bloom.enabled = false
  city.setReflections(false)
  refreshHud()
}
if (quality === 'low') lowerQuality()
function measureQuality(rawMs) {
  if (quality !== 'auto') return
  frameTimes.push(rawMs)
  if (frameTimes.length < 180) return
  const sorted = frameTimes.slice(60).sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  if (median > QUALITY_SLOW_MS) lowerQuality()
  else quality = 'high'
  console.info(`Lidscape: quality ${quality} (median frame ${median.toFixed(1)} ms)`)
}
window.lidscape.quality = () => quality

let lastFrameAt = performance.now()
// Places the city and the map for the current flight. The map lies open where
// the reader left it the whole time; only the city moves. At flight 1 the city
// is its own small card on the map. Toward 0 it grows out of the card to its
// home, and the map fades as the city's sky closes over it.
function placeFlight() {
  const p = flightParts
  const map = worldMap.root
  map.rotation.set(MAP_TILT, 0, 0)
  map.position.set(mapHome.x + mapPan.x, mapHome.y + mapPan.y, mapHome.z)
  map.scale.setScalar(mapZoom)
  worldMap.update(progress, lights)
  if (flightMarker.motif) flightMarker.pivot.rotation.x = progress * 1.02
  map.updateMatrixWorld(true)
  const local = MARKER_WIDTH / SKYLINE_WIDTH
  p.inCard.copy(flightMarker.group.matrixWorld)
    .multiply(p.turn.makeRotationX(flightMarker.pivot.rotation.x))
    .multiply(p.shrink.makeScale(local, local, local))
  p.inCard.decompose(p.position, p.quaternion, p.scale)

  // Scale changes evenly in steps of zoom. The city leaves home late, so it
  // first shrinks where it stands and then goes down into its card.
  const toCard = THREE.MathUtils.smoothstep(flight, 0, 1)
  const small = p.scale.x
  const size = Math.pow(small, toCard)
  const along = ((1 - size) / (1 - small)) ** 2
  city.root.position.copy(cityHome).lerp(p.position, along)
  city.root.quaternion.copy(p.still).slerp(p.quaternion, toCard)
  city.root.scale.setScalar(size)

  const mapShows = THREE.MathUtils.smoothstep(flight, 0, 0.3)
  worldMap.setOpacity(mapShows)
  map.visible = mapShows > 0
  city.root.visible = flight < 1
  flightMarker.group.visible = flight === 1
  city.setFlightProgress(mapShows)
}

function frame() {
  const now = performance.now()
  measureQuality(now - lastFrameAt)
  lastFrameAt = now
  const dt = Math.min(clock.getDelta(), 0.1)
  const time = clock.elapsedTime
  const k = (rate) => 1 - Math.exp(-dt * rate)

  // Gesture toggles lights; each held pose fires once.
  const g = tracker.state.gesture
  if (g && g.at !== lastGestureAt) {
    lastGestureAt = g.at
    input.lightsOn = g.pose === 'open'
    refreshHud()
  }

  const target = lid.connected && lid.progress != null ? lid.progress
    : tilt.connected ? (flightTarget === 1 || flight >= 0.5 ? 1 : tilt.progress)
    : input.manual
  progress += (target - progress) * k(6)
  if (tilt.connected) {
    slider.value = progress
    mapSlider.value = progress
  }
  lights += ((input.lightsOn ? 1 : 0) - lights) * k(2.5)

  // With the camera on, the head alone moves the view; it rests while calibrating
  // or when the face is lost. The tilt then only opens and closes the book.
  // Without the camera, the pointer or the sideways tilt stands in for the head.
  // With Reduce Motion the pointer does not move the view (src/motion.js). The
  // tilt still does, because the reader moves it.
  const cameraSteers = input.cameraOn || cameraStarting || cameraPaused
  const pointer = motion.reduce ? { x: 0.5, y: 0.5 } : input.pointer
  const sourceEye = input.cameraOn
    ? headEye() ?? DEFAULT_EYE
    : {
        x: (tilt.connected ? (cameraSteers ? 0 : tilt.side / 2) : pointer.x - 0.5) * 18,
        y: DEFAULT_EYE.y + (0.5 - pointer.y) * 10,
        z: DEFAULT_EYE.z,
      }
  // In the world map the eye rests in front of the map.
  const targetEye = {
    x: DEFAULT_EYE.x + (sourceEye.x - DEFAULT_EYE.x) * (1 - flight),
    y: DEFAULT_EYE.y + (sourceEye.y - DEFAULT_EYE.y) * (1 - flight),
    z: DEFAULT_EYE.z + (sourceEye.z - DEFAULT_EYE.z) * (1 - flight),
  }
  const eyeRate = motion.reduce && !input.cameraOn && !tilt.connected ? 1 : k(8)
  eye.x += (targetEye.x - eye.x) * eyeRate
  eye.y += (targetEye.y - eye.y) * eyeRate
  eye.z += (targetEye.z - eye.z) * eyeRate

  setOffAxis(camera, eye, screenW, SCREEN_H)
  if (flight !== flightTarget) {
    flight = stepFlight(flight, flightTarget, dt, motion.reduce)
    if (flight === 0) {
      setMapUrl(false)
      resumeCamera()
    }
  }
  if (document.body.classList.contains('map-view') !== (flight >= 0.5)) refreshMapUi()
  mapZoom += (mapZoomTarget - mapZoom) * (motion.reduce ? 1 : k(10))
  placeFlight()
  city.setReflections(flight === 0 && quality !== 'low')
  shake.update(dt)
  if (city.root.visible) city.update(progress, lights, time, ambientTime(time, motion.reduce))
  // Tilt-shift focus follows the pointer's height over the scene, so the sharp
  // band sits where you look; elsewhere the setting holds it. Gaze from the
  // webcam is too rough for this, the pointer is not.
  const focusId = theme.post?.tiltShift?.setting
  if (focusId) {
    const target = pointerInside ? Math.min(0.9, Math.max(0.1, (pointerNdc.y + 1) / 2)) : settings[focusId]
    focus += (target - focus) * k(4)
  }
  post.update(focusId ? { ...settings, [focusId]: focus } : settings, progress)
  updateLabel()
  if (flight === 0) city.renderReflection(renderer, camera)
  composer.render()
  window.lidscapeMarkReady?.()
  window.lidscapeReleaseStill?.()

  if (input.cameraOn && (hudTick = (hudTick + 1) % 15) === 0) refreshHud()
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
