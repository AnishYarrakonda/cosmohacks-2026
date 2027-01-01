import { A_WEIGHT, BANDS, NB, STI_ALPHA, STI_BETA, VENT_SHAPE, atLevel, db, mapBands, undb, type Bands } from './bands'
import { splitBands } from './fft'
import { EARLY, decayRate, earlyEnergy, respond, seats, talkerAt, type Response, type Room, type Vec } from './room'

/** Talker level at 1 m, dBA (ISO 9921 vocal effort). */
export const VOICE = { normal: 60, raised: 66 } as const
export type Voice = keyof typeof VOICE

/** IEC 60268-16 calls 0.60 the start of "good" and 0.75 the start of "excellent". */
export const BAR = { good: 0.6, excellent: 0.75 } as const
export type Bar = keyof typeof BAR
/** At or above the bar a word is clear. One rating lower it is blurred. Below this it is lost. */
export const LOST = { good: 0.45, excellent: 0.6 } as const

export type Word = { text: string; from: number; to: number }

const FRAME = 0.01

export type Speech = {
  words: Word[]
  /** Energy per 10 ms frame in each band, scaled so the long-term level is 1 = 0 dBA. */
  env: Float64Array[]
  /** Long-term energy share of each band on the same scale. */
  spectrum: Bands
  frames: number
  /** Multiply samples by this to put them on the same scale. */
  rms: number
}

/** Measure a dry recording once, so every seat can be scored from the envelopes. */
export function analyse(samples: Float32Array, rate: number, words: Word[]): Speech {
  const hop = Math.round(rate * FRAME)
  const frames = Math.ceil(samples.length / hop)
  const env = splitBands(samples, rate, BANDS).map((x) => {
    const e = new Float64Array(frames)
    for (let i = 0; i < x.length; i++) e[(i / hop) | 0] += x[i] * x[i]
    for (let f = 0; f < frames; f++) e[f] /= hop
    return e
  })
  // Average only the frames where someone is talking.
  const total = new Float64Array(frames)
  for (const e of env) for (let f = 0; f < frames; f++) total[f] += e[f]
  const peak = total.reduce((a, b) => Math.max(a, b), 0)
  const on = Array.from(total, (v) => v > peak * 1e-3)
  const count = Math.max(1, on.filter(Boolean).length)
  const raw = env.map((e) => e.reduce((s, v, f) => s + (on[f] ? v : 0), 0) / count)
  const spectrum = atLevel(raw, 0)
  const k = spectrum[3] / Math.max(raw[3], 1e-20)
  for (const e of env) for (let f = 0; f < frames; f++) e[f] *= k
  return { words, env, spectrum, frames, rms: Math.sqrt(k) }
}

/** Vent noise reaching a seat, by band, on the energy scale where 1 = 0 dB. */
export const ventNoise = (level: number): Bands => atLevel(VENT_SHAPE.map(undb), level)

const toIndex = (snr: number) => Math.min(1, Math.max(0, (snr + 15) / 30))

/** Speech Transmission Index from the room response and the noise (IEC 60268-16, indirect method). */
export function sti(p: Response, speech: Bands, voice: number, noise: Bands): number {
  const MF = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5]
  const mti = mapBands((b) => {
    const late = p.lateDensity[b] / p.decay[b]
    const all = p.early.reduce((s, e) => s + e.energy[b], 0) + late
    const level = all * speech[b] * undb(voice)
    const quiet = 1 / (1 + noise[b] / level)
    let sum = 0
    for (const F of MF) {
      const w = 2 * Math.PI * F
      let re = 0
      let im = 0
      for (const e of p.early) {
        re += e.energy[b] * Math.cos(w * e.t)
        im -= e.energy[b] * Math.sin(w * e.t)
      }
      // Transform of D * exp(-k (t - ts)) from ts onward.
      const ts = p.t0 + EARLY
      const k = p.decay[b]
      const D = p.lateDensity[b] / (k * k + w * w)
      const c = Math.cos(w * ts)
      const s = Math.sin(w * ts)
      re += D * (k * c - w * s)
      im += D * (-w * c - k * s)
      const m = (Math.hypot(re, im) / all) * quiet
      sum += toIndex(db(m / Math.max(1 - m, 1e-9)))
    }
    return sum / MF.length
  })
  let out = 0
  for (let b = 0; b < NB; b++) {
    out += STI_ALPHA[b] * mti[b]
    if (b < NB - 1) out -= STI_BETA[b] * Math.sqrt(mti[b] * mti[b + 1])
  }
  return Math.min(1, Math.max(0, out))
}

