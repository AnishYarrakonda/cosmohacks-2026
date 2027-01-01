import type { Word } from './sound/clarity'

const timings: [string, number, number][] = [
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
]

/** What the teacher says. Read by a computer voice (Kokoro, af_heart). Times are seconds into the clip. */
export const LINE: Word[] = timings.map(([text, from, to]) => ({ text, from, to }))
