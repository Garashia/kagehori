// One metre voxels, +Y up. The surface, caverns and floating platforms
// occupy the same volume. Only cells excavated by the player are persisted.
export const N = 56,
  R = 28,
  BOTTOM = -32,
  TOP = 18
export const idx = (x, y, z) => Math.floor(x) + R + N * (Math.floor(z) + R + N * (Math.floor(y) - BOTTOM))
export const loc = (i) => ({
  x: (i % N) - R,
  y: Math.floor(i / (N * N)) + BOTTOM,
  z: (Math.floor(i / N) % N) - R,
})
const inside = (x, y, z) => x >= -R && z >= -R && y >= BOTTOM && x < R && z < R && y < TOP
const seedRandom = (seed) => () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const square = (x) => x * x
export function makeLand(seed, d, removed = []) {
  const blocks = new Uint8Array(N * N * (TOP - BOTTOM)),
    dirty = new Set(),
    rnd = seedRandom(seed)
  const get = (x, y, z) => (inside(x, y, z) ? blocks[idx(x, y, z)] : 0)
  const set = (x, y, z, k) => {
    if (inside(x, y, z)) blocks[idx(x, y, z)] = k
  }
  function cut(x, y, z) {
    if (!get(x, y, z)) return 0
    const i = idx(x, y, z),
      k = blocks[i]
    blocks[i] = 0
    removed.push(i)
    dirty.add(i)
    return k
  }
  function surface(x, z, from = TOP - 1) {
    for (let y = Math.min(TOP - 1, Math.floor(from)); y >= BOTTOM; y--) if (get(x, y, z)) return y + 1
    return BOTTOM - 1
  }
  function oval(x, y, z, rx, ry, rz, k = 0) {
    for (let a = Math.floor(x - rx); a <= x + rx; a++)
      for (let b = Math.floor(y - ry); b <= y + ry; b++)
        for (let c = Math.floor(z - rz); c <= z + rz; c++) {
          if (square((a - x) / rx) + square((b - y) / ry) + square((c - z) / rz) > 1) continue
          if (!k || get(a, b, c)) set(a, b, c, k)
        }
  }
  const phase = rnd() * 6,
    drift = rnd() * 6
  for (let z = -R; z < R; z++)
    for (let x = -R; x < R; x++) {
      const r = Math.hypot(x, z)
      const slope =
        Math.sin(x * 0.32 + phase) * 1.8 +
        Math.cos(z * 0.31 + drift) * 1.6 +
        Math.sin(z * 0.13 - x * 0.2 + drift)
      let h = Math.round(slope + 2.2 + Math.max(0, -z - 9) * 0.23)
      const cliff = Math.abs(x) < 7 && z >= 9 && z <= 19
      if (cliff) h = 3
      if (Math.abs(x) < 6 && z <= -2 && z >= -10) h = 4
      if (z >= 0 && z <= 8 && Math.abs(x) < 7 + Math.sin(z * 1.2) * 1.6) h = -8
      if (z === -1 && Math.abs(x) < 6) h = 3
      if (z < 8 && z > -10 && Math.abs(x) > 9 && Math.abs(x) < 16) h += Math.round(4 + Math.sin(z))
      if (r > 23) h -= Math.floor((r - 23) * 1.5)
      for (let y = BOTTOM; y < h; y++) {
        if (
          r >
          26 + Math.sin(z * 0.48 + phase) * 1.2 + Math.cos(x * 0.61) * 1.4 - Math.max(0, -y - 19) * 0.38
        )
          continue
        let k = y === h - 1 && h >= -3 ? 6 : y >= h - 4 && y > -6 ? 1 : y < -5 && y > -10 ? 8 : 5
        if (
          y === h - 1 &&
          ((Math.abs(x) <= 1 && z >= 9 && z < 17) || (Math.abs(x) < 4 && z >= -9 && z <= -2)) &&
          rnd() < 0.86
        )
          k = 7
        set(x, y, z, k)
      }
    }
  // Large interconnected grottoes. Their centres remain clear of the surface.
  const holes = [
    [0, -6.3, 12, 6.5, 4, 6.4],
    [1, -6, -6, 7, 4.1, 6],
    [-12, -6, 7, 5, 4, 5],
    [13, -6, -5, 6, 4, 6],
    [0, -16, 9, 9, 4.9, 8],
    [-8, -16, -9, 8, 5, 7],
    [10, -17, -5, 7, 4.8, 8],
    [1, -26, 1, 10, 4, 9],
  ]
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      rad = 9 + rnd() * 7
    holes.push([
      Math.cos(a) * rad,
      -7 - rnd() * 19,
      Math.sin(a) * rad,
      3 + rnd() * 5,
      2.1 + rnd() * 2.8,
      3 + rnd() * 4,
    ])
  }
  for (const h of holes) oval(...h)
  for (const [s, t] of [
    [0, 2],
    [1, 3],
    [2, 4],
    [3, 6],
    [4, 5],
    [5, 6],
    [6, 7],
    [0, 1],
  ]) {
    for (let j = 0; j <= 22; j++) {
      const l = j / 22,
        q = holes[s].map((v, i) => v * (1 - l) + holes[t][i] * l)
      oval(q[0] + 1.8 * Math.sin(l * Math.PI * 2), q[1], q[2], 2, 2.1, 2)
    }
  }
  for (let j = 0; j < 320; j++) {
    const k = rnd() < 0.47 ? 2 : rnd() < 0.72 ? 3 : 4
    oval(rnd() * 48 - 24, -1 - rnd() * 29, rnd() * 48 - 24, 1.22 + rnd(), 0.7 + rnd(), 1 + rnd(), k)
  }
  for (const [x, y, z, k] of [
    [0, -2, 12, 2],
    [3, -2, 12, 3],
    [-4, -5, 10, 4],
    [1, 1, 9, 2],
    [5, 2, 9, 3],
    [3, 0, -1, 3],
    [-3, 1, -1, 2],
    [-2, -9, 10, 3],
    [5, -8, 11, 2],
  ])
    oval(x, y, z, 1.3, 1.15, 1.3, k)
  // Leap across the ravine or mine directly through its sides.
  const mirror = d === 1 ? 1 : rnd() < 0.5 ? -1 : 1
  function ledge(cx, cz, top, r) {
    for (let x = -r; x <= r; x++)
      for (let z = -r; z <= r; z++) {
        if (x * x + z * z > r * r + 1) continue
        for (let i = 0; i < 4 - Math.abs(x) - Math.abs(z); i++)
          set(cx + x, top - 1 - i, cz + z, i === 0 ? 6 : i === 1 ? 1 : 5)
      }
  }
  ledge(-1 * mirror, 6, 4, 1)
  ledge(2 * mirror, 2, 5, 1)
  ledge(-5 * mirror, 2, 6, 1)
  ledge(-7 * mirror, -2, 8, 2)
  // Ledges on the walls in the underworld.
  for (const [x, y, z] of [
    [-2, -6, 13],
    [4, -7, 8],
    [0, -16, 9],
    [-8, -17, -9],
  ]) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(x + i, y - 1, z + j, 5)
  }
  const decor = []
  function prop(kind, x, z, scale, turn = 0) {
    const y = surface(x, z)
    if (y >= -3) decor.push({ kind, x: x + 0.5, z: z + 0.5, y, turn, scale })
  }
  for (const s of [-1, 1]) {
    for (const z of [10, 15, -3, -8]) prop('lantern', s * (z > 0 ? 3 : 4), z, z > 0 ? 0.92 : 1.17)
    prop('flag', s * 5, -5, 1.1, -s * 0.7)
    prop('flag', s * 5, 11, 0.95, -s * 0.55)
    prop('pine', s * 10, -11, 1.55, rnd() * 5)
    prop('pine', s * 8, 7, 1.17, rnd() * 4)
  }
  prop('sakura', -6, -6, 1.48, 0.5)
  prop('maple', 6, -5, 1.3, 1)
  prop('maple', -6, 12, 1.44, -1)
  prop('pine', 6, 13, 1.38, 1.6)
  for (let i = 0; i < 70; i++) {
    const a = i * 2.4,
      r = 14 + rnd() * 10,
      x = Math.floor(Math.cos(a) * r),
      z = Math.floor(Math.sin(a) * r)
    if ((z > 8 && Math.abs(x) < 11) || (Math.abs(x) < 4 && z < -10)) continue
    prop(rnd() < 0.68 ? 'pine' : 'maple', x, z, 0.66 + rnd() * 0.79, rnd() * 6)
  }
  for (let i = 0; i < 245; i++) {
    const x = Math.floor(rnd() * 38 - 19),
      z = Math.floor(rnd() * 37 - 17)
    if (Math.abs(x) < 3 || surface(x, z) < -1 || (Math.abs(x) < 7 && z >= 0 && z <= 8)) continue
    prop(rnd() < 0.84 ? 'grass' : 'rocks', x, z, 0.55 + rnd() * 0.74, rnd() * 6)
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) prop('grass', s * (2 + (i % 3)), 9 + i, 0.84, rnd() * 4)
  for (const i of removed) blocks[i] = 0
  return { get, cut, dirty, blocks, surface, decor, mirror, holes }
}
export function generate(p, d, seed) {
  const w = {
    version: 3,
    d,
    seed,
    p,
    removed: [],
    boss: d % 3 === 0,
    time: 0,
    gate: { x: 0.5, y: 4, z: -5.5 },
    jade: 0,
    open: false,
    shots: [],
    enemies: [],
    drops: [],
    yaw: 0,
    pitch: 0.27,
  }
  const t = attach(w),
    r = seedRandom(seed + 817),
    m = t.mirror
  const point = (x, z, from) => ({ x: x + 0.5, y: t.surface(x, z, from), z: z + 0.5 })
  function drop(kind, x, z, from) {
    const q = point(x, z, from)
    if (q.y >= BOTTOM + 1 && !t.get(q.x, q.y + 1, q.z)) w.drops.push({ ...q, kind })
  }
  if (!w.boss) {
    drop('jade', 2 * m, 2)
    drop('jade', -7 * m, -2)
    drop('jade', 0, 11, -6)
    drop('jade', 10, -5, -16)
    drop('jade', -7, -10, -15)
  }
  drop('chest', -4, 10)
  drop('chest', 5, 12, -5)
  drop('chest', -2, 9, -15)
  drop('chest', -4, 1, -25)
  drop('potion', 3, -5)
  drop('potion', -3, 10, -6)
  for (let i = 0; i < 9; i++)
    drop(i % 2 ? 'potion' : 'chest', Math.round(r() * 33 - 16), Math.round(r() * 31 - 16))
  function spawn(kind, x, z, from, elite = false) {
    const q = point(x, z, from)
    if (q.y <= BOTTOM || t.get(q.x, q.y + 1, q.z) || (Math.hypot(q.x - 0.5, q.z - 12.5) < 5 && q.y > 0))
      return
    const pressure = Math.max(0, d - 3) / (d + 6)
    const hp = Math.round(
      { bat: 24, mushroom: 42, oni: 50, boss: 290 }[kind] *
        (1 + pressure * (kind === 'boss' ? 3 : 1.15)) *
        (1 + (d - 1) * 0.28) *
        (elite ? 1.85 : 1),
    )
    w.enemies.push({
      ...q,
      kind,
      hp,
      max: hp,
      elite,
      ang: r() - 0.5,
      cd: 1 + r(),
      wind: 0,
      stun: 0,
      grounded: true,
      vx: 0,
      vy: 0,
      vz: 0,
    })
  }
  if (w.boss) spawn('boss', 0, -3)
  else {
    spawn('oni', -2, -3)
    spawn('mushroom', 4, -6)
  }
  spawn('bat', -4, 6)
  spawn('oni', -5, 15)
  spawn('oni', 4, 12, -5)
  spawn('mushroom', -3, 12, -5)
  spawn('bat', 3, 10, -15)
  for (let i = 0; i < Math.min(30, 18 + d); i++) {
    const a = i * 2.4,
      rad = 8 + r() * 10
    spawn(
      ['oni', 'mushroom', 'bat'][i % 3],
      Math.round(Math.cos(a) * rad),
      Math.round(Math.sin(a) * rad),
      i % 3 === 2 ? -7 : undefined,
      d >= 2 && r() < 0.22,
    )
  }
  for (const k of ['enemies', 'drops']) {
    const used = new Set()
    w[k] = w[k].filter((q) => {
      const key = idx(q.x, q.y, q.z)
      if (used.has(key)) return false
      used.add(key)
      return true
    })
  }
  Object.assign(p, {
    mineExit: false,
    jumpBuffer: 0,
    wallKick: 0,
    stepLift: 0,
    coyote: 0,
    climbing: false,
    doubleReady: true,
    x: 0.5,
    z: 12.5,
    y: 3,
    ang: Math.PI,
    grounded: true,
    vy: 0,
    vx: 0,
    vz: 0,
    jumps: 0,
    inv: 1,
    dash: 0,
    cool: 0,
    cd: 0,
    dig: 0,
    hit: 0,
    swing: 0,
    combo: 0,
    chain: 0,
    walk: 0,
  })
  return w
}
// The non-enumerable, deterministic base terrain never bloats a save.
export function attach(world) {
  if (world.land) return world.land
  const land = makeLand(world.seed, world.d, world.removed)
  Object.defineProperties(world, { land: { value: land }, decor: { value: land.decor } })
  return land
}
