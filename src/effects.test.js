import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildEffects, EFFECT_TYPES } from './effects.js'
import { installCanvas } from './canvas.test-support.js'

test('snowfall is gated by the city and responds to its setting', () => {
  const restore = installCanvas()
  try {
    const variant = { effects: [{ type: 'snowfall', requires: 'snow', setting: 'snow' }] }
    const warmRoot = new THREE.Group()
    buildEffects(variant, { traits: { snow: false } }, { root: warmRoot })({ progress: 1, time: 0 })
    assert.equal(warmRoot.children.length, 0)

    const root = new THREE.Group()
    const ctx = { root, random: () => 0.5, setting: () => 0.25 }
    const update = buildEffects(variant, { traits: { snow: true } }, ctx)
    update({ progress: 1, time: 0 })
    assert.equal(root.children.length, 1)
    assert.equal(root.children[0].geometry.drawRange.count, 650)
    assert.equal(root.children[0].material.opacity, 1)
    assert.ok(EFFECT_TYPES.includes('snowfall'))
  } finally { restore() }
})

test('globe snow settles on the ground and whirls up when shaken', () => {
  const restore = installCanvas()
  try {
    let energy = 0
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const root = new THREE.Group()
    const update = buildEffects({ effects: [{ type: 'globeSnow', count: 200 }] }, { traits: {} }, { root, random, shake: () => energy })
    const snow = root.children[0]
    const heights = () => Array.from({ length: 200 }, (_, i) => snow.geometry.attributes.position.array[i * 3 + 1])
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
    let time = 0
    const run = (seconds) => {
      for (let t = 0; t < seconds; t += 1 / 30) update({ progress: 1, time: (time += 1 / 30) })
    }
    run(40)
    assert.ok(heights().every((y) => y < 0.1), 'all the snow lies on the ground')
    energy = 1
    run(1.5)
    assert.ok(mean(heights()) > 1, `the snow rose only to ${mean(heights())}`)
    energy = 0
    run(40)
    assert.ok(heights().every((y) => y < 0.1), 'the snow settles again')
  } finally { restore() }
})
