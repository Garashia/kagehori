// Bodies are axis-aligned, measured from the feet. Integer planes are voxel boundaries.
// The small inset lets a body touch a face without colliding with its neighbours.
const EPS = 1e-7
const radius = (q) => (q.kind === 'boss' ? 0.59 : 0.33)
const height = (q) => (q.kind === 'boss' ? 2.24 : 1.52)

function blocked(t, x, y, z, r, h) {
  const x1 = Math.floor(x + r - EPS),
    y1 = Math.floor(y + h - EPS),
    z1 = Math.floor(z + r - EPS)
  const x0 = Math.floor(x - r + EPS),
    y0 = Math.floor(y + EPS),
    z0 = Math.floor(z - r + EPS)
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) for (let k = z0; k <= z1; k++) if (t.get(i, j, k)) return true
  return false
}

function approach(v, target, change) {
  return v + Math.max(-change, Math.min(change, target - v))
}

// Contact only counts as climbing when pressing into a wall. A sliver of clearance
// at the sole keeps the upper corner of a ledge from acting as a vertical wall.
function wall(t, q, dx, dz, r, h) {
  if (Math.abs(dx) > 0.05 && blocked(t, q.x + Math.sign(dx) * 0.045, q.y + 0.045, q.z, r, h - 0.045))
    return Math.sign(dx)
  if (Math.abs(dz) > 0.05 && blocked(t, q.x, q.y + 0.045, q.z + Math.sign(dz) * 0.045, r, h - 0.045))
    return 2 * Math.sign(dz)
  return 0
}

function takeoff(q, speed) {
  q.vy = speed
  q.grounded = q.climbing = false
  q.coyote = q.jumpBuffer = 0
}

function slide(t, q, isX, amount, canStep, r, h) {
  if (!amount) return false
  const x = q.x + (isX ? amount : 0),
    z = q.z + (isX ? 0 : amount)
  if (!blocked(t, x, q.y, z, r, h)) {
    q.x = x
    q.z = z
    return false
  }
  // Check the lift at both ends, so we cannot walk through an overhang.
  if (canStep && !blocked(t, q.x, q.y + 1, q.z, r, h) && !blocked(t, x, q.y + 1, z, r, h)) {
    q.y += 1
    q.x = x
    q.z = z
    q.stepLift = Math.min(1.15, q.stepLift + 1)
    return true
  }
  const pos = isX ? x : z
  const edge = amount > 0 ? Math.floor(pos + r - EPS) - r : Math.floor(pos - r + EPS) + 1 + r
  if (isX) {
    q.x = edge
    q.vx = 0
  } else {
    q.z = edge
    q.vz = 0
  }
  return false
}

/**
 * Integrate one fixed tick. dx,dz are target world velocities, jump is an edge.
 * q is plain saveable data. Subtract the optional q.stepLift from the rendered
 * height to soften stair motion without changing the physics or ground contact.
 */
