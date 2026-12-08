import test from 'node:test'
import assert from 'node:assert/strict'
import { createShake, joltFromMotion, pointerShaker } from './shake.js'

test('a jolt adds energy, and the energy dies away', () => {
  const shake = createShake()
  shake.push(0.5)
  assert.equal(shake.energy, 0.5)
  shake.push(0.8)
  assert.equal(shake.energy, 1, 'never more than 1')
  shake.update(1)
  assert.ok(shake.energy < 1 && shake.energy > 0.4)
  for (let i = 0; i < 20; i++) shake.update(1)
  assert.equal(shake.energy, 0)
})

test('a phone held still or tilted gently adds nothing', () => {
  assert.equal(joltFromMotion(null), 0)
  assert.equal(joltFromMotion({ x: 0.3, y: -1, z: 0.5 }), 0)
  assert.ok(joltFromMotion({ x: 14, y: 6, z: 2 }) > 0)
})

test('a mouse moved one way adds nothing; shaken back and forth it does', () => {
  const slide = pointerShaker()
  let added = 0
  for (let i = 0; i < 20; i++) added += slide(i * 0.04, i * 0.016)
  assert.equal(added, 0)

  const shaker = pointerShaker()
  added = 0
  for (let i = 0; i < 20; i++) added += shaker(0.5 + (i % 2 ? 0.08 : -0.08), i * 0.03)
  assert.ok(added > 0.5, `only ${added}`)
})
