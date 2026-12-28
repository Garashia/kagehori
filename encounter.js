// Only what the player can see in front of the ninja gets to pursue.
// Camera yaw is independent of the direction of a slash, strafe or backstep.
import { clear } from './motion.js?v=7.0.0'
import { kinds } from './bestiary.js?v=7.0.0'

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
  return e.kind === 'boss' ? 3.35 : e.kind === 'oni' && e.elite && w.d > 3 ? 2.05 : (kinds[e.kind]?.reach ?? 1.66)
}

export function cancel(e) {
  e.front = false
  e.seen = e.queue = e.alert = e.wind = e.walk = 0
  e.echo = null
  e.vx = e.vz = 0
  e.jumpBuffer = 0
}

// Give at most two visible foes room to close in; only one can telegraph
// or release an attack. A real crowd may send up to four, and two attackers
// once the ninja has left the first realm. The waiting time breaks ties.
export function direct(run, dt) {
  const w = run.w,
    p = w.p
  w.rest = Math.max(0, (w.rest || 0) - dt)
  const list = []
  let busy = 0,
    crowd = 0
  const near = w.enemies.reduce((n, e) => n + (e.front && e.hp > 0 && !e.girth), 0)
  const limit = near >= 6 && w.d > 1 ? 2 : 1
  for (const e of w.enemies) {
    if (e.kind === 'lord') continue
    e.advance = false
    const x = e.x - p.x,
      z = e.z - p.z,
      boss = e.kind === 'boss',
      far = boss ? 26 : (kinds[e.kind]?.sight ?? 15)
    if (Math.abs(x) > far || Math.abs(z) > far) {
      if (e.front || e.wind) cancel(e)
      continue
    }
    const d = Math.hypot(x, z, e.y - p.y)
    if (
      e.hp <= 0 ||
      e.flight ||
      e.hide ||
      e.down > 0 ||
      e.doze > 0 ||
      d > far ||
      !visible(run, e)
    ) {
      cancel(e)
      continue
    }
    e.front = true
    e.seen = Math.min(1, (e.seen || 0) + dt)
    crowd++
    if (e.stun > 0) continue
    if (e.rush) {
      e.advance = true
      busy++
      continue
    }
    if (e.wind > 0 || e.echo) {
      if (busy >= limit) {
        e.echo = null
        e.wind = 0
        e.seen = 0
        continue
      }
      busy++
    }
    if (e.seen < 0.28 && !e.wind && !e.echo) continue
    const ready = d < reach(w, e) && e.cd <= dt
    e.queue = ready ? Math.min(4, (e.queue || 0) + dt) : 0
    const offset = Math.abs(Math.cos(w.yaw) * x + Math.sin(w.yaw) * z)
    const priority =
      (e.wind > 0 || e.echo ? 100 : 0) +
      (ready ? 10 : 0) +
      (boss ? 3 : 0) +
      e.queue * 2 -
      d * 0.36 -
      offset * 0.52
    list.push({ e, priority, ready })
  }
  list.sort((a, b) => b.priority - a.priority)
  const room = crowd < 4 ? 2 : crowd < 6 ? 3 : 4
  for (const { e } of list.slice(0, room)) e.advance = true
  const free = busy < limit && !w.rest
  const next = free ? list.filter((q) => q.ready && !q.e.wind).slice(0, limit - busy) : []
  run.attacker = next[0]?.e ?? null
  run.second = next[1]?.e ?? null
}

// Guard the direction of projectiles both at launch and during flight.
// Missing origins from older saves are judged by the projectile itself.
export function safeShot(run, q) {
  if (q.friendly || q.wild) return true
  if (!ahead(run.w, q)) return false
  if (q.origin && !visible(run, q.origin)) return false
  return !run.inFrame || run.inFrame(q, 0)
}
