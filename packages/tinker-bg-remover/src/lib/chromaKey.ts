import clamp from 'licia/clamp'
import hex from 'licia/hex'
import isObj from 'licia/isObj'
import {
  blurPlane,
  erodePlane,
  guidedFilter,
  PlaneSampler,
  pushPullFill,
} from './matting'

interface Rgb {
  r: number
  g: number
  b: number
}

interface RgbaImage {
  data: Uint8ClampedArray | Uint8Array
  width: number
  height: number
}

export interface ChromaKeyOptions {
  keyColor: Rgb
  /** How far a color may drift from the key color and still count as backdrop. */
  tolerance: number
  /** Width of the transition band between backdrop and subject. */
  softness: number
  /** Strength of the green (key channel) removal on soft edges. */
  spill: number
  /** Strength of the foreground color recovery that removes the key cast. */
  decontaminate: number
  /** Amount of edge-aware matte refinement. */
  edgeRefine: number
  /** Pull the matte away from the outline, in pixels. */
  shrink: number
  /** Soften the matte edge, in pixels. */
  feather: number
}

export const DEFAULT_CHROMA_KEY_OPTIONS: ChromaKeyOptions = {
  keyColor: { r: 0, g: 255, b: 0 },
  tolerance: 0.16,
  softness: 0.32,
  spill: 0.5,
  decontaminate: 0.9,
  edgeRefine: 0.6,
  shrink: 0,
  feather: 0,
}

/** Ranges of the tunable parameters, shared by the UI and the restore logic. */
export const CHROMA_RANGES = {
  tolerance: { min: 0, max: 1, step: 0.01 },
  softness: { min: 0, max: 1, step: 0.01 },
  decontaminate: { min: 0, max: 1, step: 0.01 },
  spill: { min: 0, max: 1, step: 0.01 },
  edgeRefine: { min: 0, max: 1, step: 0.01 },
  shrink: { min: 0, max: 8, step: 1 },
  feather: { min: 0, max: 12, step: 1 },
} as const

export type ChromaKeyField = keyof typeof CHROMA_RANGES

/** Rebuild options from persisted data, keeping defaults for anything invalid. */
export function restoreChromaOptions(saved: unknown): ChromaKeyOptions {
  const options: ChromaKeyOptions = { ...DEFAULT_CHROMA_KEY_OPTIONS }
  if (!isObj(saved)) return options

  const source = saved as Record<string, unknown>
  for (const field of Object.keys(CHROMA_RANGES) as ChromaKeyField[]) {
    const value = Number(source[field])
    if (!Number.isFinite(value)) continue
    const { min, max } = CHROMA_RANGES[field]
    options[field] = clamp(value, min, max)
  }

  const color = source.keyColor
  if (isObj(color)) {
    const { r, g, b } = color as Record<string, unknown>
    const channels = [Number(r), Number(g), Number(b)]
    if (channels.every((value) => Number.isFinite(value))) {
      options.keyColor = {
        r: clamp(Math.round(channels[0]), 0, 255),
        g: clamp(Math.round(channels[1]), 0, 255),
        b: clamp(Math.round(channels[2]), 0, 255),
      }
    }
  }

  return options
}

/** Minimum color distance that still counts as a solid subject color. */
const FG_MIN_DISTANCE = 0.8
/** Width of the band around the subject that is never treated as backdrop. */
const EDGE_GUARD = 10
/** Resolution of the local background/foreground color estimates. */
const FILL_MAX_DIM = 1024
/** Resolution of the edge refinement pass. */
const REFINE_MAX_DIM = 1280
/** Confidence ramp of the alpha solve, in color distance units. */
const SOLVE_CONFIDENCE = 0.22 * 255
/** Relative mix error above which the solved coverage is no longer trusted. */
const FIT_TOLERANCE = 0.25

/** The key color, prepared for the distance measure. */
interface KeySpec {
  color: Rgb
  /** Channels divided by the largest one, so brightness drops out. */
  normalized: Rgb
  chromatic: boolean
}

