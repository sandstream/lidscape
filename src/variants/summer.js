// Summer, a season: a bright evening with few lit windows and green trees. Where
// the sky never gets dark at midsummer, the moon and stars are gone as well.

export const summer = {
  id: 'summer',
  kind: 'season',
  name: { sv: 'Sommar', en: 'Summer' },
  look: [
    { look: { sky: { top: ['#4a78b8', 0.45], horizon: ['#ffd9a0', 0.5] }, water: { color: ['#7fb0c8', 0.3] }, windows: { litShare: 0.3 } } },
    { requires: 'lightNights', look: { moon: false, sky: { top: ['#6a96cc', 0.3] } } },
  ],
  effects: [
    { type: 'trees', share: 0.9, shape: 'round', height: 2.6, foliage: ['#2f7a3a', '#3f8f46', '#2a6a34'] },
  ],
}
