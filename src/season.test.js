import test from 'node:test'
import assert from 'node:assert/strict'
import { seasonFor, resolveSeason } from './season.js'

const on = (month, day = 15) => new Date(2026, month - 1, day)

test('seasons follow the calendar months in the north', () => {
  const stockholm = 59.324
  assert.equal(seasonFor(on(12, 1), stockholm), 'winter')
  assert.equal(seasonFor(on(2, 28), stockholm), 'winter')
  assert.equal(seasonFor(on(3, 1), stockholm), 'spring')
  assert.equal(seasonFor(on(5, 31), stockholm), 'spring')
  assert.equal(seasonFor(on(6, 1), stockholm), 'summer')
  assert.equal(seasonFor(on(8, 31), stockholm), 'summer')
  assert.equal(seasonFor(on(9, 1), stockholm), 'autumn')
  assert.equal(seasonFor(on(10, 31), stockholm), 'autumn')
  assert.equal(seasonFor(on(11, 30), stockholm), 'autumn')
})

test('seasons are reversed in the south, and the tropics have none', () => {
  const sydney = -33.87
  assert.equal(seasonFor(on(12), sydney), 'summer')
  assert.equal(seasonFor(on(7), sydney), 'winter')
  assert.equal(seasonFor(on(4), sydney), 'autumn')
  assert.equal(seasonFor(on(10), sydney), 'spring')
  assert.equal(seasonFor(on(12), -1.29), null, 'Nairobi')
  assert.equal(seasonFor(on(7), 23.4), null)
  assert.equal(seasonFor(on(7), 23.6), 'summer')
})

test('the season choice is a season, none, or the date', () => {
  const now = on(10)
  assert.equal(resolveSeason(null, now, 59), 'autumn')
  assert.equal(resolveSeason('auto', now, 59), 'autumn')
  assert.equal(resolveSeason('spring', now, 59), 'spring')
  assert.equal(resolveSeason('none', now, 59), null)
  assert.equal(resolveSeason('nonsense', now, 59), 'autumn', 'an unknown value falls back to the date')
})