export function moveBody(terrain, q, dt, dx, dz, jump = false, hero = false) {
  const r = radius(q),
    h = height(q)
  q.vx ??= 0
  q.vy ??= 0
  q.vz ??= 0
  q.stepLift = Math.max(0, (q.stepLift || 0) - dt * 9)
  q.wallKick = Math.max(0, (q.wallKick || 0) - dt)
  q.jumpBuffer = jump ? 0.12 : Math.max(0, (q.jumpBuffer || 0) - dt)
  q.grounded = q.vy <= 0 && blocked(terrain, q.x, q.y - 1e-5, q.z, r, h)
  q.coyote = q.grounded ? 0.105 : Math.max(0, (q.coyote || 0) - dt)
  if (q.grounded || q.doubleReady === undefined) q.doubleReady = true

  const side = hero && !q.grounded ? wall(terrain, q, dx, dz, r, h) : 0
  const dash = Math.hypot(dx, dz) > 10
  if (dash || Math.hypot(q.vx, q.vz) > 10) {
    // A dash starts and stops at its requested speed without a long braking tail.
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
    } else if (side) {
      // The short kick leaves enough air control to turn back to the same wall.
      if (Math.abs(side) === 1) q.vx = -side * 3.6
      else q.vz = -Math.sign(side) * 3.6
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

  q.climbing = !!side && !jumped && !dash
  q.vy = Math.max(q.climbing ? -3.2 : -32, q.vy - 30 * dt)
  const count = Math.max(
    1,
    Math.ceil((Math.max(Math.abs(q.vx), Math.abs(q.vy), Math.abs(q.vz)) * dt) / 0.42),
  )
  const sub = dt / count
  let stepped = false
  for (let i = 0; i < count; i++) {
    const firstX = Math.abs(q.vx) >= Math.abs(q.vz)
    if (slide(terrain, q, firstX, (firstX ? q.vx : q.vz) * sub, q.grounded && !stepped, r, h))
      stepped = true
    if (slide(terrain, q, !firstX, (firstX ? q.vz : q.vx) * sub, q.grounded && !stepped, r, h))
      stepped = true
    if (q.vy === 0) {
      q.grounded = blocked(terrain, q.x, q.y - 1e-5, q.z, r, h)
      continue
    }
    const y = q.y + q.vy * sub
    q.grounded = false
    // A tick can end exactly at a face (within roundoff). Include that
    // endpoint when testing this motion so grounded is set on impact.
    if (!blocked(terrain, q.x, y + Math.sign(q.vy) * 2 * EPS, q.z, r, h)) q.y = y
    else if (q.vy < 0) {
      q.y = Math.floor(y - EPS) + 1
      q.grounded = true
      q.climbing = false
      q.vy = 0
      q.coyote = 0.105
      q.doubleReady = true
    } else if (q.vy > 0) {
      q.y = Math.floor(y + h + EPS) - h
      q.vy = 0
    }
  }
  if (q.grounded && q.jumpBuffer > 0) {
    takeoff(q, 12)
    return true
  }
  return jumped
}

// Amanatides–Woo voxel traversal. Distances are metres regardless of vector length.
// Stepping tied axes together avoids phantom collisions along exact edges and corners.
export function ray(terrain, x, y, z, dx, dy, dz, limit) {
  if (!(limit >= 0) || !Number.isFinite(limit)) return null
  let i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  if (terrain.get(i, j, k)) return { x: i, y: j, z: k, dist: 0 }
  const length = Math.hypot(dx, dy, dz)
  if (!length || !Number.isFinite(length)) return null
  const sx = Math.sign(dx),
    sy = Math.sign(dy),
    sz = Math.sign(dz)
  const tx = dx ? length / Math.abs(dx) : Infinity
  const ty = dy ? length / Math.abs(dy) : Infinity
  const tz = dz ? length / Math.abs(dz) : Infinity
  let ax = dx ? (sx > 0 ? i + 1 - x : x - i) * tx : Infinity
  let ay = dy ? (sy > 0 ? j + 1 - y : y - j) * ty : Infinity
  let az = dz ? (sz > 0 ? k + 1 - z : z - k) * tz : Infinity
  for (;;) {
    const dist = Math.min(ax, ay, az)
    if (dist > limit) return null
    const tie = dist + 1e-10
    if (ax <= tie) {
      i += sx
      ax += tx
    }
    if (ay <= tie) {
      j += sy
      ay += ty
    }
    if (az <= tie) {
      k += sz
      az += tz
    }
    if (terrain.get(i, j, k)) return { x: i, y: j, z: k, dist }
  }
}

export function clear(terrain, a, b) {
  const y = a.y + height(a) * 0.54
  const dx = b.x - a.x,
    dy = b.y + height(b) * 0.54 - y,
    dz = b.z - a.z
  return !ray(terrain, a.x, y, a.z, dx, dy, dz, Math.hypot(dx, dy, dz))
}
