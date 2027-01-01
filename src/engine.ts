import { atLevel, VENT_SHAPE, undb } from './sound/bands'
import { VOICE, dBA, noiseIn, type Scene, type Speech } from './sound/clarity'
import { renderNoise, renderResponse } from './sound/render'
import { talkerAt, type Vec } from './sound/room'

/** Playback level: a sound of this many dBA would be full scale. */
const FULL_SCALE = 82
const GAP = 0.9

/** Plays the teacher's line through the room, and swaps the room while it plays. */
export class Engine {
  ctx: AudioContext | null = null
  private master!: GainNode
  private voiceIn!: GainNode
  private noiseGain!: GainNode
  private conv: { node: ConvolverNode; gain: GainNode } | null = null
  private source: AudioBufferSourceNode | null = null
  private noise: AudioBufferSourceNode | null = null
  private startedAt = 0
  private period = 1
  playing = false

  /** Must be called from a tap or key press the first time. */
  async wake(): Promise<AudioContext> {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' })
      this.ctx = ctx
      const guard = ctx.createDynamicsCompressor()
      guard.threshold.value = -4
      guard.knee.value = 3
      guard.ratio.value = 20
      guard.attack.value = 0.002
      guard.release.value = 0.1
      guard.connect(ctx.destination)
      this.master = ctx.createGain()
      this.master.gain.value = 0
      this.master.connect(guard)
      this.voiceIn = ctx.createGain()
      this.noiseGain = ctx.createGain()
      this.noiseGain.gain.value = 0
      this.noiseGain.connect(this.master)
    }
    if (this.ctx.state !== 'running') await this.ctx.resume()
    return this.ctx
  }

  setRoom(scene: Scene, at: Vec) {
    const ctx = this.ctx
    if (!ctx) return
    const [L, R] = renderResponse(scene.room, talkerAt(scene.room), at, ctx.sampleRate)
    const buf = ctx.createBuffer(2, L.length, ctx.sampleRate)
    buf.copyToChannel(L as Float32Array<ArrayBuffer>, 0)
    buf.copyToChannel(R as Float32Array<ArrayBuffer>, 1)
    const node = new ConvolverNode(ctx, { buffer: buf, disableNormalization: true })
    const gain = ctx.createGain()
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(1, now + 0.08)
    this.voiceIn.connect(node).connect(gain).connect(this.master)
    const old = this.conv
    if (old) {
      old.gain.gain.cancelScheduledValues(now)
      old.gain.gain.setValueAtTime(1, now)
      old.gain.gain.linearRampToValueAtTime(0, now + 0.08)
      setTimeout(() => {
        this.voiceIn.disconnect(old.node)
        old.node.disconnect()
        old.gain.disconnect()
      }, 300)
    }
    this.conv = { node, gain }
    this.noiseGain.gain.setTargetAtTime(10 ** ((dBA(noiseIn(scene)) - FULL_SCALE) / 20), now, 0.05)
  }

  play(clip: AudioBuffer, speech: Speech, scene: Scene, at: Vec) {
    const ctx = this.ctx!
    this.halt()
    // Pad the clip so the echo can die away before the line repeats.
    const len = Math.ceil((clip.duration + GAP) * clip.sampleRate)
    const loop = ctx.createBuffer(1, len, clip.sampleRate)
    loop.copyToChannel(clip.getChannelData(0), 0)
    this.source = new AudioBufferSourceNode(ctx, { buffer: loop, loop: true })
    this.source.connect(this.voiceIn)
    this.voiceIn.gain.value = speech.rms * 10 ** ((VOICE[scene.voice] - FULL_SCALE) / 20)
    if (!this.noise) {
      const [l, r] = renderNoise(atLevel(VENT_SHAPE.map(undb), 0), ctx.sampleRate)
      const nb = ctx.createBuffer(2, l.length, ctx.sampleRate)
      nb.copyToChannel(l as Float32Array<ArrayBuffer>, 0)
      nb.copyToChannel(r as Float32Array<ArrayBuffer>, 1)
      this.noise = new AudioBufferSourceNode(ctx, { buffer: nb, loop: true })
      this.noise.connect(this.noiseGain)
      this.noise.start()
    }
    this.setRoom(scene, at)
    const now = ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(this.master.gain.value, now)
    this.master.gain.linearRampToValueAtTime(1, now + 0.15)
    this.startedAt = now + 0.2
    this.source.start(this.startedAt)
    this.period = loop.duration
    this.playing = true
  }

  setVoice(speech: Speech, scene: Scene) {
    if (this.ctx) this.voiceIn.gain.setTargetAtTime(speech.rms * 10 ** ((VOICE[scene.voice] - FULL_SCALE) / 20), this.ctx.currentTime, 0.03)
  }

  private halt() {
    this.source?.stop()
    this.source?.disconnect()
    this.source = null
  }

  stop() {
    if (!this.ctx || !this.playing) return
    this.playing = false
    const now = this.ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(this.master.gain.value, now)
    this.master.gain.linearRampToValueAtTime(0, now + 0.25)
    this.halt()
  }

  /** Seconds into the line right now, or -1 when silent. */
  time(): number {
    if (!this.playing || !this.ctx) return -1
    const t = this.ctx.currentTime - this.startedAt - (this.ctx.outputLatency || 0)
    return t < 0 ? 0 : t % this.period
  }
}

/** Record raw microphone samples with all the phone's clean-up switched off. */
export class Recorder {
  private chunks: Float32Array[] = []
  private stream: MediaStream | null = null
  private nodes: AudioNode[] = []
  level = 0

  async start(ctx: AudioContext) {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No microphone here', 'NotFoundError')
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
    })
    const code = `registerProcessor('tap', class extends AudioWorkletProcessor {
      process(i) { const c = i[0][0]; if (c) this.port.postMessage(c.slice()); return true }
    })`
    const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
    try {
      await ctx.audioWorklet.addModule(url)
    } catch (e) {
      this.close()
      throw e
    } finally {
      URL.revokeObjectURL(url)
    }
    const src = ctx.createMediaStreamSource(this.stream)
    const tap = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 1 })
    const mute = ctx.createGain()
    mute.gain.value = 0
    this.chunks = []
    tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
      this.chunks.push(e.data)
      let p = 0
      for (const v of e.data) p = Math.max(p, Math.abs(v))
      this.level = Math.max(p, this.level * 0.93)
    }
    src.connect(tap).connect(mute).connect(ctx.destination)
    this.nodes = [src, tap, mute]
  }

  close() {
    for (const n of this.nodes) n.disconnect()
    this.nodes = []
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
  }

  stop(): Float32Array {
    this.close()
    const out = new Float32Array(this.chunks.reduce((s, c) => s + c.length, 0))
    let p = 0
    for (const c of this.chunks) {
      out.set(c, p)
      p += c.length
    }
    return out
  }
}
