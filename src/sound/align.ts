import type { Word } from './clarity'
import { fft } from './fft'

/**
 * Find the words in someone's own recording by stretching it against a
 * reference reading of the same line (dynamic time warping).
 */

const STEP = 0.01
const MELS = 26
/** Readings of the line land near 5 or 6, steady noise near 9, beeps and claps above 11. */
export const UNLIKE = 8

function features(x: Float32Array, rate: number): { f: Float64Array[]; level: Float64Array } {
  const N = 1024
  const win = Math.round(rate * 0.025)
  const hop = Math.round(rate * STEP)
  const mel = (f: number) => 2595 * Math.log10(1 + f / 700)
  const lo = mel(120)
  const hi = mel(Math.min(7000, rate / 2))
  const edges = Array.from({ length: MELS + 2 }, (_, i) => (700 * (10 ** ((lo + ((hi - lo) * i) / (MELS + 1)) / 2595) - 1) * N) / rate)
  const frames = Math.max(1, Math.floor((x.length - win) / hop))
  const f: Float64Array[] = []
  const level = new Float64Array(frames)
  for (let t = 0; t < frames; t++) {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    const m = Math.min(win, N)
    for (let i = 0; i < m; i++) re[i] = x[t * hop + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / m))
    fft(re, im)
    const v = new Float64Array(MELS)
    for (let b = 0; b < MELS; b++) {
      const [a, c, z] = [edges[b], edges[b + 1], edges[b + 2]]
      for (let k = Math.ceil(a); k < z; k++) {
        const w = k < c ? (k - a) / (c - a) : (z - k) / (z - c)
        v[b] += w * (re[k] ** 2 + im[k] ** 2)
      }
      level[t] += v[b]
    }
    f.push(v)
  }
  let peak = 0
  for (const l of level) peak = Math.max(peak, l)
  const floor = (peak / MELS) * 1e-4
  for (const v of f) for (let b = 0; b < MELS; b++) v[b] = Math.log(v[b] + floor)
  // Take out the average voice and microphone colour, using talking frames only.
  const mean = new Float64Array(MELS)
  let n = 0
  f.forEach((v, t) => {
    if (level[t] < peak * 1e-3) return
    n++
    for (let b = 0; b < MELS; b++) mean[b] += v[b]
  })
  for (const v of f) for (let b = 0; b < MELS; b++) v[b] -= mean[b] / Math.max(1, n)
  return { f, level }
}

/** First and last talking frame. */
function span(level: Float64Array): [number, number] {
  const peak = level.reduce((a, b) => Math.max(a, b), 0)
  let a = 0
  let z = level.length - 1
  while (a < z && level[a] < peak * 2e-3) a++
  while (z > a && level[z] < peak * 2e-3) z--
  return [a, z]
}

/** `off` is how unlike the reference the recording sounds. Readings of the same line score low. */
export function alignWords(ref: Float32Array, refRate: number, words: Word[], own: Float32Array, ownRate: number): { words: Word[]; off: number } {
  const A = features(ref, refRate)
  const B = features(own, ownRate)
  const [a0, a1] = span(A.level)
  const [b0, b1] = span(B.level)
  const n = a1 - a0 + 1
  const m = b1 - b0 + 1
  const cost = new Float64Array(n * m).fill(Infinity)
  const from = new Uint8Array(n * m)
  const dist = (i: number, j: number) => {
    const p = A.f[a0 + i]
    const q = B.f[b0 + j]
    let s = 0
    for (let b = 0; b < MELS; b++) s += (p[b] - q[b]) ** 2
    return Math.sqrt(s)
  }
  const band = Math.max(40, 0.3 * Math.max(n, m))
  for (let i = 0; i < n; i++) {
    const centre = (i * m) / n
    for (let j = Math.max(0, Math.floor(centre - band)); j < Math.min(m, centre + band); j++) {
      const d = dist(i, j)
      const k = i * m + j
      if (!i && !j) {
        cost[k] = d
        continue
      }
      const diag = i && j ? cost[k - m - 1] + d * 1.4 : Infinity
      const up = i ? cost[k - m] + d : Infinity
      const left = j ? cost[k - 1] + d : Infinity
      const best = Math.min(diag, up, left)
      cost[k] = best
      from[k] = best === diag ? 0 : best === up ? 1 : 2
    }
  }
  const map = new Float64Array(n)
  const hits = new Float64Array(n)
  let i = n - 1
  let j = m - 1
  while (i >= 0 && j >= 0) {
    map[i] += j
    hits[i]++
    if (!i && !j) break
    const step = from[i * m + j]
    if (step !== 2) i--
    if (step !== 1) j--
  }
  const at = (sec: number) => {
    const k = Math.min(n - 1, Math.max(0, Math.round(sec / STEP) - a0))
    return (b0 + map[k] / Math.max(1, hits[k])) * STEP
  }
  const timed = words.map((w) => {
    const from = at(w.from)
    return { text: w.text, from, to: Math.max(from + 0.05, at(w.to)) }
  })
  return { words: timed, off: cost[n * m - 1] / (n + m) }
}
