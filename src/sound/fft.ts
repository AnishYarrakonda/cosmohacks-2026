/** In-place radix-2 FFT. Length must be a power of two. */
export function fft(re: Float64Array, im: Float64Array, inverse = false) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) {
      ;[re[i], re[j]] = [re[j], re[i]]
      ;[im[i], im[j]] = [im[j], im[i]]
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len
    const half = len >> 1
    const cr = new Float64Array(half)
    const ci = new Float64Array(half)
    for (let k = 0; k < half; k++) {
      cr[k] = Math.cos(ang * k)
      ci[k] = Math.sin(ang * k)
    }
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < half; k++) {
        const a = i + k
        const b = a + half
        const xr = re[b] * cr[k] - im[b] * ci[k]
        const xi = re[b] * ci[k] + im[b] * cr[k]
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
      }
  }
  if (inverse)
    for (let i = 0; i < n; i++) {
      re[i] /= n
      im[i] /= n
    }
}

export const pow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(n, 2)))

/**
 * Gain of octave band `b` at frequency f. Neighbours cross over on a cosine in
 * log frequency, so the squared gains of all bands add up to one.
 */
export function bandGain(f: number, b: number, centres: readonly number[]): number {
  if (f <= 0) return 0
  const o = Math.log2(f / centres[b])
  if (o <= -1) return 0
  if (o >= 1) return 0
  if (b === 0 && o < 0) return Math.cos((o * Math.PI) / 2)
  if (b === centres.length - 1 && o > 0) return f < centres[b] * 1.4 ? 1 : Math.max(0, Math.cos(((o - 0.485) / 0.515) * (Math.PI / 2)))
  return Math.cos((o * Math.PI) / 2)
}

/** Split a signal into octave bands. */
export function splitBands(x: ArrayLike<number>, rate: number, centres: readonly number[]): Float64Array[] {
  const n = pow2(x.length + rate * 0.05)
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let i = 0; i < x.length; i++) re[i] = x[i]
  fft(re, im)
  return centres.map((_, b) => {
    const r2 = new Float64Array(n)
    const i2 = new Float64Array(n)
    for (let k = 1; k < n / 2; k++) {
      const g = bandGain((k * rate) / n, b, centres)
      if (!g) continue
      // Keep positive frequencies only and double them: the real part is the band.
      r2[k] = re[k] * g * 2
      i2[k] = im[k] * g * 2
    }
    fft(r2, i2, true)
    return r2.slice(0, x.length)
  })
}
