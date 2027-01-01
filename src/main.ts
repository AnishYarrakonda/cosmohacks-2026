import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource/schoolbell'
import './style.css'
import { Board } from './board'
import { Classroom } from './classroom'
import { Engine, Recorder } from './engine'
import { HOW } from './how'
import { LINES, type LineId } from './lines'
import { alignWords } from './sound/align'
import { BAR, LOST, analyse, dBA, noiseIn, scoreAll, scoreAt, type Scene, type SeatScore, type Speech, type Word } from './sound/clarity'
import { measureDecay, type Decay } from './sound/decay'
import { FT, deskAt, reverbTime, seats, volume, worstMidRT, type Room } from './sound/room'
import { LIMITS, START, decode, encode, findFix, type State } from './state'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const RATINGS = ['Bad', 'Poor', 'Fair', 'Good', 'Great']
const rating = (sti: number) => [0.3, 0.45, 0.6, 0.75].filter((t) => sti >= t).length
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

type Clip = { audio: AudioBuffer; speech: Speech; words: Word[] }

let state: State = decode(location.hash) ?? structuredClone(START)
let original: Scene = untreated(state)
let near = false
let showBefore = false
let clip: Clip | null = null
let own: { line: LineId; clip: Clip } | null = null
let scores: SeatScore[] = []
let here: SeatScore | null = null
const clips = new Map<LineId, Clip>()

const board = new Board()
const room3d = new Classroom($('stage'), board)
const engine = new Engine()

function untreated(s: State): Scene {
  return { room: { ...s.room, panels: 0, ceiling: 'plaster', floor: 'vinyl' }, vent: s.vent, voice: s.voice, bar: s.bar }
}
/** The room being looked at and listened to right now. */
const live = (): Scene => (showBefore ? { ...original, bar: state.bar, voice: state.voice } : state)
const seatNow = () => seats(state.room).find((s) => s.id === state.seat)!
const earNow = () => (near ? deskAt(state.room) : seatNow())
const changed = () =>
  state.room.panels !== original.room.panels || state.room.ceiling !== original.room.ceiling || state.room.floor !== original.room.floor || state.vent !== original.vent

// ---------- audio clips ----------

async function load(id: LineId): Promise<Clip> {
  const hit = clips.get(id)
  if (hit) return hit
  const res = await fetch(`/voice/${id}.wav`)
  if (!res.ok) throw new Error(`voice ${res.status}`)
  const audio = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await res.arrayBuffer())
  const words = LINES[id].words
  const c = { audio, words, speech: analyse(audio.getChannelData(0), audio.sampleRate, words) }
  clips.set(id, c)
  return c
}

async function chooseLine(id: LineId) {
  const wasPlaying = engine.playing
  try {
    const c = await load(id)
    if (state.line !== id) return
    clip = c
  } catch {
    $('tally').textContent = 'The voice clip did not load. Check your connection and reload.'
    return
  }
  if (wasPlaying) start()
  refresh()
}

// ---------- drawing ----------

let drawn = ''
function drawBoard(time: number) {
  if (!clip || !here) return
  const words = clip.words
  const shown = time < 0 ? -1 : words.filter((w) => time >= w.from + 0.12).length + (words.some((w) => time > w.from && time < w.from + 0.12) ? time : 0)
  const key = `${shown}|${here.words.map((w) => w.toFixed(3)).join()}|${words[0].text}|${state.bar}|${fontsIn}`
  if (key === drawn) return
  drawn = key
  board.draw(words, here.words, BAR[state.bar], time)
  room3d.boardChanged()
}

