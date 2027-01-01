import { readFileSync } from 'node:fs'
/** Read a 16-bit mono WAV. */
export function readWav(path: string): { x: Float32Array; rate: number } {
  const b = readFileSync(path)
  const rate = b.readUInt32LE(24)
  let p = 12
  while (b.toString('ascii', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4)
  const n = b.readUInt32LE(p + 4) / 2
  const x = new Float32Array(n)
  for (let i = 0; i < n; i++) x[i] = b.readInt16LE(p + 8 + i * 2) / 32768
  return { x, rate }
}
