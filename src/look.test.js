import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { withLook, LIGHT } from './look.js'
import { buildCity } from './city.js'
import { stockholm } from './cities/stockholm.js'
import { installCanvas } from './canvas.test-support.js'

const city = {
  id: 'test',
  sky: { top: '#000000', horizon: '#000000', blend: [0.4, 0.6] },
  light: { key: '#000000' },
  water: { color: '#000000', zFrom: -15, zTo: 6 },
  windows: { dark: '#2b3240', litShare: 0.65 },
}

const hex = (c) => '#' + new THREE.Color(c).getHexString()

test('without a look the city stays the same object', () => {
  assert.equal(withLook(city, []), city)
  assert.equal(withLook(city, [null, { id: 'x' }]), city)
})

test('a look mixes colours toward a target and replaces plain values', () => {
  const look = { sky: { horizon: ['#ffffff', 0.5] }, windows: { litShare: 0.2 }, moon: false }
  const out = withLook(city, [{ id: 'autumn', look }])
  assert.equal(hex(out.sky.horizon), hex(new THREE.Color('#000000').lerp(new THREE.Color('#ffffff'), 0.5)))
  assert.equal(out.sky.top, '#000000')
  assert.deepEqual(out.sky.blend, [0.4, 0.6])
  assert.equal(out.windows.litShare, 0.2)
  assert.equal(out.windows.dark, '#2b3240')
  assert.equal(out.moon, false)
  assert.equal(city.sky.horizon, '#000000', 'the city itself is not changed')
})

test('a look on the light starts from the default light when the city has none', () => {
  const out = withLook(city, [{ id: 'summer', look: { light: { sky: ['#ffffff', 1], keyIntensity: 3 } } }])
  assert.equal(hex(out.light.sky), '#ffffff')
  assert.equal(out.light.keyIntensity, 3)
  assert.equal(out.light.key, '#000000')
  assert.equal(out.light.ground, LIGHT.ground)
})

test('a later look wins, and the city own season values win over both', () => {
  const season = { id: 'autumn', look: { sky: { top: '#111111', horizon: '#222222' } } }
  const occasion = { id: 'halloween', look: { sky: { top: '#333333' } } }
  const own = { ...city, seasons: { autumn: { sky: { horizon: '#abcdef' } } } }
  const out = withLook(own, [season, occasion])
  assert.equal(out.sky.top, '#333333')
  assert.equal(out.sky.horizon, '#abcdef')
})

test('moon: false hides the moon and stars at night', () => {
  const restore = installCanvas()
  try {
    const def = withLook(stockholm, [{ id: 'summer', look: { moon: false } }])
    const city = buildCity(def, new THREE.Scene(), -9.75)
    city.update(1, 1, 1)
    const moon = city.root.children.find((c) => c.geometry?.type === 'CircleGeometry')
    const stars = city.root.children.find((c) => c.type === 'Points')
    assert.equal(moon.visible, false)
    assert.equal(stars.visible, false)
  } finally { restore() }
})

test('a look can be a list of parts that each need a trait of the city', () => {
  const season = { id: 'summer', look: [{ look: { windows: { litShare: 0.3 } } }, { requires: 'lightNights', look: { moon: false } }] }
  const light = { ...city, traits: { lightNights: true } }
  const dark = { ...city, traits: { lightNights: false } }
  assert.equal(withLook(light, [season]).moon, false)
  assert.equal(withLook(light, [season]).windows.litShare, 0.3)
  assert.equal(withLook(dark, [season]).moon, undefined)
  assert.equal(withLook(dark, [season]).windows.litShare, 0.3)
})
