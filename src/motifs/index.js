// Every motif the page can show that is not a place: a car, a toy. A motif is
// built like a city, from layers of cards, but it has no coordinates and no
// card on the world map. Add one: write src/motifs/<id>.js and list it here.

import { formula1 } from './formula1.js'
import { bricks } from './bricks.js'
import { snowLantern } from './lantern.js'

export const MOTIFS = [formula1, bricks, snowLantern]
