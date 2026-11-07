// A motif in the round: parts made of paper pieces that fly in from their own
// directions as the book opens and fall apart again as it closes. A city stands
// up from flat cards; a model assembles instead.
//
// def.model = { at: [x, y, z], turn: radians about y, scale, steps, plastic, parts: [part, ...] }
// part = { from: [x, y, z], spin: [x, y, z], delay: 0..1, pieces: [piece, ...] }
// A piece is one of PIECES below, placed with at: [x, y, z] and rot: [x, y, z].
//
// steps: true builds the model one part at a time, as in building instructions.
// The parts that wait hang in an exploded view: each one out along its own
// `from` line, with a dashed guide line home and its step number.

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
  // A toy building brick: studs: [x, z] on a grid of STUD, plates high, with
  // studs on top. tile: true leaves the top smooth. slope: { to: 1 or -1, flat }
  // cuts the top down towards +x or -x and keeps studs on `flat` rows only.
  brick(piece) {
    const [nx, nz] = piece.studs
    const w = nx * STUD - GAP
    const d = nz * STUD - GAP
    const h = (piece.plates ?? 3) * PLATE
    let body
    let flatRows = nx
    if (piece.slope) {
      flatRows = piece.slope.flat ?? 1
      const to = piece.slope.to ?? -1
      const edge = w / 2 - flatRows * STUD + GAP / 2
      const low = Math.min(PLATE, h)
      // The side outline in x and y, from the high flat end down to the low edge.
      const pts = to < 0
        ? [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-edge, h], [-w / 2, low]]
        : [[-w / 2, 0], [w / 2, 0], [w / 2, low], [edge, h], [-w / 2, h]]
      body = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: false })
      body.translate(0, -h / 2, -d / 2)
    } else {
      body = new THREE.BoxGeometry(w, h, d)
    }
    const parts = [body]
    if (!piece.tile) {
      const to = piece.slope?.to ?? -1
      for (let i = 0; i < nx; i++) {
        const onFlat = piece.slope ? (to < 0 ? i >= nx - flatRows : i < flatRows) : true
        if (!onFlat) continue
        for (let k = 0; k < nz; k++) {
          const stud = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 14)
          stud.translate((i - (nx - 1) / 2) * STUD, h / 2 + STUD_H / 2, (k - (nz - 1) / 2) * STUD)
          parts.push(stud)
        }
      }
    }
    return merge(parts)
  },
}

// Toy brick sizes in model units: a stud pitch of 0.8, three plates to a brick.
export const STUD = 0.8
export const PLATE = 0.32
const GAP = 0.02
const STUD_R = 0.24
const STUD_H = 0.17

// One geometry from several, so a brick with its studs is one draw call.
function merge(geometries) {
  const flat = geometries.map((g) => (g.index ? g.toNonIndexed() : g))
  const count = flat.reduce((n, g) => n + g.attributes.position.count, 0)
  const position = new Float32Array(count * 3)
  const normal = new Float32Array(count * 3)
  let at = 0
  for (const g of flat) {
    position.set(g.attributes.position.array, at * 3)
    normal.set(g.attributes.normal.array, at * 3)
    at += g.attributes.position.count
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(position, 3))
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  return out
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
const STEP_SPAN = 0.1
const STEP_END = 0.95
const HOVER = 0.06
const ease = (v) => 1 - Math.pow(1 - v, 3)
const clamp01 = (v) => Math.min(1, Math.max(0, v))

export function buildModel(model, paper) {
  const steps = model.steps === true
  if (model.plastic) {
    const shiny = new Map()
    paper = (tint) => {
      if (!shiny.has(tint)) shiny.set(tint, new THREE.MeshStandardMaterial({ color: tint, roughness: 0.38, metalness: 0 }))
      return shiny.get(tint)
    }
  }
  const root = new THREE.Group()
  root.position.set(...model.at)
  root.rotation.y = model.turn ?? 0
  root.scale.setScalar(model.scale ?? 1)
  const parts = []
  model.parts.forEach((part) => {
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
    const built = { def: part, group }
    parts.push(built)
    if (steps) {
      // Steps follow the order of the parts unless a part sets its own delay.
      built.def = { ...part, delay: part.delay ?? (model.parts.length > 1 ? (parts.length - 1) / (model.parts.length - 1) : 0) }
      // The guide runs from the part's centre at home out to where it hangs.
      // The group has no parent yet, so its box is in model space.
      const centre = new THREE.Box3().setFromObject(group).getCenter(new THREE.Vector3())
      const guide = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...(part.from ?? [0, 0, 0]))]),
        guideMaterial()
      )
      guide.computeLineDistances()
      guide.position.copy(centre)
      root.add(guide)
      const number = stepNumber(parts.length)
      root.add(number)
      Object.assign(built, { centre, guide, number })
    }
    root.add(group)
  })

  // In steps, part i of n starts at i/n of STEP_END and needs STEP_SPAN to land.
  const span = steps ? STEP_SPAN : SPAN
  const start = steps ? STEP_END - STEP_SPAN : START
  // A part that waits hangs in view once the book is this far open.
  const hover = HOVER

  function update(progress) {
    for (const { def, group, centre, guide, number } of parts) {
      const away = 1 - ease(clamp01((progress - (def.delay ?? 0) * start) / span))
      const [fx, fy, fz] = def.from ?? [0, 0, 0]
      const [sx, sy, sz] = def.spin ?? [0, 0, 0]
      group.position.set(fx * away, fy * away, fz * away)
      group.rotation.set(sx * away, sy * away, sz * away)
      group.visible = steps ? progress > hover : away < 0.999
      if (guide) {
        guide.scale.setScalar(Math.max(away, 1e-4))
        guide.visible = group.visible && away > 0.02
        number.position.set(centre.x + fx * away, centre.y + fy * away + 1.4, centre.z + fz * away)
        number.visible = group.visible && away > 0.35
      }
    }
  }

  return { root, parts, update }
}

let sharedGuide = null
function guideMaterial() {
  sharedGuide ??= new THREE.LineDashedMaterial({ color: '#f1ead8', dashSize: 0.35, gapSize: 0.25, transparent: true, opacity: 0.75 })
  return sharedGuide
}

// A round label with the step number, as in a building instructions booklet.
function stepNumber(n) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, transparent: true }))
  sprite.scale.set(1.3, 1.3, 1)
  sprite.renderOrder = 10
  if (typeof document === 'undefined') return sprite
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f6f0e1'
  ctx.beginPath()
  ctx.arc(64, 64, 58, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 6
  ctx.strokeStyle = '#2b2f3a'
  ctx.stroke()
  ctx.fillStyle = '#2b2f3a'
  ctx.font = 'bold 64px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(String(n), 64, 68)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  sprite.material.map = texture
  return sprite
}
