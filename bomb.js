// Earth bombs burst on the first wall, floor or ceiling. Moving foes don't
// intercept a throw meant to open a tunnel behind them.
import { ray } from './motion.js?v=7.0.0'
import { burst } from './shots.js?v=7.0.0'

export const RELOAD = 1.3
export const RADIUS = 3.25
const STEP = 1 / 60
const GRAVITY = 24
const SPEED = 14.6

const point = ({ x, y, z }) => ({ x, y, z })

function launch({ p, pitch, yaw }) {
  // Lift a level throw into an arc. The lift fades near either pole, so
  // looking straight down still puts the crater right under the ninja.
  const tilt = Math.min(1, Math.max(-1, pitch / 1.43))
  const angle = 0.58 * (1 - tilt * tilt) - tilt * Math.PI * 0.5
  const speed = SPEED * Math.cos(angle)
  return {
    x: p.x,
    y: p.y + 1.13,
    z: p.z,
    vx: speed * Math.sin(yaw),
    vy: SPEED * Math.sin(angle),
    vz: -speed * Math.cos(yaw),
    life: 1.4,
  }
}

// Preview and live flight share the same short, swept segments. Recheck the
// real field each tick because a rock can be destroyed during the flight.
function advance(land, q, dt) {
  while (dt > 1e-9 && q.life > 0) {
    const h = Math.min(STEP, dt, q.life)
    const dx = q.vx * h,
      dy = (q.vy - GRAVITY * h * 0.5) * h,
      dz = q.vz * h
    const hit = ray(land, q.x, q.y, q.z, dx, dy, dz, Math.hypot(dx, dy, dz))
    if (hit) {
      Object.assign(q, point(hit))
      q.life = 0
      break
    }
    q.x += dx
    q.y += dy
    q.z += dz
    q.vy -= GRAVITY * h
    q.life -= h
    if (q.life < 1e-9) q.life = 0
    dt -= h
  }
}

export function arc(run) {
  const q = launch(run.w)
  const points = [point(q)]
  while (q.life > 0) {
    advance(run.land, q, STEP)
    points.push(point(q))
  }
  return { points, target: points[points.length - 1], radius: RADIUS }
}

export function bombs(run, dt, fire) {
  const { w } = run
  const { p } = w
  // v4 saves predate bombs. A new island can also start without a list.
  w.bombs ??= []
  p.bombCd = Math.max(0, (p.bombCd || 0) - dt)
  if (p.bombCd < 1e-9) p.bombCd = 0
  // Relics can shorten the fuse and let up to three bombs share one reload.
  const wait = RELOAD * (run.s.fuse ?? 1)
  if (fire && p.bombCd <= wait * ((run.s.volleys ?? 1) - 1) + 1e-9) {
    w.bombs.push(launch(w))
    p.bombCd += wait
    p.ang = Math.PI - w.yaw
    run.emit('toss', p)
  }
  for (let i = w.bombs.length - 1; i >= 0; i--) {
    const q = w.bombs[i]
    advance(run.land, q, dt)
    if (q.life <= 0) {
      w.bombs.splice(i, 1)
      burst(run, point(q), RADIUS, run.s.atk)
    }
  }
}
