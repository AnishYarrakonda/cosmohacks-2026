/** Octave bands used everywhere in the sound model. */
export const BANDS = [125, 250, 500, 1000, 2000, 4000, 8000] as const
export const NB = BANDS.length
export type Bands = number[]

export const SPEED = 343 // m/s, air at about 20 C

/** Energy lost to air per metre, in nepers (20 C, about 50% humidity). */
export const AIR: Bands = [0.0001, 0.0003, 0.0006, 0.001, 0.0019, 0.0058, 0.0203]

/** Weights and redundancy factors for speech from IEC 60268-16. */
export const STI_ALPHA: Bands = [0.085, 0.127, 0.23, 0.233, 0.309, 0.224, 0.173]
export const STI_BETA: Bands = [0.085, 0.078, 0.065, 0.011, 0.047, 0.095]

/** A-weighting at the octave centres, dB. */
export const A_WEIGHT: Bands = [-16.1, -8.6, -3.2, 0, 1.2, 1, -1.1]

/** Shape of ventilation noise: falls about 5 dB per octave. */
export const VENT_SHAPE: Bands = [0, -5, -10, -15, -20, -25, -30]

export const db = (x: number) => 10 * Math.log10(Math.max(x, 1e-20))
export const undb = (x: number) => 10 ** (x / 10)
export const mapBands = (f: (b: number) => number): Bands => Array.from({ length: NB }, (_, b) => f(b))

/** Band energies scaled so their A-weighted sum equals `level` dBA. */
export function atLevel(shape: Bands, level: number): Bands {
  const total = shape.reduce((s, e, b) => s + e * undb(A_WEIGHT[b]), 0)
  const k = undb(level) / total
  return shape.map((e) => e * k)
}