const WEIGHT = (() => {
  const t = STI_ALPHA.reduce((a, b) => a + b, 0)
  return STI_ALPHA.map((a) => a / t)
})()

/**
 * How clearly each word arrives, 0 to 1, before it is lined up with the STI.
 *
 * In every 10 ms frame the word's own direct and early sound competes with the
 * tail of everything said before it plus the vent. That ratio runs from -15 dB
 * (nothing useful) to +15 dB (nothing lost), as in the STI.
 */
export function wordClarity(p: Response, s: Speech, voice: number, noise: Bands): number[] {
  const gain = undb(voice)
  const early = earlyEnergy(p)
  const lag = Math.round(EARLY / FRAME)
  const scores = s.words.map(() => 0)
  for (let b = 0; b < NB; b++) {
    const env = s.env[b]
    const fall = Math.exp(-p.decay[b] * FRAME)
    const feed = (p.lateDensity[b] / p.decay[b]) * (1 - fall)
    const idx = new Float64Array(s.frames)
    let tail = 0
    for (let f = 0; f < s.frames; f++) {
      tail = tail * fall + (f >= lag ? env[f - lag] * feed : 0)
      idx[f] = toIndex(db((env[f] * early[b] * gain) / (tail * gain + noise[b])))
    }
    s.words.forEach((w, i) => {
      const a = Math.max(0, Math.floor(w.from / FRAME))
      const z = Math.min(s.frames, Math.max(a + 1, Math.ceil(w.to / FRAME)))
      let peak = 0
      for (let f = a; f < z; f++) peak = Math.max(peak, env[f])
      let sum = 0
      let n = 0
      for (let f = a; f < z; f++)
        if (env[f] > peak * 0.01) {
          sum += idx[f]
          n++
        }
      scores[i] += WEIGHT[b] * (n ? sum / n : 0)
    })
  }
  return scores
}

export type Scene = { room: Room; vent: number; voice: Voice; bar: Bar }

/**
 * `vent` is the noise in the room before any treatment. Soft surfaces soak up
 * noise as well as echo, so it drops as absorption goes up.
 */
export function noiseIn(scene: Scene): Bands {
  const bare: Room = { ...scene.room, panels: 0, ceiling: 'plaster', floor: 'vinyl' }
  const before = decayRate(bare)
  const now = decayRate(scene.room)
  return ventNoise(scene.vent).map((n, b) => (n * before[b]) / now[b])
}

export const dBA = (n: Bands) => db(n.reduce((s, e, b) => s + e * undb(A_WEIGHT[b]), 0))

export type SeatScore = { sti: number; words: number[]; clear: number; lost: number }

export function scoreAt(scene: Scene, speech: Speech, at: Vec): SeatScore {
  const p = respond(scene.room, talkerAt(scene.room), at)
  const noise = noiseIn(scene)
  const level = VOICE[scene.voice]
  const raw = wordClarity(p, speech, level, noise)
  const overall = sti(p, speech.spectrum, level, noise)
  // The STI sets how good the seat is. The speech sets which words do better or worse.
  const mean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length)
  const words = raw.map((w) => Math.min(1, Math.max(0, overall + w - mean)))
  return { sti: overall, words, clear: words.filter((w) => w >= BAR[scene.bar]).length, lost: words.filter((w) => w < LOST[scene.bar]).length }
}

export const scoreAll = (scene: Scene, speech: Speech) => seats(scene.room).map((s) => scoreAt(scene, speech, s))
