// Run with Node 22+ from the game directory: node --test tests.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Run,
  create,
  floor,
  zone,
  zones,
  roll,
  stats,
  value,
  sell,
  price,
  traits,
  nextXP,
  arts,
} from './core.js'

import { BOTTOM, resetBody } from './world.js'
import { vigour } from './bestiary.js'

const dt = 1 / 60
const still = { x: 0, z: 0 }
const load = (world) => new Run(world)
const snapshot = (world) => JSON.parse(JSON.stringify(world))

// Suppress randomness in critical hits and loot only for the current test.
function deterministic(t) {
  let seed = 0xc0ffee
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  })
}

const template = create(42).p
const world = (d = 1, seed = 42) => floor(structuredClone(template), d, seed)
const xyz = (x, y, z) => ({ x, y, z })
// The general only comes down once three seals have been collected.
function general(d, seed) {
  const r = load(world(d, seed))
  r.w.jade = 3
  r.fulfil()
  return r.w
}
const near = (a, b, tol = 0.03) => assert.ok(Math.abs(a - b) < tol, `Expected ${a} near ${b}`)
const gear = (p) => [...p.equip, ...p.bag].filter(Boolean)

// Analytic laboratory terrain for unit tests of slashing, knocking back, mining, cover & aiming.
function arena(depth = 1, shape = (x, y, z) => -y, material = () => 1) {
  const base = world(depth)
  const w = {
    version: 7,
    p: structuredClone(template),
    d: depth,
    seed: 42,
    strokes: [],
    time: 0,
    boss: depth % 3 === 0,
    gate: { ...base.gate },
    checkpoint: xyz(0, 0, 0),
    lit: [0],
    jade: 0,
    open: false,
    shots: [],
    enemies: [],
    drops: [],
    yaw: 0,
    pitch: 0.24,
  }
  resetBody(w.p, xyz(0, 0, 0))
  const cracks = new Map()
  const cuts = []
  const strokeEdge = (d, x, y, z) => {
    const [ax, ay, az, bx, by, bz, r, , base] = d
    const u = bx - ax, v = by - ay, dz = bz - az
    const inv = 1 / (u * u + v * v + dz * dz || 1)
    const t = Math.min(1, Math.max(0, ((x - ax) * u + (y - ay) * v + (z - az) * dz) * inv))
    return Math.max(Math.hypot(x - (ax + u * t), y - (ay + v * t), z - (az + dz * t)) - r, base - y)
  }
  const sample = (x, y, z) => {
    let f = shape(x, y, z)
    for (const c of cuts) {
      const e = strokeEdge(c, x, y, z)
      if (e < f) f = e
    }
    return f
  }
  const get = (x, y, z) => sample(x, y, z) > 0
  const surface = (x, z, from = 18) => {
    let y = from, a = sample(x, y, z)
    for (let cy = from - 0.2; cy >= -20; cy -= 0.2) {
      const b = sample(x, cy, z)
      if (a <= 0 && b > 0) return y + ((cy - y) * a) / (a - b)
      y = cy; a = b
    }
    return BOTTOM - 1
  }
  const cut = (a, b, r, strength = 1, base = -35) => {
    const data = [a.x, a.y, a.z, b.x, b.y, b.z, r, strength, base]
    if (r <= 0 || r > 6 || !data.every(Number.isFinite)) return null
    let volume = 0, crack = 0, changed = false, blast = null
    const counts = Array(13).fill(0)
    const step = 0.25
    const cellVol = step ** 3
    const snap0 = (v) => Math.floor(v / step) * step
    for (let z = snap0(Math.min(a.z, b.z) - r - step); z <= Math.max(a.z, b.z) + r + step; z += step)
      for (let y = snap0(Math.min(a.y, b.y) - r - step); y <= Math.max(a.y, b.y) + r + step; y += step)
        for (let x = snap0(Math.min(a.x, b.x) - r - step); x <= Math.max(a.x, b.x) + r + step; x += step) {
          const e = strokeEdge(data, x, y, z)
          if (e > 0.4) continue
          const f = sample(x, y, z)
          if (f <= e) continue
          const k = material(x, y, z)
          const key = `${Math.round(x / step)},${Math.round(y / step)},${Math.round(z / step)}`
          if (k === 9 && (cracks.get(key) || 0) < 2 && strength < 3) {
            if (e <= 0 && f > 0) {
              cracks.set(key, (cracks.get(key) || 0) + strength)
              crack++; changed = true
            }
            continue
          }
          if (e <= 0 && f > 0) {
            counts[k]++
            if (k === 4 && !blast) blast = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10 }
          }
          volume += Math.max(0, Math.min(1, (f + 0.2) * 2) - Math.min(1, Math.max(0, (e + 0.2) * 2))) * cellVol
          changed = true
        }
    if (!changed) return null
    if (volume > 0) cuts.push(data)
    w.strokes.push(data)
    return { volume, counts, blast, crack, kind: counts.indexOf(Math.max(...counts)) || 5 }
  }
  const labLand = {
    halfX: 40, halfZ: 40, bottom: -25, top: 20,
    sample, get, surface, cut, checkpoints: [], geysers: [],
    hasStrokeAt: () => cuts.length > 0,
    field: [],
  }
  Object.defineProperty(w, 'land', { value: labLand, configurable: true })
  return new Run(w)
}
function enemy(x, y, z, kind = 'oni') {
  return {
    x,
    y,
    z,
    kind,
    hp: 999,
    max: 999,
    cd: 0,
    ang: 0,
    wind: 0,
    stun: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    grounded: true,
  }
}
function claimChoice(r) {
  const p = r.w.p
  while (p.choices.length) {
    const options = p.choices.shift()
    assert.equal(options.length, 3)
    assert.equal(new Set(options).size, 3)
    assert.ok(options.every((i) => arts[i]))
    const chosen = options[0]
    p.arts[chosen]++
    r.refresh()
    if (chosen === 2) p.hp = r.s.hp
  }
}

