import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { VARIANTS, SEASONS, OCCASIONS, findVariant, findSeason } from './index.js'
import { EFFECT_TYPES } from '../effects.js'
import { TRAITS } from '../traits.js'
import { withLook } from '../look.js'
import { buildCity } from '../city.js'
import { stockholm } from '../cities/stockholm.js'
import { installCanvas } from '../canvas.test-support.js'

const typesFor = (variant, traits) => variant.effects.filter((fx) => !fx.requires || traits[fx.requires]).map((fx) => fx.type)
const none = Object.fromEntries(Object.keys(TRAITS).map((t) => [t, false]))
const all = Object.fromEntries(Object.keys(TRAITS).map((t) => [t, true]))

test('four seasons and the occasions are listed apart', () => {
  assert.deepEqual(SEASONS.map((s) => s.id), ['spring', 'summer', 'autumn', 'winter'])
  assert.deepEqual(OCCASIONS.map((s) => s.id), ['christmas', 'halloween', 'snowglobe'])
  assert.equal(VARIANTS.length, 7)
  assert.equal(findSeason('autumn').id, 'autumn')
  assert.equal(findSeason('christmas'), null)
  assert.equal(findVariant('halloween').id, 'halloween')
  assert.equal(findVariant('autumn'), null, 'a season is not an occasion')
})

test('every effect is a known type and every trait it needs exists', () => {
  for (const v of VARIANTS) {
    for (const fx of v.effects) {
      assert.ok(EFFECT_TYPES.includes(fx.type), `${v.id}: ${fx.type}`)
      if (fx.requires) assert.ok(fx.requires in TRAITS, `${v.id}: ${fx.requires}`)
      if (fx.setting) assert.ok(v.settings?.some((s) => s.id === fx.setting), `${v.id}: setting ${fx.setting}`)
    }
    for (const part of Array.isArray(v.look) ? v.look : []) if (part.requires) assert.ok(part.requires in TRAITS)
    assert.ok(v.name.sv && v.name.en, `${v.id} has a Swedish and an English name`)
  }
})

test('autumn colour, blossom and leaves need the city to have them', () => {
  const autumn = findSeason('autumn')
  const spring = findSeason('spring')
  assert.deepEqual(typesFor(autumn, none), ['mist'])
  assert.ok(typesFor(autumn, all).includes('falling') && typesFor(autumn, all).includes('trees'))
  assert.deepEqual(typesFor(spring, none), ['mist'])
  assert.ok(typesFor(spring, all).includes('falling'))
})

test('winter brings snow only where the city has snow', () => {
  const winter = findSeason('winter')
  assert.ok(!typesFor(winter, none).includes('snowfall'))
  assert.ok(typesFor(winter, { ...none, snow: true }).includes('snowfall'))
})

test('Halloween lanterns and grave candles come from the city traits', () => {
  const h = findVariant('halloween')
  assert.ok(!typesFor(h, none).includes('windowLanterns'))
  assert.ok(!typesFor(h, none).includes('graveCandles'))
  assert.ok(typesFor(h, { ...none, halloween: true }).includes('windowLanterns'))
  assert.ok(!typesFor(h, { ...none, halloween: true }).includes('graveCandles'), 'pumpkins without candles')
  assert.ok(typesFor(h, { ...none, allSaintsCandles: true }).includes('graveCandles'))
  assert.ok(typesFor(h, none).includes('mist'), 'the mood stays everywhere')
})

test('a summer night is light only where the city has light nights', () => {
  const summer = findSeason('summer')
  const light = withLook({ ...stockholm, traits: { ...stockholm.traits, lightNights: true } }, [summer])
  const dark = withLook({ ...stockholm, traits: { ...stockholm.traits, lightNights: false } }, [summer])
  assert.equal(light.moon, false)
  assert.ok(Array.isArray(dark.moon), 'the moon stays')
})

test('every season and occasion draws Stockholm, alone and together, and glows at night', () => {
  const restore = installCanvas()
  try {
    const pairs = [
      ...VARIANTS.map((v) => [v]),
      [findVariant('halloween'), findSeason('autumn')],
      [findVariant('christmas'), findSeason('summer')],
    ]
    for (const variants of pairs) {
      const def = withLook(stockholm, [...variants].reverse())
      const city = buildCity(def, new THREE.Scene(), -9.75, { variants, settings: { snow: 0.6 } })
      for (const t of [0, 0.5, 1]) city.update(t, t, t * 3)
      assert.ok(city.root.children.length > 10, variants.map((v) => v.id).join('+'))
    }
  } finally { restore() }
})
