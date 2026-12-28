// The traveller's map: an inked scroll with fog, stamps, pins and routes.
// Nothing here changes the world, apart from the waypoint the player sets.
import { marks, flag, done, seen, CELL } from './wilds.js?v=7.0.0'

const { min, max, hypot, sin, cos, PI, floor, ceil, sqrt } = Math
const TAU = PI * 2
const clamp = (v, a, b) => max(a, min(b, v))
const serif = "'Hiragino Mincho ProN','Yu Mincho','Noto Serif CJK JP',serif"

// Ink washes on paper. Each realm keeps its own soil and water.
const inks = [
  { sea: [64, 128, 128], low: [226, 196, 148], mid: [212, 148, 104], high: [196, 104, 74], peak: [250, 226, 186] },
  { sea: [70, 104, 116], low: [206, 210, 172], mid: [142, 178, 146], high: [82, 138, 126], peak: [236, 236, 208] },
  { sea: [70, 58, 112], low: [212, 194, 208], mid: [172, 146, 194], high: [128, 96, 162], peak: [242, 226, 236] },
  { sea: [74, 164, 178], low: [234, 222, 196], mid: [216, 200, 178], high: [120, 156, 178], peak: [252, 246, 228] },
]
let paper = null, paperKey = ''
export function relief(w) {
  const key = w.d + ':' + w.seed
  if (paperKey === key) return paper
  const { land } = w, { halfX, halfZ } = land, step = 12
  const nx = ceil((halfX * 2) / step), nz = ceil((halfZ * 2) / step)
  const c = Object.assign(document.createElement('canvas'), { width: nx, height: nz })
  const ctx = c.getContext('2d'), img = ctx.createImageData(nx, nz)
  const pal = inks[land.realm ?? 0], sea = (land.water[0]?.y ?? -40) - 0.4
  const h = new Float32Array(nx * nz), road = new Uint8Array(nx * nz)
  for (let k = 0, n = 0; k < nz; k++)
    for (let i = 0; i < nx; i++, n++) {
      const q = land.macroInfo((i + 0.5) * step - halfX, (k + 0.5) * step - halfZ)
      h[n] = q.h
      road[n] = q.mat === 7 ? 1 : 0
    }
  const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  for (let k = 0, n = 0; k < nz; k++)
    for (let i = 0; i < nx; i++, n++) {
      const y = h[n], t = clamp((y - sea) / 215, 0, 1)
      let rgb = y < sea ? blend(pal.sea, [30, 52, 80], clamp((sea - y) / 40, 0, 0.6)) : t < 0.33 ? blend(pal.low, pal.mid, t * 3) : t < 0.7 ? blend(pal.mid, pal.high, (t - 0.33) * 2.7) : blend(pal.high, pal.peak, (t - 0.7) * 3.3)
      if (y >= sea) {
        // Light from the north-west plus a contour every twenty metres.
        const west = h[i ? n - 1 : n], north = h[k ? n - nx : n]
        const slope = clamp((y - west + y - north) / 30, -0.34, 0.26)
        const line = floor(y / 20) !== floor(west / 20) || floor(y / 20) !== floor(north / 20)
        rgb = rgb.map((v) => v * (1 + slope) * (line ? 0.83 : 1))
        if (west < sea || north < sea) rgb = [112, 86, 74]
      }
      if (road[n] && y >= sea) rgb = blend(rgb, [255, 246, 214], 0.7)
      const noise = sin(i * 12.99 + k * 78.23) * 43758.5
      const grain = 0.98 + (noise - floor(noise)) * 0.04
      for (let j = 0; j < 3; j++) img.data[n * 4 + j] = clamp(rgb[j] * grain, 0, 255)
      img.data[n * 4 + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  paper = c
  paperKey = key
  mist.key = ''
  return c
}
// Unknown country is a sheet of blank washi with soft edges.
const mist = { key: '', c: null }
function fog(w) {
  const key = w.d + ':' + w.seed + ':' + (w.fogVersion || 0)
  if (mist.key === key) return mist.c
  const { land } = w
  const nx = ceil((land.halfX * 2) / CELL), nz = ceil((land.halfZ * 2) / CELL)
  const c = Object.assign(document.createElement('canvas'), { width: nx, height: nz }), ctx = c.getContext('2d')
  const img = ctx.createImageData(nx, nz)
  for (let k = 0, n = 0; k < nz; k++)
    for (let i = 0; i < nx; i++, n += 4) {
      const open = seen(w, land, (i + 0.5) * CELL - land.halfX, (k + 0.5) * CELL - land.halfZ)
      img.data.set([38, 32, 48, open ? 0 : 226], n)
    }
  ctx.putImageData(img, 0, 0)
  Object.assign(mist, { key, c })
  return c
}
export function explored(w) {
  const { land } = w
  let n = 0, all = 0
  for (let z = -land.halfZ + CELL / 2; z < land.halfZ; z += CELL)
    for (let x = -land.halfX + CELL / 2; x < land.halfX; x += CELL) {
      all++
      if (seen(w, land, x, z)) n++
    }
  return n / all
}

// ---- Stamps ----
export function stamp(ctx, x, y, kind, r, { off = false, hollow = false } = {}) {
  const [glyph, , color] = marks[kind] || ['？', '', '#ffffff']
  ctx.save()
  ctx.globalAlpha *= off ? 0.55 : 1
  ctx.beginPath()
  ctx.roundRect(x - r, y - r, r * 2, r * 2, r * 0.45)
  ctx.fillStyle = off ? '#5d5568' : '#1c1328'
  ctx.fill()
  ctx.lineWidth = max(1.5, r * 0.17)
  ctx.strokeStyle = off ? '#aaa2b0' : color
  ctx.stroke()
  ctx.fillStyle = off ? '#d5cfda' : color
  ctx.font = `900 ${r * 1.35}px ${serif}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(off ? '済' : hollow ? '？' : glyph, x, y + r * 0.07)
  ctx.restore()
}
export function pin(ctx, x, y, s, lift = 0) {
  ctx.save()
  ctx.translate(x, y)
  // Shadow stretches while the pin is still in the air.
  ctx.fillStyle = '#1a0c1688'
  ctx.beginPath()
  ctx.ellipse(lift * 0.35, lift * 0.1, s * 0.5 + lift * 0.05, s * 0.17 + lift * 0.02, 0, 0, TAU)
  ctx.fill()
  ctx.translate(0, -lift)
  ctx.rotate(0.16)
  ctx.lineCap = 'round'
  ctx.strokeStyle = '#1b1020'
  ctx.lineWidth = s * 0.24
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -s * 1.5)
  ctx.stroke()
  ctx.strokeStyle = '#e9edf5'
  ctx.lineWidth = s * 0.12
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(0, -s * 1.85, s * 0.68, 0, TAU)
  ctx.fillStyle = '#d6263c'
  ctx.strokeStyle = '#2b0a16'
  ctx.lineWidth = s * 0.14
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#ffd1c8'
  ctx.beginPath()
  ctx.ellipse(-s * 0.22, -s * 2.1, s * 0.2, s * 0.14, -0.6, 0, TAU)
  ctx.fill()
  ctx.restore()
}
function comma(ctx, x, y, r) {
  ctx.save()
  ctx.translate(x, y)
  ctx.beginPath()
  ctx.arc(0, -r * 0.15, r * 0.72, 0, TAU)
  ctx.moveTo(r * 0.7, -r * 0.2)
  ctx.quadraticCurveTo(r * 0.75, r * 0.9, -r * 0.6, r)
  ctx.quadraticCurveTo(r * 0.1, r * 0.6, 0, r * 0.4)
  ctx.lineWidth = r * 0.34
  ctx.strokeStyle = '#33180a'
  ctx.stroke()
  ctx.fillStyle = '#ffe454'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, -r * 0.2, r * 0.22, 0, TAU)
  ctx.fillStyle = '#33180a'
  ctx.fill()
  ctx.restore()
}
function arrow(ctx, x, y, a, r, color = '#fff') {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r * 0.76, r * 0.8)
  ctx.lineTo(0, r * 0.36)
  ctx.lineTo(-r * 0.76, r * 0.8)
  ctx.closePath()
  ctx.lineWidth = r * 0.36
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#120a1a'
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fill()
  ctx.restore()
}
function torii(ctx, x, y, r, color) {
  ctx.save()
  ctx.translate(x, y)
  for (const [w, c] of [[r * 0.6, '#1c1020'], [r * 0.3, color]]) {
    ctx.strokeStyle = c
    ctx.lineWidth = w
    ctx.beginPath()
    ctx.moveTo(-r, -r * 0.7)
    ctx.lineTo(r, -r * 0.7)
    ctx.moveTo(-r * 0.75, -r * 0.2)
    ctx.lineTo(r * 0.75, -r * 0.2)
    ctx.moveTo(-r * 0.55, -r * 0.7)
    ctx.lineTo(-r * 0.55, r * 0.8)
    ctx.moveTo(r * 0.55, -r * 0.7)
    ctx.lineTo(r * 0.55, r * 0.8)
    ctx.stroke()
  }
  ctx.restore()
}
function fire(ctx, x, y, r, lit) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fillStyle = lit ? '#1c2f3a' : '#4a4450'
  ctx.strokeStyle = lit ? '#73ffea' : '#a39ba8'
  ctx.lineWidth = r * 0.24
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = lit ? '#ffcf5e' : '#8c8492'
  ctx.beginPath()
  ctx.moveTo(x, y - r * 0.72)
  ctx.quadraticCurveTo(x + r * 0.7, y, x, y + r * 0.6)
  ctx.quadraticCurveTo(x - r * 0.7, y, x, y - r * 0.72)
  ctx.fill()
  ctx.restore()
}
const outline = (ctx, text, x, y, color, size, weight = 800) => {
  ctx.font = `${weight} ${size}px ${serif}`
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size * 0.3
  ctx.strokeStyle = '#1a1020d9'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}
export const mapped = (w, s) => marks[s.kind] && (s.kind === 'treasure' ? w.pins.includes(s.id) : flag(w, s.id) & 1)

// The places the map can talk about, nearest hit first.
function targets(w) {
  const { land, drops, gate, lit = [], open } = w
  const list = []
  land.checkpoints.forEach((cp, i) => (lit.includes(i) || seen(w, land, cp.x, cp.z)) && list.push({ type: 'fire', i, x: cp.x, z: cp.z, name: cp.name, lit: lit.includes(i) }))
  for (const s of land.sites) if (mapped(w, s)) list.push({ type: 'site', s, x: s.x, z: s.z, name: s.kind === 'treasure' ? '宝の在り処' : s.name || marks[s.kind][1], kind: s.kind, off: done(w, s.id) && s.kind !== 'merchant' })
  if (!open) for (const q of drops) if (q.kind === 'jade') list.push({ type: 'jade', x: q.x, z: q.z, name: '勾玉' })
  list.push({ type: 'gate', x: gate.x, z: gate.z, name: open ? '光る鳥居' : '封じられた鳥居' })
  return list
}

export class Chart {
  constructor(canvas, w, { player = w.p, onpick = () => {}, hidden = new Set() } = {}) {
    Object.assign(this, { canvas, w, player, onpick, hidden, fingers: new Map(), picked: null, stab: null, life: true })
    this.ctx = canvas.getContext('2d')
    this.sheet = relief(w)
    this.resize()
    const { halfX, halfZ } = w.land
    this.fit = min(this.width / (halfX * 2), this.height / (halfZ * 2))
    this.zoom = max(this.fit * 1.9, min(this.width, this.height) / 2600)
    this.x = player.x
    this.z = player.z
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId)
      this.fingers.set(e.pointerId, { x: e.offsetX, y: e.offsetY })
      this.moved = this.fingers.size > 1
      this.glide = null
    }
    canvas.onpointermove = (e) => {
      const f = this.fingers.get(e.pointerId)
      if (!f) return
      const before = [...this.fingers.values()].map((q) => ({ ...q }))
      if (!this.moved && hypot(e.offsetX - f.x, e.offsetY - f.y) < 6) return
      this.moved = true
      const dx = e.offsetX - f.x, dy = e.offsetY - f.y
      Object.assign(f, { x: e.offsetX, y: e.offsetY })
      if (before.length > 1) {
        const now = [...this.fingers.values()], gap = (a) => hypot(a[0].x - a[1].x, a[0].y - a[1].y)
        this.scale(gap(now) / max(20, gap(before)), (now[0].x + now[1].x) / 2, (now[0].y + now[1].y) / 2)
      }
      this.pan(dx / before.length, dy / before.length)
    }
    canvas.onpointerup = (e) => {
      const f = this.fingers.get(e.pointerId)
      this.fingers.delete(e.pointerId)
      if (f && !this.moved) this.tap(e.offsetX, e.offsetY)
    }
    canvas.onpointercancel = (e) => this.fingers.delete(e.pointerId)
    canvas.onwheel = (e) => {
      e.preventDefault()
      this.scale(Math.exp(-e.deltaY * 0.0016), e.offsetX, e.offsetY)
    }
    const frame = (now) => {
      if (!canvas.isConnected) return (this.life = false)
      this.draw(now / 1000)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }
  resize() {
    const { canvas } = this, k = min(2, devicePixelRatio || 1)
    this.width = canvas.clientWidth || 600
    this.height = canvas.clientHeight || 400
    if (canvas.width !== floor(this.width * k)) canvas.width = floor(this.width * k)
    if (canvas.height !== floor(this.height * k)) canvas.height = floor(this.height * k)
    this.k = k
  }
  bound() {
    const { halfX, halfZ } = this.w.land
    this.x = clamp(this.x, -halfX, halfX)
    this.z = clamp(this.z, -halfZ, halfZ)
  }
  pan(dx, dy) {
    this.x -= dx / this.zoom
    this.z -= dy / this.zoom
    this.bound()
  }
  scale(f, sx = this.width / 2, sy = this.height / 2) {
    const old = this.zoom
    this.zoom = clamp(old * f, this.fit * 0.94, 0.9)
    const ox = (sx - this.width / 2) / old, oy = (sy - this.height / 2) / old
    this.x += ox - (sx - this.width / 2) / this.zoom
    this.z += oy - (sy - this.height / 2) / this.zoom
    this.bound()
  }
  at(q) {
    return [this.width / 2 + (q.x - this.x) * this.zoom, this.height / 2 + (q.z - this.z) * this.zoom]
  }
  tap(sx, sy) {
    let best = null, bd = 26
    for (const q of targets(this.w)) {
      if (q.type === 'site' && this.hidden.has(q.kind)) continue
      const [x, y] = this.at(q), d = hypot(x - sx, y - sy - (q.kind === 'treasure' ? -14 : 0))
      if (d < bd) [best, bd] = [q, d]
    }
    this.picked = best || { type: 'free', name: 'この地点', x: this.x + (sx - this.width / 2) / this.zoom, z: this.z + (sy - this.height / 2) / this.zoom }
    this.onpick(this.picked)
  }
  // Fly to the treasure, then drive the pin in from above the paper.
  reveal(site, thud) {
    const { w } = this, from = this.player
    const span = max(420, hypot(site.x - from.x, site.z - from.z) * 1.7)
    this.x = from.x
    this.z = from.z
    this.stab = { site, t0: 0, thud }
    this.glide = { x0: from.x, z0: from.z, x1: (site.x * 2 + from.x) / 3, z1: (site.z * 2 + from.z) / 3, k0: this.zoom, k1: clamp(min(this.width, this.height) / span, this.fit, 0.42), t0: 0 }
    this.picked = { type: 'site', kind: 'treasure', s: site, x: site.x, z: site.z, name: '宝の在り処' }
  }
  draw(time) {
    const { ctx, w, k, width, height, zoom } = this, { land, lit = [] } = w
    this.resize()
    if (this.glide) {
      const g = this.glide
      g.t0 ||= time
      const t = clamp((time - g.t0) / 0.75, 0, 1), e = t * t * (3 - 2 * t)
      this.x = g.x0 + (g.x1 - g.x0) * e
      this.z = g.z0 + (g.z1 - g.z0) * e
      this.zoom = g.k0 + (g.k1 - g.k0) * e
      if (t === 1) this.glide = null
    }
    let jolt = 0, lift = 0
    if (this.stab) {
      this.stab.t0 ||= time
      const t = time - this.stab.t0 - 0.95
      lift = t < 0 ? 240 : t < 0.17 ? 240 * (1 - (t / 0.17) ** 2) : 0
      if (t >= 0.17 && !this.stab.hit) {
        this.stab.hit = time
        this.stab.thud?.()
      }
      if (this.stab.hit) jolt = 9 * Math.exp(-(time - this.stab.hit) * 9) * sin((time - this.stab.hit) * 70)
    }
    ctx.setTransform(k, 0, 0, k, 0, jolt * k)
    ctx.fillStyle = '#1d1826'
    ctx.fillRect(0, -20, width, height + 40)
    const [ox, oy] = this.at({ x: -land.halfX, z: -land.halfZ })
    const mw = land.halfX * 2 * zoom, mh = land.halfZ * 2 * zoom
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(this.sheet, ox, oy, mw, mh)
    ctx.drawImage(fog(w), ox, oy, mw, mh)
    ctx.strokeStyle = '#c9a56b'
    ctx.lineWidth = 2
    ctx.strokeRect(ox, oy, mw, mh)
    const big = zoom > 0.13
    // Every district is a rumour until it has been visited.
    for (const q of land.districts || []) {
      const [x, y] = this.at(q)
      outline(ctx, q.name, x, y - 17, seen(w, land, q.x, q.z) ? '#fff6da' : '#b9adbc', big ? 14 : 11, 900)
    }
    if (w.waypoint) {
      const [x, y] = this.at(w.waypoint), [px, py] = this.at(this.player)
      ctx.setLineDash([7, 7])
      ctx.lineDashOffset = -time * 22
      ctx.lineWidth = 2.5
      ctx.strokeStyle = '#ff5d7a'
      ctx.beginPath()
      ctx.moveTo(px, py)
      ctx.lineTo(x, y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.arc(x, y, 11 + 2 * sin(time * 5), 0, TAU)
      ctx.stroke()
    }
    const r = big ? 11 : 8
    for (const q of targets(w)) {
      const [x, y] = this.at(q)
      if (x < -40 || y < -40 || x > width + 40 || y > height + 60) continue
      if (q.type === 'fire') fire(ctx, x, y, r * 0.86, q.lit)
      else if (q.type === 'jade') comma(ctx, x + r * 1.5, y + r * 0.6, r)
      else if (q.type === 'gate') torii(ctx, x, y, r * 1.2, w.open ? '#4affdc' : '#ff7b42')
      else if (this.hidden.has(q.kind)) continue
      else if (q.kind === 'treasure') {
        const mine = this.stab?.site.id === q.s.id
        if (q.off) stamp(ctx, x, y, 'treasure', r, { off: true })
        else {
          ctx.strokeStyle = '#d6263c'
          ctx.lineWidth = 3
          ctx.lineCap = 'round'
          if (!mine || this.stab.hit) {
            ctx.beginPath()
            ctx.moveTo(x - 6, y - 4)
            ctx.lineTo(x + 6, y + 4)
            ctx.moveTo(x + 6, y - 4)
            ctx.lineTo(x - 6, y + 4)
            ctx.stroke()
          }
          if (!mine || lift < 239) pin(ctx, x, y, big ? 12 : 9, mine ? lift : 0)
          if (mine && this.stab.hit) {
            const t = (time - this.stab.hit) * 1.7
            if (t < 1) {
              ctx.globalAlpha = 1 - t
              ctx.lineWidth = 4 * (1 - t) + 1
              ctx.beginPath()
              ctx.ellipse(x, y, 74 * sqrt(t), 40 * sqrt(t), 0, 0, TAU)
              ctx.stroke()
              ctx.globalAlpha = 1
            }
          }
        }
      } else stamp(ctx, x, y, q.kind, r, { off: q.off })
      if (big && q.type === 'site' && q.kind === 'crypt') outline(ctx, q.name, x, y + r * 2.4, '#ecd9ff', 12)
    }
    if (this.picked) {
      const [x, y] = this.at(this.picked)
      ctx.strokeStyle = '#fff3c4'
      ctx.lineWidth = 2
      const s = r * 1.75 + sin(time * 6)
      for (let i = 0; i < 4; i++) {
        const u = i & 1 ? 1 : -1, v = i & 2 ? 1 : -1
        ctx.beginPath()
        ctx.moveTo(x + u * s, y + v * s * 0.45)
        ctx.lineTo(x + u * s, y + v * s)
        ctx.lineTo(x + u * s * 0.45, y + v * s)
        ctx.stroke()
      }
    }
    const [px, py] = this.at(this.player)
    arrow(ctx, px, py, PI - this.player.ang, 11)
    // Scale and north.
    const span = [100, 200, 500, 1000, 2000].find((m) => m * zoom > 54) || 2000
    ctx.fillStyle = '#fff3d9'
    ctx.fillRect(16, height - 18, span * zoom, 3)
    outline(ctx, span >= 1000 ? span / 1000 + ' km' : span + ' m', 16 + (span * zoom) / 2, height - 25, '#fff3d9', 12)
    arrow(ctx, width - 22, 28, 0, 10, '#ffb7a0')
    outline(ctx, '北', width - 22, 54, '#fff3d9', 13)
  }
}

// ---- The labyrinth plan, filled in room by room ----
const rooms = { key: '鍵', treasure: '宝', spring: '泉', lantern: '灯', secret: '隠', goal: '封', arena: '呪', start: '口', spikes: '針', abyss: '奈' }
export function plan(ctx, w, land, { seen, clear }, { x = 0, y = 0, scale, turn = 0, here = true }) {
  const { p } = w
  const known = new Set(seen)
  const hint = new Set(land.links.flatMap((l) => (known.has(l.a) ? [l.b] : known.has(l.b) ? [l.a] : [])).filter((id) => !known.has(id) && land.rooms[id].kind !== 'secret'))
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(-turn)
  ctx.scale(scale, scale)
  ctx.translate(-p.x, -p.z)
  ctx.lineCap = 'butt'
  for (const l of land.links) {
    if (!known.has(l.a) && !known.has(l.b)) continue
    const a = land.rooms[l.a], b = land.rooms[l.b]
    if ((a.kind === 'secret' && !known.has(a.id)) || (b.kind === 'secret' && !known.has(b.id))) continue
    ctx.strokeStyle = known.has(l.a) && known.has(l.b) ? '#8f7fb8' : '#544a74'
    ctx.lineWidth = 4.4
    ctx.beginPath()
    ctx.moveTo(a.x, a.z)
    ctx.lineTo(b.x, b.z)
    ctx.stroke()
  }
  for (const r of land.rooms) {
    const on = known.has(r.id)
    if (!on && !hint.has(r.id)) continue
    ctx.fillStyle = on ? (here && r.id === w.crypt.room ? '#7c63c4' : '#4c3f78') : '#2a2444'
    ctx.strokeStyle = on ? '#d9c8ff' : '#6b5f92'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.rect(r.x - r.hx, r.z - r.hz, r.hx * 2, r.hz * 2)
    ctx.fill()
    ctx.stroke()
  }
  for (const g of land.gates) if (g.shut && !g.lid && known.has(g.room)) {
    ctx.fillStyle = g.lock ? '#ffc531' : '#ff5a70'
    ctx.fillRect(g.x - (g.along ? 1 : 2.8), g.z - (g.along ? 2.8 : 1), g.along ? 2 : 5.6, g.along ? 5.6 : 2)
  }
  for (const r of land.rooms) {
    const on = known.has(r.id)
    if (!on && !hint.has(r.id)) continue
    ctx.save()
    ctx.translate(r.x, r.z)
    ctx.rotate(turn)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `900 9px ${serif}`
    ctx.fillStyle = on ? '#fff0c9' : '#8d82b0'
    const text = on ? (clear.includes(r.id) && r.kind !== 'start' ? '済' : rooms[r.kind] || '') : '？'
    ctx.fillText(text, 0, 0.6)
    ctx.restore()
  }
  if (here) arrow(ctx, p.x, p.z, PI - p.ang, 4.6)
  ctx.restore()
}

// ---- The little round map in the corner ----
export function radar(canvas, w, delve) {
  const ctx = canvas.getContext('2d'), n = canvas.width, c = n / 2
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, n, n)
  if (w.crypt) {
    ctx.fillStyle = '#120d22'
    ctx.fillRect(0, 0, n, n)
    plan(ctx, w, delve.hall, delve.sheet, { x: c, y: c, scale: n / 104, turn: w.yaw })
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate(-w.yaw)
    ctx.fillStyle = '#ff6470'
    for (const e of w.enemies) if (e.hall !== undefined && !e.under && !e.hide) {
      ctx.beginPath()
      ctx.arc(((e.x - w.p.x) * n) / 104, ((e.z - w.p.z) * n) / 104, e.girth ? 9 : 5, 0, TAU)
      ctx.fill()
    }
    ctx.restore()
    return
  }
  const { land, p, yaw } = w, R = 330, s = c / R
  ctx.save()
  ctx.translate(c, c)
  ctx.rotate(-yaw)
  ctx.scale(s, s)
  ctx.translate(-p.x, -p.z)
  ctx.drawImage(relief(w), -land.halfX, -land.halfZ, land.halfX * 2, land.halfZ * 2)
  ctx.drawImage(fog(w), -land.halfX, -land.halfZ, land.halfX * 2, land.halfZ * 2)
  ctx.restore()
  const co = cos(yaw), si = sin(yaw)
  // Upright symbols; important ones stick to the rim when far away.
  const place = (q, rim = false) => {
    const dx = (q.x - p.x) * s, dz = (q.z - p.z) * s
    let u = dx * co + dz * si, v = dz * co - dx * si
    const l = hypot(u, v), edge = c - 17
    if (l > edge) {
      if (!rim) return null
      u *= edge / l
      v *= edge / l
    }
    return [c + u, c + v]
  }
  const each = (list, rim, draw) => {
    for (const q of list) {
      const at = place(q, rim)
      if (at) draw(...at, q)
    }
  }
  each(w.enemies.filter((e) => !e.hide && !e.under), false, (x, y, e) => {
    ctx.fillStyle = '#ff4f5c'
    ctx.beginPath()
    ctx.arc(x, y, e.elite ? 7 : 5, 0, TAU)
    ctx.fill()
  })
  each(land.sites.filter((q) => mapped(w, q) && q.kind !== 'treasure' && (!done(w, q.id) || q.kind === 'merchant')), false, (x, y, q) => stamp(ctx, x, y, q.kind, 13))
  each(land.checkpoints.map((q, i) => ({ x: q.x, z: q.z, on: w.lit.includes(i) })), false, (x, y, q) => fire(ctx, x, y, 12, q.on))
  each(land.sites.filter((q) => w.pins.includes(q.id) && !done(w, q.id)), true, (x, y) => pin(ctx, x, y + 8, 10))
  if (!w.open) each(w.drops.filter((q) => q.kind === 'jade'), true, (x, y) => comma(ctx, x, y, 11))
  else each([w.gate], true, (x, y) => torii(ctx, x, y, 14, '#4affdc'))
  if (w.waypoint) each([w.waypoint], true, (x, y) => {
    ctx.strokeStyle = '#ff5d7a'
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.arc(x, y, 11, 0, TAU)
    ctx.stroke()
  })
  arrow(ctx, c, c, PI - p.ang - yaw, 15)
}

// ---- A strip of horizon with everything worth walking towards ----
export function horizon(canvas, w) {
  const k = min(2, devicePixelRatio || 1), width = canvas.clientWidth, height = canvas.clientHeight
  if (!width) return
  if (canvas.width !== floor(width * k)) canvas.width = floor(width * k)
  if (canvas.height !== floor(height * k)) canvas.height = floor(height * k)
  const ctx = canvas.getContext('2d'), { p, yaw, land } = w
  ctx.setTransform(k, 0, 0, k, 0, 0)
  ctx.clearRect(0, 0, width, height)
  const mid = width / 2, view = 1.25, line = 11
  const wrap = (a) => a - TAU * Math.round(a / TAU)
  const fade = (x) => clamp((mid - Math.abs(x - mid)) / 34, 0, 1)
  for (let i = 0; i < 24; i++) {
    const a = wrap((i * TAU) / 24 - yaw)
    if (Math.abs(a) > view) continue
    const x = mid + (a / view) * mid
    ctx.globalAlpha = fade(x) * 0.8
    if (i % 6 === 0) outline(ctx, '北東南西'[i / 6], x, line + 5, i ? '#e9dfc6' : '#ff9a86', 13, 900)
    else {
      ctx.fillStyle = '#fff3d988'
      ctx.fillRect(x - 0.5, line - (i % 3 ? 2 : 4), 1.5, i % 3 ? 4 : 8)
    }
  }
  let focus = 0.12
  const put = (q, draw, label) => {
    const a = wrap(Math.atan2(q.x - p.x, p.z - q.z) - yaw)
    const x = mid + clamp(a / view, -1, 1) * (mid - 10)
    if (Math.abs(a) > view && !label) return
    const d = hypot(q.x - p.x, q.z - p.z)
    if (d < 6) return
    ctx.globalAlpha = Math.abs(a) > view ? 0.75 : label ? 1 : fade(x) * clamp(1.4 - d / 900, 0.45, 1)
    draw(x)
    // One caption at a time: the goal, or whatever is dead ahead.
    if (label) focus = 0
    if (label || Math.abs(a) < focus) outline(ctx, d >= 1000 ? (d / 1000).toFixed(1) + 'km' : ceil(d) + 'm', clamp(x, 20, width - 20), height - 3, label || '#fff3d9', 11, 800)
  }
  if (w.open) put(w.gate, (x) => torii(ctx, x, line, 9, '#4affdc'), '#7dffe4')
  else {
    const jades = w.drops.filter((q) => q.kind === 'jade').sort((a, b) => hypot(a.x - p.x, a.z - p.z) - hypot(b.x - p.x, b.z - p.z))
    jades.forEach((q, i) => put(q, (x) => comma(ctx, x, line, i ? 5 : 8), i || w.waypoint ? '' : '#ffe27a'))
  }
  if (w.waypoint) put(w.waypoint, (x) => {
    ctx.fillStyle = '#ff5d7a'
    ctx.strokeStyle = '#26101c'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(x, line + 10)
    ctx.lineTo(x - 7, line - 5)
    ctx.lineTo(x + 7, line - 5)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
  }, '#ff9db0')
  for (const s of land.sites) {
    if (!mapped(w, s) || done(w, s.id)) continue
    const d = hypot(s.x - p.x, s.z - p.z)
    if (s.kind === 'treasure') put(s, (x) => pin(ctx, x, line + 11, 7.5))
    else if (d < 820) put(s, (x) => stamp(ctx, x, line, s.kind, 8.5))
  }
  land.checkpoints.forEach((q, i) => !w.lit.includes(i) && hypot(q.x - p.x, q.z - p.z) < 900 && put(q, (x) => fire(ctx, x, line, 7, false)))
  ctx.globalAlpha = 1
}
