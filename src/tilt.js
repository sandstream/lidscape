// Phone tilt from the orientation sensor, for Lidscape in a phone browser.
// Lifting the phone from flat to upright opens the book, as the lid does on a
// MacBook. Tipping it to the side moves the eye, so the scene shifts like a
// view through a window.

// The book is closed with the phone flat and open well before it is upright,
// where a hand holds a phone.
const CLOSED_DEG = 15
const OPEN_DEG = 60
// Sideways tilt that moves the eye all the way to one side.
const SIDE_DEG = 30

// beta and gamma follow the DeviceOrientationEvent axes. screenAngle is the
// screen's rotation (0, 90, 180 or 270), so the tilt follows what the reader
// sees as up in landscape too. Returns null without a reading.
export function tiltForOrientation(beta, gamma, screenAngle = 0) {
  if (![beta, gamma].every((v) => typeof v === 'number' && Number.isFinite(v))) return null
  const b = beta * Math.PI / 180
  const g = gamma * Math.PI / 180
  // The world's up direction in the device's frame.
  const up = { x: -Math.sin(g) * Math.cos(b), y: Math.sin(b), z: Math.cos(g) * Math.cos(b) }
  const a = (((screenAngle % 360) + 360) % 360) * Math.PI / 180
  const towardTop = Math.sin(a) * up.x + Math.cos(a) * up.y
  const towardRight = Math.cos(a) * up.x - Math.sin(a) * up.y
  const pitch = Math.atan2(towardTop, up.z) * 180 / Math.PI
  const roll = Math.asin(Math.max(-1, Math.min(1, -towardRight))) * 180 / Math.PI
  return {
    progress: Math.min(1, Math.max(0, (pitch - CLOSED_DEG) / (OPEN_DEG - CLOSED_DEG))),
    side: Math.min(1, Math.max(-1, roll / SIDE_DEG)),
  }
}

function screenAngle() {
  return screen.orientation?.angle ?? window.orientation ?? 0
}

// iOS asks for permission, and only from a tap; enable() makes that request.
// Elsewhere the sensor starts at once. A computer without the sensor never
// sends a reading, so the state stays unconnected.
export function connectTilt(onChange) {
  const Orientation = globalThis.DeviceOrientationEvent
  const touch = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false
  const state = {
    available: Boolean(Orientation) && touch,
    needsPermission: typeof Orientation?.requestPermission === 'function',
    denied: false,
    // The reader turned the tilt off; the menu then offers to turn it on.
    stopped: false,
    connected: false,
    progress: null,
    side: 0,
  }

  function onOrientation(event) {
    const tilt = tiltForOrientation(event.beta, event.gamma, screenAngle())
    if (!tilt) return
    const first = !state.connected
    state.connected = true
    state.progress = tilt.progress
    state.side = tilt.side
    if (first) onChange(state)
  }

  let listening = false
  function listen() {
    if (listening) return
    listening = true
    addEventListener('deviceorientation', onOrientation)
  }

  state.enable = async () => {
    if (!state.available) return state
    state.stopped = false
    if (state.needsPermission) {
      try {
        // Ask for the motion sensor in the same tap, for the snow globe's shake.
        const Motion = globalThis.DeviceMotionEvent
        const [answer] = await Promise.all([Orientation.requestPermission(), Motion?.requestPermission?.().catch(() => 'denied')])
        state.denied = answer !== 'granted'
      } catch {
        state.denied = true
      }
      if (state.denied) {
        onChange(state)
        return state
      }
      state.needsPermission = false
    }
    listen()
    onChange(state)
    return state
  }
  state.disconnect = () => {
    listening = false
    removeEventListener('deviceorientation', onOrientation)
    const was = state.connected
    state.stopped = true
    state.connected = false
    state.progress = null
    state.side = 0
    if (was) onChange(state)
  }

  if (state.available && !state.needsPermission) listen()
  return state
}
