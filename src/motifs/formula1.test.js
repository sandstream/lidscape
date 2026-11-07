import test from 'node:test'
import assert from 'node:assert/strict'
import { formula1 } from './formula1.js'
import { MOTIFS } from './index.js'
import { CITIES, findCity } from '../cities/index.js'

test('the Formula 1 motif is not a place and the city lookup finds it', () => {
  assert.equal(formula1.kind, 'motif')
  assert.equal('lat' in formula1, false)
  assert.ok(MOTIFS.includes(formula1))
  assert.equal(CITIES.includes(formula1), false)
  assert.equal(findCity('formula1'), formula1)
  assert.equal(findCity('nowhere'), CITIES[0])
})

test('the car falls apart in many directions and the helmet comes last', () => {
  const parts = formula1.model.parts
  assert.ok(parts.length >= 10)
  const directions = new Set(parts.map(({ from }) => from.map((v) => Math.sign(Math.round(v))).join()))
  assert.ok(directions.size >= 6, `only ${directions.size} directions`)
  const last = parts.reduce((a, b) => (b.delay > a.delay ? b : a))
  assert.equal(last.pieces[0].kind, 'ball')
})
