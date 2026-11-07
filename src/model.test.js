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