/**
 * Distance between a color and the key color.
 *
 * Chromatic keys are compared in normalized RGB: scaling every channel by the
 * same factor describes a brighter or dimmer version of a color, so a shadow
 * across the backdrop keeps the same distance as the backdrop itself and is
 * still keyed out. Achromatic keys have no hue to preserve, so they fall back
 * to a plain RGB distance.
 */
function keyDistance(r: number, g: number, b: number, key: KeySpec): number {
  if (!key.chromatic) {
    const dr = r - key.color.r
    const dg = g - key.color.g
    const db = b - key.color.b
    return Math.sqrt(dr * dr + dg * dg + db * db) / 255
  }

  const max = Math.max(r, g, b)
  if (max < 1) return 2
  const dx = r / max - key.normalized.r
  const dy = g / max - key.normalized.g
  const dz = b / max - key.normalized.b
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}

/**
 * Grow a mask by a square structuring element.
 */
function dilateMask(
  mask: Uint8Array,
  w: number,
  h: number,
  r: number,
): Uint8Array {
  if (r < 1) return mask
  const out = new Uint8Array(w * h)

  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      let hit = 0
      const lo = Math.max(0, x - r)
      const hi = Math.min(w - 1, x + r)
      for (let i = lo; i <= hi && !hit; i++) {
        if (mask[row + i]) hit = 1
      }
      out[row + x] = hit
    }
  }

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let hit = 0
      const lo = Math.max(0, y - r)
      const hi = Math.min(h - 1, y + r)
      for (let i = lo; i <= hi && !hit; i++) {
        if (out[i * w + x]) hit = 1
      }
      out[y * w + x] = hit
    }
  }

  return out
}

/**
 * Keep only the backdrop pixels that are connected to the image border, so
 * backdrop-colored pixels inside the subject are not mistaken for backdrop.
 */
function borderConnected(mask: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h)
  const queue = new Uint32Array(w * h)
  let head = 0
  let tail = 0

  const push = (i: number) => {
    if (mask[i] && !out[i]) {
      out[i] = 1
      queue[tail++] = i
    }
  }

  for (let x = 0; x < w; x++) {
    push(x)
    push((h - 1) * w + x)
  }
  for (let y = 0; y < h; y++) {
    push(y * w)
    push(y * w + w - 1)
  }

  while (head < tail) {
    const i = queue[head++]
    const x = i % w
    const y = (i / w) | 0
    if (x > 0) push(i - 1)
    if (x < w - 1) push(i + 1)
    if (y > 0) push(i - w)
    if (y < h - 1) push(i + w)
  }

  return out
}

/**
 * Average the source image and one mask down to the working resolution used
 * by the color estimators. The color plane is premultiplied by the mask, so
 * it keeps the average color of the pixels the mask covers instead of a
 * blend with the pixels it ignores.
 */
function downscaleMasked(
  src: RgbaImage,
  mask: Uint8Array,
  dw: number,
  dh: number,
): { color: Float32Array; weight: Float32Array } {
  const { width: w, height: h, data } = src
  const color = new Float32Array(dw * dh * 3)
  const weight = new Float32Array(dw * dh)

  for (let y = 0; y < dh; y++) {
    const y0 = Math.floor((y * h) / dh)
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / dh))
    for (let x = 0; x < dw; x++) {
      const x0 = Math.floor((x * w) / dw)
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / dw))

      let sr = 0
      let sg = 0
      let sb = 0
      let hits = 0
      let count = 0
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          const i = yy * w + xx
          const o = i * 4
          if (mask[i]) {
            sr += data[o]
            sg += data[o + 1]
            sb += data[o + 2]
            hits++
          }
          count++
        }
      }

      const d = y * dw + x
      weight[d] = hits / count
      color[d * 3] = sr / count
      color[d * 3 + 1] = sg / count
      color[d * 3 + 2] = sb / count
    }
  }

  return { color, weight }
}

/**
 * Remove a backdrop of a single color.
 *
 * The matte comes from a chroma distance ramp, then the soft band around the
 * subject is resolved with delta matting: the local backdrop and foreground
 * colors are estimated, and every pixel is unmixed against them, which
 * recovers the true coverage of hair-like edges instead of a guessed ramp.
 */
