import { NB, mapBands } from './sound/bands'
import type { Bar, Scene } from './sound/clarity'
import { scoreAll } from './sound/clarity'
import type { Speech } from './sound/clarity'
import { FT, SAMPLE_ROOM, echoLimit, emptyRT, seats, type Room } from './sound/room'

export const MAX_PANELS = 80
export const LIMITS = { w: [15, 45], l: [18, 50], h: [8, 16], vent: [30, 60] } as const

/** `oldVent` comes from a link: the noise before the sender changed it. */
export type State = Scene & { seat: string; oldVent?: number }

export const START: State = {
  room: SAMPLE_ROOM,
  vent: 50,
  bar: 'good',
  seat: 'F4',
}

const clamp = (v: number, [a, b]: readonly [number, number]) => Math.min(b, Math.max(a, v))
const num = (s: string | null, fallback: number) => (s !== null && s !== '' && Number.isFinite(Number(s)) ? Number(s) : fallback)

/** Put the whole room in the link, so whoever opens it hears the same thing. */
export function encode(s: State, oldVent = s.vent): string {
  const r = s.room
  const q = new URLSearchParams({
    w: (r.w / FT).toFixed(1),
    l: (r.l / FT).toFixed(1),
    h: (r.h / FT).toFixed(1),
    p: String(r.panels),
    k: String(r.students),
    n: String(s.vent),
    o: String(oldVent),
    b: s.bar === 'good' ? '0' : '1',
    s: s.seat,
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
    panels: Math.round(clamp(num(q.get('p'), 0), [0, MAX_PANELS])),
    students: Math.round(clamp(num(q.get('k'), 28), [0, 49])),
  }
  const rt = q.get('rt')?.split('_').map(Number)
  if (rt && rt.length === NB + 1 && rt.every(Number.isFinite))
    room.measured = { rt: mapBands((b) => clamp(rt[b], [0.1, 8])), students: Math.round(clamp(rt[NB], [0, 49])) }
  const seat = q.get('s') ?? ''
  const vent = Math.round(clamp(num(q.get('n'), 50), LIMITS.vent))
  const all = seats(room)
  return {
    room,
    vent,
    oldVent: Math.round(clamp(num(q.get('o'), vent), LIMITS.vent)),
    bar: (q.get('b') === '1' ? 'excellent' : 'good') as Bar,
    seat: all.some((x) => x.id === seat) ? seat : all[all.length - 1].id,
  }
}

export type Fix = { panels: number; vent: number } | null

/**
 * Fewest panels that bring every seat up to the bar and the empty room under
 * the US echo limit. If a full set of panels is not enough, turn the noise down
 * one decibel at a time until it is.
 */
export function findFix(scene: Scene, speech: Speech, bar: number): Fix {
  const limit = echoLimit(scene.room) ?? Infinity
  const works = (panels: number, vent: number) => {
    const room = { ...scene.room, panels }
    return emptyRT(room) <= limit && scoreAll({ ...scene, vent, room }, speech).every((s) => s.sti >= bar)
  }
  if (!works(MAX_PANELS, LIMITS.vent[0])) return null
  let vent = scene.vent
  while (!works(MAX_PANELS, vent)) vent--
  let lo = 0
  let hi = MAX_PANELS
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (works(mid, vent)) hi = mid
    else lo = mid + 1
  }
  return { panels: lo, vent }
}