// Drive the simulation through each landing and wait for the next takeoff.
// Only the active character's standard controls are used for the route.
function approach(r, x, z, jump = false, attack = false) {
  const { p } = r.w
  for (let i = 0; i < 105; i++) {
    const dx = x - p.x,
      dz = z - p.z,
      gain = Math.min(3, 1 / (Math.hypot(dx, dz) || 1))
    const out = r.step(dt, { x: dx * gain, z: dz * gain, jump: jump && (i === 0 || i === 21), attack })
    if (out === 'choice') claimChoice(r)
    if (out === 'dead' || out === 'descend') return out
  }
  assert.ok(
    Math.hypot(p.x - x, p.z - z) < 0.1 && p.grounded,
    `Failed to land at ${x}, ${z}: ${p.x}, ${p.y}, ${p.z}`,
  )
}
function leap(r, i) {
  const [x, , z] = r.land.perches[i]
  return approach(r, x, z, true)
}

test('biomes repeat, depth scales enemies and switching islands keeps equipment', () => {
  const p = create(5).p
  p.gold = 123
  p.equip[0].plus = 2
  for (let d = 1; d <= 3 * zones.length; d++) {
    assert.equal(zone(d), zone(d + 3 * zones.length))
    assert.ok(zones[zone(d)])
  }
  let maxHp = 0
  for (const d of [1, 3, 4, 39, 10000]) {
    const w = floor(p, d, 20)
    assert.equal(w.p, p)
    assert.equal(w.p.gold, 123)
    assert.equal(w.p.equip[0].plus, 2)
    assert.equal(w.boss, d % 3 === 0)
    assert.equal(w.enemies.length, 0)
    const oni = vigour('oni', d)
    assert.ok(Number.isFinite(oni) && oni > maxHp)
    maxHp = oni
    assert.deepEqual(w.strokes, [])
    assert.ok(w.drops.some((q) => q.kind === 'potion'))
    assert.ok(w.drops.some((q) => q.kind === 'chest'))
  }
})

test('horizontal drilling cuts a walkable gallery and respects facing and tap reach', () => {
  const r = arena(1, (x, y, z) => Math.max(-y, -z - 1.77, x - 3.24, y - 4.2))
  const { p } = r.w
  p.ki = 0
  p.ang = Math.PI / 2
  near(r.aim('dig', 0).x, 3.24)
  p.ang = Math.PI
  near(r.aim('dig', 0).z, -1.77)
  near(r.aim('up').y, 4.2)
  for (let i = 0; i < 52; i++) r.step(dt, { ...still, dig: true, tilt: 0 })
  assert.ok(p.z < -4.1 && p.ki > 0 && p.dug > 0)
  assert.ok(p.y > -0.6 && p.y < 0.1)
  for (let z = -2.0; z >= -4; z -= 0.25) {
    assert.ok(!r.land.get(0, 0.15, z) && !r.land.get(0, 1.5, z))
    assert.ok(r.land.get(0, -0.7, z))
    assert.ok(r.land.get(-1.65, 0.8, z))
  }
  const old = p.dug
  assert.equal(r.drill('dig', 0, xyz(19, 0, 0)), false)
  assert.equal(p.dug, old)
  const target = xyz(3.36, 0.83, -2)
  assert.ok(r.land.get(target.x, target.y, target.z))
  assert.ok(r.drill('dig', 0, target))
  assert.ok(!r.land.get(target.x, target.y, target.z))
  const roof = r.aim('up')
  assert.ok(roof && r.land.get(p.x, roof.y + 0.4, p.z))
  assert.ok(r.drill('up'))
  assert.ok(!r.land.get(p.x, roof.y + 0.4, p.z))
})

test('a quick dig on the starting plateau leaves the ground under the ninja intact', () => {
  const r = load(create(42))
  r.w.enemies = []
  const { p } = r.w
  const start = { ...p }
  r.step(dt, { ...still, dig: true })
  for (let i = 0; i < 59; i++) r.step(dt, still)
  near(r.land.surface(start.x, start.z), start.y, 0.05)
  near(p.y, start.y, 0.1)
  assert.ok(p.grounded)
})

test('holding dig on an empty flat floor ignores camera angles and never digs a trench', () => {
  const height = 0.137 // Between density samples, like the floor in a real cave.
  for (const [pitch, yaw] of [
    [0.312, 0],
    [1.43, 1.2],
    [-1.43, -2.4],
  ]) {
    const r = arena(1, (x, y) => height - y)
    Object.assign(r.w, { pitch, yaw })
    const { p } = r.w
    p.y = height
    p.ang = -0.75
    const d = r.direction('dig')
    near(d.y, 0, 1e-6)
    near(d.x, Math.sin(p.ang), 1e-6)
    near(d.z, Math.cos(p.ang), 1e-6)
    for (let i = 0; i < 60; i++) r.step(dt, { ...still, dig: true })
    assert.ok(p.x * d.x + p.z * d.z > 4)
    near(p.x * d.z - p.z * d.x, 0)
    near(p.y, height)
    near(r.land.surface(p.x, p.z), height)
    near(r.land.surface(0, 0), height)
    assert.ok(p.grounded)
  }
})

test('holding dig without steering stops at a drop', () => {
  const r = arena(1, (x, y, z) => Math.min(-y, z + 3.2))
  const { p } = r.w
  for (let i = 0; i < 60; i++) r.step(dt, { ...still, dig: true })
  assert.ok(p.z < -1 && p.z > -3.2)
  near(p.y, 0)
  assert.ok(p.grounded)
})