function seatButtons() {
  const box = $('seats')
  const all = seats(state.room)
  if (box.childElementCount !== all.length || box.dataset.cols !== String(all[all.length - 1].col + 1)) {
    const cols = all[all.length - 1].col + 1
    box.dataset.cols = String(cols)
    box.style.gridTemplateColumns = `repeat(${cols}, 1fr)`
    box.replaceChildren(
      ...all.map((s) => {
        const b = document.createElement('button')
        b.textContent = s.id
        b.onclick = () => {
          state.seat = s.id
          near = false
          move()
        }
        return b
      }),
    )
  }
  all.forEach((s, i) => {
    const b = box.children[i] as HTMLButtonElement
    const r = rating(scores[i].sti)
    b.className = `r${r}`
    b.setAttribute('aria-pressed', String(s.id === state.seat && !near))
    b.setAttribute('aria-label', `Seat ${s.id}, ${RATINGS[r].toLowerCase()}, ${scores[i].clear} of ${scores[i].words.length} words clear`)
  })
}

function facts() {
  const sc = live()
  const rt = worstMidRT(reverbTime({ ...sc.room, students: 0 }))
  const feet = volume(sc.room) / FT ** 3
  const limit = feet < 10000 ? 0.6 : feet <= 20000 ? 0.7 : null
  const worst = scores.reduce((a, s, i) => (s.sti < scores[a].sti ? i : a), 0)
  const rows: [string, string, boolean][] = [
    ['Echo, empty room', `${rt.toFixed(1)} s`, limit !== null && rt > limit + 0.05],
    ['US classroom limit', limit ? `${limit} s` : 'none this big', false],
    ['Noise at your seat', `${Math.round(dBA(noiseIn(sc)))} dBA`, false],
    ['Worst seat', `${seats(sc.room)[worst].id}, ${RATINGS[rating(scores[worst].sti)].toLowerCase()}`, false],
  ]
  $('facts').replaceChildren(
    ...rows.flatMap(([a, b, over]) => {
      const dt = document.createElement('dt')
      const dd = document.createElement('dd')
      dt.textContent = a
      dd.textContent = b
      if (over) dd.className = 'over'
      return [dt, dd]
    }),
  )
}

function controls() {
  const r = state.room
  $<HTMLInputElement>('panels').value = String(r.panels)
  $('panelsOut').textContent = String(r.panels)
  $<HTMLInputElement>('vent').value = String(state.vent)
  $('ventOut').textContent = `${state.vent} dBA`
  $<HTMLInputElement>('ceiling').checked = r.ceiling === 'acousticTile'
  $<HTMLInputElement>('floor').checked = r.floor === 'carpet'
  $<HTMLInputElement>('voice').checked = state.voice === 'raised'
  $<HTMLInputElement>('bar').checked = state.bar === 'excellent'
  // A measured room already includes its own ceiling and floor.
  $('ceilingRow').hidden = $('floorRow').hidden = !!r.measured
  $('atSeat').textContent = `Seat ${state.seat}`
  $('atSeat').setAttribute('aria-pressed', String(!near))
  $('atDesk').setAttribute('aria-pressed', String(near))
  const diff = changed()
  if (!diff) showBefore = false
  $('before').hidden = !diff
  $('before').setAttribute('aria-pressed', String(showBefore))
  $<HTMLSelectElement>('line').value = own && own.line === state.line && clip === own.clip ? 'own' : state.line
}

let audioTimer = 0
/** Work out everything again after a change. */
function refresh(rehang = true) {
  controls()
  const sc = live()
  if (rehang) room3d.setRoom(sc.room)
  if (!clip) return
  scores = scoreAll(sc, clip.speech)
  here = near ? scoreAt(sc, clip.speech, deskAt(sc.room)) : scores[seats(sc.room).findIndex((s) => s.id === state.seat)]
  seatButtons()
  facts()
  const n = here.words.length
  const mid = n - here.clear - here.lost
  $('tally').innerHTML = `<b>${here.clear}</b> of ${n} words clear, <b>${mid}</b> blurred, <b>${here.lost}</b> lost`
  $('boardText').textContent = `The board reads: ${clip.words.map((w, i) => `${w.text}${here!.words[i] >= BAR[state.bar] ? '' : here!.words[i] < LOST[state.bar] ? ' (lost)' : ' (blurred)'}`).join(' ')}`
  drawBoard(engine.time())
  clearTimeout(audioTimer)
  if (engine.playing)
    audioTimer = window.setTimeout(() => {
      engine.setRoom(live(), earNow())
      engine.setVoice(clip!.speech, live())
    }, 60)
}

