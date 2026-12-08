// Shaking stirs the snow in a snow globe. A phone is shaken by hand; on a
// computer the mouse is shaken from side to side. Each jolt adds to the
// energy, and the energy dies away in a few seconds, as the snow settles.

// How fast the energy dies away, per second.
const SETTLE = 0.55
// A phone's acceleration without gravity, in m/s², that counts as a jolt.
const JOLT = 9
// A mouse that turns back at this speed or more, in screen widths per second.
const TURN_SPEED = 1.2

export function createShake() {
  let energy = 0
  return {
    get energy() {
      return energy
    },
    push(amount) {
      energy = Math.min(1, energy + Math.max(0, amount))
    },
    update(dt) {
      energy *= Math.exp(-SETTLE * dt)
      if (energy < 0.002) energy = 0
      return energy
    },
  }
}

// How much a phone's movement adds, from its acceleration without gravity.
export function joltFromMotion(acceleration) {
  if (!acceleration) return 0
  const { x = 0, y = 0, z = 0 } = acceleration
  const size = Math.hypot(x ?? 0, y ?? 0, z ?? 0)
  return size > JOLT ? Math.min(0.35, (size - JOLT) / 30) : 0
}

// Follows a mouse across the screen and counts how hard it turns back. Each
// call takes the x position as a share of the screen width and the time in
// seconds, and returns what the turn adds, or 0.
export function pointerShaker() {
  let last = null
  let direction = 0
  return (x, time) => {
    if (last === null || time - last.time > 0.25) {
      last = { x, time }
      direction = 0
      return 0
    }
    const dt = Math.max(time - last.time, 1 / 240)
    const dx = x - last.x
    last = { x, time }
    if (Math.abs(dx) < 1e-4) return 0
    const sign = Math.sign(dx)
    const speed = Math.abs(dx) / dt
    const turned = direction !== 0 && sign !== direction
    direction = sign
    return turned && speed >= TURN_SPEED ? Math.min(0.2, 0.06 * speed / TURN_SPEED) : 0
  }
}

// Listens to the phone's motion sensor and the mouse, and pushes the shake.
// On iOS the motion sensor needs the same permission as the tilt, which the
// tilt asks for from a tap.
export function connectShake(shake) {
  addEventListener('devicemotion', (e) => shake.push(joltFromMotion(e.acceleration)))
  const follow = pointerShaker()
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return
    shake.push(follow(e.clientX / innerWidth, e.timeStamp / 1000))
  })
}
