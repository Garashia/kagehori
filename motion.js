// Positive density is rock, negative density is air. All coordinates are in metres.
// Along a vertical line the trilinear field is piecewise linear. Visiting its knots
// gives an exact surface even for a thin shelf, without a per-frame mesh raycast.
import { STEP, HALF_X, HALF_Z, BOTTOM, TOP } from './world.js?v=7.0.0'
const SPACING = STEP
const WALKABLE = 0.56
const height = (q) => (q.kind === 'boss' ? 2.24 : 1.52)
const clamp = (x, a, b) => Math.max(a, Math.min(x, b))

export function floorAt(terrain, x, z, from) {
  const hx = terrain.halfX ?? HALF_X
  const hz = terrain.halfZ ?? HALF_Z
  const bot = terrain.bottom ?? BOTTOM
  const top = terrain.top ?? TOP
  const qFrom = from ?? top - 0.1
  if (Math.abs(x) > hx || Math.abs(z) > hz || qFrom < bot) return bot - 1
  // The analytic surface query sees the entire radius of a cut, including
  // its rim. Keep the downward scan for probes that start below a roof.
  if (terrain.macroInfo && qFrom >= terrain.macroInfo(x, z).h) return terrain.surface(x, z, qFrom)
  let hi = Math.min(qFrom, top),
    upper = terrain.sample(x, hi, z)
  if (Math.abs(upper) < 1e-7) upper = 0
  for (let cy = hi - SPACING; cy >= bot; cy -= SPACING) {
    const lower = terrain.sample(x, cy, z)
    if (upper <= 0 && lower > 0) return hi + ((hi - cy) * upper) / (lower - upper)
    hi = cy
    upper = lower
  }
  return bot - 1
}

// Bounded steps near edited or noisy terrain avoid relying on a perfect SDF.
// Refine a sign change only when the caller needs the point, not for visibility.
function trace(t, x, y, z, dx, dy, dz, limit, precise) {
  let a = 0,
    fa = t.sample(x, y, z)
  if (fa > 0) return 0
  while (a < limit) {
    const b = Math.min(limit, a + clamp(-fa * 0.56, 0.032, 0.29))
    const fb = t.sample(x + b * dx, y + b * dy, z + b * dz)
    if (fb > 0 || (fb === 0 && fa < 0)) {
      if (!precise || fb === 0) return b
      let hi = b,
        fhi = fb
      for (let j = 0; j < 10; j++) {
        const mid = (a + hi) * 0.5,
          f = t.sample(x + mid * dx, y + mid * dy, z + mid * dz)
        if (f > 0) {
          hi = mid
          fhi = f
        } else {
          a = mid
          fa = f
        }
      }
      return a - (fa * (hi - a)) / (fhi - fa)
    }
    if (b === a) break
    a = b
    fa = fb
  }
  return -1
}

export function ray(t, x, y, z, dx, dy, dz, limit) {
  const l = Math.hypot(dx, dy, dz)
  if (!(limit >= 0) || !Number.isFinite(limit) || !l || !Number.isFinite(l)) return null
  dx /= l
  dy /= l
  dz /= l
  const dist = trace(t, x, y, z, dx, dy, dz, limit, true)
  if (dist < 0) return null
  return { x: x + dx * dist, y: y + dy * dist, z: z + dz * dist, dist }
}

export function clear(t, a, b) {
  const y = a.y + height(a) * 0.54
  const dx = b.x - a.x,
    dy = b.y + height(b) * 0.54 - y,
    dz = b.z - a.z
  const length = Math.hypot(dx, dy, dz)
  if (length === 0) return t.sample(a.x, y, a.z) <= 0
  return trace(t, a.x, y, a.z, dx / length, dy / length, dz / length, length, false) < 0
}

function approach(v, target, dv) {
  return v + clamp(target - v, -dv, dv)
}

