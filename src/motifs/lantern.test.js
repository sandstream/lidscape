import test from 'node:test'
import assert from 'node:assert/strict'
import { snowLantern } from './lantern.js'
import { MOTIFS } from './index.js'
import { findCity } from '../cities/index.js'
import { buildModel } from '../model.js'
import * as THREE from 'three'

test('the snow lantern is a motif with snow and the roof comes last', () => {
  assert.equal(snowLantern.kind, 'motif')
  assert.ok(MOTIFS.includes(snowLantern))
  assert.equal(findCity('lantern'), snowLantern)
  assert.equal(snowLantern.traits.snow, true)
  const parts = snowLantern.model.parts
  const last = parts.reduce((a, b) => (b.delay > a.delay ? b : a))
  assert.ok(last.pieces[0].at[1] > 13, 'the roof goes on last')
  const directions = new Set(parts.map(({ from }) => from.map((v) => Math.sign(Math.round(v))).join()))
  assert.ok(directions.size >= 6, `only ${directions.size} directions`)
})

test('no motif shows hover labels', () => {
  for (const motif of MOTIFS) {
    for (const layer of motif.layers) for (const item of layer.items) assert.equal(item.label, undefined, `${motif.id} has a label`)
  }
})

test('the lamp and the snow come on only when the lantern is whole', () => {
  const paper = (tint) => new THREE.MeshStandardMaterial({ color: tint })
  const { root, update } = buildModel(snowLantern.model, paper)
  const lamp = root.children.find((c) => c.isPointLight)
  const snow = root.children.find((c) => c.isPoints)
  update(0.3, 1)
  assert.equal(lamp.intensity, 0)
  assert.equal(snow.visible, false)
  update(1, 1)
  assert.ok(lamp.intensity > 10)
  assert.equal(snow.visible, true)
  const before = [...snow.geometry.attributes.position.array.slice(0, 3)]
  update(1, 2)
  assert.notDeepEqual([...snow.geometry.attributes.position.array.slice(0, 3)], before, 'the snow swirls')
  const glass = []
  root.traverse((m) => m.isMesh && m.material.transparent && glass.push(m))
  assert.equal(glass.length, 3, 'three glass sides')
})
