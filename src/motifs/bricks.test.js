import test from 'node:test'
import assert from 'node:assert/strict'
import { bricks } from './bricks.js'
import { MOTIFS } from './index.js'
import { findCity } from '../cities/index.js'

test('the brick car is a motif whose bricks fly apart one by one', () => {
  assert.equal(bricks.kind, 'motif')
  assert.ok(MOTIFS.includes(bricks))
  assert.equal(findCity('bricks'), bricks)
  assert.equal(bricks.model.steps, undefined)
  assert.ok(bricks.model.parts.length >= 30)
  assert.equal(bricks.layers.length, 1, 'a plain background')
  const kinds = new Set(bricks.model.parts.flatMap(({ pieces }) => pieces.map((p) => p.kind)))
  assert.ok(kinds.has('brick'))
})

test('every brick flies out along its own line and tumbles', () => {
  for (const [i, { from }] of bricks.model.parts.entries()) {
    assert.ok(Math.hypot(...from) >= 5, `part ${i + 1} is too near home`)
  }
  const spins = new Set(bricks.model.parts.map(({ spin }) => spin.map((v) => Math.sign(Math.round(v))).join()))
  assert.ok(spins.size >= 6, 'the bricks tumble in many ways')
  const last = bricks.model.parts.at(-1)
  assert.equal(last.pieces[0].kind, 'ball', 'the helmet goes on last')
})
