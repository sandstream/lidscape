// Every city the page can show. Add a city: write src/cities/<id>.js and list it
// here. See CONTRIBUTING.md.

import { stockholm } from './stockholm.js'
import { MOTIFS } from '../motifs/index.js'

export const CITIES = [stockholm]

// A city or a motif by its id. The URL's city parameter names either one.
export function findCity(id) {
  return CITIES.find((c) => c.id === id) ?? MOTIFS.find((m) => m.id === id) ?? CITIES[0]
}
