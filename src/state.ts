import { NB, mapBands } from './sound/bands'
import type { Bar, Scene, Voice } from './sound/clarity'
import { scoreAll } from './sound/clarity'
import type { Speech } from './sound/clarity'
import { FT, SAMPLE_ROOM, seats, type Room } from './sound/room'
import { LINES, type LineId } from './lines'

export const MAX_PANELS = 60
export const LIMITS = { w: [15, 45], l: [18, 50], h: [8, 16], vent: [30, 60] } as const

export type State = Scene & { seat: string; line: LineId }

export const START: State = {
  room: SAMPLE_ROOM,
  vent: 50,
  voice: 'normal',
  bar: 'good',
  seat: 'F4',
  line: 'quiz',
}

const clamp = (v: number, [a, b]: readonly [number, number]) => Math.min(b, Math.max(a, v))
const num = (s: string | null, fallback: number) => (s !== null && s !== '' && Number.isFinite(Number(s)) ? Number(s) : fallback)

/** Put the whole room in the link, so whoever opens it hears the same thing. */
export function encode(s: State): string {
  const r = s.room
  const q = new URLSearchParams({
    w: (r.w / FT).toFixed(1),
    l: (r.l / FT).toFixed(1),
    h: (r.h / FT).toFixed(1),
    c: r.ceiling === 'plaster' ? '0' : '1',
    f: r.floor === 'vinyl' ? '0' : '1',
    p: String(r.panels),
    k: String(r.students),
    n: String(s.vent),
    v: s.voice === 'normal' ? '0' : '1',
    b: s.bar === 'good' ? '0' : '1',
    s: s.seat,
    t: s.line,
  })
  if (r.measured) q.set('rt', [...r.measured.rt.map((x) => x.toFixed(2)), r.measured.students].join('_'))
  return q.toString()
}

export function decode(hash: string): State | null {
  const q = new URLSearchParams(hash.replace(/^#/, ''))
  if (!q.has('w') || !q.has('l') || !q.has('h')) return null
  const room: Room = {
    w: clamp(num(q.get('w'), 28), LIMITS.w) * FT,
    l: clamp(num(q.get('l'), 32), LIMITS.l) * FT,
    h: clamp(num(q.get('h'), 11), LIMITS.h) * FT,
    ceiling: q.get('c') === '1' ? 'acousticTile' : 'plaster',
    floor: q.get('f') === '1' ? 'carpet' : 'vinyl',
    panels: Math.round(clamp(num(q.get('p'), 0), [0, MAX_PANELS])),
    students: Math.round(clamp(num(q.get('k'), 28), [0, 49])),
  }
  const rt = q.get('rt')?.split('_').map(Number)
  if (rt && rt.length === NB + 1 && rt.every(Number.isFinite))
    room.measured = { rt: mapBands((b) => clamp(rt[b], [0.1, 8])), students: Math.round(clamp(rt[NB], [0, 49])) }
  const seat = q.get('s') ?? ''
  const line = q.get('t') ?? ''
  const all = seats(room)
  return {
    room,
    vent: Math.round(clamp(num(q.get('n'), 50), LIMITS.vent)),
    voice: (q.get('v') === '1' ? 'raised' : 'normal') as Voice,
    bar: (q.get('b') === '1' ? 'excellent' : 'good') as Bar,
    seat: all.some((x) => x.id === seat) ? seat : all[all.length - 1].id,
    line: line in LINES ? (line as LineId) : 'quiz',
  }
}

export type Fix = { panels: number; vent: number; ceiling: Room['ceiling'] } | null

/**
 * Fewest panels that bring every seat up to the bar. If a full set of panels is
 * not enough, turn the noise down one decibel at a time until it is. If even
 * that fails, try again under an acoustic tile ceiling.
 */
export function findFix(scene: Scene, speech: Speech, bar: number): Fix {
  const ceilings: Room['ceiling'][] = scene.room.measured || scene.room.ceiling === 'acousticTile' ? [scene.room.ceiling] : ['plaster', 'acousticTile']
  for (const ceiling of ceilings) {
    const works = (panels: number, vent: number) =>
      scoreAll({ ...scene, vent, room: { ...scene.room, ceiling, panels } }, speech).every((s) => s.sti >= bar)
    if (!works(MAX_PANELS, LIMITS.vent[0])) continue
    let vent = scene.vent
    while (!works(MAX_PANELS, vent)) vent--
    let lo = 0
    let hi = MAX_PANELS
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (works(mid, vent)) hi = mid
      else lo = mid + 1
    }
    return { panels: lo, vent, ceiling }
  }
  return null
}
