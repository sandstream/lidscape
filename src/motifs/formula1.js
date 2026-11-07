// A Formula 1 car on a wet start line at a night race. Back to front: hills
// under floodlights, grandstands, the start-light gantry, the car in three
// cards (body, driver, wheels and halo), then the kerb and a chequered flag.
// The car is a generic modern single-seater. It carries no real team's colours
// or marks. Units are centimetres behind the screen, as in the cities.

// A circle as outline points, counterclockwise from angle 0.
function circle(cx, cy, radius, steps = 28) {
  const out = []
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    out.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius])
  }
  return out
}

const RED = '#c23a31'
const WHITE = '#ece6da'
const TYRE = '#22242a'
const RIM = '#9aa3ad'
const CARBON = '#2c2f37'
const HELMET = '#e8c24a'
const STAND = '#8c8ea6'
const STEEL = '#5d6273'
const FAR = '#4d5272'

const LABELS = {
  car: { name: { sv: 'Formel 1-bil', en: 'Formula 1 car' }, note: { sv: 'Ensitsig bil med fria hjul', en: 'Single seater with open wheels' } },
  driver: { name: { sv: 'Föraren', en: 'The driver' }, note: { sv: 'Skyddas av bågen framför hjälmen', en: 'Guarded by the halo in front of the helmet' } },
  gantry: { name: { sv: 'Startljusen', en: 'Start lights' }, note: { sv: 'Loppet startar när ljusen släcks', en: 'The race starts when the lights go out' } },
  stand: { name: { sv: 'Läktaren', en: 'Grandstand' }, note: { sv: 'Fullsatt till nattloppet', en: 'Full for the night race' } },
}
// The car is drawn at a convenient size and scaled down, so the whole car fits
// a phone held upright.
const CAR_SCALE = 0.66
const scale = (list) => list.map(([px, py]) => [px * CAR_SCALE, py * CAR_SCALE])
const carCard = (item) => ({
  ...item,
  points: scale(item.points),
  holes: (item.holes ?? []).map(scale),
  windows: (item.windows ?? []).map((w) => ({ x: w.x * CAR_SCALE, y: w.y * CAR_SCALE, w: w.w * CAR_SCALE, h: w.h * CAR_SCALE })),
})
const labelled = (label, items) => [items].flat().map((item) => ({ ...item, label }))

// The car faces right. Its nose is at +x, the rear wing at -x.
const FRONT_WHEEL = 9.8
const REAR_WHEEL = -9.3
const WHEEL_R = 1.85

const body = {
  type: 'outline',
  x: 0,
  tint: RED,
  points: [
    [-11.6, 0.6],
    [-9.5, 0.3],
    [8.2, 0.3],
    [9.4, 0.9],
    [13.4, 0.8],
    [14.4, 0.25],
    [15.2, 0.25],
    [15.2, 0.8],
    [14.0, 1.2],
    [12.4, 1.45],
    [7.0, 2.35],
    [4.6, 2.75],
    [3.4, 2.6],
    [0.4, 2.6],
    [-0.6, 3.2],
    [-1.2, 4.7],
    [-3.0, 4.7],
    [-4.0, 3.9],
    [-9.2, 2.5],
    [-10.6, 2.2],
    [-11.4, 1.4],
  ],
}

// The rear wing: one support, the wing plate and its end plate.
const rearWing = {
  type: 'outline',
  x: 0,
  tint: CARBON,
  points: [
    [-12.6, 1.2],
    [-12.2, 1.2],
    [-12.2, 4.0],
    [-11.2, 4.0],
    [-11.2, 4.55],
    [-13.9, 4.95],
    [-14.3, 5.1],
    [-14.3, 1.5],
    [-13.9, 1.5],
    [-13.9, 4.0],
    [-12.6, 4.0],
  ],
}

// A white stripe along the side pod, under the engine cover.
const stripe = {
  type: 'outline',
  x: 0,
  tint: WHITE,
  points: [
    [-8.6, 1.3],
    [5.8, 1.3],
    [6.6, 1.75],
    [-3.8, 2.25],
    [-8.2, 1.85],
  ],
}

const helmet = { type: 'outline', x: 0, tint: HELMET, points: circle(1.6, 3.1, 0.72, 20), windows: [{ x: 1.95, y: 3.15, w: 0.55, h: 0.22 }] }

const halo = {
  type: 'outline',
  x: 0,
  tint: CARBON,
  points: [
    [4.2, 2.6],
    [3.0, 3.75],
    [1.2, 4.05],
    [-0.4, 3.85],
    [-0.4, 3.55],
    [1.2, 3.75],
    [2.9, 3.45],
    [3.8, 2.6],
  ],
}

function wheel(cx) {
  return [
    { type: 'outline', x: 0, tint: TYRE, points: circle(cx, WHEEL_R, WHEEL_R, 32), holes: [circle(cx, WHEEL_R, 1.15, 24).reverse()] },
    { type: 'outline', x: 0, tint: RIM, points: circle(cx, WHEEL_R, 1.1, 24), holes: [circle(cx, WHEEL_R, 0.35, 12).reverse()] },
  ]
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
  traits: { snow: false, adventStars: false, ice: false },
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
      items: [...labelled(LABELS.stand, grandstand(-46, -19)), ...labelled(LABELS.stand, grandstand(19, 46))],
    },
    {
      z: -40,
      items: labelled(LABELS.gantry, gantry()),
    },
    {
      z: -26,
      items: labelled(LABELS.car, [body, rearWing].map(carCard)),
    },
    {
      z: -24.5,
      items: [...labelled(LABELS.car, carCard(stripe)), ...labelled(LABELS.driver, carCard(helmet))],
    },
    {
      z: -23,
      items: [...labelled(LABELS.car, [...wheel(FRONT_WHEEL), ...wheel(REAR_WHEEL)].map(carCard)), ...labelled(LABELS.driver, carCard(halo))],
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
