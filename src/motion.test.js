import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ambientTime, pointerEye, reducedMotion, stepFlight } from './motion.js'

const REST = { x: 0, y: 1.5, z: 55 }

test('ambient time runs normally and stands still with Reduce Motion', () => {
  assert.equal(ambientTime(12.5, false), 12.5)
  assert.equal(ambientTime(12.5, true), 0)
  assert.equal(ambientTime(99, true), ambientTime(3, true))
})

test('the pointer moves the view, but not with Reduce Motion', () => {
  const corner = { x: 1, y: 0 }
  const moved = pointerEye(corner, 0, REST, false)
  assert.notDeepEqual(moved, REST)
  assert.deepEqual(pointerEye(corner, 0, REST, true), REST)
  assert.deepEqual(pointerEye({ x: 0.5, y: 0.5 }, 0, REST, false), REST)
})

test('the flight to the map takes time, and jumps with Reduce Motion', () => {
  const step = stepFlight(0, 1, 0.1, false)
  assert.ok(step > 0 && step < 0.1, `step ${step}`)
  assert.equal(stepFlight(0, 1, 0.1, true), 1)
  assert.equal(stepFlight(1, 0, 0.016, true), 0)
  assert.equal(stepFlight(0.99, 1, 0.1, false), 1)
})

test('the setting is read live and follows a change', () => {
  const listeners = []
  const query = { matches: false, addEventListener: (_, fn) => listeners.push(fn) }
  const motion = reducedMotion({ matchMedia: () => query })
  assert.equal(motion.reduce, false)
  listeners.forEach((fn) => fn({ matches: true }))
  assert.equal(motion.reduce, true)
  assert.equal(reducedMotion({}).reduce, false)
})
