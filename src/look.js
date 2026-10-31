// A season or an occasion can change the city's light: its sky, light, water and
// window lights. A look value [colour, amount] mixes the city's own colour toward
// the colour, so the look works for every city; any other value replaces it.
// A city that looks wrong can give its own values under seasons.<id>, and they
// win. Later looks win over earlier ones: the occasion over the season.

import * as THREE from 'three'

// The light a city gets when it sets none: the original lavender dusk.
export const LIGHT = { sky: '#a39be6', ground: '#2a2452', key: '#d6d0ff', keyIntensity: 2.2, keyFrom: [-30, 45, 40] }

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const isMix = (v) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'number'

function apply(base, look) {
  if (!isPlain(look)) return look
  const out = isPlain(base) ? { ...base } : {}
  for (const [key, value] of Object.entries(look)) {
    if (isMix(value) && typeof out[key] === 'string') {
      out[key] = '#' + new THREE.Color(out[key]).lerp(new THREE.Color(value[0]), value[1]).getHexString()
    } else if (isMix(value)) {
      out[key] = value[0]
    } else {
      out[key] = apply(out[key], value)
    }
  }
  return out
}

// Returns the city with the looks applied, or the city itself when nothing applies.
export function withLook(city, sources) {
  const active = sources.filter((s) => s?.look || (s && city.seasons?.[s.id]))
  if (!active.length) return city
  let out = { ...city, light: { ...LIGHT, ...city.light } }
  for (const s of active) if (s.look) out = apply(out, s.look)
  for (const s of active) if (city.seasons?.[s.id]) out = apply(out, city.seasons[s.id])
  return out
}
