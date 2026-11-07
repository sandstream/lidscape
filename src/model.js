// A motif in the round: parts made of paper pieces that fly in from their own
// directions as the book opens and fall apart again as it closes. A city stands
// up from flat cards; a model assembles instead.
//
// def.model = { at: [x, y, z], turn: radians about y, scale, parts: [part, ...] }
// part = { from: [x, y, z], spin: [x, y, z], delay: 0..1, pieces: [piece, ...] }
// A piece is one of PIECES below, placed with at: [x, y, z] and rot: [x, y, z].

import * as THREE from 'three'

// Keep in step with MODEL_PIECES in tools/check-cities.mjs.
export const PIECES = {
  // A side outline in x and y, cut from card `depth` thick, centred on z = 0.
  // taper: [[x, share], ...] narrows the depth along x, as a nose narrows.
  profile(piece) {
    const shape = new THREE.Shape(piece.points.map(([x, y]) => new THREE.Vector2(x, y)))
    const geo = new THREE.ExtrudeGeometry(shape, { depth: piece.depth, bevelEnabled: false, curveSegments: 6 })
    geo.translate(0, 0, -piece.depth / 2)
    if (piece.taper) {
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) * taperAt(piece.taper, pos.getX(i)))
      geo.computeVertexNormals()
    }
    return geo
  },
  box: (piece) => new THREE.BoxGeometry(...piece.size),
  // A cylinder round the z axis: a wheel or a rim.
  wheel: (piece) => new THREE.CylinderGeometry(piece.radius, piece.radius, piece.width, 32).rotateX(Math.PI / 2),
  // A ring round the z axis; arc below a full turn leaves it open.
  ring: (piece) => new THREE.TorusGeometry(piece.radius, piece.tube, 8, 36, piece.arc ?? Math.PI * 2),
  ball: (piece) => new THREE.SphereGeometry(piece.radius, 20, 14),
}

function taperAt(points, x) {
  if (x <= points[0][0]) return points[0][1]
  for (let i = 1; i < points.length; i++) {
    const [x1, s1] = points[i]
    const [x0, s0] = points[i - 1]
    if (x <= x1) return s0 + ((s1 - s0) * (x - x0)) / (x1 - x0)
  }
  return points[points.length - 1][1]
}

// Each part needs this share of the opening to fly home. Parts start at
// delay * START, so the last one is home before the book is wide open.
const SPAN = 0.5
const START = 0.42
const ease = (v) => 1 - Math.pow(1 - v, 3)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

export function buildModel(model, paper) {
  const root = new THREE.Group()
  root.position.set(...model.at)
  root.rotation.y = model.turn ?? 0
  root.scale.setScalar(model.scale ?? 1)
  const parts = model.parts.map((part) => {
    const group = new THREE.Group()
    for (const piece of part.pieces) {
      const mesh = new THREE.Mesh(PIECES[piece.kind](piece), paper(piece.tint))
      mesh.position.set(...(piece.at ?? [0, 0, 0]))
      mesh.rotation.set(...(piece.rot ?? [0, 0, 0]))
      if (piece.scale) mesh.scale.set(...piece.scale)
      mesh.castShadow = true
      mesh.receiveShadow = true
      group.add(mesh)
    }
    root.add(group)
    return { def: part, group }
  })

  function update(progress) {
    for (const { def, group } of parts) {
      const away = 1 - ease(clamp01((progress - (def.delay ?? 0) * START) / SPAN))
      const [fx, fy, fz] = def.from ?? [0, 0, 0]
      const [sx, sy, sz] = def.spin ?? [0, 0, 0]
      group.position.set(fx * away, fy * away, fz * away)
      group.rotation.set(sx * away, sy * away, sz * away)
      group.visible = away < 0.999
    }
  }

  return { root, parts, update }
}