test('the drill keeps a level heading after breaking through a thin wall', () => {
  const r = arena(1, (x, y, z) => Math.max(-y, 0.4 - Math.abs(z + 1.6)))
  const { p } = r.w
  assert.ok(r.land.get(0, 0.8, -1.6))
  for (let i = 0; i < 60; i++) r.step(dt, { ...still, dig: true })
  assert.ok(!r.land.get(0, 0.8, -1.6))
  assert.ok(p.z < -3 && p.dug > 0)
  near(p.y, 0)
  for (const stroke of r.w.strokes) near(stroke[1], stroke[4], 0.001)
  // Sample the floor from inside the tunnel, below the remaining overhang.
  for (let z = 0; z > -7; z -= 0.5) near(r.land.surface(0, z, 0.8), 0)
})

test('dig follows the ninja through solid rock even with the camera pointed elsewhere', () => {
  const r = arena(1, (x, y) => Math.max(-y, x - 1.6))
  const { p } = r.w
  r.w.pitch = 1.43
  r.w.yaw = -Math.PI / 2
  p.ang = Math.PI / 2
  near(r.aim('dig').x, 1.6)
  for (let i = 0; i < 60; i++) r.step(dt, { ...still, dig: true })
  assert.ok(p.x > 4 && p.dug > 5)
  near(p.z, 0)
  near(p.y, 0)
  for (let x = 2; x <= 4; x += 0.4) {
    assert.ok(!r.land.get(x, 0.2, 0) && !r.land.get(x, 1.5, 0))
    assert.ok(r.land.get(x, -0.1, 0))
  }
})

test('movement steers a level tunnel and releasing the stick keeps the last heading', () => {
  const r = arena(1, (x, y) => Math.max(-y, -x - 1.6))
  const { p } = r.w
  p.ang = Math.PI / 2
  r.w.pitch = -1.43
  for (let i = 0; i < 60; i++) r.step(dt, { x: i < 20 ? -1 : 0, z: 0, dig: true })
  assert.ok(p.x < -4)
  near(p.y, 0)
  near(p.z, 0)
  near(r.direction('dig').x, -1)
  assert.ok(!r.land.get(-4, 1, 0))
})

test('steering a drill rotates its side cut, with movement taking priority over fine turns', () => {
  const r = arena(1, (x, y) => Math.max(-y, x - 1.5))
  const { p } = r.w
  p.equip[0].mods = [11]
  r.refresh()
  r.step(dt, { ...still, dig: true, heading: Math.PI / 2 })
  const fork = r.w.strokes.at(-1)
  near(fork[3] - fork[0], 0)
  near(fork[5] - fork[2], 1.3)
  near(p.ang, Math.PI / 2)
  r.step(dt, { x: 0, z: 1, dig: true, heading: -Math.PI / 2 })
  r.step(dt, { ...still, dig: true })
  near(p.ang, 0)
  near(r.w.yaw, 0)
})

test('horizontal drilling cannot stop gravity in midair', () => {
  const r = arena()
  const { p } = r.w
  Object.assign(p, { grounded: false, y: 6, vy: -8, boreTime: 0.27 })
  for (let i = 0; i < 10; i++) r.step(dt, { ...still, dig: true })
  assert.ok(p.vy < -8 && p.y < 4.65)
})

test('explicit tilt still drills diagonally and the dedicated shaft control stays vertical', () => {
  for (const down of [false, true]) {
    const r = arena()
    const { p } = r.w
    r.w.pitch = -1.43
    const input = down ? { down: true } : { dig: true, tilt: 0.55 }
    for (let i = 0; i < 45; i++) r.step(dt, { ...still, ...input })
    assert.ok(p.y < -1 && p.dug > 0)
    near(p.x, 0)
    if (down) near(p.z, 0)
    else assert.ok(p.z < -2)
  }
})

test('mining an explosive vein propagates once, heals, pays gold and cannot double-hit', () => {
  const kind = (x, y, z) => {
    if (Math.abs(z) > 0.2 || Math.abs(y + 2) > 0.2) return 1
    if (Math.abs(x) < 0.2 || Math.abs(x - 2) < 0.2) return 4
    if (x < -1.5) return 2
    if (x > 3.5) return 3
    return 1
  }
  const r = arena(1, undefined, kind),
    p = r.w.p
  p.hp = 70
  p.ki = 0
  const victim = enemy(1, 0, 0)
  r.w.enemies.push(victim)
  const center = xyz(0, -2, 0)
  const events = []
  r.emit = (type) => events.push(type)
  assert.ok(r.breakRock(center, center, 0.61))
  assert.equal(events.filter((type) => type === 'blast').length, 2)
  assert.equal(events.filter((type) => type === 'hit').length, 1)
  assert.ok(p.hp > 70 && p.gold > 0 && p.ki > 0)
  const after = snapshot(p)
  assert.equal(r.breakRock(center, center, 0.61), false)
  assert.deepEqual(snapshot(p), after)
})

test('mining traits enlarge or split a bore and break hard rock immediately', () => {
  const r = arena(1, undefined, () => 9),
    p = r.w.p
  r.drill('down')
  assert.ok(r.land.get(0, -0.4, 0))
  const ordinary = r.w.strokes[0][6]
  p.equip[0].mods = [9, 10]
  r.refresh()
  r.drill('down')
  assert.ok(!r.land.get(0, -0.4, 0))
  near(r.w.strokes.at(-1)[6], ordinary + 0.26)
  p.equip[0].mods = [10, 11]
  r.refresh()
  const n = r.w.strokes.length
  r.drill('dig', 0.5)
  assert.equal(r.w.strokes.length, n + 2)
  const fork = r.w.strokes.at(-1)
  near(fork[3] - fork[0], 1.3)
})

