/**
 * How close is the room model to a real classroom?
 *
 * Takes one recording of the room's echo, works out its decay with the same code
 * the app runs on a clap, then predicts speech clarity everywhere else in the
 * room and compares that with what was recorded there.
 *
 * Run: RIRS=dir npx vitest run --dir scripts
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { BANDS, STI_ALPHA, STI_BETA, db, mapBands } from '../src/sound/bands'
import { sti } from '../src/sound/clarity'
import { measureDecay } from '../src/sound/decay'
import { splitBands } from '../src/sound/fft'
import { respond, type Room } from '../src/sound/room'
import { readWav } from '../tests/wav'

const dir = process.env.RIRS!
/** The recording the app uses as its sample clap. It is not scored against itself. */
const CLAP = 18
const RATE = 48000
const LEN = 48000
// Dimensions and loudspeaker position published with the recordings, metres.
const SIZE = { w: 7.1247, l: 7.9248, h: 2.7432 }
const SPEAKER = { x: 3.5838, y: SIZE.l - 5.723, z: 1.2294 }

/** Speech Transmission Index straight from a recorded echo, without noise. */
function recordedSti(h: Float32Array): number {
  const MF = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5]
  const mti = splitBands(h, RATE, BANDS).map((x) => {
    // Stop where the recording sinks into its own noise.
    const hop = 240
    const e = new Float64Array(Math.floor(x.length / hop))
    for (let i = 0; i < e.length * hop; i++) e[(i / hop) | 0] += x[i] ** 2
    const noise = e.slice(-20).reduce((a, b) => a + b, 0) / 20
    let all = 0
    for (let i = 0; i < e.length; i++) all += e[i] = Math.max(0, e[i] - noise)
    return (
      MF.reduce((s, F) => {
        let re = 0
        let im = 0
        e.forEach((v, i) => {
          const a = (2 * Math.PI * F * i * hop) / RATE
          re += v * Math.cos(a)
          im += v * Math.sin(a)
        })
        const m = Math.hypot(re, im) / all
        return s + Math.min(1, Math.max(0, (db(m / (1 - m)) + 15) / 30))
      }, 0) / MF.length
    )
  })
  return mti.reduce((s, m, b) => s + STI_ALPHA[b] * m - (b < 6 ? STI_BETA[b] * Math.sqrt(m * mti[b + 1]) : 0), 0)
}

test('predicts clarity in a real classroom from one recording', () => {
  const clap = readWav24('public/voice/classroom-echo.wav')
  const d = measureDecay(clap, RATE)
  if (!d.ok) throw new Error(d.why)
  const room: Room = { ...SIZE, ceiling: 'plaster', floor: 'vinyl', panels: 0, students: 0, measured: { rt: d.decay.rt, students: 0 } }
  const xyz: number[][] = JSON.parse(readFileSync(`${dir}/xyz.json`, 'utf8'))
  const raw = readFileSync(`${dir}/rirs.f32`)
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4)
  const flat = mapBands(() => 1)
  const none = mapBands(() => 1e-9)
  const rows: { dist: number; real: number; model: number }[] = []
  for (let i = 0; i < xyz.length; i++) {
    if (i === CLAP) continue
    const seat = { x: xyz[i][0], y: SIZE.l - xyz[i][1], z: xyz[i][2] }
    const dist = Math.hypot(seat.x - SPEAKER.x, seat.y - SPEAKER.y, seat.z - SPEAKER.z)
    const real = recordedSti(all.subarray(i * LEN, (i + 1) * LEN))
    const model = sti(respond(room, SPEAKER, seat, { x: 0, y: 1, z: 0 }), flat, 60, none)
    rows.push({ dist, real, model })
  }
  const err = rows.map((r) => r.model - r.real)
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
  const abs = err.map(Math.abs).sort((a, b) => a - b)
  const out = {
    positions: rows.length,
    decay: d.decay.rt.map((x) => +x.toFixed(2)),
    meanRecorded: +mean(rows.map((r) => r.real)).toFixed(3),
    meanPredicted: +mean(rows.map((r) => r.model)).toFixed(3),
    meanError: +mean(abs).toFixed(3),
    worstError: +abs[abs.length - 1].toFixed(3),
  }
  console.log(out)
  const bin = (a: number, b: number) => rows.filter((r) => r.dist >= a && r.dist < b)
  for (const [a, b] of [[0, 1.5], [1.5, 2.5], [2.5, 3.5], [3.5, 4.5], [4.5, 9]]) {
    const v = bin(a, b)
    if (v.length) console.log(`${a}-${b} m`, v.length, 'recorded', mean(v.map((r) => r.real)).toFixed(3), 'predicted', mean(v.map((r) => r.model)).toFixed(3))
  }
  if (process.env.SAVE) writeFileSync('docs/model-check.json', JSON.stringify({ ...out, rows: rows.map((r) => [+r.dist.toFixed(2), +r.real.toFixed(3), +r.model.toFixed(3)]) }))
  expect(out.meanError).toBeLessThan(0.08)
}, 120000)

function readWav24(path: string): Float32Array {
  const b = readFileSync(path)
  if (b.readUInt16LE(34) === 16) return readWav(path).x
  let p = 12
  while (b.toString('ascii', p, p + 4) !== 'data') p += 8 + b.readUInt32LE(p + 4)
  const n = b.readUInt32LE(p + 4) / 3
  return Float32Array.from({ length: n }, (_, i) => b.readIntLE(p + 8 + i * 3, 3) / 8388608)
}
