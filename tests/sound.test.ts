import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { LINE } from '../src/lines'
import { UNLIKE, alignWords } from '../src/sound/align'
import { BANDS, NB, SPEED, VENT_SHAPE, atLevel, db, mapBands, undb } from '../src/sound/bands'
import { BAR, analyse, dBA, noiseIn, scoreAll, scoreAt, sti, type Scene, type Word } from '../src/sound/clarity'
import { measureDecay } from '../src/sound/decay'
import { Echo, panelSpots } from '../src/sound/echo'
import { splitBands } from '../src/sound/fft'
import { renderNoise, renderResponse } from '../src/sound/render'
import { EARLY, FOCUS, SAMPLE_ROOM, deskAt, earlyEnergy, lateEnergy, respond, reverbTime, seats, talkerAt, volume, type Room } from '../src/sound/room'
import { emptyRT, echoLimit } from '../src/sound/room'
import { START, decode, encode, findFix } from '../src/state'
import { readWav } from './wav'

const quiz = readWav('public/voice/quiz.wav')
const speech = analyse(quiz.x, quiz.rate, LINE)
const scene: Scene = START
const talker = talkerAt(SAMPLE_ROOM)
const energy = (x: ArrayLike<number>) => Array.from(x).reduce((s, v) => s + v * v, 0)

describe('room', () => {
  test('mirror images arrive as densely as theory says', () => {
    // With surfaces that soak up nothing, images in all directions carry 4 pi c / V energy per second.
    const r: Room = { ...SAMPLE_ROOM, students: 0 }
    const p = respond(r, talker, seats(r)[20])
    const count = p.early.filter((a) => a.t > p.t0 + 0.03).length
    const shell = (t: number) => ((4 / 3) * Math.PI * (SPEED * t) ** 3) / volume(r)
    const want = shell(p.t0 + EARLY) - shell(p.t0 + 0.03)
    expect(count / want).toBeGreaterThan(0.75)
    expect(count / want).toBeLessThan(1.25)
  })
  test('direct sound falls 6 dB when distance doubles', () => {
    const at = (y: number) => respond(SAMPLE_ROOM, { x: 4, y: 0.5, z: 1.5 }, { x: 4, y, z: 1.5 }, { x: 0, y: 1, z: 0 }).early[0].energy[3]
    expect(db(at(2.5) / at(4.5))).toBeCloseTo(6.02, 1)
  })
  test('soft surfaces shorten the echo and cut the noise', () => {
    const soft = { ...SAMPLE_ROOM, panels: 30 }
    expect(reverbTime(soft)[3]).toBeLessThan(reverbTime(SAMPLE_ROOM)[3])
    expect(dBA(noiseIn({ ...scene, room: soft }))).toBeLessThan(dBA(noiseIn(scene)))
  })
  test('a measured room rings as long as it was measured to', () => {
    const rt = mapBands((b) => 0.9 - b * 0.05)
    const r: Room = { ...SAMPLE_ROOM, students: 5, measured: { rt, students: 5 } }
    reverbTime(r).forEach((t, b) => expect(t).toBeCloseTo(rt[b], 2))
  })
  test('the focus of the voice averages out to its share of the tail', () => {
    for (const p of FOCUS) {
      let s = 0
      const n = 2000
      for (let i = 0; i < n; i++) s += ((1 + (-1 + (2 * (i + 0.5)) / n)) / 2) ** p / n
      expect(s).toBeCloseTo(1 / (p + 1), 3)
    }
  })
})

