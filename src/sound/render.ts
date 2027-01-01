import { BANDS, NB } from './bands'
import { bandGain, fft, pow2 } from './fft'
import { EARLY, respond, type Room, type Vec } from './room'

/** Small seeded generator, so the same room always sounds the same. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Near enough to normal, unit variance. */
const gauss = (r: () => number) => (r() + r() + r() + r() + r() + r() - 3) * Math.SQRT2

const LEAD = 0.004

/**
 * Turn the energy model into something you can listen to: a left and right
 * impulse response for a head at `seat`, facing the board.
 */
export function renderResponse(room: Room, talker: Vec, seat: Vec, rate: number): [Float32Array, Float32Array] {
  const p = respond(room, talker, seat)
  const slowest = Math.min(...p.decay)
  const seconds = Math.min(LEAD + EARLY + 11.5 / slowest, 2.4) // about 50 dB of decay
  const len = Math.ceil(seconds * rate)
  const n = pow2(len + rate * 0.02)
  const outRe = new Float64Array(n)
  const outIm = new Float64Array(n)
  const at = (t: number) => Math.round((t - p.t0 + LEAD) * rate)
  const start = at(p.t0 + EARLY)
  const noiseL = new Float64Array(len)
  const noiseR = new Float64Array(len)

  for (let b = 0; b < NB; b++) {
    const rnd = seeded(977 + b)
    for (let i = start; i < len; i++) {
      noiseL[i] = gauss(rnd)
      noiseR[i] = gauss(rnd)
    }
    // Left ear in the real part, right ear in the imaginary part.
    const eRe = new Float64Array(n)
    const eIm = new Float64Array(n)
    for (const a of p.early) {
      const side = a.dir.x // +1 is hard right
      const amp = Math.sqrt(a.energy[b])
      const itd = 0.00033 * side
      eRe[Math.max(0, at(a.t + itd))] += amp * Math.sqrt(1 - 0.6 * side)
      eIm[Math.max(0, at(a.t - itd))] += amp * Math.sqrt(1 + 0.6 * side)
    }
    const tRe = new Float64Array(n)
    const tIm = new Float64Array(n)
    const a0 = Math.sqrt(p.lateDensity[b] / rate)
    const step = Math.exp(-p.decay[b] / (2 * rate))
    let amp = a0
    for (let i = start; i < len; i++) {
      tRe[i] = noiseL[i] * amp
      tIm[i] = noiseR[i] * amp
      amp *= step
    }
    fft(eRe, eIm)
    fft(tRe, tIm)
    for (let k = 1; k < n; k++) {
      const f = ((k <= n / 2 ? k : n - k) * rate) / n
      const g = bandGain(f, b, BANDS)
      if (!g) continue
      // Early sound adds up in step across bands, the tail does not.
      const g2 = g * g
      outRe[k] += eRe[k] * g2 + tRe[k] * g
      outIm[k] += eIm[k] * g2 + tIm[k] * g
    }
  }
  fft(outRe, outIm, true)
  const L = new Float32Array(len)
  const R = new Float32Array(len)
  const fade = Math.round(rate * 0.05)
  for (let i = 0; i < len; i++) {
    const w = i > len - fade ? (len - i) / fade : 1
    L[i] = outRe[i] * w
    R[i] = outIm[i] * w
  }
  return [L, R]
}

/** Loopable noise with the given band energies, on the scale where 1 = 0 dB. */
export function renderNoise(shape: number[], rate: number, seed = 5): [Float32Array, Float32Array] {
  const n = pow2(rate * 4)
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  const rnd = seeded(seed)
  for (let i = 0; i < n; i++) {
    re[i] = gauss(rnd)
    im[i] = gauss(rnd)
  }
  fft(re, im)
  const share = BANDS.map((_, b) => {
    let s = 0
    for (let k = 1; k < n / 2; k++) s += bandGain((k * rate) / n, b, BANDS) ** 2
    return (2 * s) / n
  })
  re[0] = im[0] = 0
  for (let k = 1; k < n; k++) {
    const f = ((k <= n / 2 ? k : n - k) * rate) / n
    let p = 0
    for (let b = 0; b < NB; b++) p += (bandGain(f, b, BANDS) ** 2 * shape[b]) / share[b]
    const g = Math.sqrt(p)
    re[k] *= g
    im[k] *= g
  }
  fft(re, im, true)
  return [Float32Array.from(re), Float32Array.from(im)]
}
