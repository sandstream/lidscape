import test from 'node:test'
import assert from 'node:assert/strict'
import { bricks } from './bricks.js'
import { MOTIFS } from './index.js'
import { findCity } from '../cities/index.js'

test('the brick car is a motif and builds in numbered steps', () => {
  assert.equal(bricks.kind, 'motif')
  assert.ok(MOTIFS.includes(bricks))
  assert.equal(findCity('bricks'), bricks)
  assert.equal(bricks.model.steps, true)
  assert.ok(bricks.model.parts.length >= 12)
  const kinds = new Set(bricks.model.parts.flatMap(({ pieces }) => pieces.map((p) => p.kind)))
  assert.ok(kinds.has('brick'))
})

test('every part of the brick car waits out along its own line', () => {
  for (const [i, { from }] of bricks.model.parts.entries()) {
    assert.ok(Math.hypot(...from) >= 2, `step ${i + 1} is too near home`)
  }
  const last = bricks.model.parts.at(-1)
  assert.equal(last.pieces[0].kind, 'ball', 'the helmet goes on last')
})
