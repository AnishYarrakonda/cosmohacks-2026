import type { Word } from './sound/clarity'

/** The chalkboard: each word is smudged by as much as the room smudges it. */

const W = 2048
const H = 640
const FONT = (px: number) => `${px}px Schoolbell, "Comic Sans MS", cursive`

/** 0 is crisp, 1 is wiped away. Clear words start smudging just under the "good" line. */
export const smudge = (clarity: number, bar: number) => Math.min(1, Math.max(0, (bar + 0.03 - clarity) / 0.26))

type Placed = { text: string; x: number; y: number; w: number }

export class Board {
  canvas = document.createElement('canvas')
  private g = this.canvas.getContext('2d')!
  private back = document.createElement('canvas')
  private cache = new Map<string, HTMLCanvasElement>()
  private px = 150

  constructor() {
    this.canvas.width = this.back.width = W
    this.canvas.height = this.back.height = H
    const b = this.back.getContext('2d')!
    b.fillStyle = '#23302d'
    b.fillRect(0, 0, W, H)
    // Old eraser marks.
    let s = 7
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 70; i++) {
      b.save()
      b.translate(r() * W, r() * H)
      b.rotate((r() - 0.5) * 0.7)
      const len = 200 + r() * 600
      const g = b.createLinearGradient(-len / 2, 0, len / 2, 0)
      g.addColorStop(0, 'rgba(226,235,228,0)')
      g.addColorStop(0.5, `rgba(226,235,228,${0.012 + r() * 0.03})`)
      g.addColorStop(1, 'rgba(226,235,228,0)')
      b.fillStyle = g
      b.fillRect(-len / 2, -30 - r() * 30, len, 60 + r() * 50)
      b.restore()
    }
  }

  get aspect() {
    return W / H
  }

  private layout(words: Word[]): Placed[] {
    const g = this.g
    for (let px = 176; ; px -= 6) {
      g.font = FONT(px)
      const space = px * 0.3
      const rows: { text: string; w: number }[][] = [[]]
      let x = 0
      for (const { text } of words) {
        const w = g.measureText(text).width
        if (x && x + w > W - 170) {
          rows.push([])
          x = 0
        }
        rows[rows.length - 1].push({ text, w })
        x += w + space
      }
      const line = px * 1.1
      if ((rows.length * line > H - 70 || rows.length > 3) && px > 60) continue
      this.px = px
      const top = (H - rows.length * line) / 2 + px * 0.86
      return rows.flatMap((row, i) => {
        let at = 85
        return row.map((w) => {
          const p = { text: w.text, x: at, y: top + i * line, w: w.w }
          at += w.w + space
          return p
        })
      })
    }
  }

  private chalk(text: string, w: number, amount: number): HTMLCanvasElement {
    const q = Math.round(amount * 20) / 20
    const key = `${text}|${this.px}|${q}`
    const hit = this.cache.get(key)
    if (hit) return hit
    const pad = 110
    const c = document.createElement('canvas')
    c.width = Math.ceil(w + pad * 2)
    c.height = Math.ceil(this.px * 1.5)
    const ink = document.createElement('canvas')
    ink.width = c.width
    ink.height = c.height
    const k = ink.getContext('2d')!
    k.font = FONT(this.px)
    k.fillStyle = '#f2f4ea'
    k.fillText(text, pad, this.px * 1.05)
    let s = [...text].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) % 2147483647 || 1
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    // Chalk skips over the grain of the board.
    k.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < w * 5; i++) {
      k.globalAlpha = 0.25 + r() * 0.5
      k.fillRect(pad + r() * w, r() * ink.height, 1 + r() * 2.4, 1 + r() * 1.6)
    }
    const g = c.getContext('2d')!
    // What is left of the word.
    g.globalAlpha = 1 - q * 0.9
    g.drawImage(ink, 0, 0)
    if (q > 0) {
      // An eraser dragged across it.
      const n = 34
      for (let i = 1; i <= n; i++) {
        const d = i / n
        g.globalAlpha = q * 0.1 * (1 - d * 0.75)
        const swing = Math.sin(d * Math.PI * 1.5) * this.px * 0.1 * q
        g.drawImage(ink, d * 100 * q - 14 * q, swing)
        g.drawImage(ink, -d * 46 * q, -swing * 0.6)
      }
      g.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 12 * q; i++) {
        g.globalAlpha = 0.1 + r() * 0.3 * q
        const y = this.px * (0.2 + r() * 1)
        g.beginPath()
        g.ellipse(pad + r() * w, y, w * (0.25 + r() * 0.3), this.px * (0.03 + r() * 0.07), (r() - 0.5) * 0.25, 0, 7)
        g.fill()
      }
    }
    if (this.cache.size > 400) this.cache.clear()
    this.cache.set(key, c)
    return c
  }

  /** `time` below zero shows the whole line. */
  draw(words: Word[], clarity: number[], bar: number, time = -1) {
    const g = this.g
    g.globalAlpha = 1
    g.drawImage(this.back, 0, 0)
    this.layout(words).forEach((p, i) => {
      let on = 1
      if (time >= 0) on = Math.min(1, Math.max(0, (time - words[i].from) / 0.12))
      if (!on) return
      const c = this.chalk(p.text, p.w, smudge(clarity[i], bar))
      g.globalAlpha = on
      g.drawImage(c, p.x - 110, p.y - this.px * 1.05)
    })
    g.globalAlpha = 1
  }

  fontReady() {
    this.cache.clear()
  }
}
