import '@fontsource-variable/atkinson-hyperlegible-next'
import '@fontsource/schoolbell'
import './style.css'
import { Board } from './board'
import { Classroom } from './classroom'
import { Engine, Recorder } from './engine'
import { HOW } from './how'
import { LINE } from './lines'
import { UNLIKE, alignWords } from './sound/align'
import { BAR, LOST, analyse, scoreAll, scoreAt, type Scene, type SeatScore, type Speech, type Word } from './sound/clarity'
import { measureDecay, type Decay } from './sound/decay'
import { Echo } from './sound/echo'
import { FT, deskAt, echoLimit, emptyRT, seats, worstMidRT, type Room } from './sound/room'
import { LIMITS, START, decode, encode, findFix, type State } from './state'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const RATINGS = ['bad', 'poor', 'fair', 'good', 'excellent']
const rating = (sti: number) => RATINGS[[0.3, 0.45, 0.6, 0.75].filter((t) => sti >= t).length]
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

type Clip = { audio: AudioBuffer; speech: Speech; words: Word[] }

let state: State = decode(location.hash) ?? structuredClone(START)
let original: Scene = untreated(state)
/** Listening right next to the teacher instead of at a desk. */
let near = false
let showBefore = false
let clip: Clip | null = null
let sample: Clip | null = null
let scores: SeatScore[] = []
let here: SeatScore | null = null

const board = new Board()
const room3d = openRoom()
const engine = new Engine()

/** The 3D room, or just the chalkboard on devices that can't draw 3D. */
function openRoom(): Pick<Classroom, 'setRoom' | 'sit' | 'boardChanged' | 'lookDown' | 'showEcho' | 'tick'> {
  try {
    return new Classroom($('stage'), board, sitAt)
  } catch {
    $('stage').classList.add('flat')
    $('stage').append(board.canvas, 'This device can\u2019t draw the 3D room. Everything else still works.')
    $('watch').hidden = true
    const skip = () => {}
    return { setRoom: skip, sit: skip, boardChanged: skip, lookDown: skip, showEcho: skip, tick: skip }
  }
}

function untreated(s: State): Scene {
  return { room: { ...s.room, panels: 0 }, vent: s.oldVent ?? s.vent, bar: s.bar }
}
/** The room being looked at and listened to right now. */
const live = (): Scene => (showBefore ? { ...original, bar: state.bar } : state)
const earNow = () => (near ? deskAt(state.room) : seats(state.room).find((s) => s.id === state.seat)!)
const changed = () => state.room.panels !== original.room.panels || state.vent !== original.vent
/** What the last button press found. Hidden while the old room is showing. */
let note = ''

// ---------- the teacher's line ----------

