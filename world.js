// Metres, Y up. Density is positive in stone. Nodes store the field, never cubes.
export const STEP = 0.4,
  N = 129,
  XZ = 25.6,
  BOTTOM = -32,
  SIZE = N * N * N
const slab = N * N,
  max = Math.max,
  min = Math.min,
  abs = Math.abs,
  sin = Math.sin,
  cos = Math.cos,
  sqrt = Math.sqrt
export const index = (i, j, k) => i + N * j + slab * k
const mix = (a, b, t) => a + t * (b - a)
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const round = (n) => Math.round(n * 1000) / 1000
const rng = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
function union(a, b, k) {
  const h = max(k - abs(a - b), 0)
  return max(a, b) + (h * h * 0.25) / k
}

export function makeLand(seed, d, strokes = []) {
  const field = new Float32Array(SIZE),
    material = new Uint8Array(SIZE),
    fresh = new Uint8Array(SIZE)
  const dirty = new Set(),
    holes = [],
    decor = []
  const random = rng(seed),
    phase = random() * 6,
    drift = random() * 6,
    mirror = d === 1 ? 1 : random() < 0.5 ? 1 : -1
  const m = mirror
  function sample(x, y, z) {
    const a = x * 2.5 + 64,
      b = y * 2.5 + 80,
      c = z * 2.5 + 64
    if (a < 0 || a >= 128 || b < 0 || b >= 128 || c < 0 || c >= 128) return -4
    const i = a | 0,
      j = b | 0,
      k = c | 0,
      t = i + N * j + slab * k,
      u = a - i,
      v = b - j,
      f = c - k
    const p = mix(mix(field[t], field[t + 1], u), mix(field[t + N], field[t + N + 1], u), v)
    const s = t + slab
    const q = mix(mix(field[s], field[s + 1], u), mix(field[s + N], field[s + N + 1], u), v)
    return mix(p, q, f)
  }
  const get = (x, y, z) => sample(x, y, z) > 0
  function surface(x, z, from = 18) {
    let y = min(from, 18.95),
      a = sample(x, y, z)
    if (a > 0) {
      // find the top of the contiguous rock when the query starts just below it
      for (let i = 0; i < 5 && a > 0; i++) {
        y += STEP
        a = sample(x, y, z)
      }
      if (a > 0) return from
    }
    for (let j = Math.floor((y - 0.00001) * 2.5); j >= -80; j--) {
      const b = sample(x, j * STEP, z)
      if (b > 0) return mix(y, j * STEP, a / (a - b))
      y = j * STEP
      a = b
    }
    return -33
  }
  // Long slopes, wind-carved rim and a deep crescent-shaped ravine. Spawn and
  // shrine keep a clear approach while side ridges move with each new island.
  field.fill(-4)
  for (let k = 1; k < 128; k++)
    for (let i = 1; i < 128; i++) {
      const x = (i - 64) * STEP,
        z = (k - 64) * STEP,
        r = sqrt(x * x + z * z)
      const side = 22.8 + sin(z * 0.42 + phase) * 1.1 + cos(x * 0.53 - drift) * 0.8 - r
      if (side < -1.5) continue
      const sx = x * m
      const lane = sin(z * 0.54 + 0.3) * 1.55
      const cliff = ease((abs(sx - lane) - 4.8) / 7)
      const wave = sin(x * 0.44 + phase) * 1.4 + sin(z * 0.5 + drift) * 1.3 + sin(x * 0.21 + z * 0.7)
      let h = 4.38 + 0.18 * sin(z * 0.93 + x * 0.3) + 0.25 * sin(x * 1.1) - 0.07 * (z - 14)
      h += wave * ease((abs(x) - 1) / 8) + 0.45 * sin(z * 0.58) * cliff
      h += cliff * (2.5 + 2.5 * cos(z * 0.32 + phase)) + 0.5 * ease((-z - 10) / 8) * wave
      const gorge =
        ease((10.9 - z + 0.7 * cos(x * 0.88)) / 4.1) *
        ease((z + 4 + sin(x * 0.76)) / 4.6) *
        ease((9 - abs(sx - 0.9 * cos(z))) / 4)
      h -= gorge * 12.7
      h = mix(h, 5.35 + 0.18 * cos(x * 0.7), ease((7.6 - abs(x)) / 4) * ease((-z - 2) / 4))
      const bottom = -30.74 + max(0, r - 8) * 0.69 + sin(x * 0.71 + drift) * 0.48 + cos(z * 0.61) * 0.68
      for (let j = 1; j < 124; j++) {
        const y = (j - 80) * STEP,
          t = index(i, j, k)
        const edge = side - max(0, 1 - y) * 0.17 + 0.35 * sin(x * 0.75 + y * 0.9 + z * 0.34)
        field[t] = min(edge, y - bottom, (h - y) * (gorge > 0.025 && gorge < 0.98 ? 0.62 : 1))
        const path = abs(sx - lane * 0.55) < 1.15 + 0.22 * sin(2 * z + x) && z < 17
        material[t] = h - y < 0.57 && h > 0 ? (path ? 7 : 6) : h - y < 2.4 && y > -3 ? 1 : y < -8 ? 8 : 5
      }
    }
  // Smooth CSG volumes. Ellipsoids are bounded locally, keeping generation linear.
  function body(cx, cy, cz, rx, ry, rz, kind, op, blend = 0.6) {
    const span = min(rx, ry, rz),
      rim = 1 + (blend + 0.75) / span
    const l = max(1, Math.floor((cx - rx * rim) * 2.5 + 64)),
      r = min(127, Math.ceil((cx + rx * rim) * 2.5 + 64))
    const b = max(1, Math.floor((cy - ry * rim) * 2.5 + 80)),
      t = min(127, Math.ceil((cy + ry * rim) * 2.5 + 80))
    const a = max(1, Math.floor((cz - rz * rim) * 2.5 + 64)),
      e = min(127, Math.ceil((cz + rz * rim) * 2.5 + 64))
    for (let k = a; k <= e; k++)
      for (let j = b; j <= t; j++) {
        const v = ((k - 64) * STEP - cz) / rz,
          u = ((j - 80) * STEP - cy) / ry
        for (let i = l; i <= r; i++) {
          const dx = ((i - 64) * STEP - cx) / rx,
            q = index(i, j, k)
          const s = (1 - sqrt(dx * dx + v * v + u * u)) * span
          if (op === 2) {
            if (s > 0 && field[q] > -0.4) material[q] = kind
            continue
          }
          const f = field[q]
          if (op === 1) {
            if (s > f && s > -0.44) material[q] = kind === 6 && u < 0.47 ? 5 : kind
            field[q] = union(f, s, blend)
          } else field[q] = -union(-f, s, blend)
        }
      }
  }
  // Stone ribs form a natural arch. Add open sky between the stepping stones.
  for (let j = 0; j <= 11; j++) {
    const a = (Math.PI * j) / 11
    body(
      (8 + 4.05 * cos(a)) * m,
      2.9 + sin(a) * 6.3,
      1.5 + cos(a) * 1.4,
      1.63,
      2.55,
      2.62,
      j > 1 && j < 10 ? 6 : 5,
      1,
      0.8,
    )
  }
  const perches = [
    [-1.1 * m, 4.63, 6.48, 2.02],
    [2.06 * m, 5.65, 2.38, 1.91],
    [-3.85 * m, 6.52, 1.62, 1.85],
    [-6.4 * m, 7.5, -2.65, 2.04],
  ]
  for (const [x, y, z, r] of perches) {
    body(x, y - 2.15, z, r, 2.15, r * 0.93, 6, 1)
    body(x + 0.25, y - 3.15, z - 0.35, r * 0.64, 1.95, r * 0.68, 5, 1)
  }
  // Enclosed grottoes, winding tunnels, and mineral deposits below the path.
  holes.push(
    [0, -5.3, 14, 5.35, 3.7, 5.85],
    [0, -5.4, -7, 6, 3.4, 6],
    [-11 * m, -5.7, 5, 5, 4, 5],
    [11 * m, -6, 3, 5.6, 3.65, 6.4],
    [-1, -15, 10, 7.1, 3.8, 6.7],
    [-8 * m, -16, -6, 6.1, 3.8, 6],
    [8 * m, -15, -6, 6, 4.2, 6],
    [0, -24.75, 0, 9.3, 3.5, 10],
  )
  for (let i = 0; i < 9; i++) {
    const t = i * 2.4 + phase,
      r = 9 + random() * 6
    holes.push([
      cos(t) * r,
      -7 - random() * 13,
      sin(t) * r,
      3 + random() * 2,
      2.1 + random() * 1.3,
      3.25 + random() * 2.7,
    ])
  }
  for (const h of holes) body(...h, 0, 0, 0.8)
  for (const [i, k] of [
    [0, 2],
    [0, 3],
    [1, 2],
    [1, 3],
    [3, 6],
    [4, 5],
    [5, 6],
    [5, 7],
    [4, 7],
  ]) {
    const a = holes[i],
      b = holes[k]
    for (let j = 1; j < 16; j++) {
      const f = j / 16
      body(
        mix(a[0], b[0], f) + sin(f * Math.PI * 2) * 1.4,
        mix(a[1], b[1], f),
        mix(a[2], b[2], f),
        1.86,
        1.9,
        1.8,
        0,
        0,
        0.28,
      )
    }
  }
  for (let n = 0; n < 360; n++) {
    const x = random() * 39 - 19.5,
      y = random() * 29 - 27,
      z = random() * 39 - 19.5
    if (y > -12 && Math.hypot(x, z - 14) < 3.7) continue
    const roll = random(),
      mat = roll < 0.31 ? 2 : roll < 0.53 ? 3 : roll < 0.72 ? 4 : roll < 0.92 ? 9 : 10
    body(x, y, z, 1 + random() * 1.27, 0.64 + random(), 0.85 + random(), mat, 2)
  }
  for (const q of [
    [0, 1.68, 14, 2],
    [3, 2.2, 11, 3],
    [3.6, -6.3, 12, 4],
    [-3, -8.5, 13, 3],
    [-1, -10, 14, 2],
    [-3, 2.2, 7, 2],
    [5, 7, 2, 2],
    [2, 2, -6, 3],
    [0.8, -18, 10, 4],
    [1, 3.2, 11, 2],
  ]) {
    const [x, y, z, k] = q
    body(x, y, z, 1.15, 0.75, 1.32, k, 2)
  }
  function plant(kind, x, z, scale, turn = random() * 6) {
    const y = surface(x, z)
    if (y > 0.1) decor.push({ kind, x, y: y - 0.045, z, scale, turn })
  }
  for (const side of [-1, 1]) {
    plant('lantern', side * 2.93, 11, 0.95)
    plant('lantern', side * 3.4, -6, 1.14)
    plant('flag', side * 5.1, 12.1, 0.99, -side * 0.6)
    plant('flag', side * 4.9, -7.3, 1.15, -side * 0.7)
    plant('sakura', side * 9.7, -9, 1.82)
    plant('pine', side * 9.5, 8, 1.1)
  }
  plant('sakura', -6.7, 11.4, 1.4)
  plant('maple', 7.15, 12, 1.42)
  plant('sakura', -5.9 * m, -2.55, 0.85)
  for (let j = 0; j < 50; j++) {
    const a = j * 2.4,
      r = 13 + random() * 8,
      x = cos(a) * r,
      z = sin(a) * r
    if (Math.abs(x) < (z > 9 ? 10 : 7.5)) continue
    plant(random() > 0.63 ? 'sakura' : 'pine', x, z, 0.66 + random() * 0.91)
  }
  for (let i = 0; i < 360; i++) {
    const a = random() * 6.28,
      r = 2 + random() * 18
    const x = i < 66 ? (i % 2 ? 1 : -1) * (1.44 + random() * 4.2) : r * cos(a),
      z = i < 66 ? 9 + random() * 6 : r * sin(a)
    if (abs(x) < 1.5) continue
    plant(random() > 0.12 ? 'grass' : 'rocks', x, z, 0.57 + random() * 0.7)
  }
  // Sweep a sphere along a segment. Both ends remain sub-grid, so even two
  // cuts less than a sample apart can give visibly different silhouettes.
  function edit(data, record) {
    const [ax, ay, az, bx, by, bz, r, strength, base] = data
    const u = bx - ax,
      v = by - ay,
      w = bz - az,
      inv = 1 / (u * u + v * v + w * w || 1)
    const low = (a, b, h = 64) => max(1, Math.floor((min(a, b) - r - 0.67) * 2.5 + h))
    const high = (a, b, h = 64) => min(127, Math.ceil((max(a, b) + r + 0.67) * 2.5 + h))
    const x0 = low(ax, bx),
      x1 = high(ax, bx),
      z0 = low(az, bz),
      z1 = high(az, bz),
      y0 = low(ay, by, 80),
      y1 = high(ay, by, 80)
    let volume = 0,
      crack = 0,
      changed = false,
      blast
    const counts = Array(11).fill(0)
    for (let k = z0; k <= z1; k++)
      for (let j = y0; j <= y1; j++)
        for (let i = x0; i <= x1; i++) {
          const x = (i - 64) * STEP,
            y = (j - 80) * STEP,
            z = (k - 64) * STEP
          const a = x - ax,
            b = y - ay,
            c = z - az,
            t = min(1, max(0, (a * u + b * v + c * w) * inv))
          const l = a - u * t,
            o = b - v * t,
            p = c - w * t
          const edge = Math.fround(max(sqrt(l * l + o * o + p * p) - r, base - y))
          if (edge > 0.64) continue
          const q = index(i, j, k),
            f = field[q],
            kind = material[q]
          if (f <= edge) continue
          if (kind === 9 && edge <= 0 && f > 0 && fresh[q] < 2 && strength < 3) {
            fresh[q] = min(2, fresh[q] + strength)
            crack++
            changed = true
            continue
          }
          if (edge <= 0 && f > 0) {
            counts[kind]++
            if (kind === 4 && !blast) blast = { x, y, z }
          }
          volume += (ease((f + 0.2) * 2.5) - ease((edge + 0.2) * 2.5)) * 0.064
          field[q] = edge
          if (kind !== 9 || strength >= 3 || edge <= 0) fresh[q] = 3
          changed = true
        }
    if (!changed) return null
    if (record) {
      strokes.push(data)
      for (let k = max(0, z0 - 2) >> 4; k <= min(127, z1 + 2) >> 4; k++)
        for (let j = max(0, y0 - 2) >> 4; j <= min(127, y1 + 2) >> 4; j++)
          for (let i = max(0, x0 - 2) >> 4; i <= min(127, x1 + 2) >> 4; i++) dirty.add(i + j * 8 + k * 64)
    }
    return { volume, counts, blast, crack, kind: counts.indexOf(max(...counts)) || 5 }
  }
  function cut(a, b, r, strength = 1, base = -35) {
    const data = [a.x, a.y, a.z, b.x, b.y, b.z, r, strength, base].map(round)
    if (!data.every(Number.isFinite) || r <= 0 || r > 6) return null
    return edit(data, true)
  }
  for (const s of strokes) edit(s, false)
  return { sample, get, surface, cut, field, material, fresh, dirty, holes, decor, mirror, perches }
}

