import { BANDS, type Bands } from './bands'
import { splitBands } from './fft'

/** Work out how long a room rings from a recording of one clap. */

export type Decay = {
  /** Seconds to fall 60 dB in each band. */
  rt: Bands
  /** How far the decay was followed before it met the noise, dB, by band. */
  range: Bands
  /** Bands that had to borrow from a neighbour because the clap was too weak there. */
  guessed: boolean[]
  /** Where the clap starts, seconds. */
  onset: number
}

export type DecayResult = { ok: true; decay: Decay } | { ok: false; why: string }

const BIN = 0.002

/** Sum of energy in 2 ms bins. */
function bins(x: ArrayLike<number>, rate: number): Float64Array {
  const hop = Math.round(rate * BIN)
  const e = new Float64Array(Math.floor(x.length / hop))
  for (let i = 0; i < e.length; i++) {
    let s = 0
    for (let k = i * hop; k < (i + 1) * hop; k++) s += x[k] * x[k]
    e[i] = s / hop
  }
  return e
}

const median = (v: ArrayLike<number>) => {
  const s = Array.from(v).sort((a, b) => a - b)
  return s[s.length >> 1] ?? 0
}
const mean = (v: Float64Array, a: number, b: number) => {
  let s = 0
  for (let i = a; i < b; i++) s += v[i]
  return s / Math.max(1, b - a)
}

/** Fit one band. Returns the decay time and how many dB of decay were usable. */
function fitBand(e: Float64Array, onset: number, quietEnd: number): { rt: number; range: number } | null {
  const tailStart = Math.max(onset + 50, e.length - Math.round(0.25 / BIN))
  const before = quietEnd > 20 ? mean(e, 0, quietEnd) : Infinity
  const noise = Math.max(1e-16, Math.min(before, mean(e, tailStart, e.length)))
  let peakAt = onset
  for (let i = onset; i < Math.min(e.length, onset + 30); i++) if (e[i] > e[peakAt]) peakAt = i

  // Find where the smoothed decay sinks to 5 dB above the noise.
  const W = 10
  let end = peakAt
  for (let i = peakAt; i + W < e.length; i++) {
    if (mean(e, i, i + W) < noise * 3.2) break
    end = i + W
  }
  if (end - peakAt < 20) return null

  // Backward integration with the noise taken out, and the cut-off part added back.
  const curve = new Float64Array(end - peakAt)
  const run = (tail: number) => {
    let s = tail
    for (let i = end - 1; i >= peakAt; i--) {
      s += Math.max(0, e[i] - noise)
      curve[i - peakAt] = s
    }
  }
  const fit = (lo: number, hi: number) => {
    const top = 10 * Math.log10(curve[0])
    let n = 0
    let sx = 0
    let sy = 0
    let sxx = 0
    let sxy = 0
    for (let i = 0; i < curve.length; i++) {
      const y = 10 * Math.log10(curve[i]) - top
      if (y > lo) continue
      if (y < hi) break
      n++
      sx += i
      sy += y
      sxx += i * i
      sxy += i * y
    }
    if (n < 8) return null
    return (n * sxy - sx * sy) / (n * sxx - sx * sx) // dB per bin
  }
  run(0)
  const range = 10 * Math.log10(Math.max(mean(e, peakAt, peakAt + 5) / noise, 1))
  const hi = -Math.min(25, Math.max(12, range - 8))
  let slope = fit(-5, hi)
  for (let pass = 0; pass < 3 && slope && slope < 0; pass++) {
    const k = (-slope * Math.LN10) / 10
    run(Math.max(0, mean(e, Math.max(peakAt, end - W), end) - noise) / k)
    slope = fit(-5, hi)
  }
  if (!slope || slope >= 0) return null
  return { rt: (-60 / slope) * BIN, range }
}

export function measureDecay(x: Float32Array, rate: number): DecayResult {
  if (x.length < rate * 0.5) return { ok: false, why: 'That recording is too short. Leave two quiet seconds after the clap.' }
  let top = 0
  for (const v of x) top = Math.max(top, Math.abs(v))
  if (top < 0.003) return { ok: false, why: 'The microphone heard almost nothing. Check that it is allowed and not muted.' }

  const wide = bins(x, rate)
  let peak = 0
  for (let i = 0; i < wide.length; i++) if (wide[i] > wide[peak]) peak = i
  let onset = peak
  while (onset > 0 && wide[onset - 1] > wide[peak] * 0.02) onset--
  const floor = median(wide)
  if (wide[peak] < floor * 200) return { ok: false, why: 'The clap did not stand out from the background. Clap harder, or wait for a quieter moment.' }
  if (wide.length - onset < 0.4 / BIN) return { ok: false, why: 'The clap came too late in the recording. Clap once, soon after you press record.' }
  // A second loud sound would be mistaken for echo.
  for (let i = peak + Math.round(0.15 / BIN); i < wide.length - 5; i++) {
    const now = mean(wide, i, i + 5)
    const earlier = mean(wide, i - 25, i - 5)
    if (now > wide[peak] * 0.01 && now > earlier * 8) return { ok: false, why: 'There was a second loud sound. Clap just once, then stay quiet.' }
  }

  const quietEnd = Math.max(0, onset - 15)
  const fits = splitBands(x, rate, BANDS).map((band) => fitBand(bins(band, rate), onset, quietEnd))
  const good = fits.map((f) => !!f && f.range >= 18 && f.rt > 0.08 && f.rt < 8)
  if (good.slice(2, 6).filter(Boolean).length < 2) return { ok: false, why: 'The clap faded into the background too soon to measure. Clap harder, or from nearer the middle of the room.' }
  const rt = BANDS.map((_, b) => {
    if (good[b]) return fits[b]!.rt
    let best = -1
    for (let o = 1; o < BANDS.length && best < 0; o++) {
      if (good[b + o]) best = b + o
      else if (good[b - o]) best = b - o
    }
    return fits[best]!.rt
  })
  return {
    ok: true,
    decay: { rt, range: fits.map((f) => f?.range ?? 0), guessed: good.map((g) => !g), onset: onset * BIN },
  }
}