// Reused scratch contact. The normal is the *negative* density gradient.
// Check the capsule skin as well as its axis: near a carved join or a slope,
// the field at the centre alone can substantially misestimate penetration.
const hit = { x: 0, y: 0, z: 0, depth: 0 }
function contact(t, x, y, z, r, reach) {
  const center = t.sample(x, y, z)
  if (center < -(r + reach) * 3.2) return false
  const h = 0.075
  const gx = t.sample(x - h, y, z) - t.sample(x + h, y, z)
  const gy = t.sample(x, y - h, z) - t.sample(x, y + h, z)
  const gz = t.sample(x, y, z - h) - t.sample(x, y, z + h)
  const length = Math.sqrt(gx * gx + gy * gy + gz * gz)
  if (length < 1e-7) return false
  const nx = gx / length,
    ny = gy / length,
    nz = gz / length
  const a = x - r * nx,
    b = y - r * ny,
    c = z - r * nz
  const skin = t.sample(a, b, c)
  const gain = clamp((skin - center) / r, 0.32, 3.2)
  let depth = skin / gain
  if (depth < -reach) return false
  if (Math.abs(depth) > 0.004) {
    const after = t.sample(a + depth * nx, b + depth * ny, c + depth * nz)
    if (Math.abs(skin - after) > 0.001) depth *= clamp(skin / (skin - after), 0.55, 1.5)
  }
  hit.x = nx
  hit.y = ny
  hit.z = nz
  hit.depth = depth
  return true
}

function takeoff(q, speed) {
  q.vy = speed
  q.grounded = q.climbing = false
  q.coyote = q.jumpBuffer = 0
}

// Sample four overlapping balls along the vertical capsule. Project walkable
// contacts vertically so standing on a slope never creates downhill drift.
// Steeper contacts remove only the velocity pointing into the rock.
function solve(t, q, r, h, snap) {
  const span = (h - 2 * r) / 3
  let grounded = false
  for (let pass = 0; pass < 3; pass++) {
    let displaced = false
    for (let i = 0; i < 4; i++) {
      const probe = i === 0 && q.vy <= 0 ? snap : 0
      if (!contact(t, q.x, q.y + r + i * span, q.z, r, probe)) continue
      const { x: nx, y: ny, z: nz, depth } = hit
      if (ny >= WALKABLE && i === 0) {
        if (depth < -0.001 && q.vy > 0) continue
        const rise = clamp(depth / ny, -snap, 0.31)
        q.y += rise
        if (q.vy <= 0) {
          q.vy = 0
          grounded = true
        }
        continue
      }
      if (depth < 0.00001) continue
      const amount = Math.min(0.28, depth)
      if (ny < -0.64) {
        q.y += amount / ny
        if (q.vy > 0) q.vy = 0
      } else if (ny > -0.36 && ny < WALKABLE) {
        // Horizontal resolution lets a climbing player round rough vertical walls.
        const inv = 1 / (nx * nx + nz * nz)
        q.x += nx * amount * inv
        q.z += nz * amount * inv
        const into = Math.min(0, q.vx * nx + q.vz * nz) * inv
        q.vx -= nx * into
        q.vz -= nz * into
      } else {
        q.x += amount * nx
        q.y += amount * ny
        q.z += amount * nz
        const into = Math.min(0, q.vx * nx + q.vy * ny + q.vz * nz)
        q.vx -= nx * into
        q.vy -= ny * into
        q.vz -= nz * into
      }
      displaced = true
    }
    if (!displaced) break
  }
  // Both a wall and a horizontal surface can be equally close to the lower
  // sphere. At such a seam, also test directly beneath the feet.
  if (!grounded && q.vy <= 0) {
    const foot = t.sample(q.x, q.y, q.z)
    if (foot >= -0.015 && foot < 0.22 && t.sample(q.x, q.y - 0.05, q.z) > foot + 0.015) {
      const above = t.sample(q.x, q.y + 0.09, q.z)
      q.y += clamp((0.09 * foot) / Math.max(0.045, foot - above), -0.015, 0.22)
      grounded = true
      q.vy = 0
    }
  }
  // A sharp ceiling seam can point the top sphere's gradient sideways.
  if (!grounded && q.vy >= 0) {
    const top = q.y + h,
      head = t.sample(q.x, top, q.z)
    if (head > 0) {
      const below = t.sample(q.x, top - r, q.z)
      if (below < 0) {
        q.y -= (r * head) / (head - below)
        q.vy = 0
      }
    }
  }
  q.grounded = grounded
}