test('mining stores three shards, a slash spends one and damages a distant enemy', (t) => {
  deterministic(t)
  const r = arena(),
    p = r.w.p
  for (const x of [-6, -3, 3, 6]) {
    const q = xyz(x, -1.5, 0)
    assert.ok(r.breakRock(q, q, 1.1))
  }
  assert.equal(p.shards, 3)
  const e = enemy(0, 0, -5)
  e.stun = 3
  r.w.enemies.push(e)
  r.step(dt, { ...still, attack: true })
  assert.equal(p.shards, 2)
  assert.equal(r.w.shots.filter((q) => q.shard && q.friendly).length, 1)
  assert.equal(e.hp, e.max)
  for (let i = 0; i < 22; i++) r.step(dt, still)
  assert.ok(e.hp < e.max)
  assert.equal(r.w.shots.length, 0)
})

test('a shard stops at the wall without chipping it', () => {
  const r = arena(1, (x, y, z) => Math.max(-y, -z - 3.7))
  r.w.p.shards = 1
  r.w.pitch = 0
  r.slash()
  assert.equal(r.w.p.shards, 0)
  assert.ok(r.land.get(0, 0.82, -4))
  for (let i = 0; i < 24; i++) r.step(dt, still)
  assert.equal(r.w.shots.length, 0)
  assert.ok(r.land.get(0, 0.82, -4))
  assert.equal(r.w.strokes.length, 0)
})

test('zero-energy shaft mining hits unbreakable bedrock and allows safe return or starting a new realm', (t) => {
  deterministic(t)
  const r = load(create(42)),
    p = r.w.p
  r.w.enemies = []
  p.ki = 0
  const startY = p.y
  for (let i = 0; i < 680; i++) {
    const out = r.step(dt, { ...still, down: true })
    if (out === 'choice') claimChoice(r)
    assert.notEqual(out, 'descend')
  }
  const surfH = r.land.macroInfo(p.x, p.z).h
  const bedrockY = surfH - 40
  assert.ok(!r.w.through && p.dug > 0 && p.y < startY - 5 && p.y > BOTTOM)
  const events = []
  r.emit = (type) => events.push(type)
  assert.equal(r.breakRock(xyz(p.x, bedrockY, p.z), xyz(p.x, bedrockY, p.z), 2.2, 3), false)
  assert.ok(events.includes('crack'))
  const saved = snapshot(r.w)
  const stay = load(snapshot(saved))
  stay.surface()
  assert.ok(!stay.w.through && !stay.w.p.mineExit)
  assert.equal(stay.step(dt, still), undefined)
  assert.ok(stay.w.p.grounded && stay.w.p.y >= surfH - 2)
  assert.deepEqual(stay.w.strokes, saved.strokes)
  const next = load(floor(saved.p, 2, 567))
  assert.equal(next.w.d, 2)
  assert.equal(next.w.p.dug, p.dug)
  assert.equal(next.w.p.gold, p.gold)
  assert.ok(!next.w.p.mineExit && !next.w.through)
  assert.deepEqual(next.w.strokes, [])
  assert.equal(next.step(dt, still), undefined)
  assert.ok(next.w.p.grounded)
})

test('a shallow pit, then a fall over the edge, both allow safe recall', () => {
  const r = load(create(13)),
    p = r.w.p
  r.w.enemies = []
  const original = { ...p }
  r.step(dt, { ...still, down: true })
  for (let j = 0; j < 60; j++) r.step(dt, still)
  assert.ok(p.grounded && p.y < original.y - 1)
  r.surface()
  assert.ok(p.y > 3.6 && !r.land.get(original.x, original.y - 0.1, original.z))
  Object.assign(p, { x: 29, z: 0, y: 1, vy: -12 })
  for (let i = 0; i < 120; i++) assert.equal(r.step(dt, still), undefined)
  assert.ok(p.grounded && p.y > 0)
  assert.ok(r.land.get(p.x, p.y - 0.5, p.z))
})

test('collect three distant magatama across the vast realm, then exit via the summit sanctuary', (t) => {
  deterministic(t)
  const w = create(1),
    r = load(w),
    p = w.p
  w.enemies = []
  const jades = w.drops.filter((q) => q.kind === 'jade')
  assert.ok(jades.length >= 3)
  for (const q of jades) assert.ok(Math.hypot(q.x - r.land.spawn.x, q.z - r.land.spawn.z) > 250)
  for (let k = 0; k < 3; k++) {
    const q = jades[k]
    const sy = r.land.surface(q.x + 1.8, q.z, r.land.top)
    resetBody(p, xyz(q.x + 1.8, sy, q.z))
    approach(r, q.x, q.z, false)
    assert.equal(w.jade, k + 1)
    assert.equal(w.open, k === 2)
  }
  assert.ok(w.open && p.level > 1)
  assert.equal(
    p.arts.reduce((a, b) => a + b),
    p.level - 1,
  )
  assert.ok(gear(p).some((item) => item.grade === 3))
  const gy = r.land.surface(w.gate.x - 4.2, w.gate.z, r.land.top)
  resetBody(p, xyz(w.gate.x - 4.2, gy, w.gate.z))
  assert.equal(approach(r, w.gate.x, w.gate.z, false), 'descend')
  assert.ok(!w.through)
  r.surface()
  assert.equal(r.step(dt, still), undefined)
  assert.ok(w.open && w.jade === 3)
})

