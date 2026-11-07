import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { buildModel } from './model.js'

const paper = (tint) => new THREE.MeshBasicMaterial({ color: tint })
const model = {
  at: [0, 0, -20],
  parts: [
    { from: [10, 0, 0], spin: [0, 1, 0], delay: 0, pieces: [{ kind: 'box', size: [1, 1, 1], tint: '#ff0000' }] },
    { from: [0, 12, 0], delay: 1, pieces: [{ kind: 'profile', depth: 1, points: [[0, 0], [2, 0], [1, 1]], taper: [[0, 0.5], [2, 1]], tint: '#00ff00' }] },
  ],
}

test('a model is home when the book is open and away when it is closed', () => {
  const built = buildModel(model, paper)
  built.update(1)
  for (const { group } of built.parts) {
    assert.equal(group.position.length(), 0)
    assert.equal(group.visible, true)
  }
  built.update(0)
  assert.deepEqual(built.parts.map(({ group }) => group.position.toArray()), [[10, 0, 0], [0, 12, 0]])
  assert.equal(built.parts[0].group.visible, false)
  built.update(0.3)
  assert.ok(built.parts[0].group.position.x < built.parts[1].group.position.y / 1.2, 'the first part is nearer home than the last')
})

test('a model in steps keeps its waiting parts in view, with a guide and a number', async () => {
  const { STUD, PLATE } = await import('./model.js')
  const stepped = {
    at: [0, 0, 0],
    steps: true,
    plastic: true,
    parts: [
      { from: [0, 4, 0], pieces: [{ kind: 'brick', studs: [2, 4], plates: 3, tint: '#ff0000', at: [0, 1, 0] }] },
      { from: [0, 8, 0], pieces: [{ kind: 'brick', studs: [2, 2], plates: 2, slope: { to: 1, flat: 1 }, tint: '#00ff00' }] },
      { from: [5, 0, 0], pieces: [{ kind: 'brick', studs: [1, 1], plates: 1, tile: true, tint: '#0000ff' }] },
    ],
  }
  const built = buildModel(stepped, paper)
  assert.deepEqual(built.parts.map(({ def }) => def.delay), [0, 0.5, 1])
  assert.deepEqual(built.parts.map(({ number }) => !!number), [true, true, true])
  // The guide starts at the centre of the part at home.
  assert.ok(Math.abs(built.parts[0].centre.y - 1 - 0.17 / 2) < 1e-6)

  built.update(0.3)
  const [first, second, third] = built.parts
  assert.equal(first.group.position.length(), 0, 'step 1 is home')
  assert.equal(second.group.visible, true, 'step 2 waits in view')
  assert.ok(second.group.position.y > 0)
  assert.equal(third.group.position.x, 5, 'step 3 has not started')
  assert.equal(third.guide.visible, true)
  assert.equal(first.guide.visible, false)

  built.update(1)
  for (const { group, guide, number } of built.parts) {
    assert.equal(group.position.length(), 0)
    assert.equal(guide.visible, false)
    assert.equal(number.visible, false)
  }
  built.update(0)
  assert.equal(first.group.visible, false, 'nothing shows while the book is closed')

  // A brick stands three plates high with studs on top; a tile has no studs.
  const height = (part) => {
    const geo = part.group.children[0].geometry
    geo.computeBoundingBox()
    return geo.boundingBox.max.y - geo.boundingBox.min.y
  }
  assert.ok(height(first) > 3 * PLATE + 0.1)
  assert.ok(Math.abs(height(third) - PLATE) < 1e-6)
  assert.ok(STUD > PLATE)
})