function move(jump = false) {
  room3d.sit(earNow(), near ? null : state.seat, jump)
  refresh(false)
}

// ---------- playing ----------

function playButton() {
  $('playText').textContent = engine.playing ? 'Stop' : 'Hear the teacher'
  $('playIcon').setAttribute('d', engine.playing ? 'M6 5h12v14H6z' : 'M7 4l13 8-13 8z')
}
async function start() {
  if (!clip) return
  await engine.wake()
  engine.play(clip.audio, clip.speech, live(), earNow())
  playButton()
}
function stop() {
  engine.stop()
  playButton()
}
$('play').onclick = () => (engine.playing ? stop() : start())
document.addEventListener('visibilitychange', () => document.hidden && stop())

$('atSeat').onclick = () => ((near = false), move())
$('atDesk').onclick = () => ((near = true), move())
$('before').onclick = () => ((showBefore = !showBefore), refresh())

// ---------- the room ----------

const edit = (f: () => void) => () => {
  showBefore = false
  $('fixNote').textContent = ''
  f()
  refresh()
}
$('panels').oninput = edit(() => (state.room = { ...state.room, panels: +$<HTMLInputElement>('panels').value }))
$('vent').oninput = edit(() => (state.vent = +$<HTMLInputElement>('vent').value))
$('ceiling').onchange = edit(() => (state.room = { ...state.room, ceiling: $<HTMLInputElement>('ceiling').checked ? 'acousticTile' : 'plaster' }))
$('floor').onchange = edit(() => (state.room = { ...state.room, floor: $<HTMLInputElement>('floor').checked ? 'carpet' : 'vinyl' }))
$('voice').onchange = edit(() => (state.voice = $<HTMLInputElement>('voice').checked ? 'raised' : 'normal'))
$('bar').onchange = edit(() => {
  state.bar = $<HTMLInputElement>('bar').checked ? 'excellent' : 'good'
  if (state.bar === 'excellent') $('fixNote').textContent = 'These classmates need a cleaner signal, so the target moves from "good" to "great".'
})

$('fix').onclick = () => {
  if (!clip) return
  showBefore = false
  const goal = RATINGS[rating(BAR[state.bar])].toLowerCase()
  const was = state.vent
  const fix = findFix(state, clip.speech, BAR[state.bar])
  let say: string
  if (!fix) say = `Nothing here gets every seat to "${goal}", even with the noise turned right down. This room may be too big for one unaided voice.`
  else {
    const tiles = fix.ceiling !== state.room.ceiling
    state.room = { ...state.room, panels: fix.panels, ceiling: fix.ceiling }
    state.vent = fix.vent
    const needs = [
      ...(tiles ? ['an acoustic tile ceiling'] : []),
      ...(fix.panels ? [plural(fix.panels, 'panel')] : []),
      ...(fix.vent !== was ? [`cutting the noise from ${was} to ${fix.vent} dBA`] : []),
    ]
    const list = needs.length > 2 ? `${needs.slice(0, -1).join(', ')}, and ${needs.at(-1)}` : needs.join(' and ')
    if (!needs.length) say = `Every seat is already "${goal}". No panels needed.`
    else if (needs.length === 1 && fix.panels) say = `${list} ${fix.panels === 1 ? 'gets' : 'get'} every seat to "${goal}".`
    else say = `Panels can't do it alone. It takes ${list} to get every seat to "${goal}".`
  }
  refresh()
  $('fixNote').textContent = say
}

