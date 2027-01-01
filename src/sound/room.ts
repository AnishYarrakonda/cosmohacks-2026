import { AIR, SPEED, mapBands, type Bands } from './bands'

/**
 * The room model.
 *
 * Everything is energy, relative to what the talker makes at 1 m in open air.
 * Sound that reaches a seat is split three ways:
 *   1. the direct sound,
 *   2. the first bounces, found with mirror images of the talker,
 *   3. the late tail, which decays at the rate Eyring's equation gives.
 */

/** Share of energy each surface soaks up, by octave band. Typical textbook values. */
export const MATERIALS = {
  /** Painted block with some windows, pinboards and shelves. */
  wall: [0.14, 0.12, 0.11, 0.11, 0.12, 0.13, 0.13],
  plaster: [0.14, 0.1, 0.06, 0.05, 0.04, 0.03, 0.03],
  /** Vinyl tile, with a little added for the desks and chairs standing on it. */
  floor: [0.04, 0.05, 0.06, 0.07, 0.07, 0.07, 0.07],
  /** 2 inch fabric-wrapped fiberglass panel */
  panel: [0.22, 0.82, 0.99, 0.99, 0.99, 0.99, 0.95],
} satisfies Record<string, Bands>

/** Square metres of absorption one seated student adds. */
export const STUDENT: Bands = [0.16, 0.24, 0.32, 0.38, 0.42, 0.43, 0.43]

export const PANEL_AREA = 1.2192 * 0.6096 // one 4 x 2 ft panel
export const FT = 0.3048

/**
 * People talk forward, more so at high pitch. Energy sent at angle q from the
 * mouth is ((1 + cos q) / 2) ** FOCUS. Averaged over all directions that is
 * 1 / (FOCUS + 1), which is how much of it feeds the tail.
 */
export const FOCUS: Bands = [0.2, 0.4, 0.6, 0.8, 1.2, 2, 2.5]

export type Vec = { x: number; y: number; z: number }

/** x runs across the room, y from the board to the back wall, z up. Metres. */
export type Room = {
  w: number
  l: number
  h: number
  panels: number
  students: number
  /** Decay times measured in the real room, if there are any. */
  measured?: { rt: Bands; students: number }
}

export const volume = (r: Room) => r.w * r.l * r.h
export const surface = (r: Room) => 2 * (r.w * r.l + r.w * r.h + r.l * r.h)

export type Alphas = { wall: Bands; ceiling: Bands; floor: Bands }

/** Total absorption from Eyring, minus what the air takes. */
function absorptionFromDecay(r: Room, rt: Bands): Bands {
  const V = volume(r)
  const S = surface(r)
  return mapBands((b) => {
    const nepers = (4 * V * 13.816) / (SPEED * Math.max(rt[b], 0.05)) - 4 * AIR[b] * V
    return S * (1 - Math.exp(-Math.max(nepers, 0.005 * S) / S))
  })
}

/** Average absorption of each surface, with panels and students spread over it. */
export function alphas(r: Room): Alphas {
  const S = surface(r)
  const plan = r.w * r.l
  // Panels go on the ceiling first, covering at most 60% of it, then the walls.
  const panelArea = r.panels * PANEL_AREA
  const onCeiling = Math.min(panelArea, plan * 0.6)
  const wallArea = S - 2 * plan
  const onWalls = Math.min(panelArea - onCeiling, wallArea * 0.5)

  let base: Alphas
  let extraStudents = r.students
  if (r.measured) {
    const A = absorptionFromDecay(r, r.measured.rt)
    const even = A.map((a) => Math.min(a / S, 0.95))
    base = { wall: even, ceiling: even, floor: even }
    extraStudents = r.students - r.measured.students
  } else {
    base = { wall: MATERIALS.wall, ceiling: MATERIALS.plaster, floor: MATERIALS.floor }
  }
  const cover = (a: Bands, part: number) => a.map((v, b) => v * (1 - part) + MATERIALS.panel[b] * part)
  return {
    wall: cover(base.wall, onWalls / wallArea),
    ceiling: cover(base.ceiling, onCeiling / plan),
    floor: base.floor.map((v, b) => Math.min(0.95, Math.max(0.01, v + (extraStudents * STUDENT[b]) / plan))),
  }
}

/** Energy decay constant per second in each band (Eyring, with air). */
export function decayRate(r: Room, a: Alphas = alphas(r)): Bands {
  const V = volume(r)
  const S = surface(r)
  const plan = r.w * r.l
  return mapBands((b) => {
    const mean = (a.ceiling[b] * plan + a.floor[b] * plan + a.wall[b] * (S - 2 * plan)) / S
    return (SPEED * (-S * Math.log(1 - mean) + 4 * AIR[b] * V)) / (4 * V)
  })
}

/** Seconds for sound to fall 60 dB, by band. */
export const reverbTime = (r: Room): Bands => decayRate(r).map((k) => 13.816 / k)

/** The single number the US classroom standard limits: worst of 500, 1000, 2000 Hz. */
export const worstMidRT = (rt: Bands) => Math.max(rt[2], rt[3], rt[4])

export type Arrival = { t: number; energy: Bands; dir: Vec }

export type Response = {
  /** Travel time of the direct sound, seconds. */
  t0: number
  /** Direct sound first, then early bounces within EARLY seconds of it. */
  early: Arrival[]
  /** Late energy per second at the moment the tail starts (t0 + EARLY). */
  lateDensity: Bands
  decay: Bands
}