test('item grades, traits, upgrades and automatic conversion protect legendary drops', (t) => {
  deterministic(t)
  for (let i = 0; i < 500; i++) {
    const min = i % 4,
      slot = i % 3
    const item = roll(i + 1, min, slot)
    assert.equal(item.slot, slot)
    assert.ok(item.grade >= min && item.grade <= 3)
    assert.equal(item.mods.length, [0, 1, 1, 2][item.grade])
    assert.equal(new Set(item.mods).size, item.mods.length)
    assert.ok(item.mods.every((m) => traits[m]))
    const better = { ...item, plus: 1 }
    assert.ok(value(better) > value(item))
    assert.ok(price(better) > price(item))
    assert.ok(sell(better) < sell(item) + price(item))
  }
  const r = arena(),
    p = r.w.p
  p.equip = [0, 1, 2].map((i) => roll(3, 1, i))
  r.refresh()
  for (let i = 0; i < 24; i++) r.loot(2)
  assert.equal(p.gold, 0)
  assert.equal(p.bag.length, 24)
  r.loot(3)
  assert.equal(p.bag.length, 25)
  assert.equal(p.bag[0].grade, 3)
  assert.equal(p.gold, 0)
  Math.random.mock.mockImplementation(() => 0.95)
  r.loot(0)
  assert.equal(p.bag.length, 25)
  // A full bag melts plain finds down for the forge instead of losing them.
  assert.equal(p.gold, 0)
  assert.ok(p.mats.steel > 0)
  assert.deepEqual(r.s, stats(p))
})

test('early level-ups heal fully, deeper ones by 25%, and high art ranks have smaller gains', (t) => {
  deterministic(t)
  for (const d of [3, 4]) {
    const r = arena(d),
      p = r.w.p
    p.hp = 3
    r.level(nextXP(p))
    assert.equal(p.hp, d <= 3 ? r.s.hp : 3 + Math.round(r.s.hp * 0.25))
  }
  const p = create(123).p
  p.equip[0].power = 1000
  for (const [art, stat] of [
    [0, 'atk'],
    [4, 'spell'],
  ]) {
    const steps = [4, 5, 6].map((rank) => {
      p.arts[art] = rank
      return stats(p)[stat]
    })
    assert.ok(steps[1] < steps[2] && steps[2] - steps[1] < steps[1] - steps[0])
  }
})

test('later boss patterns differ, and delayed volleys survive serialization', () => {
  for (const [d, initial, final] of [
    [3, 10, 10],
    [6, 10, 20],
    [9, 8, 8],
    [12, 16, 16],
    [15, 7, 14],
  ]) {
    const w = general(d, 30)
    const boss = w.enemies.find((e) => e.kind === 'boss')
    w.enemies = [boss]
    Object.assign(w.p, { x: boss.x, y: boss.y, z: boss.z - 1.5 })
    w.yaw = Math.PI
    boss.wind = dt * 0.5
    boss.radius = 3.95
    const r = load(w)
    r.foe(boss, dt)
    assert.equal(w.shots.length, initial)
    if (d === 9) assert.ok(boss.cd < 0.2)
    if (d === 12) assert.equal(new Set(w.shots.map((s) => Math.round(Math.hypot(s.vx, s.vz)))).size, 2)
    const restored = load(snapshot(w))
    for (const sim of [r, restored]) {
      const e = sim.w.enemies[0]
      for (let i = 0; i < 30; i++) sim.foe(e, dt)
      assert.equal(sim.w.shots.length, final)
    }
    assert.deepEqual(snapshot(w.shots), snapshot(restored.w.shots))
  }
})

test('elite mushrooms use triple shots from floor four, bosses resist spell interruption from floor six', (t) => {
  deterministic(t)
  for (const d of [3, 6]) {
    const w = general(d, 44)
    const boss = w.enemies.find((e) => e.kind === 'boss')
    const mushroom = {
      ...enemy(boss.x + 0.7, boss.y, boss.z, 'mushroom'),
      elite: true,
      wind: dt / 2,
    }
    w.enemies = [boss]
    Object.assign(w.p, { x: boss.x, y: boss.y, z: boss.z - 1.5 })
    w.yaw = Math.PI
    const r = load(w)
    r.foe(mushroom, dt)
    assert.equal(w.shots.length, d === 3 ? 1 : 3)
    boss.wind = 0.5
    const before = boss.hp
    r.step(dt, { ...still, spell: true })
    assert.ok(boss.hp < before)
    assert.equal(boss.wind > 0, d > 3)
  }
})

test('potion remains when healthy and fully stocked, invulnerability blocks repeated damage, death is reported', () => {
  const r = arena(),
    p = r.w.p
  r.w.drops.push({ kind: 'potion', x: p.x, y: p.y, z: p.z })
  p.pills = 3
  r.step(dt, still)
  assert.equal(r.w.drops.length, 1)
  p.inv = 0
  r.damage(50)
  r.damage(50)
  assert.equal(p.hp, 50)
  r.step(dt, still)
  assert.equal(r.w.drops.length, 0)
  assert.ok(p.hp > 50)
  p.inv = 0
  r.damage(9999)
  assert.equal(r.step(dt, still), 'dead')
  assert.equal(p.hp, 0)
})

test('dash deals one hit per target, has a cooldown, and spell consumes energy', (t) => {
  deterministic(t)
  const r = arena(),
    p = r.w.p
  const e = { ...enemy(2.5, p.y, p.z), stun: 5 }
  r.w.enemies.push(e)
  for (let i = 0; i < 20; i++) r.step(dt, { x: 1, z: 0, dash: true })
  assert.equal(e.hp, 999 - Math.round(r.s.atk * 1.6))
  assert.ok(p.cool > 0 && p.dash === 0)
  const hp = e.hp
  p.ki = r.s.cost
  r.step(dt, { ...still, spell: true })
  assert.equal(p.ki, 0)
  assert.ok(e.hp < hp)
  const after = e.hp
  r.step(dt, { ...still, spell: true })
  assert.equal(e.hp, after)
})

