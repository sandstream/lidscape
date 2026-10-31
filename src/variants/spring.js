// Spring, a season: a pale pink dusk, blossom on the trees and petals in the air.
// Blossom only where the city is known for it (src/traits.js).

export const spring = {
  id: 'spring',
  kind: 'season',
  name: { sv: 'Vår', en: 'Spring' },
  look: { sky: { top: ['#6f8fd0', 0.35], horizon: ['#f4b6c8', 0.4] }, water: { color: ['#7fb0c0', 0.25] }, windows: { litShare: 0.5 } },
  effects: [
    { type: 'trees', requires: 'blossom', share: 0.9, shape: 'round', height: 2.6, foliage: ['#f4a8c0', '#f8c8d8', '#ffe0ea'] },
    { type: 'falling', requires: 'blossom', from: 'trees', shape: 'petal', colors: ['#ffc8dc', '#ffe4ee', '#f8a8c4'] },
    { type: 'mist', opacity: 0.15, color: '#f0d8e4' },
  ],
}
