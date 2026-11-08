// A Formula 1 car built from toy bricks, on a plain floor under a night sky.
// As the book closes the bricks fly apart in all directions, tumbling, and
// they come together again as it opens. The bricks are generic: studs on top,
// no maker's name, badge or number.

import { formula1 } from './formula1.js'
import { STUD, PLATE } from '../model.js'

const RED = '#c8302a'
const WHITE = '#efeae0'
const BLACK = '#24262c'
const GREY = '#9ea3ad'
const YELLOW = '#f2c230'

// The underside of the floor, above the track.
const BASE = 0.6

// A brick by its corner on the stud grid: x0 and z0 in studs, the bottom on
// plate `layer` above BASE. nx and nz are its size in studs.
function brick(x0, z0, nx, nz, layer, plates, tint, extra = {}) {
  return {
    kind: 'brick',
    studs: [nx, nz],
    plates,
    tint,
    at: [(x0 + nx / 2) * STUD, BASE + (layer + plates / 2) * PLATE, (z0 + nz / 2) * STUD],
    ...extra,
  }
}

const WHEEL_R = 1.7
const WHEEL_Z = 4.5 * STUD
const FRONT_X = -10 * STUD
const REAR_X = 8 * STUD

function wheel(x, side) {
  const z = side * WHEEL_Z
  return {
    // Out to the side, along the axle it slides onto.
    from: [0, 1.5, side * 6],
    pieces: [
      { kind: 'wheel', radius: WHEEL_R, width: 1.4, tint: BLACK, at: [x, WHEEL_R, z] },
      { kind: 'wheel', radius: 1.05, width: 1.46, tint: GREY, at: [x, WHEEL_R, z] },
      { kind: 'wheel', radius: 0.3, width: 1.62, tint: BLACK, at: [x, WHEEL_R, z] },
      // The axle arm from the body to the wheel, a black plate.
      brick(x / STUD - 0.5, side > 0 ? 1 : -4, 1, 3, 3, 1, BLACK, { tile: true }),
    ],
  }
}

// Every brick flies on its own: out from the middle of the car and up, and
// it tumbles on the way. A wheel, the halo and the helmet stay whole. The
// bricks keep the building order, so the floor lands first and the helmet last.
function apart(groups) {
  const out = []
  for (const group of groups) {
    const loose = group.pieces.every((p) => p.kind === 'brick')
    for (const pieces of loose ? group.pieces.map((p) => [p]) : [group.pieces]) {
      const [x, y, z] = pieces.find((p) => p.kind === 'brick')?.at ?? pieces[0].at
      const n = out.length
      const [gx, gy, gz] = group.from
      out.push({
        from: [x * 1.6 + gx, 7 + y * 2 + gy, z * 2.2 + gz],
        spin: [Math.sin(n * 1.7) * 2, Math.sin(n * 2.3) * 3, Math.sin(n * 0.9) * 2],
        pieces,
      })
    }
  }
  return out.map((part, i) => ({ ...part, delay: i / (out.length - 1) }))
}

