// Camera-space guidance for bombs and enemies. All guides are projected from
// game positions, so changing the aspect ratio never changes a throw.
import { arc } from './bomb.js?v=6.0.1'
import { ray } from './motion.js?v=6.0.1'

const tau = 2 * Math.PI
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))
const tint = '#ffce52'

// A foe must fit in the useful part of the display as well as in the
// horizontal cone. Stop the visibility ray at the underground cutaway.
export function inFrame(view, q, h = q.kind === 'boss' ? 1.4 : 0.96) {
  const [x, y] = view.project(q, h)
  if (x < innerWidth * 0.06 || x > innerWidth * 0.94 || y < innerHeight * 0.13 || y > innerHeight * 0.88)
    return false
  const cam = view.camera.position,
    dx = cam.x - q.x,
    dy = cam.y - q.y - h,
    dz = cam.z - q.z
  const m = view.camera.matrixWorld.elements
  const distance = Math.hypot(dx, dy, dz)
  const depth = m[8] * dx + m[9] * dy + m[10] * dz
  const limit = distance * (1 - (view.lens.value || 0) / Math.max(0.01, depth)) - 0.06
  return limit <= 0 || !ray(view.w.land, q.x, q.y + h, q.z, dx, dy, dz, limit)
}

function stroke(c, color, size) {
  c.lineWidth = size + 3
  c.strokeStyle = '#1d0c18ce'
  c.stroke()
  c.lineWidth = size
  c.strokeStyle = color
  c.stroke()
}
function disc(c, x, y, r, fill) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = fill
  c.fill()
}
function enemy(c, view, e, top) {
  let [x, y] = view.project(e, e.kind === 'boss' ? 2.86 : e.elite ? 2.18 : 1.76)
  if (x < 0 || x > innerWidth) return
  const h = innerHeight,
    w = innerWidth
  const charging = e.wind > 0 || !!e.echo
  const size = clamp(Math.min(h / 48, w / 34), 10, 16)
  y = clamp(y - 5, top + (charging ? size * 1.6 : 0), h * 0.83)
  c.save()
  c.translate(Math.round(x), Math.round(y))
  c.lineJoin = 'round'
  c.lineCap = 'round'
  if (e.kind !== 'boss' && (e.hp < e.max || e.front)) {
    const width = size * 3.1
    c.fillStyle = '#150d21'
    c.fillRect(-width * 0.5 - 1, -2, width + 2, 6)
    c.fillStyle = e.elite ? '#ecadff' : '#ff664b'
    c.fillRect(-width * 0.5, 0, (width * e.hp) / e.max, 2.5)
  }
  if (charging) {
    const t = e.echo ? 1 : clamp(1 - e.wind / e.duration, 0, 1)
    const r = size * (1.05 + 0.24 * t)
    c.translate(0, -r - 7)
    disc(c, 0, 0, r + 2, '#1a0e20')
    disc(c, 0, 0, r - 1, t > 0.68 ? '#db162f' : '#b53719')
    c.beginPath()
    c.arc(0, 0, r, -tau / 4, tau * (t - 0.25))
    c.lineWidth = 3
    c.strokeStyle = t > 0.68 ? '#fff7cf' : tint
    c.stroke()
    c.fillStyle = '#fffce4'
    c.font = '1000 ' + Math.round(r * 1.65) + 'px system-ui'
    c.textAlign = 'center'
    c.fillText('!', 0, r * 0.56)
  } else {
    c.scale(size / 12, size / 12)
    c.beginPath()
    c.moveTo(-6, -12)
    c.lineTo(0, -7)
    c.lineTo(6, -12)
    stroke(c, e.elite ? '#f6b3ff' : '#ff664b', 3)
  }
  c.restore()
}

