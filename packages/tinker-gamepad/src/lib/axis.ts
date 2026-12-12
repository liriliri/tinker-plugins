import { storage } from 'tinker-share/store/Base'

const STORAGE_Y_FACTORS = 'gamepad.yFactors'
const STANDARD_MAPPING = 'standard'

type YFactorMap = Record<string, number>

function readFactors(): YFactorMap {
  return storage.get<YFactorMap | undefined>(STORAGE_Y_FACTORS) ?? {}
}

/** The standard mapping inverts the Y axis, so up is negative and the raw
 * value already matches screen coordinates. */
export function isStandardMapping(mapping: string) {
  return mapping === STANDARD_MAPPING
}

/** Outside the standard mapping the axis convention is undefined, so the sign
 * can only come from calibration. */
export function resolveYFactor(mapping: string, calibrated: number | null) {
  if (isStandardMapping(mapping)) return 1
  return calibrated ?? 1
}

export function loadYFactor(id: string): number | null {
  const factor = readFactors()[id]
  return factor === 1 || factor === -1 ? factor : null
}

export function saveYFactor(id: string, factor: number) {
  storage.set(STORAGE_Y_FACTORS, { ...readFactors(), [id]: factor })
}
