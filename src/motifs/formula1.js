// A Formula 1 car on a wet start line at a night race. Back to front: hills
// under floodlights, grandstands and the start-light gantry on cards, then the
// car in the round, then the kerb and a chequered flag. The car assembles from
// its parts as the book opens and falls apart in all directions as it closes.
// The parts wait in an exploded view and go home in numbered steps while the
// start lights come on. Its shape and red, white and black colour fields
// follow a 2024 scale model seen from the front left. It carries no team badge, number or sponsor marks.
// Units are centimetres behind the screen, as in the cities.

const RED = '#c23a31'
const WHITE = '#ece6da'
const TYRE = '#22242a'
const RIM = '#b8322b'
const STRIPE = '#e2c04a'
const CARBON = '#2c2f37'
const HELMET = '#e8c24a'
const STAND = '#8c8ea6'
const STEEL = '#5d6273'
const FAR = '#4d5272'

// The car's nose points to -x. The model turns it towards the viewer, as in
// the reference photograph. Lengths: front wing tip to rear wing, about 21.
const FRONT_AXLE = -6
const REAR_AXLE = 5.6
const TRACK = 3.1
const WHEEL_R = 1.35

function wheelPart(x, side, delay) {
  return {
    from: [x < 0 ? -5 : 5, 3, side * 18],
    spin: [0, 0, side * 9],
    delay,
    pieces: [
      { kind: 'wheel', radius: WHEEL_R, width: 1.4, tint: TYRE, at: [x, WHEEL_R, side * TRACK] },
      { kind: 'wheel', radius: 0.82, width: 1.44, tint: RIM, at: [x, WHEEL_R, side * TRACK] },
      { kind: 'ring', radius: 1.08, tube: 0.05, tint: STRIPE, at: [x, WHEEL_R, side * (TRACK + 0.71)] },
      { kind: 'wheel', radius: 0.22, width: 1.5, tint: TYRE, at: [x, WHEEL_R, side * TRACK] },
    ],
  }
}

// Wishbones from the chassis to each wheel, two to a side.
function arms(x) {
  return [1, -1].flatMap((side) => [
    { kind: 'box', size: [0.14, 0.1, 2.1], tint: CARBON, at: [x - 0.15, 1.15, side * 1.9], rot: [0, 0.12 * side, 0] },
    { kind: 'box', size: [0.14, 0.1, 2.1], tint: CARBON, at: [x + 0.15, 1.6, side * 1.9], rot: [0, -0.12 * side, 0] },
  ])
}

