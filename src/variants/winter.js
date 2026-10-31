// Winter, a season: cold light, snow, ice and bare trees, without Christmas
// decorations. Snow, ice and bare trees only where the city has snow.

export const winter = {
  id: 'winter',
  kind: 'season',
  name: { sv: 'Vinter', en: 'Winter' },
  look: { sky: { horizon: ['#9bb4d8', 0.3] }, water: { color: ['#3a5a7a', 0.2] } },
  effects: [
    { type: 'trees', requires: 'snow', share: 0.8, shape: 'bare', height: 2.8, foliage: ['#3a2c26'] },
    { type: 'snowfall', requires: 'snow', setting: 'snow' },
    { type: 'snowcaps', requires: 'snow', setting: 'snow' },
    { type: 'ice', requires: 'ice', setting: 'snow' },
  ],
  settings: [{ id: 'snow', label: { sv: 'Snö', en: 'Snow' }, min: 0, max: 1, step: 0.01, default: 0.6, requires: 'snow' }],
}
