import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildEffects, EFFECT_TYPES } from './effects.js'
import { installCanvas } from './canvas.test-support.js'

const seeded = () => {
  let s = 7
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}
const quay = () => ({
  def: { items: [{ type: 'arcade', x0: 0, x1: 40, h: 2 }] },
  pivot: new THREE.Group(),
  windows: [],
})
const withWindows = (n) => ({
  def: { items: [] },
  pivot: new THREE.Group(),
  windows: Array.from({ length: n }, (_, i) => ({ x: i * 2, y: 5, w: 0.8, h: 1.2 })),
})

test('falling leaves and petals take their colours, share and setting', () => {
  const restore = installCanvas()
  try {
    const variant = { effects: [{ type: 'falling', shape: 'leaf', colors: ['#ff0000', '#00ff00'], count: 100, setting: 'leaves' }] }
    const root = new THREE.Group()
    const ctx = { root, random: seeded(), setting: () => 0.5 }
    const update = buildEffects(variant, { traits: {} }, ctx)
    update({ progress: 1, time: 0 })
    update({ progress: 1, time: 1 })
    assert.equal(root.children.length, 1)
    const points = root.children[0]
    assert.equal(points.geometry.drawRange.count, 50)
    assert.equal(points.material.vertexColors, true)
    const colour = points.geometry.attributes.color
    assert.equal(colour.count, 100)
    const reds = [...Array(100).keys()].filter((i) => colour.getX(i) === 1 && colour.getY(i) === 0).length
    assert.ok(reds > 20 && reds < 80, 'both colours appear')
    assert.ok(EFFECT_TYPES.includes('falling'))
  } finally { restore() }
})

test('falling is gated by the city trait', () => {
  const restore = installCanvas()
  try {
    const variant = { effects: [{ type: 'falling', requires: 'autumnColour', colors: ['#ff0000'] }] }
    const root = new THREE.Group()
    buildEffects(variant, { traits: { autumnColour: false } }, { root, random: seeded(), setting: (_, d) => d })({ progress: 1, time: 0 })
    assert.equal(root.children.length, 0)
  } finally { restore() }
})

test('tree shapes: fir keeps its star and bulbs, round and bare have none', () => {
  const restore = installCanvas()
  try {
    const build = (fx) => {
      const layer = quay()
      buildEffects({ effects: [{ type: 'trees', share: 1, height: 2, ...fx }] }, { traits: {} }, {
        root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded(), setting: (_, d) => d,
      })({ lightLevel: 1, time: 0 })
      return layer.pivot.children
    }
    const fir = build({ colors: ['#ffcf87'] })
    const round = build({ shape: 'round', foliage: ['#d86a2a'] })
    const bare = build({ shape: 'bare', foliage: ['#4a3a30'] })
    assert.ok(fir.some((c) => c.isInstancedMesh), 'fir has bulbs')
    assert.ok(!round.some((c) => c.isInstancedMesh), 'round has no bulbs')
    assert.ok(!bare.some((c) => c.isInstancedMesh), 'bare has no bulbs')
    assert.ok(round.length > 0 && bare.length > 0)
    assert.equal(round.length, fir.length - fir.filter((c) => c.isInstancedMesh).length - fir.filter((c) => c.geometry?.type === 'ShapeGeometry').length)
  } finally { restore() }
})

test('tree foliage colours are picked from the list', () => {
  const restore = installCanvas()
  try {
    const layer = quay()
    buildEffects({ effects: [{ type: 'trees', share: 1, shape: 'round', foliage: ['#ff0000', '#0000ff'] }] }, { traits: {} }, {
      root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded(), setting: (_, d) => d,
    })({ lightLevel: 0, time: 0 })
    const colours = new Set(layer.pivot.children.map((c) => c.material.color.getHexString()))
    assert.ok(colours.size === 2, `both colours used, got ${[...colours]}`)
  } finally { restore() }
})

test('window lanterns glow only in the dark and are gated by the trait', () => {
  const restore = installCanvas()
  try {
    const variant = { effects: [{ type: 'windowLanterns', requires: 'halloween', share: 1, color: '#ff8a1f' }] }
    const none = withWindows(4)
    buildEffects(variant, { traits: { halloween: false } }, { root: new THREE.Group(), layers: [none], cardDepth: 0.3, random: seeded() })({ lightLevel: 1 })
    assert.equal(none.pivot.children.length, 0)

    const layer = withWindows(4)
    const update = buildEffects(variant, { traits: { halloween: true } }, { root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded() })
    assert.equal(layer.pivot.children.length, 8, 'a backing and a lantern in every window')
    update({ lightLevel: 0 })
    const lantern = layer.pivot.children[1]
    assert.equal(lantern.material.opacity, 0)
    update({ lightLevel: 1 })
    assert.equal(lantern.material.opacity, 1)
  } finally { restore() }
})

test('mist is one drifting layer per depth, visible as the book opens', () => {
  const restore = installCanvas()
  try {
    const root = new THREE.Group()
    const update = buildEffects({ effects: [{ type: 'mist', zs: [-60, -30], opacity: 0.4 }] }, { traits: {} }, { root, random: seeded() })
    assert.equal(root.children.length, 2)
    update({ progress: 0, time: 0 })
    assert.equal(root.children[0].material.opacity, 0)
    update({ progress: 1, time: 0 })
    const x0 = root.children[0].position.x
    assert.ok(root.children[0].material.opacity > 0 && root.children[0].material.opacity <= 0.4)
    update({ progress: 1, time: 10 })
    assert.notEqual(root.children[0].position.x, x0)
    assert.deepEqual(root.children.map((c) => c.position.z), [-60, -30])
  } finally { restore() }
})

