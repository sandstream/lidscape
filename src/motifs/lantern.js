// A snow lantern shaped as a red telephone box, as sold for Christmas: a
// Father Christmas stands inside on snow by a fir tree, a lamp glows warm, and
// snow swirls behind the glass. It stands on a snowy hill at night with firs on
// cards behind it. The lantern assembles from its parts as the book opens: the
// base, the frame, the figure, then the glass sides, the sign band and the roof.
// It falls apart in all directions as the book closes. It carries no crown,
// lettering or maker's mark. Units are centimetres behind the screen.

const RED = '#b5302a'
const DARK_RED = '#8a2621'
const SNOW = '#f2f1ec'
const FIR = '#2f6b4f'
const FIR_DARK = '#244e40'
const SKIN = '#f0c7a8'
const BLACK = '#25262b'
const GOLD = '#e0b04a'
const GREEN = '#3f8a5c'
const SIGN = '#f6ead0'
const FAR = '#4b5784'
const NEAR = '#cfd6e6'

// Half the width of the box between the outer faces of the corner posts.
const HALF = 2.9
// The glass runs from the bottom rail to the top rail.
const GLASS_LOW = 2.7
const GLASS_HIGH = 11.5

// Turns pieces about the y axis, so one face can be drawn once and used on
// each side of the box.
function turn(pieces, angle) {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return pieces.map((p) => {
    const [x, y, z] = p.at
    const [rx, ry, rz] = p.rot ?? [0, 0, 0]
    return { ...p, at: [x * c + z * s, y, -x * s + z * c], rot: [rx, ry + angle, rz] }
  })
}

// One glazed face, drawn on the +z side: rails, three columns and six rows of
// panes, and the glass.
function face() {
  const height = GLASS_HIGH - GLASS_LOW
  const mid = (GLASS_LOW + GLASS_HIGH) / 2
  return [
    { kind: 'box', size: [5.0, 1.2, 0.4], tint: RED, at: [0, 2.1, HALF] },
    { kind: 'box', size: [5.0, 0.5, 0.4], tint: RED, at: [0, 11.75, HALF] },
    ...[-5 / 6, 5 / 6].map((x) => ({ kind: 'box', size: [0.16, height, 0.22], tint: RED, at: [x, mid, HALF + 0.05] })),
    ...[1, 2, 3, 4, 5].map((k) => ({ kind: 'box', size: [5.0, 0.14, 0.22], tint: RED, at: [0, GLASS_LOW + (height * k) / 6, HALF + 0.05] })),
    { kind: 'box', size: [5.0, height, 0.06], tint: '#e4eef5', glass: true, at: [0, mid, HALF - 0.05] },
  ]
}

// A fir tree: three green cones on a short trunk.
function fir(x, z, size) {
  return [
    { kind: 'cylinder', radius: 0.12 * size, height: 0.5 * size, tint: '#6b4a34', at: [x, 2.0 + 0.25 * size, z] },
    { kind: 'cylinder', radius: 0.75 * size, radiusTop: 0, height: 1.3 * size, tint: FIR, at: [x, 2.0 + 1.0 * size, z] },
    { kind: 'cylinder', radius: 0.6 * size, radiusTop: 0, height: 1.1 * size, tint: FIR, at: [x, 2.0 + 1.5 * size, z] },
    { kind: 'cylinder', radius: 0.42 * size, radiusTop: 0, height: 0.9 * size, tint: FIR, at: [x, 2.0 + 2.0 * size, z] },
    { kind: 'ball', radius: 0.1 * size, glow: GOLD, at: [x, 2.0 + 2.5 * size, z] },
  ]
}

