# Back Row

**Hear what echo and noise do to a teacher's voice, watch the words pile up in slow motion, and find the fewest sound panels that fix the room.**

Live: https://back-row-classroom.vercel.app

Built by Anish Yarrakonda for Cosmo Hacks 2026, High School division. Theme: Tech for Student or Community Life.

![Looking down into the classroom as two words bounce around it in slow motion](docs/images/2-watch-the-echo.png)

## What it does

- **Listen from any desk.** Click a desk and the view and the sound move there. The teacher's line is played through that desk's own echo and noise, and the chalkboard smudges each word the room covers up.
- **Watch the echo.** The roof comes off and two words leave the teacher in slow motion. You see how much of the first is still bouncing when the second starts.
- **Fix the room.** One button finds the fewest sound panels that meet the US echo limit and get every desk to "good". Listen and watch again to compare.
- **Measure a real room.** Clap once. The mic times the echo and the app rebuilds that room.
- **Use your own voice.** Read the line, then hear yourself from the back row.
- **Send it.** A link carries the whole room, so the person who can hang panels hears what you hear.

Everything runs in the browser. Recordings never leave the device.

## Why

In one study of 32 elementary classrooms in Ohio, most failed the US limits for echo and for noise ([Knecht et al. 2002](https://doi.org/10.1044/1059-0889(2002/009))). You can't see that from a seat plan, and it's hard to ask for panels when nobody can hear what you mean.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev      # local site
npm test         # sound model, clap timing, word matching, links
npm run build    # type check and production build
```

## How it works

```
room + seat ──> room.ts ──> first bounces + fading tail, in 7 frequency bands
                   │
                   ├──> echo.ts ──> dots that bounce and get absorbed ──> classroom.ts
                   ├──> render.ts ──> left and right echo ──> engine.ts ──> speakers
                   └──> clarity.ts ──> seat rating and a score per word ──> board.ts ──> chalkboard
clap recording ──> decay.ts ──> how long the room rings ──> back into room.ts
your voice ──> align.ts ──> when you said each word ──> clarity.ts
```

| File | Job |
|---|---|
| `src/sound/room.ts` | Mirror-image tracing for the first 50 ms of bounces, Eyring's equation for the tail |
| `src/sound/clarity.ts` | Speech Transmission Index for each seat, and a clarity estimate for each word |
| `src/sound/echo.ts` | Dots for the slow-motion view. Tests check that they fade at the pace of the calculated echo at 1,000 Hz |
| `src/sound/render.ts` | Turns the energy model into a two-ear impulse response |
| `src/sound/decay.ts` | Finds a clap, splits it into bands, fits the decay and rejects bad recordings |
| `src/sound/align.ts` | Dynamic time warping, to find each word in your reading |
| `src/classroom.ts` | The 3D room (three.js) |
| `src/board.ts` | The chalkboard and its smudges |
| `src/state.ts` | Shareable links and the panel finder |

### Is it accurate?

`scripts/check_model.test.ts` compares the model with echoes recorded in a real classroom (Wang et al. 2024). The model gets the room's size and one recording. It then predicts the clarity index at 21 other positions, on a 0 to 1 scale.

| | |
|---|---|
| Mean index from the recordings | 0.74 |
| Mean index predicted | 0.70 |
| Average error | 0.04 |
| Largest error | 0.09 |

So it gets a room's overall clarity about right. It doesn't capture the small differences between seats in that room: the recordings range from 0.69 to 0.80, and the predictions only from 0.68 to 0.72. Always guessing the recordings' own average would be off by only 0.03, so read this as a check that the level is right, not as proof that it can rank seats. It also reads a little low at 18 of the 21 spots. That is why the app points at the room and not at your seat.

To repeat it, download `classroomBase.zip` from the link under Credits, then:

```bash
python scripts/prepare_measurements.py bin_RIRs.npy bin_xyzs.npy out/
RIRS=out npx vitest run --dir scripts
```

### Limits

- That check is one room with no background noise. It isn't a survey.
- The opening classroom is made up, using typical textbook materials and a noise level picked by hand, 50 dBA. The US limit for an empty classroom is 35.
- The clarity of a single word is this project's own estimate. It spreads the seat's standard rating across words by how far each one stands above echo and noise.
- Scores depend on how many panels there are, not on where they hang. Only the slow-motion view uses their positions.
- Noise in a real room is set by hand, because phone microphones aren't calibrated.

## AI tools used

- **Claude** proposed the idea, wrote the code and tests, and drafted this README.
- **Kokoro**, a text-to-speech model, read the sample line. It ran once while building. The app itself has no AI model in it.

## Credits

- Recorded classroom echoes: Wang et al., *Hearing Anything Anywhere* (CVPR 2024), [DiffRIR dataset](https://zenodo.org/records/11195833), CC BY 4.0. One recording was trimmed, and quiet was added before it, for the sample echo.
- Seat ratings: Speech Transmission Index, IEC 60268-16. Voice levels: ISO 9921.
- Classroom echo limits: ANSI/ASA S12.60, as summarized by the [American Speech-Language-Hearing Association](https://asha.org/siteassets/uploadedfiles/texas-architects-classroom-acoustics-ansi-standard.pdf).
- three.js (MIT), Vite, TypeScript, Vitest.
- Fonts: Atkinson Hyperlegible Next (SIL OFL), Schoolbell (Apache 2.0).