test('round trees tell the falling leaves where their crowns are', () => {
  const restore = installCanvas()
  try {
    const build = (shape) => {
      const layer = { ...quay(), def: { z: -20, items: [{ type: 'arcade', x0: 0, x1: 40, h: 2 }] } }
      const ctx = { root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded(), setting: (_, d) => d, treeSpots: [] }
      buildEffects({ effects: [{ type: 'trees', share: 1, height: 2, shape }] }, { traits: {} }, ctx)
      return ctx.treeSpots
    }
    const round = build('round')
    assert.ok(round.length > 0)
    assert.deepEqual([...new Set(round.map((s) => s.z))], [-20])
    assert.ok(round.every((s) => s.y === 2 && s.top === 4 && s.half > 0))
    assert.equal(build('fir').length, 0)
    assert.equal(build('bare').length, 0)
  } finally { restore() }
})

test('leaves fall from the tree crowns and start over when they land', () => {
  const restore = installCanvas()
  try {
    const treeSpots = [{ x: 10, y: 2, top: 4, half: 0.5, z: -20, depth: 0.3 }, { x: 30, y: 3, top: 5, half: 0.5, z: -40, depth: 0.3 }]
    const root = new THREE.Group()
    const ctx = { root, random: seeded(), setting: () => 1, treeSpots }
    const update = buildEffects({ effects: [{ type: 'falling', from: 'trees', count: 60, colors: ['#d8531a'] }] }, { traits: {} }, ctx)
    const pos = root.children[0].geometry.attributes.position
    let respawns = 0
    let before = null
    for (let step = 0; step < 300; step++) {
      update({ progress: 1, time: step * 0.1 })
      for (let i = 0; i < 60; i++) {
        const tree = [0, 1].find((t) => Math.abs(pos.getZ(i) - treeSpots[t].z) < 0.31)
        assert.notEqual(tree, undefined, 'a leaf is on the depth of a tree')
        const s = treeSpots[tree]
        assert.ok(pos.getY(i) >= s.y - 0.001 && pos.getY(i) <= s.top + 0.001, `leaf ${i} between ground and crown at step ${step}`)
        if (before && pos.getY(i) > before[i] + 0.5) respawns++
      }
      before = Array.from({ length: 60 }, (_, i) => pos.getY(i))
    }
    assert.ok(respawns > 60, 'leaves go round again')
  } finally { restore() }
})

test('leaves fall from the sky when no tree has told where it stands', () => {
  const restore = installCanvas()
  try {
    const root = new THREE.Group()
    const ctx = { root, random: seeded(), setting: () => 1, treeSpots: [] }
    const update = buildEffects({ effects: [{ type: 'falling', from: 'trees', count: 20 }] }, { traits: {} }, ctx)
    update({ progress: 1, time: 0 })
    const pos = root.children[0].geometry.attributes.position
    assert.ok([...Array(20).keys()].some((i) => pos.getY(i) > 10), 'some leaves start high in the sky')
  } finally { restore() }
})

test('grave candles are lit lanterns along the quay that glow in the dark', () => {
  const restore = installCanvas()
  try {
    const variant = { effects: [{ type: 'graveCandles', requires: 'allSaintsCandles', share: 1 }] }
    const none = quay()
    buildEffects(variant, { traits: { allSaintsCandles: false } }, { root: new THREE.Group(), layers: [none], cardDepth: 0.3, random: seeded() })({ lightLevel: 1, time: 0 })
    assert.equal(none.pivot.children.length, 0)

    const layer = quay()
    const update = buildEffects(variant, { traits: { allSaintsCandles: true } }, { root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded() })
    const flames = layer.pivot.children.find((c) => c.isInstancedMesh && c.geometry.type === 'CircleGeometry')
    assert.ok(flames && flames.count > 3, 'several candles on a 40 unit quay')
    update({ lightLevel: 0, time: 0 })
    const dark = flames.instanceColor.getX(0)
    update({ lightLevel: 1, time: 0 })
    assert.ok(flames.instanceColor.getX(0) > dark + 0.2, 'the flame lights up')
    assert.ok(EFFECT_TYPES.includes('graveCandles'))
  } finally { restore() }
})

test('a tree spot goes to the first tree effect; later trees leave it alone', () => {
  const restore = installCanvas()
  try {
    const layer = quay()
    const ctx = { root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded(), setting: (_, d) => d, treeSpots: [] }
    buildEffects({ effects: [{ type: 'trees', share: 1, shape: 'fir' }, { type: 'trees', share: 1, shape: 'round' }] }, { traits: {} }, ctx)
    const firs = quay()
    buildEffects({ effects: [{ type: 'trees', share: 1, shape: 'fir' }] }, { traits: {} }, { root: new THREE.Group(), layers: [firs], cardDepth: 0.3, random: seeded(), setting: (_, d) => d })
    assert.equal(layer.pivot.children.length, firs.pivot.children.length, 'the second set found every spot taken')
    assert.equal(ctx.treeSpots.length, 0)
  } finally { restore() }
})

test('trees of one effect that cover only some spots leave the rest to the next', () => {
  const restore = installCanvas()
  try {
    const layer = quay()
    const ctx = { root: new THREE.Group(), layers: [layer], cardDepth: 0.3, random: seeded(), setting: (_, d) => d, treeSpots: [] }
    buildEffects({ effects: [{ type: 'trees', share: 0.5, shape: 'bare' }, { type: 'trees', share: 1, shape: 'round' }] }, { traits: {} }, ctx)
    const spotsInQuay = 4 // x = 4, 12, 20 and 28 on the 40 unit quay
    assert.equal(layer.pivot.children.length, spotsInQuay, 'every spot has exactly one tree')
    assert.ok(ctx.treeSpots.length > 0 && ctx.treeSpots.length < spotsInQuay)
  } finally { restore() }
})