export function attach(w) {
  if (!w.land) {
    const land = makeLand(w.seed, w.d, w.strokes)
    Object.defineProperties(w, { land: { value: land }, decor: { value: land.decor } })
  }
  return w.land
}
export function resetBody(p, at) {
  Object.assign(p, {
    ...at,
    jumpBuffer: 0,
    wallKick: 0,
    stepLift: 0,
    coyote: 0,
    climbing: false,
    doubleReady: true,
    ang: Math.PI,
    grounded: true,
    vx: 0,
    vy: 0,
    vz: 0,
    inv: 1.6,
    dash: 0,
    cool: 0,
    cd: 0,
    dig: 0,
    hit: 0,
    swing: 0,
    strike: 0,
    bombCd: 0,
    combo: 0,
    chain: 0,
    walk: 0,
    boring: 0,
    boreTime: 0,
    fly: 0,
    mineExit: false,
  })
}
export function generate(p, d, seed) {
  const w = {
    version: 4,
    p,
    d,
    seed,
    strokes: [],
    time: 0,
    boss: d % 3 === 0,
    gate: null,
    jade: 0,
    open: false,
    shots: [],
    enemies: [],
    drops: [],
    yaw: 0,
    pitch: 0.312,
  }
  const t = attach(w),
    random = rng(seed + 7157),
    m = t.mirror
  const point = (x, z, y) => ({ x, y: t.surface(x, z, y), z })
  w.gate = point(0, -8.2)
  const start = point(0, 14)
  function place(kind, x, z, from) {
    const q = point(x, z, from)
    if (
      q.y <= BOTTOM ||
      t.get(x, q.y + 1, z) ||
      w.drops.some((b) => Math.hypot(x - b.x, z - b.z, q.y - b.y) < 1.16)
    )
      return
    w.drops.push({ ...q, kind })
  }
  if (!w.boss) {
    for (const i of [1, 3]) {
      const [x, , z] = t.perches[i]
      place('jade', x, z)
    }
    place('jade', 0, 14, -5)
    place('jade', -9 * m, -6, -16)
    place('jade', 10 * m, 3, -6)
  }
  place('chest', -3.8, 11.4)
  place('chest', 3.3, 14, -5)
  place('chest', 0, 9, -15)
  place('chest', 1.5, -1, -24)
  place('potion', -3, -8)
  place('potion', -3.3, 14, -5)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + random(),
      r = 9 + random() * 9,
      x = sin(a) * r,
      z = cos(a) * r
    if (Math.hypot(x, z - 14) > 6) place(i % 2 ? 'potion' : 'chest', x, z)
  }
  function spawn(kind, x, z, from, elite = false) {
    const q = point(x, z, from)
    if (
      q.y <= BOTTOM ||
      t.get(x, q.y + 1.4, z) ||
      (q.y > 0 && Math.hypot(x, z - 14) < 5) ||
      w.enemies.some((a) => Math.hypot(x - a.x, z - a.z, q.y - a.y) < 1.55)
    )
      return
    const pressure = max(0, d - 3) / (d + 6)
    const hp = Math.round(
      { bat: 27, mushroom: 45, oni: 56, boss: 318 }[kind] *
        (1 + pressure * (kind === 'boss' ? 3 : 1.15)) *
        (1 + (d - 1) * 0.28) *
        (elite ? 1.8 : 1),
    )
    w.enemies.push({
      ...q,
      kind,
      hp,
      max: hp,
      elite,
      ang: random() - 0.5,
      cd: 1 + random(),
      wind: 0,
      stun: 0,
      flash: 0,
      grounded: true,
      vx: 0,
      vy: 0,
      vz: 0,
    })
  }
  if (w.boss) spawn('boss', 0, -6)
  else {
    spawn('oni', 0.7, -5)
    spawn('mushroom', -4.56, -6.5)
  }
  spawn('bat', -3.85 * m, 1.62)
  // First throw can hit the sentry and carve a path through its perch.
  spawn('oni', t.perches[0][0], t.perches[0][2])
  spawn('oni', 4, 14, -5)
  spawn('mushroom', -3, 12, -5)
  spawn('bat', 2.5, 9, -15)
  for (let i = 0; i < min(23, 14 + d); i++) {
    const a = i * 2.4,
      rad = 9 + random() * 9
    spawn(
      ['oni', 'mushroom', 'bat'][i % 3],
      cos(a) * rad,
      sin(a) * rad,
      i % 3 === 2 ? -7 : undefined,
      d >= 2 && random() < 0.22,
    )
  }
  resetBody(p, start)
  return w
}
