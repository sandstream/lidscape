// What is true of a real city: its weather and its customs. Every city states
// each trait, with a source in docs/cities/<id>.md. Theme effects ask for a trait,
// so a theme never shows what the city does not have: no snow in Nairobi.

export const TRAITS = {
  snow: 'Snow falls and settles in winter',
  adventStars: 'Lit paper stars hang in windows in December',
  ice: 'Ice forms on the water in cold winters, from floes to frozen bays',
  autumnColour: 'Street and park trees turn red, orange and yellow before the leaves fall',
  blossom: 'Trees in the city centre are known for their spring blossom',
  lightNights: 'At midsummer the sky never gets fully dark',
  halloween: 'Halloween is celebrated with pumpkin lanterns and costumes',
  allSaintsCandles: 'Candles are lit for the dead on All Saints Day',
}

export function allows(city, trait) {
  return !trait || city.traits?.[trait] === true
}