describe('clarity', () => {
  test('an echo with no noise matches the textbook STI formula', () => {
    // Pure exponential decay: m(F) = 1 / sqrt(1 + (2 pi F T / 13.8)^2)
    const T = 1
    const k = 13.816 / T
    const p = { t0: 0, early: [], lateDensity: mapBands(() => 1), decay: mapBands(() => k) }
    const got = sti(p, mapBands(() => 1), 60, mapBands(() => 1e-9))
    const MF = [0.63, 0.8, 1, 1.25, 1.6, 2, 2.5, 3.15, 4, 5, 6.3, 8, 10, 12.5]
    const mti = MF.reduce((s, F) => {
      const m = 1 / Math.hypot(1, (2 * Math.PI * F) / k)
      return s + Math.min(1, Math.max(0, (db(m / (1 - m)) + 15) / 30)) / 14
    }, 0)
    expect(got).toBeCloseTo(mti, 2)
  })
  test('noise at the level of speech gives an index of one half', () => {
    const p = { t0: 0, early: [{ t: 0, energy: mapBands(() => 1), dir: { x: 0, y: 1, z: 0 } }], lateDensity: mapBands(() => 1e-12), decay: mapBands(() => 50) }
    expect(sti(p, mapBands(() => 1), 0, mapBands(() => 1))).toBeCloseTo(0.5, 2)
  })
  test('word scores average to the seat score', () => {
    const s = scoreAt(scene, speech, seats(scene.room)[20])
    expect(s.words.reduce((a, b) => a + b, 0) / s.words.length).toBeCloseTo(s.sti, 5)
  })
  test('near the teacher beats the back row, and quieter beats louder', () => {
    const back = scoreAt(scene, speech, seats(scene.room).at(-1)!).sti
    expect(scoreAt(scene, speech, deskAt(scene.room)).sti).toBeGreaterThan(back + 0.15)
    expect(scoreAt({ ...scene, vent: 35 }, speech, seats(scene.room).at(-1)!).sti).toBeGreaterThan(back)
  })
  test('the fix is enough, and one panel fewer is not', () => {
    const fix = findFix(scene, speech, BAR.good)!
    const enough = (panels: number) => {
      const room = { ...scene.room, panels }
      return emptyRT(room) <= echoLimit(room)! && scoreAll({ ...scene, vent: fix.vent, room }, speech).every((s) => s.sti >= BAR.good)
    }
    expect(enough(fix.panels)).toBe(true)
    expect(enough(fix.panels - 1)).toBe(false)
  })
})

describe('what you hear', () => {
  const seat = seats(SAMPLE_ROOM)[27]
  const [L] = renderResponse(SAMPLE_ROOM, talker, seat, 48000)
  test('carries the energy the model promised', () => {
    const click = new Float32Array(48000)
    click[2000] = 1
    const unit = splitBands(click, 48000, BANDS).map(energy)
    const cut = Math.round((0.004 + EARLY) * 48000)
    // Bounces interfere with each other at any one seat, so average over several.
    const some = [2, 7, 13, 18, 24, 29].map((i) => seats(SAMPLE_ROOM)[i])
    const early = mapBands(() => 0)
    const late = mapBands(() => 0)
    for (const at of some) {
      const p = respond(SAMPLE_ROOM, talker, at)
      for (const ear of renderResponse(SAMPLE_ROOM, talker, at, 48000))
        splitBands(ear, 48000, BANDS).forEach((x, b) => {
          early[b] += energy(x.slice(0, cut)) / unit[b] / earlyEnergy(p)[b] / 12
          late[b] += energy(x.slice(cut)) / unit[b] / lateEnergy(p)[b] / 12
        })
    }
    for (let b = 2; b < NB; b++) {
      expect(Math.abs(db(late[b]))).toBeLessThan(1.5)
      expect(Math.abs(db(early[b]))).toBeLessThan(2)
    }
  })
  test('the clap test recovers the decay of a rendered room', () => {
    const x = new Float32Array(48000 * 3)
    L.forEach((v, i) => (x[i + 24000] = v))
    for (let i = 0; i < x.length; i++) x[i] += Math.sin(i * 12.9898 + (i % 977)) * 2e-5
    const d = measureDecay(x, 48000)
    if (!d.ok) throw new Error(d.why)
    const want = reverbTime(SAMPLE_ROOM)
    for (let b = 2; b < 6; b++) expect(Math.abs(d.decay.rt[b] / want[b] - 1)).toBeLessThan(0.1)
  })
  test('noise comes out at the level asked for', () => {
    const want = atLevel(VENT_SHAPE.map(undb), 0)
    const x = renderNoise(want, 48000)[0]
    const got = splitBands(x, 48000, BANDS).map((v) => energy(v) / v.length)
    expect(Math.abs(dBA(got) - dBA(want))).toBeLessThan(2)
  })
})

