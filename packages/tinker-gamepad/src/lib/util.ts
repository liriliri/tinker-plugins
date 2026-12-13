import isMac from 'licia/isMac'
import map from 'licia/map'
import toArr from 'licia/toArr'
import toNum from 'licia/toNum'
import type { GamepadState } from '../types'

const STANDARD_MAPPING = 'standard'

/**
 * The legacy macOS HID backend appends the vendor and product pair to the
 * id, while the GameController backend used since Chromium 147 omits it.
 */
const LEGACY_HID_ID = /Vendor:\s*([0-9a-f]{4})\s+Product:\s*([0-9a-f]{4})/i

/**
 * Controllers whose HID report is up-positive while the macOS standard
 * mapping forwards the Y axis unchanged, so the runtime reports up as +1.
 */
const INVERTED_Y_DEVICES = new Set(['045e:028e'])

/**
 * The GameController backend that negates the axis itself arrived in
 * Chromium 147, earlier runtimes report the inverted value.
 */
const FIXED_FROM_CHROMIUM = 147

/**
 * The browser applied the W3C standard layout. Its Y axis reports up as
 * negative, which already matches screen coordinates.
 */
export function isStandardMapping(mapping: string) {
  return mapping === STANDARD_MAPPING
}

/**
 * The id fingerprint only proves which backend built the id, so the runtime
 * is checked as well: a later runtime could keep the suffix while already
 * reporting a correct sign, and flipping it again would invert the axis.
 */
function isLegacyRuntime() {
  const match = /Chrome\/(\d+)/.exec(navigator.userAgent)
  if (!match) return true
  return toNum(match[1]) < FIXED_FROM_CHROMIUM
}

/**
 * Chromium before 147 sends macOS controllers to the legacy HID backend,
 * which reports the Y axis inverted for the devices listed above. Chromium
 * 147 and later use the GameController backend, which negates the axis
 * itself, so those runtimes need no correction.
 */
function needsYInversion(id: string, mapping: string) {
  if (!isMac || !isLegacyRuntime()) return false
  if (!isStandardMapping(mapping)) return false
  const match = LEGACY_HID_ID.exec(id)
  if (!match) return false
  const key = `${match[1].toLowerCase()}:${match[2].toLowerCase()}`
  return INVERTED_Y_DEVICES.has(key)
}

function adjustAxes(axes: number[], id: string, mapping: string) {
  if (!needsYInversion(id, mapping)) return axes
  const adjusted = [...axes]
  if (adjusted.length > 1) adjusted[1] = -adjusted[1]
  if (adjusted.length > 3) adjusted[3] = -adjusted[3]
  return adjusted
}

export function readGamepadState(gpad: Gamepad): GamepadState {
  const b = gpad.buttons
  const axes = adjustAxes(toArr(gpad.axes), gpad.id, gpad.mapping ?? '')
  return {
    leftX: axes[0] ?? 0,
    leftY: axes[1] ?? 0,
    rightX: axes[2] ?? 0,
    rightY: axes[3] ?? 0,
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
    axes,
    buttonValues: map(toArr(b), (btn) => btn.value),
  }
}

export function renderPath(points: [number, number][]) {
  return map(points, ([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ')
}
