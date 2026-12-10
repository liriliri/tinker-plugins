/**
 * Plane helpers for the chroma keyer: filtering, matte cleanup and the
 * coarse-to-fine hole filling used to estimate local background/foreground
 * colors.
 */

/** Box filter with clipped windows, so border pixels average fewer samples. */
function boxFilter(
  src: Float32Array,
  w: number,
  h: number,
  r: number,
  dst: Float32Array = new Float32Array(src.length),
): Float32Array {
  if (r < 1) {
    dst.set(src)
    return dst
  }

  const tmp = new Float32Array(src.length)
  const pre = new Float32Array(w + 1)

  for (let y = 0; y < h; y++) {
    const row = y * w
    pre[0] = 0
    for (let x = 0; x < w; x++) pre[x + 1] = pre[x] + src[row + x]
    for (let x = 0; x < w; x++) {
      const a = x - r > 0 ? x - r : 0
      const b = x + r < w - 1 ? x + r : w - 1
      tmp[row + x] = (pre[b + 1] - pre[a]) / (b - a + 1)
    }
  }

  const preV = new Float32Array(h + 1)
  for (let x = 0; x < w; x++) {
    preV[0] = 0
    for (let y = 0; y < h; y++) preV[y + 1] = preV[y] + tmp[y * w + x]
    for (let y = 0; y < h; y++) {
      const a = y - r > 0 ? y - r : 0
      const b = y + r < h - 1 ? y + r : h - 1
      dst[y * w + x] = (preV[b + 1] - preV[a]) / (b - a + 1)
    }
  }

  return dst
}

/** Separable min filter — pulls the matte away from the subject outline. */
export function erodePlane(
  src: Float32Array,
  w: number,
  h: number,
  r: number,
): Float32Array {
  if (r < 1) return src.slice()

  const tmp = new Float32Array(src.length)
  const dst = new Float32Array(src.length)

  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      const lo = Math.max(0, x - r)
      const hi = Math.min(w - 1, x + r)
      let m = Infinity
      for (let i = lo; i <= hi; i++) {
        const v = src[row + i]
        if (v < m) m = v
      }
      tmp[row + x] = m
    }
  }

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      const lo = Math.max(0, y - r)
      const hi = Math.min(h - 1, y + r)
      let m = Infinity
      for (let i = lo; i <= hi; i++) {
        const v = tmp[i * w + x]
        if (v < m) m = v
      }
      dst[y * w + x] = m
    }
  }

  return dst
}

/** Three box passes approximate a Gaussian — softens the matte edge. */
export function blurPlane(
  src: Float32Array,
  w: number,
  h: number,
  r: number,
): Float32Array {
  if (r < 1) return src.slice()
  const rr = Math.max(1, Math.round(r / 2))
  let cur = src
  for (let i = 0; i < 3; i++) cur = boxFilter(cur, w, h, rr)
  return cur
}

/**
 * Edge-aware smoothing of a matte guided by a luma plane (He et al.).
 * Keeps hair strands crisp instead of letting the matte bleed across them.
 */
export function guidedFilter(
  guide: Float32Array,
  input: Float32Array,
  w: number,
  h: number,
  radius: number,
  eps: number,
): Float32Array {
  const n = w * h
  const meanI = boxFilter(guide, w, h, radius)
  const meanP = boxFilter(input, w, h, radius)

  const prod = new Float32Array(n)
  for (let i = 0; i < n; i++) prod[i] = guide[i] * input[i]
  const corrIp = boxFilter(prod, w, h, radius)

  for (let i = 0; i < n; i++) prod[i] = guide[i] * guide[i]
  const corrI = boxFilter(prod, w, h, radius)

  const coef = new Float32Array(n)
  const offset = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const varI = corrI[i] - meanI[i] * meanI[i]
    const covIp = corrIp[i] - meanI[i] * meanP[i]
    const a = covIp / (varI + eps)
    coef[i] = a
    offset[i] = meanP[i] - a * meanI[i]
  }

  const meanA = boxFilter(coef, w, h, radius)
  const meanB = boxFilter(offset, w, h, radius)

  const out = new Float32Array(n)
  for (let i = 0; i < n; i++) out[i] = meanA[i] * guide[i] + meanB[i]
  return out
}

interface Level {
  w: number
  h: number
  /** Premultiplied color, 3 channels per pixel. */
  col: Float32Array
  /** Coverage of known pixels, 0..1. */
  alp: Float32Array
}

function downsample(level: Level): Level {
  const nw = Math.max(1, level.w >> 1)
  const nh = Math.max(1, level.h >> 1)
  const col = new Float32Array(nw * nh * 3)
  const alp = new Float32Array(nw * nh)

  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      let sumA = 0
      let sr = 0
      let sg = 0
      let sb = 0
      for (let dy = 0; dy < 2; dy++) {
        const sy = y * 2 + dy
        if (sy >= level.h) continue
        for (let dx = 0; dx < 2; dx++) {
          const sx = x * 2 + dx
          if (sx >= level.w) continue
          const i = sy * level.w + sx
          const a = level.alp[i]
          sumA += a
          sr += level.col[i * 3]
          sg += level.col[i * 3 + 1]
          sb += level.col[i * 3 + 2]
        }
      }
      const o = y * nw + x
      alp[o] = sumA / 4
      col[o * 3] = sr / 4
      col[o * 3 + 1] = sg / 4
      col[o * 3 + 2] = sb / 4
    }
  }

  return { w: nw, h: nh, col, alp }
}

