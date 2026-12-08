import test from 'node:test'
import assert from 'node:assert/strict'
import { connectTilt, tiltForOrientation } from './tilt.js'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} is not ${expected}`)

test('lifting the phone opens the book in portrait', () => {
  near(tiltForOrientation(0, 0).progress, 0)
  near(tiltForOrientation(15, 0).progress, 0)
  near(tiltForOrientation(37.5, 0).progress, 0.5)
  near(tiltForOrientation(60, 0).progress, 1)
  near(tiltForOrientation(90, 0).progress, 1)
  assert.equal(tiltForOrientation(null, 0), null)
})

test('tipping the phone to the right moves the eye to the right', () => {
  near(tiltForOrientation(45, 0).side, 0)
  assert.ok(tiltForOrientation(45, 15).side > 0)
  assert.ok(tiltForOrientation(45, -15).side < 0)
  near(tiltForOrientation(0, 60).side, 1)
})

test('landscape uses the screen top, not the device top', () => {
  // Turned counterclockwise and held upright: the device's right edge is up.
  near(tiltForOrientation(0, -90, 90).progress, 1)
  near(tiltForOrientation(0, 90, 270).progress, 1)
  near(tiltForOrientation(0, 0, 90).progress, 0)
  // In landscape the device top is the screen's left edge.
  assert.ok(tiltForOrientation(20, -45, 90).side > 0)
})

function withWindow(Orientation, run) {
  const saved = {}
  const listeners = {}
  const globals = {
    DeviceOrientationEvent: Orientation,
    matchMedia: () => ({ matches: true }),
    addEventListener: (type, fn) => { listeners[type] = fn },
    removeEventListener: (type) => { delete listeners[type] },
    screen: { orientation: { angle: 0 } },
  }
  for (const key of Object.keys(globals)) {
    saved[key] = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value: globals[key], configurable: true, writable: true })
  }
  return Promise.resolve(run(listeners)).finally(() => {
    for (const [key, descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  })
}

test('iOS waits for permission before it reads the sensor', () => withWindow(
  class { static requestPermission = async () => 'granted' },
  async (listeners) => {
    const changes = []
    const tilt = connectTilt((state) => changes.push({ ...state }))
    assert.equal(tilt.needsPermission, true)
    assert.equal(listeners.deviceorientation, undefined)
    await tilt.enable()
    listeners.deviceorientation({ beta: 60, gamma: 0 })
    assert.equal(tilt.connected, true)
    near(tilt.progress, 1)
    assert.equal(changes.at(-1).connected, true)
  },
))

test('a refused permission leaves the book on manual control', () => withWindow(
  class { static requestPermission = async () => 'denied' },
  async (listeners) => {
    const tilt = connectTilt(() => {})
    await tilt.enable()
    assert.equal(tilt.denied, true)
    assert.equal(tilt.connected, false)
    assert.equal(listeners.deviceorientation, undefined)
  },
))

test('without a permission step the sensor starts at once', () => withWindow(
  class {},
  (listeners) => {
    const tilt = connectTilt(() => {})
    assert.equal(tilt.connected, false)
    listeners.deviceorientation({ beta: null, gamma: null })
    assert.equal(tilt.connected, false)
    listeners.deviceorientation({ beta: 0, gamma: 0 })
    assert.equal(tilt.connected, true)
    tilt.disconnect()
    assert.equal(listeners.deviceorientation, undefined)
    assert.equal(tilt.connected, false)
    assert.equal(tilt.stopped, true)
  },
))