describe('recordings', () => {
  test('explains a silent or messy clap instead of guessing', () => {
    expect(measureDecay(new Float32Array(96000), 48000).ok).toBe(false)
    const hiss = Float32Array.from({ length: 96000 }, (_, i) => Math.sin(i * i * 0.37) * 0.1)
    expect(measureDecay(hiss, 48000).ok).toBe(false)
    const twice = new Float32Array(144000)
    for (const at of [24000, 72000]) for (let i = 0; i < 24000; i++) twice[at + i] = Math.sin(i * i * 0.37) * Math.exp(-i / 3000)
    expect(measureDecay(twice, 48000).ok).toBe(false)
  })
  test.each(['quiz-am_michael', 'quiz-bf_emma'])('finds each word in another voice: %s', (name) => {
    const truth: Word[] = JSON.parse(readFileSync('tests/data/words.json', 'utf8'))[name].map(([text, from, to]: [string, number, number]) => ({ text, from, to }))
    const other = readWav(`tests/data/${name}.wav`)
    const { words: got, off } = alignWords(quiz.x, quiz.rate, LINE, other.x, other.rate)
    expect(off).toBeLessThan(UNLIKE)
    got.forEach((w, i) => expect(Math.abs(w.from - truth[i].from)).toBeLessThan(0.12))
  })
})

test('beeps are not taken for a reading', () => {
  const beeps = Float32Array.from({ length: quiz.rate * 6 }, (_, i) => ((i / quiz.rate) % 1 < 0.1 ? 0.5 * Math.sin((2 * Math.PI * 440 * i) / quiz.rate) : 0))
  expect(alignWords(quiz.x, quiz.rate, LINE, beeps, quiz.rate).off).toBeGreaterThan(UNLIKE)
})

describe('links', () => {
  test('a link keeps the noise from before the fix', () => {
    expect(decode(encode({ ...START, vent: 42 }, 50))!.oldVent).toBe(50)
  })
  test('a link brings back the same room', () => {
    const s = { ...START, seat: 'C2', vent: 44, room: { ...SAMPLE_ROOM, panels: 12, measured: { rt: mapBands((b) => 1 + b / 10), students: 3 } } }
    const back = decode(encode(s))!
    expect(back.seat).toBe('C2')
    expect(back.room.panels).toBe(12)
    expect(back.room.measured).toEqual(s.room.measured)
    expect(back.room.w).toBeCloseTo(s.room.w, 2)
  })
  test('a broken link cannot break the page', () => {
    expect(decode('')).toBeNull()
    const s = decode('w=9999&l=-4&h=x&p=1e9&s=Z9&rt=1_2')!
    expect(s.room.panels).toBe(80)
    expect(seats(s.room).some((q) => q.id === s.seat)).toBe(true)
  })
})

describe('echo view', () => {
  test.each([0, 39])('packets die out as fast as the echo does, with %i panels', (panels) => {
    const room = { ...SAMPLE_ROOM, panels }
    const e = new Echo(room, 0, 0.001, 6000)
    e.advance(0.1)
    const a = e.flying
    e.advance(0.3)
    const rt = (0.2 * 13.816) / Math.log(a / e.flying)
    expect(Math.abs(rt / reverbTime(room)[3] - 1)).toBeLessThan(0.2)
  })
  test('packets stay inside the room and every one is counted', () => {
    const e = new Echo({ ...SAMPLE_ROOM, panels: 20 }, 0, 0.2, 800)
    for (let t = 0.01; t < 0.4; t += 0.01) e.advance(t)
    expect(e.sent).toBe(800)
    expect(e.flying).toBe(e.alive.reduce((s, v) => s + v, 0))
    for (let i = 0; i < 800; i++) {
      expect(e.pos[i * 3]).toBeLessThanOrEqual(SAMPLE_ROOM.w + 1e-4)
      expect(e.pos[i * 3 + 2]).toBeGreaterThanOrEqual(0)
    }
  })
  test('every panel asked for gets a place', () => {
    expect(panelSpots({ ...SAMPLE_ROOM, panels: 80 }).length).toBe(80)
  })
})