const car = {
  at: [1.6, 0, -25],
  turn: 0.75,
  scale: 0.6,
  plastic: true,
  parts: apart([
    {
      // Step 1: the floor, a long black plate and the diffuser at the back.
      from: [0, 2, 0],
      pieces: [brick(-9, -3, 18, 6, 0, 1, BLACK), brick(9, -3, 2, 6, 0, 1, BLACK, { tile: true })],
    },
    {
      // Step 2: the tub around the cockpit, and the seat.
      from: [0, 4, 0],
      pieces: [brick(-7, -1, 4, 2, 1, 3, RED), brick(0, -1, 6, 2, 1, 3, RED), brick(-3, -1, 3, 2, 1, 1, BLACK)],
    },
    {
      // Step 3: the left side pod.
      from: [0, 5, 4],
      pieces: [brick(0, 1, 4, 2, 1, 3, RED), brick(4, 1, 2, 2, 1, 3, RED, { slope: { to: 1, flat: 1 } })],
    },
    {
      // Step 4: the right side pod.
      from: [0, 5, -4],
      pieces: [brick(0, -3, 4, 2, 1, 3, RED), brick(4, -3, 2, 2, 1, 3, RED, { slope: { to: 1, flat: 1 } })],
    },
    {
      // Step 5: the nose, with a white stripe on top.
      from: [-5, 6, 0],
      pieces: [
        brick(-13, -1, 6, 2, 1, 1, RED),
        brick(-12, -1, 3, 2, 2, 1, WHITE, { tile: true }),
        brick(-9, -1, 2, 2, 2, 2, RED, { slope: { to: -1, flat: 1 } }),
      ],
    },
    {
      // Step 6: the front of the cockpit.
      from: [0, 8, 0],
      pieces: [brick(-7, -1, 2, 2, 4, 1, WHITE, { tile: true }), brick(-5, -1, 2, 2, 4, 3, RED, { slope: { to: -1, flat: 1 } })],
    },
    {
      // Step 7: the engine cover, falling away to the back.
      from: [2, 9, 0],
      pieces: [brick(0, -1, 6, 2, 4, 3, RED), brick(6, -1, 3, 2, 1, 6, RED, { slope: { to: 1, flat: 1 } })],
    },
    {
      // Step 8: the air box over the driver's head, and the white panel.
      from: [0, 11, 0],
      pieces: [brick(0, -1, 2, 2, 7, 3, RED), brick(2, -1, 4, 2, 7, 1, WHITE, { tile: true })],
    },
    {
      // Step 9: the front wing, with white end plates.
      from: [-5, 5, 0],
      pieces: [
        brick(-16, -5, 3, 10, -1, 1, BLACK),
        brick(-14, -5, 1, 10, 0, 1, RED, { tile: true }),
        brick(-16, -5, 2, 1, 0, 3, WHITE),
        brick(-16, 4, 2, 1, 0, 3, WHITE),
      ],
    },
    {
      // Step 10: the rear wing on its pillar, with black end plates.
      from: [4, 10, 0],
      pieces: [
        brick(10, -1, 1, 2, 1, 9, BLACK),
        brick(9, -5, 3, 10, 10, 1, WHITE),
        brick(11, -5, 1, 10, 11, 1, RED, { tile: true }),
        brick(9, -5, 3, 1, 5, 6, BLACK),
        brick(9, 4, 3, 1, 5, 6, BLACK),
      ],
    },
    // Steps 11 to 14: the wheels, front to back.
    wheel(FRONT_X, 1),
    wheel(FRONT_X, -1),
    wheel(REAR_X, 1),
    wheel(REAR_X, -1),
    {
      // Step 15: the halo over the cockpit.
      from: [0, 13, 0],
      pieces: [
        { kind: 'ring', radius: 0.95, tube: 0.12, arc: Math.PI, tint: BLACK, at: [-1.2, BASE + 4 * PLATE + 0.25, 0], rot: [-Math.PI / 2, 0, Math.PI / 2], scale: [1, 1.4, 1] },
        brick(-4, -0.5, 1, 1, 4, 3, BLACK, { tile: true }),
      ],
    },
    {
      // Step 16: the driver's helmet, last.
      from: [0, 15, 0],
      pieces: [
        { kind: 'ball', radius: 0.5, tint: YELLOW, at: [-1.2, BASE + 4 * PLATE + 0.45, 0] },
        { kind: 'box', size: [0.12, 0.22, 0.6], tint: BLACK, at: [-1.68, BASE + 4 * PLATE + 0.5, 0] },
      ],
    },
  ]),
}

export const bricks = {
  ...formula1,
  id: 'bricks',
  name: { sv: 'Klossbil', en: 'Brick car' },
  palette: [RED, WHITE, YELLOW],
  // A plain night: one low line of hills behind the car, and nothing else.
  layers: [{ z: -72, tint: '#3a4064', items: [{ type: 'hill', x0: -64, x1: 64, heights: [2, 3, 3.6, 3.2, 2.4, 2] }] }],
  model: car,
}
