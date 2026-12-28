// A labyrinth is part of the open world: a block of ground under a hill whose
// density field is replaced, below one level plane, by rooms and corridors.
// Every coordinate in here is a world coordinate. The ninja may carve more
// rock; only the shell of the last hall, the gates and the bed between two
// floors refuse every blade.
const CHUNK_STEP = 0.75 // the vertical lattice of world.js
const { max, min, abs, floor, ceil, hypot, sqrt } = Math
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const round = (n) => Math.round(n * 1000) / 1000
function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}
function hash3(ix, iy, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const GRID = 4
export const PITCH = 32
const HALL = 4.3 // corridor width
const RISE = 4 // corridor height
export const SPAN = 9 // edge of one mesh chunk
const ROCK = -10 // nothing can be dug below this height of a floor
const PIT = -14
const CELL = 8
// How the block sits in the ground, in metres from the first floor.
const SQUARE = 70 // half its width
const COVER = 11.25 // the plane where the open world takes over
const DEEP = 33 // from one floor to the next
const LID = 18 // the bed above every lower floor
const STAIR = 30
const DOOR = 56.5 // where the stairs meet the first room
export const WELL = 2.5

const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]]

// ---- Floor plan ----
// The way down always crosses the whole floor. Side rooms hold the key and
// the better rewards, and one more room is walled in without any door.
export function plan(seed, { level = 1, last = false, start = [1, GRID - 1] } = {}) {
  const random = rng(seed)
  const pick = (a) => a[floor(random() * a.length)]
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = floor(random() * (i + 1))
      ;[a[j], a[i]] = [a[i], a[j]]
    }
    return a
  }
  for (let attempt = 0; ; attempt++) {
    const cells = new Map()
    const key = (i, k) => k * GRID + i
    const inside = (i, k) => i >= 0 && k >= 0 && i < GRID && k < GRID
    const free = (i, k) => inside(i, k) && !cells.has(key(i, k))
    const rooms = [], links = []
    const add = (i, k, kind) => {
      const r = { id: rooms.length, i, k, kind, links: [] }
      cells.set(key(i, k), r)
      rooms.push(r)
      return r
    }
    const join = (a, b, more) => {
      const l = { a: a.id, b: b.id, ...more }
      a.links.push(b.id)
      b.links.push(a.id)
      links.push(l)
      return l
    }
    const next = (r) => shuffle(sides.map(([x, z]) => [r.i + x, r.k + z]).filter(([i, k]) => free(i, k)))
    let at = add(...start, 'start')
    const middle = shuffle(['fight', random() < 0.5 ? 'spikes' : 'abyss', 'arena'])
    const path = [at]
    for (const kind of [...middle, 'goal']) {
      const open = next(at)
      // Prefer drifting away from the entrance.
      const away = ([i, k]) => hypot(i - start[0], k - start[1])
      open.sort((a, b) => away(b) - away(a) + (random() - 0.5) * 2.4)
      if (!open.length) break
      const r = add(...open[0], kind)
      join(at, r)
      path.push(r)
      at = r
    }
    if (path.length < 5) continue
    const goal = at
    const side = ['key', 'treasure', random() < 0.5 ? 'spring' : 'lantern', ...(level > 1 ? ['lantern'] : [])]
    let ok = true
    for (const kind of side) {
      const roots = shuffle(rooms.filter((r) => r !== goal && r.kind !== 'start' && r.kind !== 'key' && next(r).length))
      if (!roots.length) { ok = kind === 'lantern' && rooms.some((r) => r.kind === 'treasure'); if (ok) continue; break }
      const r = roots[0]
      join(r, add(...next(r)[0], kind))
    }
    if (!ok && attempt < 60) continue
    const hollow = shuffle(rooms.filter((r) => r !== goal && r.kind !== 'start' && next(r).length))[0]
    if (!hollow && attempt < 60) continue
    if (hollow) add(...next(hollow)[0], 'secret').beside = hollow.id
    // One shortcut turns the tree into a loop worth remembering.
    const extra = []
    for (const a of rooms)
      for (const [x, z] of [[1, 0], [0, 1]]) {
        const b = cells.get(inside(a.i + x, a.k + z) ? key(a.i + x, a.k + z) : -1)
        if (!b || a.links.includes(b.id) || [a, b].some((r) => r.kind === 'goal' || r.kind === 'secret' || r.kind === 'start' || r.kind === 'key')) continue
        extra.push([a, b])
      }
    if (extra.length) join(...pick(extra))
    for (const r of rooms) {
      r.x = (r.i - (GRID - 1) / 2) * PITCH
      r.z = (r.k - (GRID - 1) / 2) * PITCH
      const big = r.kind === 'goal' && last
      const wide = r.kind === 'arena' || r.kind === 'abyss' || r.kind === 'spikes'
      r.hx = big ? 15 : r.kind === 'secret' ? 5.5 : wide ? 10.5 + random() * 1.5 : 7.6 + random() * 2.6
      r.hz = big ? 15 : r.kind === 'secret' ? 5.5 : wide ? 10.5 + random() * 1.5 : 7.6 + random() * 2.6
      r.h = big ? 12 : r.kind === 'secret' ? 4.6 : 6.4 + random() * 2
      r.y = 0
      if (r.kind === 'start') r.hx = r.hz = 8.5
    }
    // Neighbours differ by at most one gentle ramp.
    const seen = new Set([0])
    for (const l of links) {
      const [a, b] = [rooms[l.a], rooms[l.b]]
      if (!seen.has(b.id)) b.y = clamp(a.y + pick([-2.4, -1.2, 0, 1.2]), -4.8, level > 1 ? 2.4 : 1.2)
      seen.add(b.id)
    }
    // The hidden room leans against its neighbour: a few metres of rock apart.
    for (const r of rooms)
      if (r.kind === 'secret') {
        const q = rooms[r.beside], dx = r.i - q.i, dz = r.k - q.k
        r.y = q.y
        r.x = q.x + dx * (q.hx + r.hx + 4.4)
        r.z = q.z + dz * (q.hz + r.hz + 4.4)
      }
    for (const l of links) if (l.b === goal.id || l.a === goal.id) l.lock = true
    return { rooms, links, goal: goal.id, last, level }
  }
}