function enter(room: Room) {
  state = { ...state, room, seat: '' }
  const all = seats(room)
  const cols = all[all.length - 1].col + 1
  state.seat = all[all.length - Math.ceil(cols / 2)].id
  original = untreated(state)
  near = showBefore = false
  $('fixNote').textContent = ''
  refresh()
  move(true)
}

$('reset').onclick = () => {
  stop()
  state = structuredClone(START)
  original = untreated(state)
  own = null
  near = showBefore = false
  history.replaceState(null, '', location.pathname)
  fillLines()
  $('fixNote').textContent = ''
  room3d.setRoom(state.room)
  chooseLine(state.line).then(() => move(true))
}

$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${encode(state)}`
  history.replaceState(null, '', url)
  const say = (t: string) => {
    $('shareText').textContent = t
    setTimeout(() => ($('shareText').textContent = 'Copy a link to this room'), 2500)
  }
  try {
    await navigator.clipboard.writeText(url)
    say('Link copied')
  } catch {
    say('Copy it from the address bar')
  }
}
addEventListener('hashchange', () => {
  const next = decode(location.hash)
  if (!next) return
  state = next
  original = untreated(state)
  near = showBefore = false
  room3d.setRoom(state.room)
  chooseLine(state.line).then(() => move(true))
})

// ---------- lines and your own voice ----------

function fillLines() {
  const sel = $<HTMLSelectElement>('line')
  sel.replaceChildren(
    ...Object.entries(LINES).map(([id, l]) => new Option(l.label, id)),
    ...(own ? [new Option('My voice', 'own')] : []),
  )
}
$('line').onchange = () => {
  const v = $<HTMLSelectElement>('line').value
  if (v === 'own' && own) {
    state.line = own.line
    clip = own.clip
    if (engine.playing) start()
    return refresh()
  }
  state.line = v as LineId
  chooseLine(state.line)
}

const micTrouble = (e: unknown) => {
  const n = e instanceof DOMException ? e.name : ''
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'The browser blocked the microphone. Allow it for this site and try again.'
  if (n === 'NotFoundError') return 'No microphone was found on this device.'
  return 'The microphone would not start. Close other apps that use it and try again.'
}

let recorder: Recorder | null = null
const meterBar = $('meter').firstElementChild as HTMLElement
const ownDialog = $<HTMLDialogElement>('own')
$('openVoice').onclick = () => {
  stop()
  $('ownLine').textContent = LINES[state.line].words.map((w) => w.text).join(' ')
  $('ownNote').textContent = ''
  ownDialog.showModal()
}
$('ownGo').onclick = async () => {
  const btn = $<HTMLButtonElement>('ownGo')
  if (recorder) return finishOwn()
  btn.disabled = true
  const r = new Recorder()
  try {
    const ctx = await engine.wake()
    await r.start(ctx)
    if (!ownDialog.open) return r.close()
    recorder = r
    btn.textContent = 'Done reading'
    $('ownNote').textContent = 'Listening.'
    $('meter').hidden = false
    setTimeout(() => recorder === r && finishOwn(), 15000)
  } catch (e) {
    $('ownNote').textContent = micTrouble(e)
  } finally {
    btn.disabled = false
  }
}
async function finishOwn() {
  const r = recorder
  recorder = null
  if (!r) return
  const x = r.stop()
  const rate = engine.ctx!.sampleRate
  $('ownGo').textContent = 'Start reading'
  $('meter').hidden = true
  let peak = 0
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  if (x.length < rate || peak < 0.01) {
    $('ownNote').textContent = 'That was too short or too quiet. Hold the mic closer and read the whole line.'
    return
  }
  const line = state.line
  const ref = await load(line)
  const words = alignWords(ref.audio.getChannelData(0), ref.audio.sampleRate, ref.words, x, rate)
  // Trim the silence around the reading.
  const a = Math.max(0, words[0].from - 0.25)
  const z = Math.min(x.length / rate, words[words.length - 1].to + 0.3)
  const cut = x.slice(Math.floor(a * rate), Math.ceil(z * rate))
  const moved = words.map((w) => ({ ...w, from: w.from - a, to: w.to - a }))
  const audio = new AudioBuffer({ length: cut.length, sampleRate: rate })
  audio.copyToChannel(cut, 0)
  own = { line, clip: { audio, words: moved, speech: analyse(cut, rate, moved) } }
  clip = own.clip
  fillLines()
  ownDialog.close()
  refresh()
  start()
}
ownDialog.onclose = () => {
  recorder?.close()
  recorder = null
  $('ownGo').textContent = 'Start reading'
  $('meter').hidden = true
}

// ---------- the clap ----------

const clapDialog = $<HTMLDialogElement>('clap')
const dims = { w: $<HTMLInputElement>('dw'), l: $<HTMLInputElement>('dl'), h: $<HTMLInputElement>('dh'), k: $<HTMLInputElement>('dk') }
let found: Decay | null = null
$('openClap').onclick = () => {
  stop()
  for (const k of ['w', 'l', 'h'] as const) dims[k].value = String(Math.round((state.room[k] / FT) * 2) / 2)
  dims.k.value = '0'
  found = null
  $('clapNote').textContent = ''
  $('clapPlot').hidden = $('clapUse').hidden = true
  clapDialog.showModal()
}
const sizesOk = () => {
  const bad = Object.values(dims).find((i) => !i.checkValidity() || i.value === '')
  if (!bad) return true
  bad.focus()
  $('clapNote').textContent = `Width can be ${LIMITS.w.join(' to ')} ft, length ${LIMITS.l.join(' to ')}, height ${LIMITS.h.join(' to ')}, and up to 49 people.`
  return false
}

function showDecay(x: Float32Array, rate: number, sample: boolean) {
  const res = measureDecay(x, rate)
  found = null
  $('clapUse').hidden = true
  plot(x, rate, res.ok ? res.decay : null)
  if (!res.ok) {
    $('clapNote').textContent = res.why
    return
  }
  found = res.decay
  const feet = +dims.w.value * +dims.l.value * +dims.h.value
  const limit = feet < 10000 ? 0.6 : 0.7
  const rt = worstMidRT(res.decay.rt)
  const verdict = feet > 20000 ? '' : rt > limit + 0.05 ? ` That is over the ${limit} s limit for a US classroom this size.` : ` That meets the ${limit} s limit for a US classroom this size.`
  $('clapNote').textContent = `${sample ? 'Echo recorded in a real classroom. ' : ''}Sound takes ${rt.toFixed(2)} s to die away.${verdict}`
  $('clapUse').hidden = false
}

/** Level over time, with the measured decay drawn on top. */
function plot(x: Float32Array, rate: number, d: Decay | null) {
  const c = $<HTMLCanvasElement>('clapPlot')
  c.hidden = false
  const dpr = Math.min(devicePixelRatio, 2)
  c.width = Math.round(c.clientWidth * dpr)
  c.height = Math.round(170 * dpr)
  const g = c.getContext('2d')!
  const foot = 26 * dpr
  const from = Math.max(0, (d?.onset ?? 0) - 0.1)
  const span = d ? Math.min(2, Math.max(0.9, worstMidRT(d.rt) * 1.3)) : x.length / rate
  const hop = Math.max(1, Math.round((span * rate) / c.width))
  const lv: number[] = []
  for (let i = 0; i < c.width; i++) {
    let s = 0
    const a = Math.round(from * rate) + i * hop
    for (let k = a; k < a + hop && k < x.length; k++) s += x[k] ** 2
    lv.push(10 * Math.log10(s / hop + 1e-12))
  }
  const top = lv.reduce((a, b) => Math.max(a, b), -200)
  const y = (v: number) => 14 + ((top - v) / 70) * (c.height - foot - 20)
  g.fillStyle = '#b9cbe8'
  lv.forEach((v, i) => g.fillRect(i, y(v), 1, Math.max(0, c.height - foot - y(v))))
  g.fillStyle = '#51656a'
  g.font = `${14 * dpr}px "Atkinson Hyperlegible Next Variable", sans-serif`
  for (let t = 0; t < span - 0.15; t += 0.5) g.fillText(t ? `${t} s` : 'clap', ((t + (d ? 0.1 : 0)) / span) * c.width, c.height - 6 * dpr)
  if (d) {
    const rt = worstMidRT(d.rt)
    const at = (t: number) => ((t + 0.1) / span) * c.width
    g.strokeStyle = '#c0391f'
    g.lineWidth = 3 * dpr
    g.beginPath()
    // Pass through the typical level between 50 and 150 ms after the clap.
    const a = Math.round(at(0.05))
    const mid = lv.slice(a, Math.round(at(0.15)))
    const level = mid.reduce((s, v) => s + v, 0) / mid.length + (60 * 0.1) / rt
    g.moveTo(at(0), y(level))
    g.lineTo(at(rt), y(level - 60))
    g.stroke()
  }
}

$('clapGo').onclick = async () => {
  if (!sizesOk()) return
  const btn = $<HTMLButtonElement>('clapGo')
  btn.disabled = true
  const r = new Recorder()
  try {
    const ctx = await engine.wake()
    await r.start(ctx)
    recorder = r
    for (const [text, ms] of [['Quiet', 700], ['Clap now', 1500], ['Stay quiet', 2000]] as const) {
      btn.textContent = text
      await new Promise((ok) => setTimeout(ok, ms))
      if (recorder !== r) return
    }
    recorder = null
    showDecay(r.stop(), ctx.sampleRate, false)
  } catch (e) {
    r.close()
    $('clapNote').textContent = micTrouble(e)
  } finally {
    btn.disabled = false
    btn.textContent = 'Start, then clap'
  }
}
$('clapSample').onclick = async () => {
  try {
    const res = await fetch('/voice/classroom-echo.wav')
    if (!res.ok) throw new Error()
    const a = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await res.arrayBuffer())
    dims.w.value = '23.5'
    dims.l.value = '26'
    dims.h.value = '9'
    dims.k.value = '0'
    showDecay(a.getChannelData(0), a.sampleRate, true)
  } catch {
    $('clapNote').textContent = 'The sample did not load. Check your connection and try again.'
  }
}
$('clapUse').onclick = () => {
  if (!found || !sizesOk()) return
  clapDialog.close()
  const students = Math.max(+dims.k.value, 24)
  enter({
    w: +dims.w.value * FT,
    l: +dims.l.value * FT,
    h: +dims.h.value * FT,
    ceiling: 'plaster',
    floor: 'vinyl',
    panels: 0,
    students,
    measured: { rt: found.rt, students: +dims.k.value },
  })
}
clapDialog.onclose = () => {
  recorder?.close()
  recorder = null
}

// ---------- the rest ----------

$('howBody').innerHTML = HOW
$('openHow').onclick = () => $<HTMLDialogElement>('how').showModal()
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => e.target === d && d.close())

$('legend').innerHTML = RATINGS.map((r, i) => `<span class="r${i}">${r}</span>`).join('')
let fontsIn = false
document.fonts.load('40px Schoolbell').then(() => {
  fontsIn = true
  board.fontReady()
  drawn = ''
  drawBoard(-1)
})

fillLines()
room3d.setRoom(state.room)
chooseLine(state.line).then(() => move(true))

const frame = (now: number) => {
  drawBoard(engine.time())
  if (recorder && ownDialog.open) meterBar.style.transform = `scaleX(${Math.min(1, recorder.level * 2.5)})`
  room3d.tick(now)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
