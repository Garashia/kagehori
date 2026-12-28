// Everything that travels or lands later: arrows, shells, homing fireflies,
// webs, and the marked circles that telegraph a strike from above.
import { safeShot } from './encounter.js?v=7.0.0'
import { ray } from './motion.js?v=7.0.0'

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
// Who a piercing shot has already met. Never saved: a reload may hit twice.
const met = new WeakMap()

// A blast that carves terrain. Bombs, shells, veins and dying yokai share it.
export function burst(run, center, r, power, { carve = true, harm = 0, fling = 17 } = {}) {
  if (carve) run.breakRock(center, center, r, 3)
  run.emit('boom', center, r)
  run.crush?.(center, r + 0.5, -1)
  for (const e of run.w.enemies) {
    if (e.hp <= 0) continue
    const dx = e.x - center.x,
      dy = e.y + (e.kind === 'boss' || e.girth ? 1.12 : 0.76) - center.y,
      dz = e.z - center.z
    const d = Math.max(0, Math.hypot(dx, dy, dz) - (e.girth || 0))
    const reach = r + (e.kind === 'boss' ? 0.9 : 0.48)
    if (d > reach || (d > r && ray(run.land, center.x, center.y, center.z, dx, dy, dz, d))) continue
    run.hurt(e, power * (2.25 - d / reach), false, true, 'boom')
    if (e.hp > 0) run.launch(e, center, fling - (4 * d) / reach)
  }
  if (harm && Math.hypot(run.w.p.x - center.x, run.w.p.y + 0.7 - center.y, run.w.p.z - center.z) < r) run.damage(harm)
}

// Queue a strike on a circle of ground. Hostile marks are always readable for
// at least half a second; friendly ones belong to named arms.
export function quake(run, at, { r = 2, delay = 0.6, power = 10, look = 'rock', hostile = false, fling = 0 }) {
  const w = run.w
  w.marks ??= []
  if (w.marks.length > 60) return
  w.marks.push({ x: at.x, y: at.y, z: at.z, r, t: delay, total: delay, power, look, hostile, fling })
}

export function land(run, dt) {
  const { marks, p, enemies } = run.w
  if (!marks?.length) return
  for (let i = marks.length - 1; i >= 0; i--) {
    const m = marks[i]
    m.t -= dt
    if (m.t > 0) continue
    marks.splice(i, 1)
    run.emit('impact', m, m.r, m.look)
    if (m.hostile) {
      if (Math.hypot(p.x - m.x, p.z - m.z) < m.r && Math.abs(p.y - m.y) < 2.4) {
        run.damage(m.power)
        if (m.look === 'web') p.slow = 1.6
      }
      continue
    }
    run.crush?.(m, m.r, -1)
    for (const e of enemies) {
      if (e.hp <= 0 || Math.hypot(e.x - m.x, e.z - m.z) > m.r + (e.girth || 0.3) || Math.abs(e.y - m.y) > 3) continue
      run.hurt(e, m.power, false, m.look === 'rock' || m.look === 'fire')
      if (m.fling && e.hp > 0) run.launch(e, m, m.fling)
    }
  }
}

function split(run, q) {
  for (let i = 0; i < q.split; i++) {
    const a = (i * Math.PI * 2) / q.split + 0.5
    run.w.shots.push({
      x: q.x, y: q.y + 0.5, z: q.z, vx: Math.cos(a) * 6.5, vy: 8, vz: Math.sin(a) * 6.5, drop: 20,
      friendly: true, heavy: true, power: q.power * 0.45, boom: 1.9, life: 1.1, look: 'shell',
    })
  }
}

export function glide(run, dt) {
  const { shots, enemies, p } = run.w
  for (let j = shots.length - 1; j >= 0; j--) {
    const q = shots[j]
    q.life -= dt
    if (q.homing) {
      let best = null, bd = 13
      for (const e of q.friendly ? enemies : [p]) {
        if (e.hp <= 0 || e.hide || e.under) continue
        const d = gap(e, q)
        if (d < bd) { bd = d; best = e }
      }
      if (best) {
        const speed = Math.hypot(q.vx, q.vy, q.vz)
        const ty = best.y + (best.girth ? 1.2 : 0.75)
        const k = Math.min(1, dt * q.homing)
        const l = Math.hypot(best.x - q.x, ty - q.y, best.z - q.z) || 1
        q.vx += (((best.x - q.x) / l) * speed - q.vx) * k
        q.vy += (((ty - q.y) / l) * speed - q.vy) * k
        q.vz += (((best.z - q.z) / l) * speed - q.vz) * k
      }
    }
    if (q.drop) q.vy -= q.drop * dt
    q.x += q.vx * dt
    q.y += q.vy * dt
    q.z += q.vz * dt
    const blocked = run.land.get(q.x, q.y, q.z)
    if (blocked || q.life <= 0 || !safeShot(run, q)) {
      shots.splice(j, 1)
      if (q.boom && (blocked || q.life <= 0)) {
        burst(run, { x: q.x, y: q.y, z: q.z }, q.boom, q.power * 0.55)
        if (q.split) split(run, q)
      }
      continue
    }
    const contact = (e) =>
      Math.hypot(e.x - q.x, Math.max(0, Math.abs(e.y + (e.girth ? 1.3 : 0.75) - q.y) - (e.girth ? 1 : 0)), e.z - q.z) <
      (e.girth ? e.girth + 0.3 : e.kind === 'boss' ? 1.15 : 0.81) + (q.wide || 0) * 0.6
    if (!q.friendly) {
      if (contact(p)) {
        const before = p.hp
        run.damage(q.power)
        if (q.look === 'web' && p.hp < before) p.slow = 1.6
        shots.splice(j, 1)
      }
      continue
    }
    if (run.crush?.(q, 0.9, -1) && !q.pierce && !q.boom) {
      shots.splice(j, 1)
      continue
    }
    const seen = met.get(q)
    const e = enemies.find((e) => e.hp > 0 && !e.under && !seen?.has(e) && contact(e))
    if (!e) continue
    if (q.boom) {
      shots.splice(j, 1)
      burst(run, { x: q.x, y: q.y, z: q.z }, q.boom, q.power * 0.55)
      if (q.split) split(run, q)
      continue
    }
    run.hurt(e, q.power, false, !!(q.shard || q.heavy))
    if (q.frost) run.freeze(e, q.frost)
    if (q.fling && e.hp > 0) run.launch(e, p, q.fling)
    if (q.pierce) {
      if (seen) seen.add(e)
      else met.set(q, new Set([e]))
    } else shots.splice(j, 1)
  }
}