// Father Christmas, about 4.5 tall, facing +z.
function santa(x, z) {
  const at = (dx, y, dz) => [x + dx, y, z + dz]
  return [
    ...[-0.32, 0.32].map((dx) => ({ kind: 'box', size: [0.48, 0.4, 0.8], tint: BLACK, at: at(dx, 2.2, 0.1) })),
    { kind: 'cylinder', radius: 1.0, radiusTop: 0.72, height: 2.6, tint: RED, at: at(0, 3.7, 0) },
    { kind: 'cylinder', radius: 1.05, height: 0.3, tint: SNOW, at: at(0, 2.5, 0) },
    { kind: 'cylinder', radius: 0.9, height: 0.26, tint: BLACK, at: at(0, 3.6, 0) },
    { kind: 'box', size: [0.3, 0.3, 0.1], tint: GOLD, at: at(0, 3.6, 0.88) },
    ...[-1, 1].map((side) => ({ kind: 'box', size: [0.38, 1.5, 0.38], tint: RED, at: at(side * 0.92, 4.25, 0.15), rot: [0.3, 0, side * 0.35] })),
    ...[-1, 1].map((side) => ({ kind: 'ball', radius: 0.22, tint: BLACK, at: at(side * 1.15, 3.6, 0.45) })),
    { kind: 'ball', radius: 0.58, tint: SKIN, at: at(0, 5.45, 0) },
    { kind: 'ball', radius: 0.5, tint: SNOW, at: at(0, 5.05, 0.3), scale: [1.05, 1.15, 0.7] },
    { kind: 'cylinder', radius: 0.64, height: 0.22, tint: SNOW, at: at(0, 5.85, 0) },
    { kind: 'cylinder', radius: 0.58, radiusTop: 0, height: 1.2, tint: RED, at: at(0.12, 6.5, 0), rot: [0, 0, -0.3] },
    { kind: 'ball', radius: 0.2, tint: SNOW, at: at(0.45, 7.05, 0) },
  ]
}

// A present with a ribbon both ways.
function present(x, z, size, tint) {
  const y = 2.0 + size / 2
  return [
    { kind: 'box', size: [size, size, size], tint, at: [x, y, z] },
    { kind: 'box', size: [size + 0.04, size + 0.04, 0.14], tint: GOLD, at: [x, y, z] },
    { kind: 'box', size: [0.14, size + 0.04, size + 0.04], tint: GOLD, at: [x, y, z] },
  ]
}

const lantern = {
  // Small enough that the whole lantern shows on a phone held upright.
  at: [0.4, 0, -26],
  turn: -0.38,
  scale: 0.66,
  lights: [{ at: [0, 10.2, 1.2], color: '#ffd59a', intensity: 24, distance: 26 }],
  snow: { at: [0, 7.1, 0], size: [4.8, 8.6, 4.8], count: 320 },
  parts: [
    {
      // The base: a dark red plinth with a step on top.
      from: [0, -8, 0],
      delay: 0,
      pieces: [
        { kind: 'box', size: [7.2, 1.2, 7.2], tint: DARK_RED, at: [0, 0.6, 0] },
        { kind: 'box', size: [6.6, 0.3, 6.6], tint: RED, at: [0, 1.35, 0] },
      ],
    },
    {
      // The snow on the floor inside, with two fir trees.
      from: [0, 14, -4],
      spin: [0, 1.4, 0],
      delay: 0.08,
      pieces: [{ kind: 'box', size: [5.4, 0.5, 5.4], tint: SNOW, at: [0, 1.75, 0] }, ...fir(-1.6, -1.5, 1.6), ...fir(1.8, -1.9, 1.1)],
    },
    {
      // The frame: four corner posts and the back wall.
      from: [0, 3, -16],
      spin: [0.3, 0, 0],
      delay: 0.16,
      pieces: [
        ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => ({ kind: 'box', size: [0.8, 11, 0.8], tint: RED, at: [sx * (HALF - 0.4), 7.0, sz * (HALF - 0.4)] })),
        { kind: 'box', size: [5.0, 10.6, 0.3], tint: DARK_RED, at: [0, 7.0, -(HALF - 0.2)] },
        // A pale winter sky painted on the inside of the back wall.
        { kind: 'box', size: [4.8, 9.0, 0.05], tint: '#c8d5ea', at: [0, 7.0, -(HALF - 0.38)] },
      ],
    },
    {
      // Father Christmas drops in from above.
      from: [-3, 20, 6],
      spin: [0, 4, 0],
      delay: 0.3,
      pieces: santa(0.2, 0.2),
    },
    {
      // The presents at his feet.
      from: [9, 6, 9],
      spin: [1.5, 0, 1],
      delay: 0.38,
      pieces: [...present(1.6, 1.4, 0.8, GREEN), ...present(-1.5, 1.5, 0.6, '#3d5fa0')],
    },
    // The glass sides: the left, the right, then the door at the front.
    { from: [-16, 2, 0], spin: [0, 0, 0.6], delay: 0.5, pieces: turn(face(), -Math.PI / 2) },
    { from: [16, 2, 0], spin: [0, 0, -0.6], delay: 0.58, pieces: turn(face(), Math.PI / 2) },
    { from: [0, 3, 18], spin: [0, 0.7, 0], delay: 0.66, pieces: face() },
    {
      // The band under the roof, with a lit sign on every side.
      from: [0, 14, 4],
      spin: [0, -0.8, 0],
      delay: 0.78,
      pieces: [
        { kind: 'box', size: [6.4, 1.4, 6.4], tint: RED, at: [0, 13.0, 0] },
        ...[0, Math.PI / 2, Math.PI, -Math.PI / 2].flatMap((a) => turn([{ kind: 'box', size: [4.2, 0.8, 0.1], glow: SIGN, at: [0, 13.0, 3.22] }], a)),
      ],
    },
    {
      // The roof: two steps and a low dome, last to come down.
      from: [0, 22, 0],
      spin: [0.5, 1.2, 0],
      delay: 1,
      pieces: [
        { kind: 'box', size: [7.0, 0.35, 7.0], tint: RED, at: [0, 13.85, 0] },
        { kind: 'box', size: [6.2, 0.4, 6.2], tint: DARK_RED, at: [0, 14.2, 0] },
        { kind: 'ball', radius: 3.0, tint: RED, at: [0, 14.3, 0], scale: [1, 0.32, 1] },
        { kind: 'ball', radius: 0.35, tint: GOLD, at: [0, 15.25, 0] },
      ],
    },
  ],
}

