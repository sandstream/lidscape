// The snow globe, a variant: whatever the scene is, a city, a car or a toy,
// snow lies on the ground around it until you shake the phone, or shake the
// mouse from side to side. Then the snow whirls up and round and settles
// again. Works on any theme and any scene.

export const snowGlobe = {
  id: 'snowglobe',
  kind: 'occasion',
  name: { sv: 'Snöglob', en: 'Snow globe' },
  howTo: [
    {
      sv: 'Skaka telefonen, eller skaka musen fram och tillbaka, så virvlar snön.',
      en: 'Shake the phone, or shake the mouse from side to side, to stir the snow.',
    },
  ],
  effects: [{ type: 'globeSnow', count: 1600 }],
}
