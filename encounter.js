// Only what the player can see in front of the ninja gets to pursue.
// Camera yaw is independent of the direction of a slash, strafe or backstep.
import { clear } from './motion.js?v=6.0.1'

export function ahead(w, q) {
  const x = q.x - w.p.x,
    z = q.z - w.p.z,
    s = Math.sin(w.yaw),
    c = Math.cos(w.yaw)
  const depth = s * x - c * z
  return depth > 0.02 && Math.abs(c * x + s * z) <= depth
}

export function visible(run, e) {
  return ahead(run.w, e) && (!run.inFrame || run.inFrame(e)) && clear(run.land, run.w.p, e)
}

export function reach(w, e) {
  return e.kind === 'boss' ? 3.35 : e.kind === 'mushroom' ? 8 : e.elite && w.d > 3 ? 2.05 : 1.66
}

export function cancel(e) {
  e.front = false
  e.seen = e.queue = e.alert = e.wind = e.walk = 0
  e.echo = null
  e.vx = e.vz = 0
  e.jumpBuffer = 0
}

// Give at most two visible foes room to close in; only one can telegraph
// or release an attack. The waiting time breaks ties across repeated turns.
export function direct(run, dt) {
  const w = run.w,
    p = w.p
  w.rest = Math.max(0, (w.rest || 0) - dt)
  const list = []
  let busy = false
  for (const e of w.enemies) {
    e.advance = false
    const x = e.x - p.x,
      z = e.z - p.z,
      d = Math.hypot(x, z, e.y - p.y)
    if (
      e.hp <= 0 ||
      e.flight ||
      d > (e.kind === 'boss' ? 22 : e.kind === 'bat' ? 12 : 10) ||
      !visible(run, e)
    ) {
      cancel(e)
      continue
    }
    e.front = true
    e.seen = Math.min(1, (e.seen || 0) + dt)
    if (e.stun > 0) continue
    if (e.wind > 0 || e.echo) {
      if (busy) {
        e.echo = null
        e.wind = 0
        e.seen = 0
        continue
      }
      busy = true
    }
    if (e.seen < 0.28 && !e.wind && !e.echo) continue
    const ready = d < reach(w, e) && e.cd <= dt
    e.queue = ready ? Math.min(4, (e.queue || 0) + dt) : 0
    const offset = Math.abs(Math.cos(w.yaw) * x + Math.sin(w.yaw) * z)
    const priority =
      (e.wind > 0 || e.echo ? 100 : 0) +
      (ready ? 10 : 0) +
      (e.kind === 'boss' ? 3 : 0) +
      e.queue * 2 -
      d * 0.36 -
      offset * 0.52
    list.push({ e, priority, ready })
  }
  list.sort((a, b) => b.priority - a.priority)
  for (const { e } of list.slice(0, 2)) e.advance = true
  run.attacker = !busy && !w.rest && list[0]?.ready ? list[0].e : null
}

// Guard the direction of projectiles both at launch and during flight.
// Missing origins from older saves are judged by the projectile itself.
export function safeShot(run, q) {
  if (q.friendly) return true
  if (!ahead(run.w, q)) return false
  if (q.origin && !visible(run, q.origin)) return false
  return !run.inFrame || run.inFrame(q, 0)
}