/** Bilinear sampler that maps a smaller plane onto a larger one. */
export class PlaneSampler {
  private x0: Int32Array
  private fx: Float32Array

  constructor(
    private src: Float32Array,
    private sw: number,
    private sh: number,
    dw: number,
    private dh: number,
    private channels: number = 1,
  ) {
    this.x0 = new Int32Array(dw)
    this.fx = new Float32Array(dw)
    for (let x = 0; x < dw; x++) {
      const s = ((x + 0.5) * sw) / dw - 0.5
      const i = Math.floor(s)
      this.x0[x] = Math.min(Math.max(i, 0), sw - 1)
      this.fx[x] = Math.min(Math.max(s - i, 0), 1)
    }
  }

  sample(x: number, y: number, out: Float32Array, offset = 0) {
    const sy = ((y + 0.5) * this.sh) / this.dh - 0.5
    let y0 = Math.floor(sy)
    const fy = Math.min(Math.max(sy - y0, 0), 1)
    y0 = Math.min(Math.max(y0, 0), this.sh - 1)
    const y1 = Math.min(y0 + 1, this.sh - 1)
    const x0 = this.x0[x]
    const x1 = Math.min(x0 + 1, this.sw - 1)
    const fx = this.fx[x]
    const c = this.channels

    for (let k = 0; k < c; k++) {
      const i00 = (y0 * this.sw + x0) * c + k
      const i01 = (y0 * this.sw + x1) * c + k
      const i10 = (y1 * this.sw + x0) * c + k
      const i11 = (y1 * this.sw + x1) * c + k
      const top = this.src[i00] + (this.src[i01] - this.src[i00]) * fx
      const bottom = this.src[i10] + (this.src[i11] - this.src[i10]) * fx
      out[offset + k] = top + (bottom - top) * fy
    }
  }

  sampleOne(x: number, y: number): number {
    const sy = ((y + 0.5) * this.sh) / this.dh - 0.5
    let y0 = Math.floor(sy)
    const fy = Math.min(Math.max(sy - y0, 0), 1)
    y0 = Math.min(Math.max(y0, 0), this.sh - 1)
    const y1 = Math.min(y0 + 1, this.sh - 1)
    const x0 = this.x0[x]
    const x1 = Math.min(x0 + 1, this.sw - 1)
    const fx = this.fx[x]

    const top =
      this.src[y0 * this.sw + x0] +
      (this.src[y0 * this.sw + x1] - this.src[y0 * this.sw + x0]) * fx
    const bottom =
      this.src[y1 * this.sw + x0] +
      (this.src[y1 * this.sw + x1] - this.src[y1 * this.sw + x0]) * fx
    return top + (bottom - top) * fy
  }
}

/**
 * Push-pull hole filling: a pyramid of known pixels is expanded outwards and
 * back, so unknown areas receive a smooth blend of their nearest known
 * colors. Used to estimate the local background and foreground colors.
 */
export function pushPullFill(
  color: Float32Array,
  weight: Float32Array,
  w: number,
  h: number,
): { color: Float32Array; alpha: Float32Array } {
  const levels: Level[] = [{ w, h, col: color, alp: weight }]

  let cur = levels[0]
  while (cur.w > 2 || cur.h > 2) {
    cur = downsample(cur)
    levels.push(cur)
  }

  for (let i = levels.length - 2; i >= 0; i--) {
    const fine = levels[i]
    const coarse = levels[i + 1]
    for (let y = 0; y < fine.h; y++) {
      const cy = Math.min(coarse.h - 1, y >> 1)
      for (let x = 0; x < fine.w; x++) {
        const cx = Math.min(coarse.w - 1, x >> 1)
        const o = y * fine.w + x
        const gap = 1 - fine.alp[o]
        if (gap <= 0) continue
        const co = cy * coarse.w + cx
        fine.alp[o] += gap * coarse.alp[co]
        fine.col[o * 3] += gap * coarse.col[co * 3]
        fine.col[o * 3 + 1] += gap * coarse.col[co * 3 + 1]
        fine.col[o * 3 + 2] += gap * coarse.col[co * 3 + 2]
      }
    }
  }

  const base = levels[0]
  const out = new Float32Array(w * h * 3)
  for (let i = 0; i < w * h; i++) {
    const a = base.alp[i]
    const s = a > 1e-4 ? 1 / a : 0
    out[i * 3] = base.col[i * 3] * s
    out[i * 3 + 1] = base.col[i * 3 + 1] * s
    out[i * 3 + 2] = base.col[i * 3 + 2] * s
  }

  return { color: out, alpha: base.alp }
}