/** Bounces this soon after the direct sound help the listener. */
export const EARLY = 0.05

export function respond(r: Room, talker: Vec, seat: Vec, face: Vec = facing(r, talker)): Response {
  const a = alphas(r)
  const decay = decayRate(r, a)
  const keep = (v: Bands) => v.map((x) => 1 - x)
  const wall = keep(a.wall)
  const ceil = keep(a.ceiling)
  const floor = keep(a.floor)
  const d0 = Math.hypot(talker.x - seat.x, talker.y - seat.y, talker.z - seat.z)
  const t0 = d0 / SPEED
  const reach = (t0 + EARLY) * SPEED
  const early: Arrival[] = []
  const nx = Math.ceil(reach / (2 * r.w)) + 1
  const ny = Math.ceil(reach / (2 * r.l)) + 1
  const nz = Math.ceil(reach / (2 * r.h)) + 1
  for (let i = -nx; i <= nx; i++)
    for (let px = 0; px < 2; px++) {
      const dx = 2 * i * r.w + (px ? -talker.x : talker.x) - seat.x
      if (Math.abs(dx) > reach) continue
      for (let j = -ny; j <= ny; j++)
        for (let py = 0; py < 2; py++) {
          const dy = 2 * j * r.l + (py ? -talker.y : talker.y) - seat.y
          if (Math.hypot(dx, dy) > reach) continue
          for (let k = -nz; k <= nz; k++)
            for (let pz = 0; pz < 2; pz++) {
              const dz = 2 * k * r.h + (pz ? -talker.z : talker.z) - seat.z
              const d = Math.hypot(dx, dy, dz)
              if (d > reach) continue
              const nWall = Math.abs(i - px) + Math.abs(i) + Math.abs(j - py) + Math.abs(j)
              const nFloor = Math.abs(k - pz)
              const nCeil = Math.abs(k)
              // Undo the mirror to find which way this sound left the talker.
              const out = (px ? dx : -dx) * face.x + (py ? dy : -dy) * face.y
              const ahead = Math.max(0, (1 + out / Math.max(d, 1e-6)) / 2)
              early.push({
                t: d / SPEED,
                dir: { x: dx / d, y: dy / d, z: dz / d },
                energy: mapBands(
                  (b) =>
                    (ahead ** FOCUS[b] *
                      wall[b] ** nWall * floor[b] ** nFloor * ceil[b] ** nCeil * Math.exp(-AIR[b] * d)) /
                    Math.max(d * d, 0.25),
                ),
              })
            }
        }
    }
  early.sort((p, q) => p.t - q.t)
  const V = volume(r)
  const lateDensity = decay.map((k, b) => ((4 * Math.PI * SPEED) / (V * (FOCUS[b] + 1))) * Math.exp(-k * (t0 + EARLY)))
  return { t0, early, lateDensity, decay }
}

export const earlyEnergy = (p: Response): Bands => mapBands((b) => p.early.reduce((s, e) => s + e.energy[b], 0))
export const lateEnergy = (p: Response): Bands => mapBands((b) => p.lateDensity[b] / p.decay[b])

/** Desks in rows facing the board. */
export type Seat = Vec & { row: number; col: number; id: string }

export function seats(r: Room): Seat[] {
  const cols = Math.max(3, Math.min(7, Math.floor((r.w - 1.2) / 1.25)))
  const first = 2.5
  const rows = Math.max(2, Math.min(7, Math.floor((r.l - first - 0.7) / 1.25) + 1))
  const gapX = (r.w - 1.6) / (cols - 1 || 1)
  const gapY = (r.l - first - 0.8) / (rows - 1)
  const out: Seat[] = []
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++)
      out.push({
        row,
        col,
        id: `${String.fromCharCode(65 + row)}${col + 1}`,
        x: 0.8 + col * gapX,
        y: first + row * gapY,
        z: 1.15,
      })
  return out
}

/** The teacher stands beside the board, facing the class. */
export const talkerAt = (r: Room): Vec => ({ x: Math.max(0.7, r.w * 0.13), y: 1, z: 1.55 })

/** Teachers look at the middle of the class. */
export function facing(r: Room, t: Vec): Vec {
  const x = r.w / 2 - t.x
  const y = r.l * 0.6 - t.y
  const n = Math.hypot(x, y)
  return { x: x / n, y: y / n, z: 0 }
}

/** One metre in front of the teacher. */
export const deskAt = (r: Room): Vec => {
  const t = talkerAt(r)
  const f = facing(r, t)
  return { x: t.x + f.x, y: t.y + f.y, z: t.z }
}

/** An older classroom: block walls, hard ceiling, vinyl floor. Made up, but ordinary. */
export const SAMPLE_ROOM: Room = {
  w: 28 * FT,
  l: 32 * FT,
  h: 11 * FT,
  panels: 0,
  students: 28,
}

/** Longest echo the US standard allows in an empty classroom, seconds. It sets none for very big rooms. */
export function echoLimit(r: Room): number | null {
  const feet = volume(r) / FT ** 3
  return feet > 20000 ? null : feet < 10000 ? 0.6 : 0.7
}
export const emptyRT = (r: Room) => worstMidRT(reverbTime({ ...r, students: 0 }))