function prediction(c, view, run) {
  const { points, target, radius } = arc(run),
    { p, time } = run.w
  const w = innerWidth,
    h = innerHeight
  const last = view.project(target, 0)
  let [x, y] = last
  const color = p.bombCd > 0 ? '#e7ecef' : tint
  const distance = Math.hypot(target.x - p.x, target.y - p.y - 1.13, target.z - p.z)
  const scale = clamp(Math.min(w, h) / 470, 0.83, 1.2)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  // Only show a sliver of the blast sphere on a wall or floor. A reticle and
  // range tag still work when the entire blast zone would fill the viewport.
  const offset = Math.min(1, radius / Math.max(1, distance))
  if (x >= 0 && y > 0 && x < w && y < h) {
    const r = clamp(h * offset * 0.19, 24, Math.min(w, h) * 0.18)
    const halo = c.createRadialGradient(x, y, 2, x, y, r)
    halo.addColorStop(0, '#ffcc5622')
    halo.addColorStop(1, '#ff8b262e')
    disc(c, x, y, r, halo)
    c.strokeStyle = '#fff7b49a'
    c.lineWidth = 1.5
    c.stroke()
  }
  // Evenly spaced luminous dots follow the actual simulated arc.
  let prev = null,
    accum = (time * 32) % (11 * scale)
  const hand = view.handPoint()
  const start = view.project(points[0], 0)
  for (const [i, q] of points.entries()) {
    const xy = view.project(q, 0)
    // Blend the first few dots from the visible hand to the simulated path.
    if (hand && hand[0] >= 0 && start[0] >= 0) {
      const mix = Math.max(0, 1 - i / Math.min(points.length - 1, 12)) ** 2
      xy[0] += mix * (hand[0] - start[0])
      xy[1] += mix * (hand[1] - start[1])
    }
    if (prev && prev[0] !== -1000 && xy[0] !== -1000) {
      const u = xy[0] - prev[0],
        v = xy[1] - prev[1],
        d = Math.hypot(u, v)
      if (d > 0.01 && d < 2 * h) {
        for (; accum < d; accum += 11 * scale) {
          const px = prev[0] + (u * accum) / d,
            py = prev[1] + (v * accum) / d
          disc(c, px, py, 3.8 * scale, '#281529db')
          disc(c, px, py, 2.45 * scale, '#fff1ac')
        }
        accum -= d
      }
    }
    prev = xy
  }
  x = clamp(x, 40, w - 40)
  y = clamp(y, 65, h - 60)
  c.translate(x, y)
  c.scale(scale, scale)
  c.beginPath()
  c.arc(0, 0, 13, 0, tau)
  for (let i = 0; i < 4; i++) {
    c.rotate(tau / 4)
    c.moveTo(0, -8)
    c.lineTo(0, -20)
  }
  stroke(c, color, 2.8)
  disc(c, 0, 0, 3.5, '#fff')
  c.font = 'bold 13px system-ui'
  c.textAlign = 'center'
  c.fillStyle = '#20152aef'
  c.beginPath()
  c.roundRect(-28, 25, 56, 21, 7)
  c.fill()
  c.fillStyle = '#ffe9a8'
  c.fillText(distance.toFixed(1) + ' m', 0, 40)
  c.restore()
}

export function guides(c, view, run) {
  const { p, enemies } = run.w
  const top = innerHeight < 500 ? 58 : innerWidth < 620 ? 72 : 87
  const visible = enemies.filter((e) => e.front && e.hp > 0 && !e.flight && inFrame(view, e))
  const priority = (e) =>
    (e.wind > 0 || e.echo ? -100 : 0) + (e.advance ? -30 : 0) + Math.hypot(e.x - p.x, e.z - p.z, e.y - p.y)
  const targets = visible.sort((a, b) => priority(a) - priority(b)).slice(0, 3)
  for (const e of targets) if (!e.wind && !e.echo) enemy(c, view, e, top)
  if (view.aimBomb) prediction(c, view, run)
  for (const e of targets) if (e.wind > 0 || e.echo) enemy(c, view, e, top)
}
