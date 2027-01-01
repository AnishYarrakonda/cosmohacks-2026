import * as THREE from 'three'
import type { Board } from './board'
import { PANEL_AREA, facing, seats, talkerAt, type Room, type Seat, type Vec } from './sound/room'

/** The 3D classroom. x right, y up, z toward the back wall. */

const C = {
  wall: '#dbe4e2',
  band: '#6f9a97',
  ceiling: '#eef0ec',
  tileA: '#cfc9ba',
  tileB: '#c2bcac',
  carpet: '#5b6678',
  chair: '#2b5bb0',
  desk: '#c79b62',
  metal: '#6d7679',
  trim: '#b98d55',
  panel: '#f0b323',
}
const SHIRTS = ['#8a3b46', '#3f6b57', '#d7d3c8', '#41507a', '#c96f3b', '#6a5a86', '#2f3a40', '#a9b8c4']
const HAIR = ['#1d1715', '#2b1d16', '#4a2f1f', '#15130f', '#6b4a2c', '#8c6a3f']
const SKIN = ['#8d5b3e', '#c68d68', '#e0b08d', '#5d3a28', '#a87350', '#edc4a3']

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export class Classroom {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(50, 1, 0.05, 60)
  private stuff = new THREE.Group()
  private panels = new THREE.Group()
  private boardTex: THREE.CanvasTexture
  private sun = new THREE.DirectionalLight('#fff4e0', 1.5)
  private key = ''
  private room!: Room
  private boardBox = { x: 0, y: 0, w: 1, h: 1 }
  private pupils = new Map<string, THREE.Object3D>()
  private pose = { eye: new THREE.Vector3(), look: new THREE.Vector3() }
  private from = { eye: new THREE.Vector3(), look: new THREE.Vector3() }
  private moveStart = -1
  private dirty = true

  constructor(private host: HTMLElement, board: Board) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    host.prepend(this.renderer.domElement)
    this.boardTex = new THREE.CanvasTexture(board.canvas)
    this.boardTex.colorSpace = THREE.SRGBColorSpace
    this.boardTex.anisotropy = 8
    this.scene.background = new THREE.Color('#c9d3d1')
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#a79f8d', 2.1), this.sun, this.sun.target, this.stuff, this.panels)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(2048, 2048)
    this.sun.shadow.radius = 5
    this.sun.shadow.bias = -0.0006
    new ResizeObserver(() => this.resize()).observe(host)
    this.resize()
  }

  private mat(color: string, rough = 0.9) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough })
  }

  private clear(g: THREE.Group) {
    g.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      m.geometry.dispose()
      for (const x of [m.material].flat()) {
        const map = (x as THREE.MeshStandardMaterial).map
        if (map && map !== this.boardTex) map.dispose()
        x.dispose()
      }
    })
    g.clear()
  }

  private box(w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material, parent: THREE.Object3D = this.stuff, shadow = true) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y, z)
    b.castShadow = shadow
    b.receiveShadow = true
    parent.add(b)
    return b
  }

  setRoom(room: Room) {
    this.room = room
    const key = [room.w, room.l, room.h, room.ceiling, room.floor, room.students].map(String).join()
    if (key !== this.key) {
      this.key = key
      this.build(room)
    }
    this.hang(room)
    this.renderer.shadowMap.needsUpdate = true
    this.dirty = true
  }

  private texture(size: number, paint: (g: CanvasRenderingContext2D) => void, rx: number, ry: number) {
    const c = document.createElement('canvas')
    c.width = c.height = size
    paint(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(rx, ry)
    t.anisotropy = 8
    return t
  }

  private plane(w: number, h: number, m: THREE.Material, place: (p: THREE.Mesh) => void) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
    p.receiveShadow = true
    place(p)
    this.stuff.add(p)
  }

  private build(r: Room) {
    this.clear(this.stuff)
    this.pupils.clear()
    const { w, l, h } = r
    // Walls: painted block, darker up to a metre.
    const blocks = (span: number) =>
      this.texture(512, (g) => {
        g.fillStyle = C.wall
        g.fillRect(0, 0, 512, 512)
        g.strokeStyle = 'rgba(40,70,70,.13)'
        g.lineWidth = 3
        for (let i = 0; i < 4; i++) {
          g.strokeRect(-4 + (i % 2 ? -128 : 0), i * 128, 256, 128)
          g.strokeRect(252 + (i % 2 ? -128 : 0), i * 128, 256, 128)
          if (i % 2) g.strokeRect(380, i * 128, 256, 128)
        }
      }, span / 0.8, h / 0.8)
    const wall = (span: number, place: (p: THREE.Mesh) => void) =>
      this.plane(span, h, new THREE.MeshStandardMaterial({ map: blocks(span), roughness: 0.85 }), place)
    wall(w, (p) => p.position.set(w / 2, h / 2, 0))
    wall(w, (p) => (p.position.set(w / 2, h / 2, l), (p.rotation.y = Math.PI)))
    wall(l, (p) => (p.position.set(0, h / 2, l / 2), (p.rotation.y = Math.PI / 2)))
    wall(l, (p) => (p.position.set(w, h / 2, l / 2), (p.rotation.y = -Math.PI / 2)))
    const band = this.mat(C.band, 0.8)
    this.box(w, 0.95, 0.02, w / 2, 0.475, 0.01, band, this.stuff, false)
    this.box(0.02, 0.95, l, 0.01, 0.475, l / 2, band, this.stuff, false)
    this.box(0.02, 0.95, l, w - 0.01, 0.475, l / 2, band, this.stuff, false)

    // Floor and ceiling.
    const floor =
      r.floor === 'vinyl'
        ? new THREE.MeshStandardMaterial({
            roughness: 0.45,
            map: this.texture(128, (g) => {
              g.fillStyle = C.tileA
              g.fillRect(0, 0, 128, 128)
              g.fillStyle = C.tileB
              g.fillRect(0, 0, 64, 64)
              g.fillRect(64, 64, 64, 64)
            }, w / 0.61, l / 0.61),
          })
        : new THREE.MeshStandardMaterial({
            roughness: 1,
            map: this.texture(128, (g) => {
              g.fillStyle = C.carpet
              g.fillRect(0, 0, 128, 128)
              for (let i = 0; i < 2600; i++) {
                g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.07)`
                g.fillRect((i * 37) % 128, (i * 91 + (i >> 5) * 13) % 128, 2, 2)
              }
            }, w / 0.6, l / 0.6),
          })
    this.plane(w, l, floor, (p) => (p.position.set(w / 2, 0, l / 2), (p.rotation.x = -Math.PI / 2)))
    const ceil =
      r.ceiling === 'plaster'
        ? new THREE.MeshBasicMaterial({ color: '#d9ddd6' })
        : new THREE.MeshBasicMaterial({
            color: '#dfe2db',
            map: this.texture(256, (g) => {
              g.fillStyle = '#eceee8'
              g.fillRect(0, 0, 256, 256)
              g.fillStyle = 'rgba(70,80,80,.35)'
              for (let i = 0; i < 260; i++) g.fillRect((i * 61) % 256, (i * 103 + (i >> 4) * 29) % 256, 2, 2)
              g.strokeStyle = '#a9b1ae'
              g.lineWidth = 9
              g.strokeRect(0, 0, 256, 256)
            }, w / 0.61, l / 0.61),
          })
    this.plane(w, l, ceil, (p) => (p.position.set(w / 2, h, l / 2), (p.rotation.x = Math.PI / 2)))

    // Two rows of ceiling lights.
    const glow = new THREE.MeshBasicMaterial({ color: '#fffdf2' })
    for (const x of [w * 0.25, w * 0.75])
      for (let z = 1.6; z < l - 0.8; z += 2.4) this.box(0.28, 0.06, 1.25, x, h - 0.03, z, glow, this.stuff, false)

    // Board.
    const bw = Math.min(w * 0.68, 6.2)
    const bh = Math.min(bw / (this.boardTex.image.width / this.boardTex.image.height), h - 1.35)
    const bx = w - 0.45 - bw / 2
    const by = Math.min(1.12 + bh / 2, h - 0.15 - bh / 2)
    this.boardBox = { x: bx, y: by, w: bw, h: bh }
    const trim = this.mat(C.trim, 0.6)
    this.box(bw + 0.14, bh + 0.14, 0.03, bx, by, 0.025, trim)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: this.boardTex }))
    face.position.set(bx, by, 0.045)
    this.stuff.add(face)
    this.box(bw + 0.14, 0.035, 0.12, bx, by - bh / 2 - 0.07, 0.07, trim)
    const chalk = this.mat('#f6f4ea')
    for (const o of [-0.3, -0.18, 0.5]) this.box(0.08, 0.014, 0.014, bx + o, by - bh / 2 - 0.045, 0.09, chalk)
    this.box(0.15, 0.04, 0.05, bx + 1.1, by - bh / 2 - 0.035, 0.08, this.mat('#3a3f45'))

    // Vent, the source of most of the noise.
    const grille = this.texture(64, (g) => {
      g.fillStyle = '#c3cbc9'
      g.fillRect(0, 0, 64, 64)
      g.fillStyle = '#59655f'
      for (let y = 4; y < 64; y += 12) g.fillRect(4, y, 56, 6)
    }, 1, 1)
    const vent = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), new THREE.MeshStandardMaterial({ map: grille }))
    vent.position.set(Math.max(0.6, bx - bw / 2 - 0.65), h - 0.42, 0.012)
    this.stuff.add(vent)
    // Clock.
    const clock = new THREE.Group()
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 40), this.mat('#fbfbf7'))
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 10, 40), this.mat('#24292c'))
    dial.rotation.x = Math.PI / 2
    clock.add(dial, rim)
    const hand = this.mat('#24292c')
    const h1 = this.box(0.014, 0.1, 0.006, 0.035, 0.035, 0.025, hand, clock, false)
    h1.rotation.z = -0.8
    const h2 = this.box(0.01, 0.14, 0.006, -0.035, 0.05, 0.025, hand, clock, false)
    h2.rotation.z = 0.6
    clock.position.set(vent.position.x, h - 0.85, 0.03)
    this.stuff.add(clock)

    this.teacher(talkerAt(r))
    const all = seats(r)
    all.forEach((s, i) => this.place(s, i, i < r.students))

    this.sun.position.set(w * 0.2, h * 2.4, l * 0.95)
    this.sun.target.position.set(w * 0.55, 0, l * 0.35)
    const cam = this.sun.shadow.camera
    const k = Math.max(w, l) * 0.75
    cam.left = -k
    cam.right = k
    cam.top = k
    cam.bottom = -k
    cam.near = 0.5
    cam.far = h * 2.4 + l * 2
    cam.updateProjectionMatrix()
  }

  private teacher(at: Vec) {
    const t = new THREE.Group()
    const put = (g: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(g, this.mat(color))
      m.position.set(x, y, z)
      m.castShadow = true
      t.add(m)
      return m
    }
    for (const s of [-1, 1]) {
      put(new THREE.CylinderGeometry(0.075, 0.06, 0.82, 12), '#37404c', s * 0.09, 0.41, 0)
      const arm = put(new THREE.CapsuleGeometry(0.045, 0.46, 4, 10), '#b9443a', s * 0.235, 1.12, 0.02)
      arm.rotation.z = s * 0.14
    }
    put(new THREE.CapsuleGeometry(0.17, 0.36, 6, 16), '#b9443a', 0, 1.1, 0).scale.z = 0.72
    put(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 12), '#a87350', 0, 1.45, 0)
    put(new THREE.SphereGeometry(0.11, 24, 18), '#a87350', 0, 1.58, 0).scale.y = 1.15
    const hair = put(new THREE.SphereGeometry(0.12, 24, 18, 0, 7, 0, 1.75), '#211813', 0, 1.61, -0.018)
    hair.rotation.x = -0.35
    t.position.set(at.x, 0, at.y)
    const f = facing(this.room, at)
    t.rotation.y = Math.atan2(f.x, f.y)
    this.stuff.add(t)
  }

  private place(s: Seat, i: number, taken: boolean) {
    const g = new THREE.Group()
    const desk = this.mat(C.desk, 0.55)
    const metal = this.mat(C.metal, 0.5)
    const chair = this.mat(C.chair, 0.5)
    this.box(0.62, 0.03, 0.45, 0, 0.73, -0.48, desk, g)
    for (const x of [-0.27, 0.27]) for (const z of [-0.66, -0.3]) this.box(0.025, 0.72, 0.025, x, 0.36, z, metal, g)
    this.box(0.42, 0.035, 0.4, 0, 0.44, 0.02, chair, g)
    const back = this.box(0.42, 0.3, 0.03, 0, 0.74, 0.25, chair, g)
    back.rotation.x = 0.12
    for (const x of [-0.18, 0.18]) for (const z of [-0.14, 0.2]) this.box(0.022, 0.43, 0.022, x, 0.215, z, metal, g)
    if (i % 3) this.box(0.2, 0.012, 0.27, i % 2 ? -0.1 : 0.12, 0.752, -0.47, this.mat(i % 2 ? '#f5f4ee' : '#d9e3ef'), g).rotation.y = ((i * 7) % 5) * 0.08 - 0.16
    g.position.set(s.x, 0, s.y)
    this.stuff.add(g)
    if (!taken) return
    const p = new THREE.Group()
    const put = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, this.mat(color))
      m.position.set(x, y, z)
      m.castShadow = true
      p.add(m)
      return m
    }
    const pick = (a: string[], k: number) => a[(i * k + (i >> 2)) % a.length]
    const shirt = pick(SHIRTS, 5)
    const skin = pick(SKIN, 7)
    const hair = pick(HAIR, 5)
    put(new THREE.CapsuleGeometry(0.15, 0.27, 6, 16), shirt, 0, 0.74, 0.05).scale.z = 0.72
    for (const e of [-1, 1]) put(new THREE.CapsuleGeometry(0.042, 0.24, 4, 10), shirt, e * 0.2, 0.84, -0.03).rotation.set(0.5, 0, e * 0.2)
    put(new THREE.CylinderGeometry(0.04, 0.045, 0.08, 10), skin, 0, 1.02, 0.03)
    put(new THREE.SphereGeometry(0.095, 20, 16), skin, 0, 1.12, 0.01).scale.y = 1.15
    const style = (i * 5 + (i >> 1)) % 4
    const cap = put(new THREE.SphereGeometry(0.108, 20, 16, 0, 7, 0, style === 1 ? 2 : 1.8), hair, 0, 1.14, 0.022)
    cap.rotation.x = 0.35
    if (style === 1) put(new THREE.CapsuleGeometry(0.085, 0.14, 6, 14), hair, 0, 1.03, 0.07).scale.z = 0.6
    if (style === 2) put(new THREE.SphereGeometry(0.05, 14, 12), hair, 0, 1.25, 0.08)
    if (style === 3) put(new THREE.CapsuleGeometry(0.03, 0.16, 4, 10), hair, 0, 1.05, 0.13).rotation.x = 0.2
    p.position.set(s.x + (((i * 13) % 7) - 3) * 0.012, (((i * 11) % 5) - 2) * 0.012, s.y)
    p.rotation.y = (((i * 17) % 7) - 3) * 0.05
    this.stuff.add(p)
    this.pupils.set(s.id, p)
  }

  /** Hang sound panels on the ceiling, spread evenly, then on the side walls. */
  private hang(r: Room) {
    this.clear(this.panels)
    const m = this.mat(C.panel, 1)
    m.emissive = new THREE.Color(C.panel)
    m.emissiveIntensity = 0.5
    const PW = 1.2192
    const PD = 0.6096
    const most = Math.floor((r.w * r.l * 0.6) / PANEL_AREA)
    const cols = Math.max(1, Math.floor((r.w - 0.2) / (PW + 0.1)))
    const rows = Math.max(1, Math.floor((r.l - 0.2) / (PD + 0.12)))
    const slots: [number, number][] = []
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) slots.push([i, j])
    // A fixed shuffle that keeps any number of panels well spread.
    const rank = ([i, j]: [number, number]) => ((i * 0.7548776662 + j * 0.5698402909) % 1)
    slots.sort((a, b) => rank(a) - rank(b))
    const up = Math.min(r.panels, most, slots.length)
    for (const [i, j] of slots.slice(0, up))
      this.box(PW, 0.05, PD, ((i + 0.5) * r.w) / cols, r.h - 0.14, ((j + 0.5) * r.l) / rows, m, this.panels, false)
    const along = Math.max(1, Math.floor((r.l - 0.6) / (PW + 0.15)))
    for (let k = 0; k < r.panels - up; k++) {
      const side = k % 2
      const n = k >> 1
      const y = r.h - 0.5 - Math.floor(n / along) * (PD + 0.1)
      if (y < 1.1) break
      this.box(0.05, PD, PW, side ? r.w - 0.03 : 0.03, y, r.l - 0.5 - ((n % along) + 0.5) * ((r.l - 0.6) / along), m, this.panels, false)
    }
  }

  /** Move the viewer. `id` hides whoever normally sits there. */
  sit(at: Vec, id: string | null, jump = false) {
    for (const [k, p] of this.pupils) p.visible = k !== id
    const y = Math.min(id ? 1.34 : 1.5, this.room.h - 0.3)
    this.from = { eye: this.camera.position.clone(), look: this.pose.look.clone() }
    this.pose = {
      eye: new THREE.Vector3(at.x, y, at.y + 0.05),
      look: new THREE.Vector3(this.boardBox.x, this.boardBox.y, 0),
    }
    this.moveStart = jump || reduced() ? -1 : performance.now()
    this.renderer.shadowMap.needsUpdate = true
    this.dirty = true
  }

  /** Widen or narrow the view so the board always fits. */
  private frame(eye: THREE.Vector3, look: THREE.Vector3) {
    const b = this.boardBox
    const cam = this.camera
    cam.position.copy(eye)
    const portrait = cam.aspect < 1.15
    // Aim a bit toward the teacher, so both are in view.
    const teacher = talkerAt(this.room).x
    const aim = new THREE.Vector3(portrait ? look.x : (b.x + b.w / 2 + teacher - 0.4) / 2, look.y - (portrait ? 0 : 0.12), 0)
    cam.lookAt(aim)
    cam.updateMatrixWorld()
    const inv = cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    let tx = 0
    let ty = 0
    const left = portrait ? b.x - b.w / 2 - 0.05 : teacher - 0.35
    for (const x of [left, b.x + b.w / 2 + 0.05])
      for (const y of [b.y - b.h / 2, b.y + b.h / 2]) {
        const v = new THREE.Vector3(x, y, 0).applyMatrix4(inv)
        tx = Math.max(tx, Math.abs(v.x / v.z))
        ty = Math.max(ty, Math.abs(v.y / v.z))
      }
    const need = Math.max(ty * 1.35, (tx * (portrait ? 1.02 : 1.06)) / cam.aspect)
    cam.fov = Math.min(100, (2 * Math.atan(need) * 180) / Math.PI)
    cam.updateProjectionMatrix()
  }

  boardChanged() {
    this.boardTex.needsUpdate = true
    this.dirty = true
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host
    if (!w || !h) return
    this.renderer.setSize(w, h)
    this.camera.aspect = w / h
    this.dirty = true
  }

  tick(now: number) {
    if (!this.room) return
    if (this.moveStart >= 0) {
      const t = Math.min(1, (now - this.moveStart) / 750)
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      const eye = this.from.eye.clone().lerp(this.pose.eye, e)
      eye.y += Math.sin(Math.PI * e) * 0.35 // stand up, walk, sit down
      this.frame(eye, this.from.look.clone().lerp(this.pose.look, e))
      if (t >= 1) this.moveStart = -1
      this.dirty = true
    } else if (this.dirty) this.frame(this.pose.eye, this.pose.look)
    if (!this.dirty) return
    this.dirty = this.moveStart >= 0
    this.renderer.render(this.scene, this.camera)
  }
}
