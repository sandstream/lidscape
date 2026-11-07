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

test('the car fits a phone held upright and has a labelled driver', () => {
  const car = formula1.layers.flatMap((layer) => layer.items).filter((item) => item.label?.name.en === 'Formula 1 car')
  const xs = car.flatMap((item) => item.points.map(([x]) => (item.x ?? 0) + x))
  assert.ok(Math.min(...xs) > -10.5 && Math.max(...xs) < 10.5, `car spans ${Math.min(...xs)} to ${Math.max(...xs)}`)
  assert.ok(formula1.layers.some((layer) => layer.items.some((item) => item.label?.name.en === 'The driver')))
})
