// Autumn, a season: a warm low light, mist, and trees in red, orange and yellow
// with leaves that fall from them. Leaves only where the city has autumn colour.

const LEAVES = ['#d8531a', '#e8902a', '#b02a1a', '#c8a030']

export const autumn = {
  id: 'autumn',
  kind: 'season',
  name: { sv: 'Höst', en: 'Autumn' },
  look: { sky: { top: ['#3a2a44', 0.25], horizon: ['#e8903a', 0.45] }, light: { key: ['#ffb060', 0.4] }, water: { color: ['#6a6a58', 0.2] } },
  effects: [
    { type: 'trees', requires: 'autumnColour', share: 0.9, shape: 'round', height: 2.6, foliage: LEAVES },
    { type: 'falling', requires: 'autumnColour', from: 'trees', shape: 'leaf', size: 1.2, colors: LEAVES },
    { type: 'mist', opacity: 0.18 },
  ],
}
