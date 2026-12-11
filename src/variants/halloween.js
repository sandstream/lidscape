// Halloween, an occasion: a dark orange dusk, mist and bare trees everywhere.
// Pumpkin lanterns only where the city celebrates Halloween, and grave candles
// only where it lights candles on All Saints Day (see src/traits.js).

export const halloween = {
  id: 'halloween',
  kind: 'occasion',
  name: { sv: 'Halloween', en: 'Halloween' },
  look: { sky: { top: ['#1a0f24', 0.7], horizon: ['#d8641a', 0.55] }, light: { key: ['#ff9a50', 0.3] }, windows: { litShare: 0.5 } },
  effects: [
    { type: 'trees', share: 0.8, shape: 'bare', height: 3, foliage: ['#2a1f1a'] },
    { type: 'mist', opacity: 0.35, color: '#8a7aa0' },
    { type: 'windowLanterns', requires: 'halloween', share: 0.3 },
    { type: 'graveCandles', requires: 'allSaintsCandles' },
  ],
}