/** One dropped request shouldn't cost the whole demo, so try three times. */
async function fetchVoice(tries = 3): Promise<ArrayBuffer> {
  try {
    const res = await fetch('/voice/quiz.wav', { signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error(`voice ${res.status}`)
    return await res.arrayBuffer()
  } catch (e) {
    if (tries <= 1) throw e
    await new Promise((ok) => setTimeout(ok, 600))
    return fetchVoice(tries - 1)
  }
}

async function loadSample() {
  try {
    if (!sample) {
      const audio = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await fetchVoice())
      sample = { audio, words: LINE, speech: analyse(audio.getChannelData(0), audio.sampleRate, LINE) }
    }
    clip = sample
    refresh()
  } catch {
    $('tally').textContent = 'The voice clip did not load. Check your connection and reload.'
  }
}

// ---------- drawing ----------

let drawn = ''
function drawBoard(time: number) {
  if (!clip || !here) return
  const words = clip.words
  const shown = time < 0 ? -1 : words.filter((w) => time >= w.from + 0.12).length + (words.some((w) => time > w.from && time < w.from + 0.12) ? time : 0)
  const key = `${shown}|${here.words.map((w) => w.toFixed(3)).join()}|${state.bar}|${fontsIn}`
  if (key === drawn) return
  drawn = key
  board.draw(words, here.words, BAR[state.bar], time)
  room3d.boardChanged()
}

/** A darker desk hears more words. */
function shade(b: HTMLElement, share: number) {
  b.style.background = `color-mix(in oklab, var(--board) ${Math.round(6 + share * 94)}%, #fff)`
  b.style.color = share > 0.42 ? 'var(--chalk)' : 'var(--ink)'
}

function deskMap() {
  const box = $('seats')
  const all = seats(state.room)
  const cols = all[all.length - 1].col + 1
  if (box.childElementCount !== all.length || box.dataset.cols !== String(cols)) {
    box.dataset.cols = String(cols)
    box.style.gridTemplateColumns = `repeat(${cols}, 1fr)`
    box.replaceChildren(
      ...all.map((s) => {
        const b = document.createElement('button')
        b.onclick = () => sitAt(s.id)
        return b
      }),
    )
  }
  all.forEach((s, i) => {
    const b = box.children[i] as HTMLButtonElement
    const { clear, words } = scores[i]
    b.textContent = String(clear)
    shade(b, clear / words.length)
    b.setAttribute('aria-pressed', String(s.id === state.seat && !near))
    b.setAttribute('aria-label', `Desk ${s.id}, ${clear} of ${words.length} words clear`)
  })
  $('teacher').setAttribute('aria-pressed', String(near))
}

function controls() {
  const diff = changed()
  if (!diff) showBefore = false
  const { room, vent } = live()
  $<HTMLInputElement>('panels').value = String(room.panels)
  $('panelsOut').textContent = String(room.panels)
  $<HTMLInputElement>('vent').value = String(vent)
  $('ventOut').textContent = `${vent} dBA`
  $<HTMLInputElement>('bar').checked = state.bar === 'excellent'
  $('fixNote').textContent = showBefore ? '' : note
  $('before').hidden = !diff
  $('before').setAttribute('aria-pressed', String(showBefore))
  const limit = echoLimit(room)
  $('fact').textContent = `${room.measured ? 'Measured' : 'Sample'} room. Empty, it rings for ${emptyRT(room).toFixed(1)} s. ${limit ? `US limits are ${limit} s and 35 dBA.` : 'The US noise limit is 35 dBA.'}`
}

let audioTimer = 0
let echoTimer = 0
/** Work out everything again after a change. */
function refresh() {
  controls()
  const sc = live()
  room3d.setRoom(sc.room)
  if (!clip) return
  scores = scoreAll(sc, clip.speech)
  here = near ? scoreAt(sc, clip.speech, deskAt(sc.room)) : scores[seats(sc.room).findIndex((s) => s.id === state.seat)]
  deskMap()
  const n = here.words.length
  $('tally').textContent = `${near ? 'Next to the teacher' : `Desk ${state.seat}`}: ${here.clear} of ${n} words clear, ${here.lost} hard to hear`
  $('boardText').textContent = `The board reads: ${clip.words.map((w, i) => `${w.text}${here!.words[i] >= BAR[state.bar] ? '' : here!.words[i] < LOST[state.bar] ? ' (hard to hear)' : ' (blurred)'}`).join(' ')}`
  drawBoard(engine.time())
  clearTimeout(audioTimer)
  if (engine.playing) audioTimer = window.setTimeout(() => engine.setRoom(live(), earNow()), 60)
  clearTimeout(echoTimer)
  if (watching) echoTimer = window.setTimeout(startEcho, 150)
}

function sitAt(id: string) {
  near = id === 'teacher'
  if (!near) state.seat = id
  watch(false)
  room3d.sit(earNow(), near ? null : id)
  refresh()
}
$('teacher').onclick = () => sitAt('teacher')

/** Show a different room, sitting down without the walk. */
function arrive() {
  near = showBefore = false
  note = ''
  watch(false)
  room3d.setRoom(state.room)
  room3d.sit(earNow(), state.seat, true)
}

// ---------- listening ----------

function playButton() {
  $('playText').textContent = engine.playing ? 'Stop' : 'Listen'
  $('playIcon').setAttribute('d', engine.playing ? 'M6 5h12v14H6z' : 'M7 4l13 8-13 8z')
}
async function start() {
  if (!clip) return
  watch(false)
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
$('before').onclick = () => ((showBefore = !showBefore), refresh())

// ---------- watching the echo ----------

const SLOW = 16
const PACKETS = 1500
const STEP = 0.001
/** How long the picture freezes when the second word starts, seconds. */
const HOLD = 3
let watching = false
let echo: { words: [Echo, Echo]; began: number; second: number; end: number; names: [string, string]; told: boolean } | null = null
const bare = (w: string) => w.replace(/[.,]/g, '')

function startEcho() {
  if (!clip) return
  const [a, b] = [clip.words[1], clip.words[2]]
  const { room } = live()
  const at = (t: number) => t - a.from
  echo = {
    words: [new Echo(room, 0, at(a.to), PACKETS), new Echo(room, at(b.from), at(b.to), PACKETS, 29)],
    began: performance.now() + 700,
    second: at(b.from),
    end: at(b.to) + 0.12,
    names: [bare(a.text), bare(b.text)],
    told: false,
  }
  $('say').textContent = `Slowed down ${SLOW} times.`
  $('second').hidden = true
  watchLabel()
}
function watchLabel() {
  $('watch').textContent = !watching ? 'Watch the echo' : echo ? 'Stop watching' : 'Watch again'
  $('watch').setAttribute('aria-pressed', String(watching && !!echo))
}

function watch(on: boolean) {
  if (on === watching) return
  watching = on
  if (on) stop()
  $('count').hidden = !on
  $('stage').parentElement!.classList.toggle('watching', on)
  echo = null
  room3d.lookDown(on)
  if (on) startEcho()
  watchLabel()
}
$('watch').onclick = () => {
  if (watching && !echo) startEcho()
  else watch(!watching)
}

function stepEcho(now: number) {
  if (!echo) return
  const { words, began, second, end, names } = echo
  let t = Math.max(0, now - began) / 1000
  const meet = second * SLOW
  t = t < meet ? t : Math.max(meet, t - HOLD)
  const time = Math.min(end, t / SLOW)
  // Even steps, so the same room always gives the same picture.
  for (let at = words[0].time + STEP; at <= time + 1e-9; at += STEP) for (const w of words) w.advance(at)
  room3d.showEcho(words)
  const left = words.map((w) => Math.round((100 * w.flying) / w.total))
  $('leftA').textContent = `${left[0]}%`
  $('leftB').textContent = `${left[1]}%`
  if (left[1]) $('second').hidden = false
  $('nameA').textContent = `of \u201c${names[0]}\u201d in the air`
  $('nameB').textContent = `of \u201c${names[1]}\u201d in the air`
  if (!echo.told && time >= second) {
    echo.told = true
    $('say').textContent = `\u201c${names[1]}\u201d starts while ${left[0]}% of \u201c${names[0]}\u201d is still bouncing around.`
  }
  if (time >= end) {
    echo = null
    watchLabel()
  }
}

// ---------- the room ----------

const edit = (f: () => void) => () => {
  // Start from what the sliders show.
  if (showBefore) state = { ...state, vent: original.vent, room: { ...state.room, panels: original.room.panels } }
  showBefore = false
  note = ''
  f()
  refresh()
}
$('panels').oninput = edit(() => (state.room = { ...state.room, panels: +$<HTMLInputElement>('panels').value }))
$('vent').oninput = edit(() => (state.vent = +$<HTMLInputElement>('vent').value))
$('bar').onchange = edit(() => (state.bar = $<HTMLInputElement>('bar').checked ? 'excellent' : 'good'))

$('fix').onclick = () => {
  if (!clip) return
  showBefore = false
  const goal = rating(BAR[state.bar])
  const was = state.vent
  const fix = findFix(state, clip.speech, BAR[state.bar])
  const aim = `${echoLimit(state.room) ? 'meet the US echo limit and ' : ''}bring every desk to \u201c${goal}\u201d`
  note = `Even 80 panels and a silent vent can't ${aim} here.`
  if (fix) {
    state.room = { ...state.room, panels: fix.panels }
    state.vent = fix.vent
    if (fix.vent !== was) note = `It takes ${plural(fix.panels, 'panel')} and noise cut from ${was} to ${fix.vent} dBA to ${aim}.`
    else if (fix.panels) note = `It takes ${plural(fix.panels, 'panel')} to ${aim} for speech.`
    else note = `No panels needed to ${aim} for speech.`
  }
  refresh()
  $('fixNote').scrollIntoView({ block: 'nearest' })
}

/** Say what was changed in a room that came from a link. */
function greet() {
  if (location.hash.length > 1 && changed()) note = `Someone shared this room with ${plural(state.room.panels, 'panel')} and ${state.vent} dBA of noise. Press Before to compare.`
}

function enter(room: Room, told: string) {
  state = { ...state, room, seat: '', oldVent: state.vent }
  const all = seats(room)
  const cols = all[all.length - 1].col + 1
  state.seat = all[all.length - Math.ceil(cols / 2)].id
  original = untreated(state)
  arrive()
  note = told
  refresh()
}

$('reset').onclick = () => {
  stop()
  state = structuredClone(START)
  original = untreated(state)
  history.replaceState(null, '', location.pathname)
  arrive()
  loadSample()
}

$('share').onclick = async () => {
  const url = `${location.origin}${location.pathname}#${encode(state, original.vent)}`
  history.replaceState(null, '', url)
  const say = (t: string) => {
    $('share').textContent = t
    setTimeout(() => ($('share').textContent = 'Copy a link to this room'), 2500)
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
  stop()
  state = next
  original = untreated(state)
  arrive()
  greet()
  refresh()
})

// ---------- your own voice ----------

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
  $('ownLine').textContent = LINE.map((w) => w.text).join(' ')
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
  if (!sample) return
  const ref = sample
  const { words, off } = alignWords(ref.audio.getChannelData(0), ref.audio.sampleRate, ref.words, x, rate)
  if (off > UNLIKE) {
    $('ownNote').textContent = 'That didn\u2019t sound like the line. Read it again, closer to the mic.'
    return
  }
  // Trim the silence around the reading.
  const a = Math.max(0, words[0].from - 0.25)
  const z = Math.min(x.length / rate, words[words.length - 1].to + 0.3)
  const cut = x.slice(Math.floor(a * rate), Math.ceil(z * rate))
  const moved = words.map((w) => ({ ...w, from: w.from - a, to: w.to - a }))
  const audio = new AudioBuffer({ length: cut.length, sampleRate: rate })
  audio.copyToChannel(cut, 0)
  clip = { audio, words: moved, speech: analyse(cut, rate, moved) }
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
/** Goes up whenever a new recording starts, so an old one can't overwrite it. */
let take = 0
let fromSample = false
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
  fromSample = sample
  const limit = echoLimit({ ...state.room, w: +dims.w.value * FT, l: +dims.l.value * FT, h: +dims.h.value * FT })
  const rt = worstMidRT(res.decay.rt)
  const verdict = !limit ? '' : rt > limit ? ` That is over the ${limit} s limit for a US classroom this size.` : ` That meets the ${limit} s limit for a US classroom this size.`
  $('clapNote').textContent = `${sample ? 'Echo recorded in a real classroom. ' : ''}Sound takes ${rt.toFixed(2)} s to die away.${verdict}`
  $('clapUse').hidden = false
  $('clapUse').scrollIntoView({ block: 'nearest' })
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
  const span = d ? Math.min(2, Math.max(0.4, worstMidRT(d.rt) * 0.8)) : x.length / rate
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
  g.fillStyle = '#a9bab5'
  lv.forEach((v, i) => g.fillRect(i, y(v), 1, Math.max(0, c.height - foot - y(v))))
  g.fillStyle = '#51656a'
  g.font = `${14 * dpr}px "Atkinson Hyperlegible Next Variable", sans-serif`
  const step = span > 1 ? 0.5 : 0.2
  for (let t = 0; t < span - 0.15; t += step) g.fillText(t ? `${t.toFixed(1)} s` : 'start', ((t + (d ? 0.1 : 0)) / span) * c.width, c.height - 6 * dpr)
  if (d) {
    const rt = worstMidRT(d.rt)
    const at = (t: number) => ((t + 0.1) / span) * c.width
    g.strokeStyle = '#f0b323'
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
  const mine = ++take
  const r = new Recorder()
  try {
    const ctx = await engine.wake()
    await r.start(ctx)
    if (mine !== take) return r.close()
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
    if (mine === take) $('clapNote').textContent = micTrouble(e)
  } finally {
    btn.disabled = false
    btn.textContent = 'Start, then clap'
  }
}
$('clapSample').onclick = async () => {
  take++
  recorder?.close()
  recorder = null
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
  const room: Room = {
    w: +dims.w.value * FT,
    l: +dims.l.value * FT,
    h: +dims.h.value * FT,
    panels: 0,
    students: 0,
    measured: { rt: found.rt, students: +dims.k.value },
  }
  room.students = seats(room).length
  enter(room, `${fromSample ? 'The recorded echo' : 'Your echo'}, with all ${room.students} desks filled. Set the noise yourself.`)
}
clapDialog.onclose = () => {
  take++
  recorder?.close()
  recorder = null
}

// ---------- the rest ----------

$('howBody').innerHTML = HOW
$('openHow').onclick = () => $<HTMLDialogElement>('how').showModal()
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => e.target === d && d.close())

let fontsIn = false
document.fonts.load('40px Schoolbell').then(() => {
  fontsIn = true
  board.fontReady()
  drawn = ''
  drawBoard(-1)
})

arrive()
greet()
loadSample()

const frame = (now: number) => {
  drawBoard(engine.time())
  if (recorder && ownDialog.open) meterBar.style.transform = `scaleX(${Math.min(1, recorder.level * 2.5)})`
  stepEcho(now)
  room3d.tick(now)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