const car = {
  // Small enough that the whole car shows on a phone held upright.
  at: [1.2, 0, -25],
  turn: 0.75,
  scale: 0.78,
  // The parts wait in an exploded view and go home one numbered step at a
  // time. As the book closes they fly out again, each along its own line.
  steps: true,
  // The five start lights come on one by one while the car is built, and all
  // go out as the last part lands: the race starts.
  signals: [-5, -2.5, 0, 2.5, 5].map((x, i) => ({ at: [x, 8.0, -39.3], color: '#ff2a1f', radius: 0.48, on: [0.5 + i * 0.08, 0.93] })),
  parts: [
    {
      // The floor: a black plate under the whole car, wider at the back.
      from: [0, -0.2, 0],
      spin: [0, 0, 0],
      delay: 0,
      pieces: [
        { kind: 'box', size: [12.5, 0.14, 4.6], tint: CARBON, at: [2.2, 0.3, 0] },
        { kind: 'box', size: [3.2, 0.5, 4.2], tint: CARBON, at: [7.6, 0.55, 0], rot: [0, 0, -0.18] },
      ],
    },
    {
      // Chassis, nose and engine cover in one red piece.
      from: [0, 20, 0],
      spin: [0, 0, 0.5],
      delay: 0.1,
      pieces: [
        {
          kind: 'profile',
          tint: RED,
          depth: 1.8,
          taper: [[-9.8, 0.42], [-3.2, 1], [3.6, 1], [9.2, 0.55]],
          points: [[-9.8, 0.75], [-9.8, 1.05], [-4.5, 1.95], [-2.2, 2.3], [-1.6, 2.1], [0.4, 2.1], [0.8, 2.6], [1.2, 3.5], [2.4, 3.5], [3.2, 2.8], [8.6, 1.6], [9.2, 1.2], [9.2, 0.4], [-4, 0.4]],
        },
        // The air intake over the driver's head
        { kind: 'box', size: [0.5, 0.55, 0.9], tint: CARBON, at: [1.05, 3.0, 0] },
      ],
    },
    {
      // The side pods, one each side of the chassis.
      from: [2, 3, 0],
      spin: [0, 0, 0],
      delay: 0.2,
      pieces: [1, -1].map((side) => ({
        kind: 'profile',
        tint: RED,
        depth: 1.4,
        at: [0, 0, side * 1.55],
        taper: [[-2.6, 0.7], [-1.2, 1], [6.8, 0.6]],
        points: [[-2.6, 0.42], [-2.6, 1.55], [-1.4, 1.95], [1.6, 1.85], [6.8, 1.0], [6.8, 0.42]],
      })),
    },
    {
      // The white panel along the engine cover, as on the model.
      from: [6, 14, 0],
      spin: [0.6, 0, 0],
      delay: 0.3,
      pieces: [{ kind: 'profile', tint: WHITE, depth: 1.86, taper: [[0.6, 1], [6.5, 0.8]], points: [[0.9, 2.15], [3.2, 2.85], [6.4, 2.05], [6.0, 1.75], [2.2, 2.2]] }],
    },
    {
      // The front wing: a black main plane, red flaps and red end plates.
      from: [-18, 2, 0],
      spin: [0, 0.8, 0],
      delay: 0.36,
      pieces: [
        { kind: 'box', size: [1.9, 0.16, 8.6], tint: CARBON, at: [-9.5, 0.32, 0] },
        { kind: 'box', size: [1.0, 0.12, 8.4], tint: RED, at: [-9.2, 0.62, 0], rot: [0, 0, -0.35] },
        { kind: 'box', size: [0.7, 0.1, 8.2], tint: WHITE, at: [-8.9, 0.86, 0], rot: [0, 0, -0.5] },
        ...[1, -1].map((side) => ({ kind: 'box', size: [2.1, 1.1, 0.1], tint: RED, at: [-9.4, 0.75, side * 4.35] })),
      ],
    },
    {
      // The rear wing: a white upper wing between black end plates, on a pylon.
      from: [16, 10, 0],
      spin: [0, -0.7, 0.4],
      delay: 0.42,
      pieces: [
        { kind: 'box', size: [1.8, 0.3, 6.4], tint: WHITE, at: [9.3, 3.25, 0] },
        { kind: 'box', size: [0.9, 0.22, 6.4], tint: CARBON, at: [9.8, 3.62, 0], rot: [0, 0, 0.3] },
        { kind: 'box', size: [1.0, 0.16, 5.2], tint: CARBON, at: [9.3, 1.3, 0] },
        { kind: 'box', size: [0.35, 1.9, 0.3], tint: CARBON, at: [9.2, 2.2, 0] },
        ...[1, -1].map((side) => ({ kind: 'box', size: [2.3, 2.6, 0.12], tint: CARBON, at: [9.3, 2.65, side * 3.26] })),
      ],
    },
    {
      // Suspension arms.
      from: [0, 9, 0],
      spin: [0, 1.2, 0],
      delay: 0.5,
      pieces: [...arms(FRONT_AXLE), ...arms(REAR_AXLE)],
    },
    wheelPart(FRONT_AXLE, 1, 0.56),
    wheelPart(FRONT_AXLE, -1, 0.6),
    wheelPart(REAR_AXLE, 1, 0.64),
    wheelPart(REAR_AXLE, -1, 0.68),
    {
      // The halo over the cockpit, with its centre pillar.
      from: [-2, 15, 0],
      spin: [0.9, 0, -0.6],
      delay: 0.82,
      pieces: [
        { kind: 'ring', radius: 0.9, tube: 0.09, arc: Math.PI, tint: CARBON, at: [-0.3, 2.75, 0], rot: [-Math.PI / 2, 0, Math.PI / 2], scale: [1, 1.5, 1] },
        { kind: 'box', size: [0.14, 0.6, 0.14], tint: CARBON, at: [-1.62, 2.45, 0], rot: [0, 0, -0.35] },
      ],
    },
    {
      // The driver's yellow helmet, last to drop in.
      from: [0, 22, 0],
      spin: [0, 3, 0],
      delay: 1,
      pieces: [
        { kind: 'ball', radius: 0.42, tint: HELMET, at: [0.0, 2.45, 0] },
        { kind: 'box', size: [0.12, 0.16, 0.5], tint: TYRE, at: [-0.4, 2.5, 0] },
      ],
    },
  ],
}

// A grandstand: seat rows under a roof on thin posts. Lit seats are the crowd.
function grandstand(x0, x1) {
  const w = x1 - x0
  return [
    {
      type: 'outline',
      x: x0,
      tint: STAND,
      points: [
        [0, 0],
        [w, 0],
        [w, 7.2],
        [w - 0.4, 7.2],
        [w - 0.4, 9.2],
        [w + 1.2, 10.2],
        [-1.2, 10.2],
        [0.4, 9.2],
        [0.4, 7.2],
        [0, 7.2],
      ],
      grids: [{ x: w / 2, w: w - 2, y0: 1.2, y1: 6.8, opts: { ww: 0.5, wh: 0.4, gapX: 0.35, gapY: 0.55, skip: 0.25 } }],
    },
  ]
}

