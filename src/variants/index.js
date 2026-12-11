// Variants: a season (spring to winter, which follows the date by default) or an
// occasion (Christmas, Halloween) laid over any theme. Add one: write
// src/variants/<id>.js and list it here. See CONTRIBUTING.md.

import { spring } from './spring.js'
import { summer } from './summer.js'
import { autumn } from './autumn.js'
import { winter } from './winter.js'
import { christmas } from './christmas.js'
import { snowGlobe } from './snowglobe.js'
import { halloween } from './halloween.js'

export const VARIANTS = [spring, summer, autumn, winter, christmas, halloween, snowGlobe]
export const SEASONS = VARIANTS.filter((v) => v.kind === 'season')
export const OCCASIONS = VARIANTS.filter((v) => v.kind !== 'season')

export const findSeason = (id) => SEASONS.find((v) => v.id === id) ?? null
export const findVariant = (id) => OCCASIONS.find((v) => v.id === id) ?? null