export function applyChromaKey(
  src: RgbaImage,
  options: ChromaKeyOptions,
): RgbaImage {
  const { width: w, height: h } = src
  const n = w * h
  const data = src.data

  const keyColor = options.keyColor
  const keyMax = Math.max(keyColor.r, keyColor.g, keyColor.b)
  const key: KeySpec = {
    color: keyColor,
    normalized: {
      r: keyMax > 0 ? keyColor.r / keyMax : 0,
      g: keyMax > 0 ? keyColor.g / keyMax : 0,
      b: keyMax > 0 ? keyColor.b / keyMax : 0,
    },
    chromatic:
      Math.max(keyColor.r, keyColor.g, keyColor.b) -
        Math.min(keyColor.r, keyColor.g, keyColor.b) >
      24,
  }

  const tol = 0.03 + clamp(options.tolerance, 0, 1) * 0.45
  const soft = 0.03 + clamp(options.softness, 0, 1) * 0.45
  // The chroma distance saturates long before a pixel is fully opaque, so
  // only clearly different colors are trusted as subject color samples.
  const fgThreshold = Math.max(tol + soft, FG_MIN_DISTANCE)

  let dist = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const o = i * 4
    dist[i] = keyDistance(data[o], data[o + 1], data[o + 2], key)
  }

  const alpha = new Float32Array(n)
  const bgCandidate = new Uint8Array(n)
  const fgConfident = new Uint8Array(n)
  const notBackdrop = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const d = dist[i]
    let a = 0
    if (d > tol) {
      const t = d >= tol + soft ? 1 : (d - tol) / soft
      a = t * t * (3 - 2 * t)
    }
    alpha[i] = a
    if (a <= 0) bgCandidate[i] = 1
    else notBackdrop[i] = 1
    if (d >= fgThreshold) fgConfident[i] = 1
  }
  dist = new Float32Array(0)

  // Backdrop pixels close to the subject belong to the soft edge, not to
  // the backdrop, so they are neither locked to transparent nor allowed to
  // feed the backdrop color estimate.
  const subjectNear = dilateMask(notBackdrop, w, h, EDGE_GUARD)
  for (let i = 0; i < n; i++) {
    if (subjectNear[i]) bgCandidate[i] = 0
  }
  const bgMask = borderConnected(bgCandidate, w, h)

  const fillScale = Math.min(1, FILL_MAX_DIM / Math.max(w, h))
  const rw = Math.max(1, Math.round(w * fillScale))
  const rh = Math.max(1, Math.round(h * fillScale))
  const reducedBg = downscaleMasked(src, bgMask, rw, rh)
  const bgFill = pushPullFill(reducedBg.color, reducedBg.weight, rw, rh)
  const bgSampler = new PlaneSampler(bgFill.color, rw, rh, w, h, 3)

  const bgColor = new Float32Array(3)
  const fgColor = new Float32Array(3)

  /**
   * Resolve the soft band by unmixing every pixel against the local
   * backdrop and subject colors, which recovers the real coverage of the
   * edge instead of a guessed ramp.
   */
  const solveBand = (fgMask: Uint8Array, fallback: Float32Array) => {
    const reducedFg = downscaleMasked(src, fgMask, rw, rh)
    const fgFill = pushPullFill(reducedFg.color, reducedFg.weight, rw, rh)
    const fgSampler = new PlaneSampler(fgFill.color, rw, rh, w, h, 3)
    const fgCoverage = new PlaneSampler(fgFill.alpha, rw, rh, w, h, 1)

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (bgMask[i]) {
          alpha[i] = 0
          continue
        }
        if (fgMask[i]) {
          alpha[i] = 1
          continue
        }

        bgSampler.sample(x, y, bgColor, 0)
        fgSampler.sample(x, y, fgColor, 0)

        let num = 0
        let den = 0
        for (let c = 0; c < 3; c++) {
          const e = fgColor[c] - bgColor[c]
          const d = data[i * 4 + c] - bgColor[c]
          num += d * e
          den += e * e
        }

        const solved = den > 1e-3 ? clamp(num / den, 0, 1) : fallback[i]

        // How well the backdrop/subject mix explains the pixel decides how
        // much the solved coverage is trusted. A backdrop pixel that does
        // not fit the local backdrop color keeps the ramp result.
        let residual = 0
        for (let c = 0; c < 3; c++) {
          const mix = solved * fgColor[c] + (1 - solved) * bgColor[c]
          const diff = Math.abs(data[i * 4 + c] - mix)
          if (diff > residual) residual = diff
        }

        const separation = Math.min(1, Math.sqrt(den) / SOLVE_CONFIDENCE)
        // The mix has to explain the pixel relative to the distance
        // between backdrop and subject, otherwise a slightly off backdrop
        // estimate turns into a visible veil over the backdrop.
        const relative = residual / Math.max(Math.sqrt(den), 1)
        const fit = clamp(1 - relative / FIT_TOLERANCE, 0, 1)
        const local = Math.min(1, fgCoverage.sampleOne(x, y) * 6)
        const confidence = separation * fit * local
        alpha[i] = fallback[i] + (solved - fallback[i]) * confidence
      }
    }
  }

  // The first pass samples the subject color from clearly different colors,
  // and also reveals which pixels really are opaque. The second pass
  // rebuilds that sample from those clean pixels only.
  solveBand(fgConfident, alpha)

  const fgClean = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    if (alpha[i] >= 0.97) fgClean[i] = 1
  }
  const firstPass = alpha.slice()
  solveBand(fgClean, firstPass)

  if (options.edgeRefine > 0) {
    const refineScale = Math.min(1, REFINE_MAX_DIM / Math.max(w, h))
    const rw2 = Math.max(1, Math.round(w * refineScale))
    const rh2 = Math.max(1, Math.round(h * refineScale))
    const guide = new Float32Array(rw2 * rh2)
    const matte = new Float32Array(rw2 * rh2)
    const srcAlpha = new Float32Array(rw2 * rh2)

    for (let y = 0; y < rh2; y++) {
      const y0 = Math.floor((y * h) / rh2)
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * h) / rh2))
      for (let x = 0; x < rw2; x++) {
        const x0 = Math.floor((x * w) / rw2)
        const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * w) / rw2))
        let lum = 0
        let mat = 0
        let sal = 0
        let count = 0
        for (let yy = y0; yy < y1; yy++) {
          for (let xx = x0; xx < x1; xx++) {
            const i = yy * w + xx
            const o = i * 4
            lum += 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]
            mat += alpha[i]
            sal += data[o + 3] / 255
            count++
          }
        }
        const d = y * rw2 + x
        guide[d] = lum / count
        matte[d] = mat / count
        srcAlpha[d] = sal / count
      }
    }

    const refined = guidedFilter(guide, matte, rw2, rh2, 2, 64)
    const refinedSampler = new PlaneSampler(refined, rw2, rh2, w, h, 1)
    const matteSampler = new PlaneSampler(matte, rw2, rh2, w, h, 1)
    const strength = clamp(options.edgeRefine, 0, 1)

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (alpha[i] <= 0.002) continue
        const q = refinedSampler.sampleOne(x, y)
        const base = matteSampler.sampleOne(x, y)
        let correction = q - base
        if (correction > 0.25) correction = 0.25
        else if (correction < -0.25) correction = -0.25
        alpha[i] = clamp(alpha[i] + correction * strength, 0, 1)
      }
    }
  }

  let matte: Float32Array = alpha
  if (options.shrink > 0) {
    matte = erodePlane(matte, w, h, Math.round(options.shrink))
  }
  if (options.feather > 0) {
    matte = blurPlane(matte, w, h, Math.round(options.feather))
  }

  const spillColor = key.color
  const spillCh =
    spillColor.r >= spillColor.g && spillColor.r >= spillColor.b
      ? 0
      : spillColor.g >= spillColor.b
        ? 1
        : 2
  const decontaminate = clamp(options.decontaminate, 0, 1)
  const spill = clamp(options.spill, 0, 1)
  const out = new Uint8ClampedArray(n * 4)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const o = i * 4
      const a = clamp(matte[i], 0, 1)

      if (a <= 0.004) {
        out[o] = 0
        out[o + 1] = 0
        out[o + 2] = 0
        out[o + 3] = 0
        continue
      }

      let r = data[o]
      let g = data[o + 1]
      let b = data[o + 2]

      if (decontaminate > 0 && a < 0.995) {
        bgSampler.sample(x, y, bgColor, 0)
        const inv = 1 / Math.max(a, 0.02)
        const fr = (r - (1 - a) * bgColor[0]) * inv
        const fg = (g - (1 - a) * bgColor[1]) * inv
        const fb = (b - (1 - a) * bgColor[2]) * inv
        r += (clamp(fr / 255, 0, 1) * 255 - r) * decontaminate
        g += (clamp(fg / 255, 0, 1) * 255 - g) * decontaminate
        b += (clamp(fb / 255, 0, 1) * 255 - b) * decontaminate
      }

      if (spill > 0) {
        const others = spillCh === 0 ? [g, b] : spillCh === 1 ? [r, b] : [r, g]
        const limit = Math.max(others[0], others[1])
        const ch = spillCh === 0 ? r : spillCh === 1 ? g : b
        const amount = (ch - limit) * spill * (1 - a)
        if (amount > 0) {
          if (spillCh === 0) r -= amount
          else if (spillCh === 1) g -= amount
          else b -= amount
        }
      }

      out[o] = r
      out[o + 1] = g
      out[o + 2] = b
      out[o + 3] = a * data[o + 3]
    }
  }

  return { data: out, width: w, height: h }
}