// ---- One floor ----
// `frame` places the plan in the world: `f` points into the hill, away from
// the mouth, and the grid is centred on x, z.
function settle({ rooms }, { x, y, z, f }) {
  for (const r of rooms) {
    const u = r.x, v = r.z
    r.x = x - f.z * u - f.x * v
    r.z = z + f.x * u - f.z * v
    r.y += y
    if (f.x) [r.hx, r.hz] = [r.hz, r.hx]
  }
}
const outside = (a, b, c) => (a > 0 || b > 0 || c > 0 ? sqrt(max(a, 0) ** 2 + max(b, 0) ** 2 + max(c, 0) ** 2) : max(a, b, c))
// Rock meets rock in a coved edge; a hard crease would shimmer in the mesh.
const cove = 0.85
const smax = (a, b) => {
  const h = cove - abs(a - b)
  return h > 0 ? max(a, b) + (h * h) / (4 * cove) : max(a, b)
}
const hollow = (a, b, c) => (a > 0 || b > 0 || c > 0 ? outside(a, b, c) : min(smax(smax(a, c), b), 0.24))
const slope = (q, u) => q.ya + (q.yb - q.ya) * clamp((u - q.s0) / (q.e0 - q.s0), 0, 1)
function passage(q, x, y, z) {
  const u = q.along ? x : z, v = q.along ? z : x
  return hollow(abs(u - (q.s + q.e) / 2) - (q.e - q.s) / 2, abs(y - slope(q, u) - RISE / 2) - RISE / 2, abs(v - q.c) - HALL / 2)
}

