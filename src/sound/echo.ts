import { AIR, SPEED } from './bands'
import { FOCUS, MATERIALS, PANEL_AREA, alphas, facing, talkerAt, type Room, type Vec } from './room'

/** 1000 Hz, the middle of speech. */
const BAND = 3
/** Share of bounces that scatter instead of mirroring, for shelves, desks and people. */
const SCATTER = 0.3

export const PANEL = { long: 1.2192, short: 0.6096 }

export type Spot = { on: 'ceiling' | 'left' | 'right'; x: number; y: number; z: number }

/** Where each panel hangs: spread over the ceiling first, then along the side walls. */
export function panelSpots(r: Room): Spot[] {
  const most = Math.floor((r.w * r.l * 0.6) / PANEL_AREA)
  const cols = Math.max(1, Math.floor((r.w - 0.2) / (PANEL.long + 0.1)))
  const rows = Math.max(1, Math.floor((r.l - 0.2) / (PANEL.short + 0.12)))
  const slots: [number, number][] = []
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) slots.push([i, j])
  // A fixed shuffle that keeps any number of panels well spread.
  const rank = ([i, j]: [number, number]) => (i * 0.7548776662 + j * 0.5698402909) % 1
  slots.sort((a, b) => rank(a) - rank(b))
  const up = Math.min(r.panels, most, slots.length)
  const out: Spot[] = slots.slice(0, up).map(([i, j]) => ({ on: 'ceiling', x: ((i + 0.5) * r.w) / cols, y: ((j + 0.5) * r.l) / rows, z: r.h }))
  const along = Math.max(1, Math.floor((r.l - 0.6) / (PANEL.long + 0.15)))
  for (let k = 0; k < r.panels - up; k++) {
    const n = k >> 1
    const z = r.h - 0.5 - Math.floor(n / along) * (PANEL.short + 0.1)
    if (z < 1.1) break
    out.push({ on: k % 2 ? 'right' : 'left', x: k % 2 ? r.w : 0, y: r.l - 0.5 - ((n % along) + 0.5) * ((r.l - 0.6) / along), z })
  }
  return out
}

function seeded(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

/**
 * Sound as a few thousand packets. Each flies at the speed of sound and, at every
 * surface, is either soaked up or sent on, with the odds set by that surface.
 * The share still flying is the share of the sound still in the room.
 */
export class Echo {
  readonly total: number
  pos: Float32Array
  dir: Float32Array
  alive: Uint8Array
  /** When each packet leaves the teacher, seconds. */
  born: Float32Array
  time = 0
  flying = 0
  /** Packets that have left the teacher so far. */
  sent = 0
  private rnd: () => number
  private spots: Spot[]
  private base: { wall: number; ceiling: number; floor: number }

  constructor(private room: Room, from: number, to: number, total: number, seed = 11) {
    this.total = total
    this.rnd = seeded(seed)
    this.spots = panelSpots(room)
    const a = alphas({ ...room, panels: 0 })
    this.base = { wall: a.wall[BAND], ceiling: a.ceiling[BAND], floor: a.floor[BAND] }
    this.pos = new Float32Array(total * 3)
    this.dir = new Float32Array(total * 3)
    this.alive = new Uint8Array(total)
    this.born = new Float32Array(total)
    const at = talkerAt(room)
    const face = facing(room, at)
    for (let i = 0; i < total; i++) {
      this.born[i] = from + ((to - from) * i) / total
      this.pos.set([at.x, at.y, at.z], i * 3)
      let d = this.anywhere()
      while (this.rnd() > ((1 + d.x * face.x + d.y * face.y) / 2) ** FOCUS[BAND]) d = this.anywhere()
      this.dir.set([d.x, d.y, d.z], i * 3)
    }
  }

  private anywhere(): Vec {
    const z = this.rnd() * 2 - 1
    const a = this.rnd() * 2 * Math.PI
    const s = Math.sqrt(1 - z * z)
    return { x: s * Math.cos(a), y: s * Math.sin(a), z }
  }

  /** How much the surface soaks up right where a packet lands. */
  private soak(axis: number, high: boolean, x: number, y: number, z: number): number {
    const side = axis === 2 ? (high ? 'ceiling' : 'floor') : axis === 0 ? (high ? 'right' : 'left') : 'end'
    for (const s of this.spots) {
      if (s.on !== side || Math.abs(y - s.y) > (side === 'ceiling' ? PANEL.short : PANEL.long) / 2) continue
      if (side === 'ceiling' ? Math.abs(x - s.x) <= PANEL.long / 2 : Math.abs(z - s.z) <= PANEL.short / 2) return MATERIALS.panel[BAND]
    }
    return side === 'ceiling' ? this.base.ceiling : side === 'floor' ? this.base.floor : this.base.wall
  }

  /** Move every packet forward to `time` seconds. */
  advance(time: number) {
    const size = [this.room.w, this.room.l, this.room.h]
    const { pos, dir, alive, born } = this
    for (let i = 0; i < this.total; i++) {
      if (born[i] > time) continue
      if (i === this.sent) {
        alive[i] = 1
        this.sent++
        this.flying++
      }
      if (!alive[i]) continue
      let left = (time - Math.max(this.time, born[i])) * SPEED
      if (this.rnd() > Math.exp(-AIR[BAND] * left)) alive[i] = 0
      while (left > 0 && alive[i]) {
        let hit = Infinity
        let axis = 0
        for (let k = 0; k < 3; k++) {
          const v = dir[i * 3 + k]
          const d = v > 1e-9 ? (size[k] - pos[i * 3 + k]) / v : v < -1e-9 ? -pos[i * 3 + k] / v : Infinity
          if (d < hit) {
            hit = d
            axis = k
          }
        }
        const go = Math.min(left, Math.max(hit, 0))
        for (let k = 0; k < 3; k++) pos[i * 3 + k] = Math.min(size[k], Math.max(0, pos[i * 3 + k] + dir[i * 3 + k] * go))
        left -= go
        if (hit > go) break
        const high = dir[i * 3 + axis] > 0
        if (this.rnd() < this.soak(axis, high, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])) {
          alive[i] = 0
          break
        }
        if (this.rnd() < SCATTER) {
          // Leave at a random angle, favouring straight out from the surface.
          const out = Math.sqrt(Math.max(this.rnd(), 1e-4))
          const a = this.rnd() * 2 * Math.PI
          const flat = Math.sqrt(1 - out * out)
          dir[i * 3 + axis] = high ? -out : out
          dir[i * 3 + ((axis + 1) % 3)] = flat * Math.cos(a)
          dir[i * 3 + ((axis + 2) % 3)] = flat * Math.sin(a)
        } else dir[i * 3 + axis] *= -1
      }
      if (!alive[i]) this.flying--
    }
    this.time = time
  }
}