// A floodlight mast: a steel pole and a bright, pale bank of lamps on top.
const LAMPS = '#f3ead0'
function floodlight(x) {
  return [
    { type: 'outline', x, tint: STEEL, points: [[-0.35, 0], [0.35, 0], [0.2, 20], [-0.2, 20]] },
    { type: 'outline', x, tint: LAMPS, points: [[-1.8, 20], [1.8, 20], [1.8, 23.2], [-1.8, 23.2]] },
  ]
}

// The start-light gantry: a beam on two posts, five lamp pods under it.
function gantry() {
  const beam = {
    type: 'outline',
    x: 0,
    tint: CARBON,
    points: [
      [-11, 0],
      [-10.3, 0],
      [-10.3, 9.2],
      [10.3, 9.2],
      [10.3, 0],
      [11, 0],
      [11, 10.4],
      [-11, 10.4],
    ],
  }
  const pods = [-5, -2.5, 0, 2.5, 5].map((x) => ({
    type: 'outline',
    x,
    tint: CARBON,
    points: [
      [-0.8, 9.2],
      [-0.8, 7.0],
      [0.8, 7.0],
      [0.8, 9.2],
    ],
    windows: [
      { x: 0, y: 8.45, w: 0.8, h: 0.6 },
      { x: 0, y: 7.55, w: 0.8, h: 0.6 },
    ],
  }))
  // The beam and the pods meet only at an edge, so they can share a card.
  return [beam, ...pods.map((pod) => ({ ...pod, points: pod.points.map(([px, py]) => [px, py === 9.2 ? 9.19 : py]) }))]
}

// Red and white kerb blocks along the track edge.
function kerb(x0, x1) {
  const items = []
  for (let x = x0, i = 0; x < x1; x += 2.4, i++) {
    items.push({ type: 'outline', x, tint: i % 2 ? WHITE : RED, points: [[0, 0], [2.3, 0], [2.3, 0.55], [0, 0.55]] })
  }
  return items
}

// A chequered flag on a pole: the white cloth on one card, black squares on
// the card in front.
function flagCloth(x) {
  return [
    { type: 'outline', x, tint: STEEL, points: [[-0.12, 0], [0.12, 0], [0.12, 9], [-0.12, 9]] },
    { type: 'outline', x, tint: WHITE, points: [[0.12, 6.2], [4.2, 6.4], [4.4, 8.9], [0.12, 9]] },
  ]
}
function flagSquares(x) {
  const out = []
  const size = 0.68
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      if ((row + col) % 2) continue
      const px = 0.2 + col * size
      const py = 6.3 + row * size
      out.push({ type: 'outline', x, tint: TYRE, points: [[px, py], [px + size - 0.04, py], [px + size - 0.04, py + size - 0.04], [px, py + size - 0.04]] })
    }
  }
  return out
}

export const formula1 = {
  id: 'formula1',
  kind: 'motif',
  name: { sv: 'Formel 1', en: 'Formula 1' },
  // A night race: a dark violet sky with a pale glow from the floodlights low down.
  sky: { top: '#0d1230', horizon: '#5d5a8e', blend: [0.38, 0.7] },
  windows: { dark: '#2a2e3c', litShare: 0.75 },
  moon: [34, 42],
  light: { sky: '#c4c8ee', ground: '#2a2833', key: '#f4f2ff', keyIntensity: 2.6, keyFrom: [30, 30, 40] },
  floor: '#3b3e48',
  // The wet asphalt mirrors the car and the lights.
  water: { color: '#2e323e', zFrom: -15, zTo: 6 },
  palette: [RED, WHITE, '#d8c9ad'],
  traits: { snow: false, adventStars: false, ice: false, lightNights: false, autumnColour: false, blossom: false, halloween: false, allSaintsCandles: false },
  model: car,
  layers: [
    {
      z: -72,
      tint: FAR,
      items: [
        { type: 'hill', x0: -62, x1: 4, heights: [3, 4.5, 6, 5.2, 4, 3] },
        { type: 'hill', x0: 2, x1: 62, heights: [2.5, 4, 5.5, 4.8, 3.6, 2.4] },
      ],
    },
    {
      z: -62,
      items: [-34, -12, 12, 34].flatMap(floodlight),
    },
    {
      z: -52,
      items: [...grandstand(-46, -19), ...grandstand(19, 46)],
    },
    {
      z: -40,
      items: gantry(),
    },
    {
      z: -17,
      items: [...kerb(-50, 50), ...flagCloth(-14)],
    },
    {
      z: -16,
      items: flagSquares(-14),
    },
  ],
}