// A fir on a card: three tiers of branches and a short trunk.
function firCard(x, h, tint = FIR_DARK) {
  const w = h * 0.42
  return {
    type: 'outline',
    x,
    tint,
    points: [
      [-0.12 * w, 0],
      [0.12 * w, 0],
      [0.12 * w, 0.12 * h],
      [w, 0.12 * h],
      [0.45 * w, 0.42 * h],
      [0.8 * w, 0.42 * h],
      [0.3 * w, 0.7 * h],
      [0.55 * w, 0.7 * h],
      [0, h],
      [-0.55 * w, 0.7 * h],
      [-0.3 * w, 0.7 * h],
      [-0.8 * w, 0.42 * h],
      [-0.45 * w, 0.42 * h],
      [-w, 0.12 * h],
      [-0.12 * w, 0.12 * h],
    ],
  }
}

export const snowLantern = {
  id: 'lantern',
  kind: 'motif',
  name: { sv: 'Snölykta', en: 'Snow lantern' },
  // A clear winter night: deep blue above, a cold pale blue low down.
  sky: { top: '#0c1430', horizon: '#46578a', blend: [0.4, 0.75] },
  windows: { dark: '#2a2e3c', litShare: 0.7 },
  moon: [32, 46],
  light: { sky: '#b9c6ec', ground: '#3a4058', key: '#eef2ff', keyIntensity: 2.2, keyFrom: [-30, 30, 40] },
  floor: '#dfe3ec',
  // A frozen pond in front mirrors the lantern's glow.
  water: { color: '#9aa8c4', zFrom: -15, zTo: 6 },
  palette: [RED, SNOW, FIR],
  traits: { snow: true, adventStars: false, ice: true },
  model: lantern,
  layers: [
    {
      z: -74,
      tint: FAR,
      items: [
        { type: 'hill', x0: -64, x1: 6, heights: [3, 5, 7, 6, 4.5, 3] },
        { type: 'hill', x0: 0, x1: 64, heights: [2.5, 4.5, 6.5, 5.5, 4, 2.5] },
      ],
    },
    {
      z: -58,
      items: [-46, -38, -31, 27, 35, 44].map((x, i) => firCard(x, 11 + (i % 3) * 2.5)),
    },
    {
      z: -44,
      tint: NEAR,
      items: [
        { type: 'hill', x0: -58, x1: -8, heights: [2, 3.5, 4.5, 3.5, 2] },
        { type: 'hill', x0: 8, x1: 58, heights: [2, 3, 4.2, 3.6, 2] },
      ],
    },
    {
      z: -36,
      items: [-30, -22, 20, 29].map((x, i) => firCard(x, 8 + (i % 2) * 3, FIR)),
    },
  ],
}