test('ordinary strikes and hostile shots respect cover until a tunnel opens', (t) => {
  deterministic(t)
  const r = arena(1, (x, y, z) => Math.max(-y, 0.35 - Math.abs(z + 1.2))),
    p = r.w.p
  const e = enemy(0, 0, -2.4)
  p.inv = 0
  e.stun = 5
  r.w.enemies.push(e)
  r.slash()
  assert.equal(e.hp, e.max)
  r.shoot(e, 0, false, 10)
  for (let i = 0; i < 23; i++) r.step(dt, still)
  assert.equal(r.w.shots.length, 0)
  assert.equal(p.hp, 100)
  assert.ok(r.drill('dig', 0))
  r.slash()
  assert.ok(e.hp < e.max)
  r.shoot(e, 0, false, 10)
  for (let i = 0; i < 23; i++) r.step(dt, still)
  assert.equal(p.hp, 90)
})

test('the third strike causes impact damage without eroding the bank', (t) => {
  deterministic(t)
  const r = arena(1, (x, y, z) => Math.max(-y, -z - 5))
  const e = enemy(0, 0, -1)
  r.w.enemies = [e]
  r.w.p.combo = 2
  r.slash()
  assert.ok(e.flight && e.flight.z < 0 && e.hp < e.max)
  const hp = e.hp,
    cuts = r.w.strokes.length
  assert.ok(r.land.get(0, 1, -5.4))
  for (let i = 0; i < 40 && e.flight; i++) r.foe(e, dt)
  assert.ok(!e.flight && e.hp < hp)
  assert.ok(r.land.get(0, 1, -5.4))
  assert.equal(r.w.strokes.length, 0)
  assert.equal(cuts, 0)
})

test('airborne enemies can knock others back but cannot launch a boss', () => {
  const r = arena()
  r.w.enemies = [enemy(0, 0, -1), enemy(0, 0, -2.9), enemy(0, 0, -5, 'boss')]
  const [a, b, boss] = r.w.enemies
  r.launch(a, r.w.p, 19)
  for (let i = 0; i < 40 && a.flight; i++) r.fly(a, dt)
  assert.ok(!a.flight && b.flight && a.hp < a.max && b.hp < b.max)
  for (let i = 0; i < 40 && b.flight; i++) r.fly(b, dt)
  assert.ok(!a.flight && !b.flight && !boss.flight && boss.hp < boss.max)
})

test('an undermined shrine settles on the newly exposed surface', () => {
  const r = load(create(3)),
    { gate } = r.w
  r.w.enemies = []
  const y = gate.y
  assert.ok(r.breakRock(gate, gate, 2.3, 3))
  const surface = r.land.surface(gate.x, gate.z)
  assert.ok(surface < y - 1.7)
  for (let i = 0; i < 45; i++) r.step(dt, still)
  near(gate.y, surface, 0.1)
})

test('save and resume reconstruct density and wear from strokes and retain pending choices', (t) => {
  deterministic(t)
  const r = load(create(42)),
    p = r.w.p
  r.w.enemies = []
  for (let j = 0; j < 40; j++) r.step(dt, { ...still, down: true })
  r.w.pitch = -0.37
  r.w.yaw = 1.5
  r.shoot(p, 0, true, 27)
  r.loot(3)
  r.level(nextXP(p) + 5)
  const saved = snapshot(r.w)
  assert.ok(!('land' in saved) && !('decor' in saved))
  assert.ok(saved.p.shards > 0 && saved.strokes.length > 1 && saved.p.choices.length === 1)
  const restored = load(snapshot(saved))
  assert.deepEqual(snapshot(restored.w), saved)
  assert.deepEqual(restored.s, r.s)
  near(restored.land.sample(p.x, p.y - 1, p.z), r.land.sample(p.x, p.y - 1, p.z), 1e-5)
  assert.equal(restored.land.freshAt(p.x, p.y - 1, p.z), r.land.freshAt(p.x, p.y - 1, p.z))
  for (const sim of [r, restored]) {
    assert.equal(sim.step(dt, still), 'choice')
    claimChoice(sim)
    for (let i = 0; i < 35; i++) sim.step(dt, still)
  }
  assert.deepEqual(snapshot(restored.w), snapshot(r.w))
})

test('tilting the drill straight up or using the ascent button lets the ninja exit a deep shaft', () => {
  for (const input of [{ dig: true, tilt: -1.56 }, { up: true }]) {
    const r = load(create(42)),
      p = r.w.p,
      top = p.y
    r.w.enemies = []
    for (let i = 0; i < 350 && p.y > top - 10; i++) r.step(dt, { ...still, down: true })
    assert.ok(p.y <= top - 10)
    for (let i = 0; i < 300; i++) {
      r.step(dt, { ...still, ...input })
      if (p.y > top && p.vy > 1) break
    }
    assert.ok(p.y > top)
  }
})

test('Gale-Run sprint rockets across highways, Waystone shrines unlock and fast-travel, and wind geysers launch skyward', () => {
  const r = load(create(7)),
    p = r.w.p
  const startX = p.x
  // Sprint East down the highway in Realm 0
  for (let i = 0; i < 60; i++) r.step(dt, { x: 1, z: 0, sprint: true })
  assert.ok(p.x - startX > 25, `Expected fast sprint, moved ${p.x - startX}m`)
  // Approach the 2nd district checkpoint to unlock fast-travel
  const cp1 = r.land.checkpoints[1]
  Object.assign(p, { x: cp1.x, y: cp1.y, z: cp1.z })
  r.step(dt, still)
  assert.ok(r.w.lit.includes(1))
  // Arrive next to the checkpoint, clear of the stone plinth and within its activation radius.
  assert.ok(r.warp(0))
  const cp0 = r.land.checkpoints[0]
  const distance = Math.hypot(p.x - cp0.x, p.z - cp0.z)
  assert.ok(distance >= 3 && distance < 16)
  // Step onto a wind geyser and confirm upward launch
  const gy = r.land.geysers[0]
  Object.assign(p, { x: gy.x, y: gy.y, z: gy.z, vy: 0 })
  r.step(dt, still)
  assert.ok(p.vy > 30, `Expected geyser launch, vy=${p.vy}`)
})

