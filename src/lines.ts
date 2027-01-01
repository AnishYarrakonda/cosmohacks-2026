import type { Word } from './sound/clarity'

/** Lines a teacher might say. Read by a computer voice (Kokoro, af_heart). Times are seconds into the clip. */
export type LineId = 'quiz' | 'lab' | 'room'

const w = (rows: [string, number, number][]): Word[] => rows.map(([text, from, to]) => ({ text, from, to }))

export const LINES: Record<LineId, { label: string; words: Word[] }> = {
  quiz: {
    label: 'Quiz day',
    words: w([
      ["The", 0.35, 0.4],
      ["quiz", 0.45, 0.725],
      ["moved", 0.775, 1.025],
      ["to", 1.075, 1.15],
      ["Thursday.", 1.2, 2.025],
      ["Study", 2.225, 2.45],
      ["chapters", 2.5, 2.925],
      ["five", 2.975, 3.225],
      ["and", 3.25, 3.325],
      ["six,", 3.4, 3.775],
      ["not", 3.875, 4.1],
      ["seven.", 4.175, 4.538],
    ]),
  },
  lab: {
    label: 'Lab safety',
    words: w([
      ["Pour", 0.375, 0.6],
      ["the", 0.625, 0.725],
      ["acid", 0.825, 1.225],
      ["into", 1.275, 1.425],
      ["the", 1.475, 1.525],
      ["water.", 1.575, 2.25],
      ["Never", 2.475, 2.725],
      ["pour", 2.8, 3.0],
      ["the", 3.025, 3.075],
      ["water", 3.125, 3.375],
      ["into", 3.4, 3.55],
      ["the", 3.575, 3.675],
      ["acid.", 3.75, 4.178],
    ]),
  },
  room: {
    label: 'Group room',
    words: w([
      ["Your", 0.4, 0.525],
      ["group", 0.575, 0.8],
      ["meets", 0.85, 1.1],
      ["in", 1.125, 1.225],
      ["room", 1.275, 1.5],
      ["thirteen", 1.6, 2.075],
      ["at", 2.15, 2.225],
      ["ten", 2.275, 2.475],
      ["fifteen,", 2.525, 3.25],
      ["not", 3.4, 3.6],
      ["ten", 3.65, 3.85],
      ["fifty.", 3.925, 4.297],
    ]),
  },
}
