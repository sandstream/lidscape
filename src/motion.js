// Reduce Motion (System Settings > Accessibility > Display, or the browser).
// With it on, nothing moves unless the user moves it: the lid, the slider, the
// scroll wheel or the camera they turned on. Ambient motion (window flicker,
// water, light streaks, snow) stands still, the pointer no longer shifts the
// view, and the flight to the map is a cut. Sandstream design rule, 7 Dec 2026.

// Reads the setting and follows it when it changes while the page is open.
export function reducedMotion(win = globalThis) {
  const state = { reduce: false }
  const query = win.matchMedia?.('(prefers-reduced-motion: reduce)')
  if (!query) return state
  state.reduce = query.matches
  query.addEventListener?.('change', (e) => { state.reduce = e.matches })
  return state
}

// The clock for motion that runs by itself.
export function ambientTime(time, reduce) {
  return reduce ? 0 : time
}

// Without the camera, the pointer stands in for the head.
export function pointerEye(pointer, flight, rest, reduce) {
  if (reduce) return { ...rest }
  const reach = 1 - flight * 0.82
  return {
    x: rest.x + (pointer.x - 0.5) * 18 * reach,
    y: rest.y + (0.5 - pointer.y) * 10 * reach,
    z: rest.z,
  }
}

// One frame of the flight between the city (0) and the map (1).
export const FLIGHT_SECONDS = 2.6
export function stepFlight(flight, target, dt, reduce) {
  if (reduce) return target
  const step = dt / FLIGHT_SECONDS
  return Math.abs(target - flight) <= step ? target : flight + Math.sign(target - flight) * step
}