test('lighting a waystone only announces fast travel, and never reports the goal unlocked', () => {
  const r = load(create(42))
  const events = []
  r.emit = (type, q) => events.push([type, q])
  const cp = r.land.checkpoints[1]
  assert.equal(r.warp(1), false)
  resetBody(r.w.p, cp)
  r.step(dt, still)
  r.step(dt, still)
  assert.equal(r.w.open, false)
  assert.deepEqual(events, [['waystone', cp]])
  r.open()
  assert.deepEqual(events.at(-1), ['gate', r.w.gate])
})

test('warp and recall avoid the waystone base and excavated ground, even after reloading', () => {
  const r = load(create(42))
  const cp = r.land.checkpoints[1]
  r.w.lit.push(1)
  const pit = xyz(cp.x, cp.y - 1, cp.z)
  assert.ok(r.breakRock(pit, pit, 5, 3))
  r.tunnelY = 100
  assert.ok(r.warp(1))
  assert.equal(r.tunnelY, null)
  const restored = load(snapshot(r.w))
  restored.surface()
  for (const run of [r, restored]) {
    const { p } = run.w
    const distance = Math.hypot(p.x - cp.x, p.z - cp.z)
    assert.ok(distance > 5 && distance < 16)
    for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) {
      const x = p.x + dx, z = p.z + dz
      const y = run.land.surface(x, z)
      assert.ok(y >= run.land.macroInfo(x, z).h - 0.35)
      near(y, p.y, 0.35)
    }
    const y = p.y
    for (let i = 0; i < 30; i++) run.step(dt, still)
    near(p.y, y)
    assert.ok(p.grounded)
  }
})

test('a wind geyser does not launch the ninja against a tunnel ceiling beneath the vent', () => {
  const r = load(create(42))
  const gy = r.land.geysers[0]
  const chamber = xyz(gy.x, gy.y - 8, gy.z)
  assert.ok(r.breakRock(chamber, chamber, 3.25, 3))
  resetBody(r.w.p, chamber)
  for (let i = 0; i < 10; i++) r.step(dt, still)
  assert.ok(r.w.p.vy < 0 && r.w.p.y < chamber.y)
})

test('blast, vein chain and drill all carve below -35 m in low terrain without piercing bedrock', () => {
  const r = load(world(4, 42))
  const q = xyz(-1200, -41, 139)
  assert.equal(r.land.materialAt(q.x, q.y, q.z), 4)
  assert.ok(r.breakRock(q, q, 3.25, 3))
  assert.ok(!r.land.get(q.x, q.y, q.z))
  assert.ok(r.w.strokes.length >= 2)
  resetBody(r.w.p, xyz(q.x, q.y, 150))
  r.w.p.equip[0].mods = [10]
  r.refresh()
  assert.ok(r.drill('down'))
  assert.ok(!r.land.get(q.x, q.y - 1, 150))
  for (const stroke of r.w.strokes) assert.equal(stroke[8], r.land.bottom - 5)
  assert.ok(r.land.get(q.x, q.y - 14, q.z))
})

test('mixed controls and frame rates preserve game state bounds', (t) => {
  deterministic(t)
  for (const depth of [1, 3, 10, 12, 100]) {
    const w = world(depth, depth * 137)
    const p = w.p
    p.equip = [0, 1, 2].map((slot) => roll(depth, 3, slot))
    p.hp = stats(p).hp
    let r = load(w),
      angle = 0
    for (let frame = 0; frame < 720; frame++) {
      if (frame % 45 === 0) angle = Math.random() * 2 * Math.PI
      const step = [1 / 60, 1 / 30, 1 / 45][frame % 3]
      const outcome = r.step(step, {
        x: Math.cos(angle),
        z: Math.sin(angle),
        attack: frame % 7 !== 0,
        dash: frame % 70 === 0,
        spell: frame % 77 === 0,
        jump: frame % 43 === 0,
        dig: frame % 32 === 0,
        down: frame % 127 === 0,
      })
      assert.ok(p.hp >= 0 && p.hp <= r.s.hp)
      assert.ok(p.ki >= 0 && p.ki <= 100)
      assert.ok([p, ...w.enemies, ...w.shots, ...w.drops].every((q) => Number.isFinite(q.x + q.y + q.z)))
      assert.ok(w.enemies.every((e) => (e.hp > 0 || e.flight) && e.hp <= e.max))
      assert.ok(w.shots.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z) && q.life > 0))
      assert.ok(Number.isSafeInteger(p.shards) && p.shards >= 0 && p.shards <= 3)
      if (outcome === 'choice') claimChoice(r)
      if (outcome === 'dead' || outcome === 'descend') break
    }
  }
})

test('repeated slashes, ninjutsu and dashes never excavate, even with accidental simultaneous taps', () => {
  const r = arena(1, (x, y, z) => Math.max(-y, -z - 1.3))
  const p = r.w.p
  p.shards = 3
  const before = r.land.field.slice()
  for (let j = 0; j < 160; j++)
    r.step(dt, {
      ...still,
      attack: true,
      spell: j === 0,
      dash: j === 55,
      down: true,
      dig: true,
      target: xyz(0, 0, -1),
    })
  assert.equal(p.dug, 0)
  assert.equal(r.w.strokes.length, 0)
  assert.deepEqual(r.land.field, before)
  for (let i = 0; i < 30; i++) r.step(dt, still)
  r.step(dt, { ...still, down: true })
  assert.ok(r.w.strokes.length)
})