function grip(t, q, dx, dz, r, h) {
  const speed = Math.hypot(dx, dz)
  if (speed < 0.1 || q.wallKick > 0 || speed > 10) return false
  for (let i = 0; i < 3; i++) {
    const y = q.y + r + (h - 2 * r) * ((i + 1) % 3) * 0.5
    // Overlap the walking threshold so a steepening hill cannot stall the
    // player right at the transition from walking to gripping.
    if (
      contact(t, q.x, y, q.z, r, 0.09) &&
      hit.y < WALKABLE + 0.05 &&
      hit.y > -0.4 &&
      dx * hit.x + dz * hit.z < -0.28 * speed
    )
      return true
  }
  return false
}

/**
 * Advance one tick. q stores the feet, world velocities and serializable timers.
 * dx,dz are desired world velocities; jump is a pressed edge, not a held state.
 * The result reports an actual takeoff, including a buffered jump on landing.
 */
export function moveBody(t, q, dt, dx, dz, jump = false, hero = false) {
  const boss = q.kind === 'boss',
    r = boss ? 0.59 : 0.33,
    h = height(q)
  q.vx ??= 0
  q.vy ??= 0
  q.vz ??= 0
  q.wallKick = Math.max(0, (q.wallKick || 0) - dt)
  q.jumpBuffer = jump ? 0.12 : Math.max(0, (q.jumpBuffer || 0) - dt)
  q.stepLift = 0
  if (q.grounded === undefined) solve(t, q, r, h, 0.025)
  if (q.grounded && q.vy > 0) q.grounded = false
  q.coyote = q.grounded ? 0.105 : Math.max(0, (q.coyote || 0) - dt)
  if (q.grounded || q.doubleReady === undefined) q.doubleReady = true

  const wall = hero && grip(t, q, dx, dz, r, h)
  const dash = dx * dx + dz * dz > 100
  if (dash || q.vx * q.vx + q.vz * q.vz > 100) {
    q.vx = dx
    q.vz = dz
    q.wallKick = 0
  } else if (!q.wallKick) {
    const gain = (q.grounded ? 88 : 56) * dt
    q.vx = approach(q.vx, dx, gain)
    q.vz = approach(q.vz, dz, gain)
  }
  let jumped = false
  if (q.jumpBuffer > 0) {
    if (q.coyote > 0) {
      takeoff(q, 12)
      jumped = true
    } else if (wall) {
      const s = 3.6 / Math.hypot(hit.x, hit.z)
      q.vx = hit.x * s
      q.vz = hit.z * s
      q.wallKick = 0.06
      q.doubleReady = true
      takeoff(q, 12)
      jumped = true
    } else if (hero && q.doubleReady) {
      q.doubleReady = false
      takeoff(q, 11.5)
      jumped = true
    }
  }

  const wasClimbing = q.climbing
  q.climbing = !!wall && !jumped
  q.vy = Math.max(-32, q.vy - 30 * dt)
  if (q.climbing) {
    q.vy = Math.max(2.3, q.vy)
    q.doubleReady = true
  } else if (wasClimbing && !jumped && dx * dx + dz * dz > 0.4 && q.vy > 0) {
    // Carry the last part of a climb over a rounded lip.
    q.vy = Math.max(q.vy, 4.6)
  }
  const n = Math.max(1, Math.ceil((Math.max(Math.hypot(q.vx, q.vz), Math.abs(q.vy)) * dt) / 0.16))
  const sub = dt / n
  for (let i = 0; i < n; i++) {
    const snap =
      q.grounded && q.vy <= 0 ? Math.min(0.26, 0.025 + Math.hypot(q.vx, q.vz) * sub * 1.55) : 0.002
    q.x += q.vx * sub
    q.y += q.vy * sub
    q.z += q.vz * sub
    solve(t, q, r, h, snap)
  }
  if (q.grounded) {
    q.doubleReady = true
    q.climbing = false
    if (q.jumpBuffer > 0) {
      takeoff(q, 12)
      return true
    }
  }
  return jumped
}