/**
 * Guess the backdrop color from the border of the image, which is backdrop on
 * virtually every staged shot.
 */
export function detectKeyColor(src: RgbaImage): Rgb {
  const { width: w, height: h, data } = src
  const rs: number[] = []
  const gs: number[] = []
  const bs: number[] = []
  const step = Math.max(1, Math.floor(Math.min(w, h) / 120))
  const border = Math.max(1, Math.round(Math.min(w, h) * 0.04))

  for (let y = 0; y < h; y += step) {
    const onRow = y < border || y >= h - border
    for (let x = 0; x < w; x += step) {
      if (!onRow && x >= border && x < w - border) continue
      const o = (y * w + x) * 4
      rs.push(data[o])
      gs.push(data[o + 1])
      bs.push(data[o + 2])
    }
  }

  // The most common backdrop tone wins over the median: a shadow covering
  // part of the border should not drag the key color towards the shadow.
  const bins = new Map<
    number,
    { count: number; r: number; g: number; b: number }
  >()
  const samples = Math.min(rs.length, Math.min(gs.length, bs.length))
  for (let i = 0; i < samples; i++) {
    const bin = ((rs[i] >> 3) << 10) | ((gs[i] >> 3) << 5) | (bs[i] >> 3)
    const hit = bins.get(bin)
    if (hit) {
      hit.count++
      hit.r += rs[i]
      hit.g += gs[i]
      hit.b += bs[i]
    } else {
      bins.set(bin, { count: 1, r: rs[i], g: gs[i], b: bs[i] })
    }
  }

  let best: { count: number; r: number; g: number; b: number } | undefined
  bins.forEach((bin) => {
    if (!best || bin.count > best.count) best = bin
  })

  if (!best) return { r: 0, g: 255, b: 0 }
  return {
    r: Math.round(best.r / best.count),
    g: Math.round(best.g / best.count),
    b: Math.round(best.b / best.count),
  }
}

export function rgbToHex(color: Rgb): string {
  return `#${hex.encode([color.r, color.g, color.b])}`
}

export function hexToRgb(value: string): Rgb {
  const str = value.replace('#', '')
  const full =
    str.length === 3
      ? str
          .split('')
          .map((c) => c + c)
          .join('')
      : str.padEnd(6, '0').slice(0, 6)
  const bytes = hex.decode(full)
  return {
    r: bytes[0] || 0,
    g: bytes[1] || 0,
    b: bytes[2] || 0,
  }
}