test('rear and side enemies do not pursue or attack; seeing a foe for a frame is not enough', () => {
  const r = arena()
  const foes = [
    enemy(0, 0, 1),
    enemy(1.1, 0, -0.6, 'mushroom'),
    enemy(-1, 0, 0, 'boss'),
    enemy(1.4, 0, 1, 'bat'),
  ]
  r.w.enemies = foes
  const starts = foes.map((e) => [e.x, e.z])
  r.w.p.inv = 0
  for (let i = 0; i < 140; i++) r.step(dt, still)
  assert.equal(r.w.p.hp, 100)
  assert.deepEqual(
    foes.map((e) => [e.x, e.z]),
    starts,
  )
  assert.ok(foes.every((e) => !e.front && !e.wind))
  r.w.yaw = Math.PI
  r.step(dt, still)
  assert.ok(foes[0].front && !foes[0].wind)
  for (let i = 0; i < 24; i++) r.step(dt, still)
  assert.ok(foes[0].wind > 0)
  r.w.yaw = 0
  r.step(dt, still)
  assert.ok(!foes[0].wind)
  assert.equal(r.w.p.hp, 100)
})

test('only one foe telegraphs at a time; cycling the camera cancels an attack and next volley', () => {
  const r = arena()
  const foes = [enemy(-0.6, 0, -1.2), enemy(0, 0, -4, 'mushroom'), enemy(0.6, 0, -1.2)]
  r.w.enemies = foes
  const cues = []
  r.emit = (name, e) => {
    if (name === 'warn') cues.push(e)
  }
  for (let i = 0; i < 190; i++) {
    r.step(dt, still)
    assert.ok(foes.filter((e) => e.wind > 0).length <= 1)
    assert.ok(foes.filter((e) => e.advance).length <= 2)
  }
  assert.ok(new Set(cues).size >= 2)
  r.w.enemies = [
    { ...enemy(0, 0, -2, 'boss'), wind: dt / 2, echo: { delay: dt / 2, pattern: 2, angle: 0 } },
  ]
  r.w.shots = []
  r.w.yaw = Math.PI
  r.step(dt, still)
  assert.ok(!r.w.enemies[0].echo && !r.w.enemies[0].wind)
  assert.equal(r.w.shots.length, 0)
})

test('a camera edge, a wall and turning away from incoming shots all protect the ninja', () => {
  const r = arena(1, (x, y, z) => Math.max(-y, 0.25 - Math.abs(z + 5)))
  const hidden = enemy(0, 0, -6, 'mushroom'),
    caster = enemy(0, 0, -3, 'mushroom')
  r.w.enemies = [hidden, caster]
  r.w.p.inv = 0
  r.inFrame = () => false
  for (let i = 0; i < 95; i++) r.step(dt, still)
  assert.ok(!hidden.front && !caster.front)
  r.inFrame = () => true
  for (let i = 0; i < 72; i++) r.step(dt, still)
  assert.ok(!hidden.front && caster.front)
  assert.equal(r.w.shots.length, 1)
  r.w.yaw = -Math.PI / 2
  r.step(dt, still)
  assert.equal(r.w.shots.length, 0)
  assert.equal(r.w.p.hp, 100)
})

test('a bomb can be thrown with an old save and actually breaks terrain via normal game input', () => {
  const r = load(snapshot(create(18)))
  delete r.w.bombs
  delete r.w.p.bombCd
  const sentinel = enemy(
    r.w.p.x + Math.sin(r.w.yaw) * 7.2,
    r.w.p.y,
    r.w.p.z - Math.cos(r.w.yaw) * 7.2,
    'oni',
  )
  sentinel.y = r.land.surface(sentinel.x, sentinel.z)
  r.w.enemies.push(sentinel)
  r.step(dt, { ...still, bomb: true })
  assert.equal(r.w.bombs.length, 1)
  for (let i = 0; i < 47; i++) r.step(dt, still)
  assert.ok(r.w.strokes.length && r.w.p.dug > 5)
  assert.ok(sentinel.hp < sentinel.max)
  assert.equal(r.w.bombs.length, 0)
  assert.ok(r.w.p.bombCd > 0)
})

test('the general can land a telegraphed smash without breaking the floor', () => {
  const r = arena(3)
  const boss = enemy(0, 0, -2.65, 'boss')
  r.w.enemies = [boss]
  r.w.p.inv = 0
  let intent = false
  r.emit = (kind) => {
    if (kind === 'warn') intent = true
  }
  const before = r.land.field.slice()
  for (let i = 0; i < 83; i++) r.step(dt, still)
  assert.ok(intent && r.w.p.hp < 100)
  assert.equal(boss.wind, 0)
  assert.equal(r.w.strokes.length, 0)
  assert.deepEqual(r.land.field, before)
})

test('depth uses the local surface even on a high plateau or below sea level', () => {
  const r = load(world(3,42)), {p} = r.w
  assert.ok(p.y>100)
  near(r.depth(), 0)
  p.y -= 7
  near(r.depth(), 7)
  const valley = load(world(2,42))
  const x = 1380, z = 1940, y = valley.land.surface(x,z)
  assert.ok(y < 0)
  Object.assign(valley.w.p, {x,y,z})
  near(valley.depth(), 0)
})

test('a slash never traces visibility to enemies across the realm', () => {
  const r = load(world(1,42))
  const {p} = r.w
  r.w.enemies=[enemy(p.x+1200,p.y,p.z)]
  let samples=0
  const sample=r.land.sample
  r.land.sample=(...args)=>{ samples++; return sample(...args) }
  r.slash()
  assert.equal(samples,0)
})