function carve(seed, layout, frame, { level = 1, stair = null, well = null } = {}) {
  settle(layout, frame)
  const { rooms, links } = layout
  const top = level > 1 ? LID : Infinity
  const random = rng(seed ^ 0x5bd1e995)
  const air = [], solid = [], gates = [], traps = [], torches = [], secrets = []
  const box = (cx, cy, cz, hx, hy, hz, more) => air.push({ cx, cy, cz, hx, hy, hz, floor: cy - hy, ...more })
  const goal = rooms[layout.goal]
  for (const r of rooms) {
    box(r.x, r.y + r.h / 2, r.z, r.hx, r.h / 2, r.hz, { rough: r.kind === 'secret' ? 0.35 : 0 })
    const { x, z, y, hx, hz, h } = r
    r.pits = []
    if (r.kind === 'secret') {
      const q = rooms[r.beside], nx = Math.sign(r.x - q.x), nz = Math.sign(r.z - q.z)
      // The neighbour's wall is cracked where the hollow lies behind it.
      secrets.push({ x, y, z, room: r.id, wall: { x: q.x + nx * q.hx, y: q.y, z: q.z + nz * q.hz, nx: -nx, nz: -nz } })
    }
    if (r.kind === 'abyss') {
      // A cross of stone over the void, broken once on every arm.
      const w = 1.5, rim = 2.1
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const qx = (hx - rim - w) / 2, qz = (hz - rim - w) / 2
          r.pits.push({ x: x + sx * (w + qx), z: z + sz * (w + qz), hx: qx, hz: qz })
        }
      for (const [ux, uz] of sides) {
        const l = (ux ? hx : hz) * 0.5
        r.pits.push({ x: x + ux * l, z: z + uz * l, hx: ux ? 1.35 : w + 0.2, hz: uz ? 1.35 : w + 0.2 })
      }
      const deep = frame.y + PIT
      for (const q of r.pits) box(q.x, (y + deep) / 2 + 0.2, q.z, q.hx, (y - deep) / 2 + 0.2, q.hz, { pit: true, floor: deep })
    }
    if (r.kind === 'spikes') {
      const along = hx > hz, reach = along ? hx : hz
      for (let i = 0; i < 5; i++) {
        const o = -reach + 3 + (i * (2 * reach - 6)) / 4
        traps.push({ x: along ? x + o : x, z: along ? z : z + o, y, hx: along ? 1.15 : hx - 0.4, hz: along ? hz - 0.4 : 1.15, period: 2.7, phase: i * 0.62 })
      }
    }
    const pillar = (px, pz, r0) => solid.push({ x: px, z: pz, r: r0, y0: y - 0.5, y1: y + h + 0.5 })
    if (r.kind === 'arena' || (r.kind === 'goal' && layout.last)) {
      const e = r.kind === 'goal' ? 8.4 : hx * 0.52, f = r.kind === 'goal' ? 8.4 : hz * 0.52
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) pillar(x + sx * e, z + sz * f, r.kind === 'goal' ? 1.25 : 0.95)
    } else if (r.kind === 'fight' && random() < 0.75) {
      for (const s of [-1, 1]) pillar(x + s * hx * 0.45, z + (random() < 0.5 ? -1 : 1) * hz * (0.36 + random() * 0.14), 0.85)
    }
    // Torches flank the corners, away from every doorway.
    if (r.kind !== 'secret')
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          if (r.kind !== 'goal' && random() < 0.2) continue
          torches.push(random() < 0.5
            ? { x: x + sx * (hx - 0.12), z: z + sz * hz * 0.6, y: y + 2.5, nx: -sx, nz: 0, room: r.id }
            : { x: x + sx * hx * 0.6, z: z + sz * (hz - 0.12), y: y + 2.5, nx: 0, nz: -sz, room: r.id })
        }
  }
  for (const l of links) {
    const a = rooms[l.a], b = rooms[l.b]
    const along = abs(a.x - b.x) > abs(a.z - b.z)
    const [p, q] = (along ? a.x < b.x : a.z < b.z) ? [a, b] : [b, a]
    const s = along ? p.x + p.hx : p.z + p.hz
    const e = along ? q.x - q.hx : q.z - q.hz
    const c = along ? a.z : a.x
    air.push({ along, s: s - 0.6, e: e + 0.6, s0: s, e0: e, c, ya: p.y, yb: q.y, run: true })
    l.x = along ? (s + e) / 2 : c
    l.z = along ? c : (s + e) / 2
    l.y = (p.y + q.y) / 2
    const gate = (r, more) => {
      const low = r === p
      const u = low ? s + 1.1 : e - 1.1
      const t = (u - s) / (e - s)
      gates.push({ id: gates.length, room: r.id, x: along ? u : c, z: along ? c : u, y: p.y + (q.y - p.y) * t, along, shut: false, ...more })
    }
    if (l.lock) gate(goal, { lock: true, shut: true })
    for (const r of [a, b]) if (r.kind === 'arena' || r.kind === 'key') gate(r, {})
    // The lord's hall closes behind the visitor as well.
    if (l.lock && layout.last) gates[gates.length - 1].boss = true
    if (hypot(b.x - a.x, b.z - a.z) && random() < 0.8)
      torches.push(along ? { x: l.x, z: c + HALL / 2 - 0.1, y: l.y + 2.3, nx: 0, nz: -1 } : { x: c + HALL / 2 - 0.1, z: l.z, y: l.y + 2.3, nx: -1, nz: 0 })
  }
  const shell = { x: goal.x, z: goal.z, hx: goal.hx + 5.5, hz: goal.hz + 5.5 }
  if (stair) {
    air.push(stair)
    // Lamps for the way down, left and right in turn.
    for (const [t, side] of [[0.5, 1], [0.8, -1]]) {
      const k = stair.ya > stair.yb ? t : 1 - t, u = stair.s0 + (stair.e0 - stair.s0) * k, v = stair.c + side * (HALL / 2 - 0.1)
      torches.push(stair.along ? { x: u, z: v, y: slope(stair, u) + 2.3, nx: 0, nz: -side } : { x: v, z: u, y: slope(stair, u) + 2.3, nx: -side, nz: 0 })
    }
  }
  if (level > 1) air.push({ well: true, x: rooms[0].x, z: rooms[0].z, y0: rooms[0].y + rooms[0].h - 0.6, y1: frame.y + LID + 1 })
  if (well) {
    air.push({ well: true, x: goal.x, z: goal.z, y0: frame.y + LID - DEEP - 1, y1: goal.y + 0.4 })
    // A sealed slab in the floor covers the shaft until the hall is won.
    gates.push({ id: gates.length, room: goal.id, x: goal.x, y: goal.y, z: goal.z, lid: true, shut: true })
  }

  // Every primitive is listed in the cells it can influence.
  const { x0: west, z0: north, x1: east, z1: south } = frame.box
  const wide = ceil((east - west) / CELL) + 2, long = ceil((south - north) / CELL) + 2
  const table = Array.from({ length: wide * long }, () => ({ air: [], solid: [], strokes: null, gates: [] }))
  const at = (x, z) => {
    const i = floor((x - west) / CELL) + 1, k = floor((z - north) / CELL) + 1
    return i < 0 || k < 0 || i >= wide || k >= long ? null : table[k * wide + i]
  }
  const spread = (x0, x1, z0, z1, put) => {
    for (let k = max(0, floor((z0 - north) / CELL) + 1); k <= min(long - 1, floor((z1 - north) / CELL) + 1); k++)
      for (let i = max(0, floor((x0 - west) / CELL) + 1); i <= min(wide - 1, floor((x1 - west) / CELL) + 1); i++) put(table[k * wide + i])
  }
  const near = 3.4
  for (const q of air) {
    const [x0, x1, z0, z1] = extent(q)
    spread(x0 - near, x1 + near, z0 - near, z1 + near, (c) => c.air.push(q))
  }
  for (const q of solid) spread(q.x - q.r - 1, q.x + q.r + 1, q.z - q.r - 1, q.z + q.r + 1, (c) => c.solid.push(q))
  for (const q of gates) spread(q.x - 4, q.x + 4, q.z - 4, q.z + 4, (c) => c.gates.push(q))

  // Untouched rock: positive inside stone, never more than `near` metres.
  function stone(cell, x, y, z) {
    let d = near
    for (const q of cell.air) {
      let e
      if (q.run) e = passage(q, x, y, z)
      else if (q.well) e = hollow(hypot(x - q.x, z - q.z) - WELL, abs(y - (q.y0 + q.y1) / 2) - (q.y1 - q.y0) / 2, -9)
      else {
        e = hollow(abs(x - q.cx) - q.hx, abs(y - q.cy) - q.hy, abs(z - q.cz) - q.hz)
        if (q.rough && y > q.floor + 0.3) e += q.rough * Math.sin(x * 1.3 + z) * Math.sin(y * 1.7 - z * 1.1)
      }
      if (e < d) d = e
    }
    for (const q of cell.solid) if (y > q.y0 && y < q.y1) d = max(d, q.r - hypot(x - q.x, z - q.z))
    return d
  }
  // How far a point lies inside rock that no blade opens.
  const warded = (x, y, z) =>
    max(-outside(abs(x - shell.x) - shell.hx, -99, abs(z - shell.z) - shell.hz), frame.y + ROCK - y, frame.rim(x, z) + 1.5, y - frame.y - top + 2)
  // The rock alone is what gets drawn; gates have models of their own.
  function rock(x, y, z, cell = at(x, z)) {
    if (!cell) return near
    let d = stone(cell, x, y, z)
    if (cell.strokes) {
      let cut = 99
      for (const s of cell.strokes) cut = min(cut, edgeOf(s, x, y, z))
      if (cut < d) d = min(d, max(cut, warded(x, y, z)))
    }
    return d
  }
  function sample(x, y, z) {
    const cell = at(x, z)
    let d = rock(x, y, z, cell)
    if (cell) for (const g of cell.gates) {
      if (!g.shut) continue
      if (g.lid) {
        d = max(d, -max(hypot(x - g.x, z - g.z) - WELL - 0.2, abs(y - g.y + 0.5) - 0.5))
        continue
      }
      const u = abs(x - g.x) - (g.along ? 0.3 : 2.7), w = abs(z - g.z) - (g.along ? 2.7 : 0.3)
      d = max(d, -outside(u, abs(y - g.y - 2.1) - 2.4, w))
    }
    return d
  }
  // Paint: flagstones underfoot, masonry around, living rock behind it.
  function materialAt(x, y, z) {
    const cell = at(x, z)
    if (!cell) return 11
    if (warded(x, y, z) > 0 && stone(cell, x, y, z) > 0.5) return 11
    let skin = 9, base = null
    for (const q of cell.air) {
      if (q.pit) continue
      let e, f
      if (q.run) {
        f = slope(q, q.along ? x : z)
        e = passage(q, x, y, z)
      } else if (q.well) {
        f = -Infinity
        e = max(hypot(x - q.x, z - q.z) - WELL, abs(y - (q.y0 + q.y1) / 2) - (q.y1 - q.y0) / 2)
      } else {
        f = q.floor
        e = outside(abs(x - q.cx) - q.hx, abs(y - q.cy) - q.hy, abs(z - q.cz) - q.hz)
      }
      if (e < skin) { skin = e; base = f }
    }
    if (skin < 0.5) return y < base + 0.35 ? 7 : 12
    const vein = hash3(floor(x / 2.8), floor(y / 2.4), floor(z / 2.8), seed)
    if (vein > 0.945) return 2
    if (vein > 0.91) return 3
    if (vein > 0.885) return 4
    return 5
  }

  return {
    crypt: true, level, seed, layout, rooms, links, gates, traps, torches, secrets, solid, air, y: frame.y,
    rock, sample, materialAt, warded,
    add: (data) => {
      const pad = data[6] + 1
      spread(min(data[0], data[3]) - pad, max(data[0], data[3]) + pad, min(data[2], data[5]) - pad, max(data[2], data[5]) + pad, (c) => (c.strokes ??= []).push(data))
    },
    roomAt: (x, z, pad = 0) => rooms.find((r) => abs(x - r.x) < r.hx + pad && abs(z - r.z) < r.hz + pad),
  }
}
function extent(q) {
  if (q.well) return [q.x - WELL, q.x + WELL, q.z - WELL, q.z + WELL]
  if (!q.run) return [q.cx - q.hx, q.cx + q.hx, q.cz - q.hz, q.cz + q.hz]
  return q.along ? [q.s, q.e, q.c - HALL / 2, q.c + HALL / 2] : [q.c - HALL / 2, q.c + HALL / 2, q.s, q.e]
}
function edgeOf(s, x, y, z) {
  const u = s[3] - s[0], v = s[4] - s[1], w = s[5] - s[2]
  const t = clamp(((x - s[0]) * u + (y - s[1]) * v + (z - s[2]) * w) / (u * u + v * v + w * w || 1), 0, 1)
  return max(hypot(x - s[0] - u * t, y - s[1] - v * t, z - s[2] - w * t) - s[6], s[8] - y)
}

