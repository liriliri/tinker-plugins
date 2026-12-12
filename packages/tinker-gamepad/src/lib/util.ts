import map from 'licia/map'
import toArr from 'licia/toArr'
import type { GamepadState } from '../types'

const STANDARD_MAPPING = 'standard'

/**
 * The browser applied the W3C standard layout. Its Y axis reports up as
 * negative, which already matches screen coordinates, so axes are drawn from
 * the raw values without a sign flip.
 */
export function isStandardMapping(mapping: string) {
  return mapping === STANDARD_MAPPING
}

export function readGamepadState(gpad: Gamepad): GamepadState {
  const b = gpad.buttons
  return {
    leftX: gpad.axes[0] ?? 0,
    leftY: gpad.axes[1] ?? 0,
    rightX: gpad.axes[2] ?? 0,
    rightY: gpad.axes[3] ?? 0,
    l3Pressed: b[10]?.pressed ?? false,
    r3Pressed: b[11]?.pressed ?? false,
    lt: b[6]?.value ?? 0,
    rt: b[7]?.value ?? 0,
    lbPressed: b[4]?.pressed ?? false,
    rbPressed: b[5]?.pressed ?? false,
    APressed: b[0]?.pressed ?? false,
    BPressed: b[1]?.pressed ?? false,
    XPressed: b[2]?.pressed ?? false,
    YPressed: b[3]?.pressed ?? false,
    upPressed: b[12]?.pressed ?? false,
    downPressed: b[13]?.pressed ?? false,
    leftPressed: b[14]?.pressed ?? false,
    rightPressed: b[15]?.pressed ?? false,
    sharePressed: b[8]?.pressed ?? false,
    optionsPressed: b[9]?.pressed ?? false,
    connected: true,
    id: gpad.id,
    mapping: gpad.mapping ?? '',
    axes: toArr(gpad.axes),
    buttonValues: map(toArr(b), (btn) => btn.value),
  }
}

export function renderPath(points: [number, number][]) {
  return map(points, ([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ')
}