// ---- The whole labyrinth, in the ground ----
// Where the block lies for a mouth that opens towards -f. The ground above it
// has to reach `cover` so that no hall ever pokes out of a hillside.
export function site(mouth, f, col) {
  const u = (col - (GRID - 1) / 2) * PITCH, m = DOOR + STAIR
  return { x: mouth.x + f.z * u + f.x * m, z: mouth.z - f.x * u + f.z * m, half: SQUARE }
}
export function burrow({ id, seed, floors, theme = 0, mouth, f, col, salt = 0 }) {
  const roof = floor((mouth.y - 5) / CHUNK_STEP) * CHUNK_STEP, base = roof - COVER
  const centre = site(mouth, f, col)
  const u0 = (col - (GRID - 1) / 2) * PITCH
  const world = (u, v) => [centre.x - f.z * u - f.x * v, centre.z + f.x * u - f.z * v]
  // Both footprints snap to the lattice of the mesh chunks.
  const rect = (u0, u1, v0, v1) => {
    const [ax, az] = world(u0, v0), [bx, bz] = world(u1, v1)
    const lo = (a, b) => floor(min(a, b) / SPAN) * SPAN, hi = (a, b) => ceil(max(a, b) / SPAN) * SPAN
    return { x0: lo(ax, bx), x1: hi(ax, bx), z0: lo(az, bz), z1: hi(az, bz) }
  }
  const square = rect(-SQUARE, SQUARE, -SQUARE, SQUARE), strip = rect(u0 - 6, u0 + 6, SQUARE - 16, DOOR + STAIR + 5)
  const box = {
    x0: min(square.x0, strip.x0), x1: max(square.x1, strip.x1),
    z0: min(square.z0, strip.z0), z1: max(square.z1, strip.z1),
  }
  const beyond = (q, x, z) => max(q.x0 - x, x - q.x1, q.z0 - z, z - q.z1)
  const rim = (x, z) => min(beyond(square, x, z), beyond(strip, x, z))
  // One long flight of stairs, under the open sky for its first few steps.
  const along = f.x !== 0
  const [door] = [world(u0, DOOR)].map(([x, z]) => (along ? x : z)), lip = along ? mouth.x : mouth.z
  const up = lip > door
  const stair = {
    run: true, stair: true, along, c: along ? mouth.z : mouth.x,
    s: up ? door - 0.6 : lip, e: up ? lip : door + 0.6, s0: min(door, lip), e0: max(door, lip),
    ya: up ? base : mouth.y, yb: up ? mouth.y : base,
  }
  const sky = 8.6
  function gape(x, y, z) {
    const u = along ? x : z, v = along ? z : x
    if (abs(v - stair.c) > HALL / 2 + 4 || u < stair.s - 4 || u > stair.e + 4) return 9
    const a = passage(stair, x, y, z)
    const m = abs(u - lip) - sky, w = abs(v - stair.c) - HALL / 2, b = slope(stair, u) - y
    if (up ? u > lip : u < lip) return a
    return min(a, m > 0 || w > 0 || b > 0 ? outside(m, b, w) : min(smax(smax(m, w), b), 0.24))
  }
  let halls = null
  const cuts = []
  function hall(n) {
    if (!halls) {
      halls = []
      for (let level = 1, start = [col, GRID - 1]; level <= floors; level++) {
        const last = level === floors
        const s = (seed ^ Math.imul(id + 1, 40503) ^ Math.imul(level * 31 + vault.salt * 977, 2654435761)) >>> 0
        const layout = plan(s, { level, last, start })
        const g = layout.rooms[layout.goal]
        start = [g.i, g.k]
        halls.push(carve(s, layout, { ...centre, y: base - DEEP * (level - 1), f, box, rim }, { level, well: !last, stair: level === 1 && stair }))
      }
      for (const s of cuts) for (const h of halls) h.add(s)
    }
    return halls[n]
  }
  const bed = base + LID - DEEP
  const levelOf = (y) => (y > bed ? 0 : min(floors - 1, ceil((bed - y) / DEEP)))
  const floorAt = (y) => hall(levelOf(y))
  const sample = (x, y, z) => floorAt(y).sample(x, y, z)
  const bottom = base - DEEP * (floors - 1) + PIT - 1
  const dirty = new Set(), cracks = new Set()
  const slot = (x, y, z) => floor(x / CHUNK_STEP) + ',' + floor(y / CHUNK_STEP) + ',' + floor(z / CHUNK_STEP)
  function each(x0, x1, y0, y1, z0, z1, put) {
    for (let k = floor(max(z0, box.z0) / SPAN); k * SPAN < min(z1, box.z1); k++)
      for (let j = floor((y0 - roof) / SPAN); j <= min(-1, floor((y1 - roof) / SPAN)); j++)
        for (let i = floor(max(x0, box.x0) / SPAN); i * SPAN < min(x1, box.x1); i++)
          if (rim((i + 0.5) * SPAN, (k + 0.5) * SPAN) < 0) put(i + ',' + j + ',' + k)
  }
  // The share of a stroke that falls below the roof plane.
  function edit(data, record) {
    const [ax, ay, az, bx, by, bz, r] = data
    const pad = r + 1
    const lo = (v) => floor(v / CHUNK_STEP) * CHUNK_STEP
    const y0 = lo(min(ay, by) - pad), y1 = max(ay, by) + pad
    const x0 = lo(min(ax, bx) - pad), x1 = max(ax, bx) + pad, z0 = lo(min(az, bz) - pad), z1 = max(az, bz) + pad
    if (y0 >= roof || x1 < box.x0 || x0 > box.x1 || z1 < box.z0 || z0 > box.z1) return null
    const counts = Array(13).fill(0)
    let volume = 0, bedrock = 0, blast = null
    if (record)
      for (let z = z0; z <= z1; z += CHUNK_STEP)
        for (let x = x0; x <= x1; x += CHUNK_STEP) {
          if (rim(x, z) >= 0) continue
          for (let y = y0; y <= y1 && y < roof; y += CHUNK_STEP) {
            const raw = edgeOf(data, x, y, z)
            if (raw > 0.65) continue
            const h = floorAt(y)
            const f = h.sample(x, y, z), edge = max(raw, h.warded(x, y, z))
            if (raw <= 0 && f > 0 && edge > 0) bedrock++
            if (f <= edge) continue
            const kind = h.materialAt(x, y, z)
            if (edge <= 0 && f > 0) {
              counts[kind]++
              if (kind === 4 && !blast) blast = { x, y, z }
            }
            volume += (ease((f + 0.3) * 1.5) - ease((edge + 0.3) * 1.5)) * CHUNK_STEP ** 3
            cracks.add(slot(x, y, z))
          }
        }
    const keep = () => {
      cuts.push(data)
      if (!halls) return
      for (const h of halls) h.add(data)
      each(x0, x1, y0, y1, z0, z1, (key) => dirty.add(key))
    }
    if (!record || volume > 0) keep()
    return { volume, counts, blast, crack: 0, bedrock, keep }
  }
  const vault = {
    id, seed, floors, theme, mouth, f, salt, roof, base, box, square, strip, stair, centre, bottom, dirty, rim,
    hall, levelOf, sample, edit, gape,
    rock: (x, y, z) => floorAt(y).rock(x, y, z),
    inside: (x, z) => rim(x, z) < 0,
    materialAt: (x, y, z) => floorAt(y).materialAt(x, y, z),
    freshAt: (x, y, z) => (cracks.has(slot(x, y, z)) ? 3 : 0),
    // The open stairwell belongs to the masonry of the crypt.
    skin(x, y, z) {
      if (gape(x, y, z) > 0.5) return 0
      return y < slope(stair, along ? x : z) + 0.35 ? 7 : 12
    },
    surface(x, z, from) {
      let y = min(from, roof), a = sample(x, y, z)
      if (a > 0) {
        for (let i = 0; i < 10 && a > 0; i++) a = sample(x, (y += 0.5), z)
        if (a > 0) return y
      }
      while (y > bottom) {
        const b = sample(x, y - 0.5, z)
        if (b > 0) return y - (0.5 * a) / (a - b)
        y -= 0.5
        a = b
      }
      return bottom
    },
    // Which mesh chunks can contain a wall at all, floor by floor.
    chunks() {
      const set = new Set()
      for (let n = 0; n < floors; n++)
        for (const q of hall(n).air) {
          const [x0, x1, z0, z1] = extent(q)
          const [y0, y1] = q.run ? [min(q.ya, q.yb), max(q.ya, q.yb) + RISE] : q.well ? [q.y0, q.y1] : [q.floor, q.cy + q.hy]
          each(x0 - 1, x1 + 1, y0 - 1, y1 + 1, z0 - 1, z1 + 1, (key) => set.add(key))
        }
      for (const s of cuts) {
        const pad = s[6] + 1
        each(min(s[0], s[3]) - pad, max(s[0], s[3]) + pad, min(s[1], s[4]) - pad, max(s[1], s[4]) + pad, min(s[2], s[5]) - pad, max(s[2], s[5]) + pad, (key) => set.add(key))
      }
      return set
    },
    // New halls behind the same mouth. Holes from the surface stay open.
    renew(n) {
      vault.salt = n
      halls = null
      cracks.clear()
      dirty.clear()
      const gone = cuts.filter((s) => max(s[1], s[4]) + s[6] + 1 < roof)
      cuts.splice(0, cuts.length, ...cuts.filter((s) => !gone.includes(s)))
      return gone
    },
  }
  return vault
}
