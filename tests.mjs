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

import { idx, BOTTOM } from './world.js'

const dt = 1 / 60
const still = { x: 0, z: 0 }
const load = (world) => new Run(world, () => {})
const snapshot = (world) => JSON.parse(JSON.stringify(world))

// Suppress randomness in critical hits and loot only for the current test.
function deterministic(t) {
  let seed = 0xc0ffee
  t.mock.method(Math, 'random', () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  })
}

function arena(depth = 1) {
  const w = floor(create(42).p, depth, 201)
  w.enemies = []
  w.drops = []
  return load(w)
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

// A local test fixture on the flat entry cliff. Synthetic blocks are confined
// to combat and aim tests. Persistence tests always use real generated voxels.
function put(r, x, y, z, block = 1) {
  r.land.blocks[idx(x, y, z)] = block
}
function approach(r, x, z, jump = false, attack = false) {
  const { p } = r.w
  for (let i = 0; i < 90; i++) {
    const dx = x - p.x,
      dz = z - p.z,
      gain = Math.min(2, 1 / Math.hypot(dx, dz))
    const result = r.step(dt, {
      x: dx * gain,
      z: dz * gain,
      jump: jump && (i === 0 || i === 20),
      attack,
    })
    if (result === 'choice') claimChoice(r)
    if (result === 'descend' || result === 'dead') return result
  }
  assert.ok(Math.hypot(p.x - x, p.z - z) < 0.08 && p.grounded)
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
  for (const d of [1, 2, 3, 4, 12, 13, 39, 100, 999, 10000]) {
    const w = floor(p, d, 20)
    assert.equal(w.p, p)
    assert.equal(w.p.gold, 123)
    assert.equal(w.p.equip[0].plus, 2)
    assert.equal(w.boss, d % 3 === 0)
    assert.equal(w.enemies.filter((e) => e.kind === 'boss').length, +w.boss)
    const oni = w.enemies.find((e) => e.kind === 'oni' && !e.elite)
    assert.ok(Number.isFinite(oni.hp) && oni.hp > maxHp)
    maxHp = oni.hp
    assert.deepEqual(w.removed, [])
    assert.ok(w.drops.some((q) => q.kind === 'potion'))
    assert.ok(w.drops.some((q) => q.kind === 'chest'))
  }
})

test('looking around changes digging direction and a horizontal tunnel keeps its floor', () => {
  const r = arena(),
    { p } = r.w
  p.ki = 0
  const floor = r.land.get(0, 2, 10)
  for (const y of [3, 4]) for (const x of [-1, 0, 1]) for (const z of [9, 10]) put(r, x, y, z)
  put(r, 3, 3, 12)
  put(r, 0, 6, 12)
  r.w.yaw = Math.PI / 2
  assert.equal(r.aim('dig', 0).x, 3)
  r.w.yaw = 0
  const q = r.aim('dig', 0)
  assert.ok(q.flat && q.z === 10)
  r.step(dt, { ...still, dig: true, tilt: 0 })
  for (const z of [9, 10]) for (const y of [3, 4]) assert.equal(r.land.get(0, y, z), 0)
  assert.equal(r.land.get(0, 2, 10), floor)
  assert.ok(p.grounded && p.ki > 0 && p.dug > 0)
  assert.equal(r.aim('up').y, 6)
  assert.ok(r.drill('up'))
  assert.equal(r.land.get(0, 6, 12), 0)
  const before = p.dug
  assert.equal(r.drill('dig', 0, { x: 0, y: 2, z: -4 }), false)
  assert.equal(p.dug, before)
  assert.ok(r.drill('dig', 0, { x: 3, y: 3, z: 12 }))
  assert.equal(r.land.get(3, 3, 12), 0)
})

test('ore chain reacts once per block, heals and rewards gold without repeated blast damage', () => {
  const r = arena(),
    { p } = r.w
  p.hp = 75
  p.ki = 0
  const foe = { kind: 'oni', x: 0.5, y: 7, z: 10.5, hp: 999 }
  r.w.enemies = [foe]
  for (const [z, k] of [
    [11, 4],
    [9, 4],
    [8, 3],
    [7, 2],
  ])
    put(r, 0, 7, z, k)
  const q = { x: 0, y: 7, z: 11 }
  assert.equal(r.carve(q, 0.5), 4)
  assert.equal(foe.hp, 999 - r.s.atk * 3)
  assert.equal(p.gold, 2)
  assert.equal(p.hp, 77)
  assert.ok(p.ki > 0)
  assert.equal(r.carve(q, 0.5), 0)
  assert.equal(p.dug, 4)
  assert.equal(p.gold, 2)
})

test('mining straight down works with zero energy and allows staying or continuing deeper', () => {
  const r = arena(),
    { p } = r.w
  p.ki = 0
  let result
  for (let i = 0; i < 550 && !result; i++) result = r.step(dt, { ...still, down: true })
  assert.equal(result, 'descend')
  assert.ok(r.w.through && p.y < BOTTOM && p.dug > 0)
  assert.equal(r.w.removed.length, p.dug)
  const saved = snapshot(r.w)
  const stay = load(snapshot(saved))
  stay.surface()
  assert.ok(!stay.w.through && !stay.w.p.mineExit)
  assert.equal(stay.step(dt, still), undefined)
  assert.ok(stay.w.p.grounded && stay.w.p.y >= 0)
  assert.deepEqual(stay.w.removed, saved.removed)
  const next = load(floor(saved.p, saved.d + 1, 567))
  assert.equal(next.w.d, 2)
  assert.equal(next.w.p.dug, p.dug)
  assert.equal(next.w.p.gold, p.gold)
  assert.ok(!next.w.p.mineExit && !next.w.through)
  assert.deepEqual(next.w.removed, [])
  assert.equal(next.step(dt, still), undefined)
  assert.ok(next.w.p.grounded)
})

test('falling off an island returns the player to supported ground', () => {
  const r = arena(),
    { p } = r.w
  Object.assign(p, { x: 29, z: 0, y: 1, vy: -12 })
  for (let i = 0; i < 120; i++) assert.equal(r.step(dt, still), undefined)
  assert.ok(p.grounded && p.y >= 0)
  assert.ok(r.land.get(p.x, p.y - 1, p.z))
})

test('mine a cave jade, jump to both surface jades, choose an art and exit via the shrine', (t) => {
  deterministic(t)
  for (const seed of [0, 1, 0xffffffff]) {
    const w = create(seed),
      r = load(w),
      { p } = w
    w.enemies = []
    for (let j = 0; j < 180 && !w.jade; j++) r.step(dt, { ...still, down: p.y > -2 })
    assert.ok(p.y < 0 && p.dug > 0 && w.jade === 1 && !w.open)
    r.surface()
    approach(r, 0.5, 9.75)
    approach(r, -0.5, 6.5, true)
    approach(r, -4.5, 2.5, true)
    approach(r, -6.5, -1.5, true)
    assert.equal(w.jade, 2)
    assert.ok(!w.open)
    approach(r, -4.5, 2.5, true)
    approach(r, -0.5, 6.5, true)
    approach(r, 2.5, 2.5, true)
    assert.equal(w.jade, 3)
    assert.ok(w.open && p.level > 1)
    assert.equal(
      p.arts.reduce((a, b) => a + b),
      p.level - 1,
    )
    assert.ok([...p.bag, ...p.equip].some((item) => item?.grade === 3))
    approach(r, 0.5, -2.5, true)
    assert.equal(approach(r, w.gate.x, w.gate.z), 'descend')
    assert.ok(!w.through)
    r.surface()
    assert.equal(r.step(dt, still), undefined)
    assert.ok(w.open && w.jade === 3)
  }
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
  assert.equal(p.gold, sell({ grade: 0, plus: 0 }))
  assert.deepEqual(r.s, stats(p))
})

test('early level-ups heal fully, deeper ones by 25%, and high art ranks have smaller gains', (t) => {
  deterministic(t)
  for (const d of [1, 3, 4, 40]) {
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
    [9, 7, 14],
    [12, 16, 16],
    [15, 8, 8],
  ]) {
    const w = floor(create(23).p, d, 30)
    const boss = w.enemies.find((e) => e.kind === 'boss')
    w.enemies = [boss]
    Object.assign(w.p, { x: 0.5, y: 4, z: -4.5 })
    boss.wind = dt * 0.5
    boss.radius = 3.95
    const r = load(w)
    r.foe(boss, dt)
    assert.equal(w.shots.length, initial)
    if (d === 15) assert.ok(boss.cd < 0.2)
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
    const w = floor(create(0).p, d, 44)
    const boss = w.enemies.find((e) => e.kind === 'boss')
    const mushroom = {
      ...create(0).enemies.find((e) => e.kind === 'mushroom'),
      elite: true,
      wind: dt / 2,
    }
    w.enemies = [boss]
    Object.assign(w.p, { x: 0.5, y: 4, z: -4.5 })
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

test('potion remains when healthy, invulnerability blocks repeated damage, death is reported', () => {
  const r = arena(),
    p = r.w.p
  r.w.drops.push({ kind: 'potion', x: p.x, y: p.y, z: p.z })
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
  const e = { ...create(1).enemies[0], x: 2.5, y: p.y, z: p.z, hp: 999, max: 999, stun: 5 }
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

test('boss holds the shrine side of the ravine while the player jumps across either route', (t) => {
  deterministic(t)
  for (const seed of [13, 14]) {
    const w = floor(create(seed).p, 3, seed)
    const boss = w.enemies.find((e) => e.kind === 'boss')
    w.enemies = [boss]
    w.p.equip[0].power = 74
    const r = load(w),
      m = w.land.mirror
    approach(r, 0.5, 9.75)
    approach(r, 0.5 - m, 6.5, true)
    approach(r, 0.5 + 2 * m, 2.5, true)
    assert.ok(boss.y >= 3 && boss.z < 0)
    approach(r, 0.5, -2.5, true, true)
    assert.equal(approach(r, w.gate.x, w.gate.z, false, true), 'descend')
    assert.equal(w.p.kills, 1)
  }
})

test('boss falls when the player excavates the footing under the shrine', () => {
  const w = floor(create(13).p, 3, 13)
  const boss = w.enemies.find((e) => e.kind === 'boss')
  const r = load(w)
  const start = boss.y
  r.carve({ x: Math.floor(boss.x), y: start - 1, z: Math.floor(boss.z) }, 2.5)
  for (let i = 0; i < 30; i++) r.foe(boss, dt)
  assert.ok(boss.y < start - 1)
})

test('boss fight opens gate, awards legendary gear and can end in descent', (t) => {
  deterministic(t)
  const w = floor(create(1).p, 3, 13)
  w.enemies = w.enemies.filter((e) => e.kind === 'boss')
  const r = load(w),
    p = w.p
  Object.assign(p, { x: 0.5, y: 4, z: -4.5 })
  p.equip[0].power = 74
  r.refresh()
  let spin = false
  for (let i = 0; i < 240 && !w.open; i++) {
    const result = r.step(dt, { ...still, attack: true })
    spin ||= p.combo === 3
    if (result === 'choice') claimChoice(r)
  }
  assert.ok(spin)
  assert.equal(w.open, true)
  assert.equal(p.kills, 1)
  assert.ok([...p.equip, ...p.bag].some((i) => i?.grade === 3))
  assert.equal(r.step(dt, still), 'descend')
})

test('a save restores pending choices, shots, cooldowns, inventory, camera and excavated volumes', (t) => {
  deterministic(t)
  const r = arena(),
    p = r.w.p
  r.step(dt, { ...still, down: true })
  r.w.yaw = 1.5
  r.w.pitch = -0.37
  r.shoot(p, 0, true, 27)
  r.loot(3)
  r.level(nextXP(p) + 5)
  const saved = snapshot(r.w)
  assert.ok(saved.removed.length > 0 && saved.shots.length > 0 && saved.p.dig > 0)
  assert.ok(!('land' in saved) && !('decor' in saved))
  const restored = load(snapshot(saved))
  assert.deepEqual(restored.s, r.s)
  assert.deepEqual(restored.w, saved)
  assert.deepEqual(restored.land.blocks, r.land.blocks)
  for (const sim of [r, restored]) {
    assert.equal(sim.step(dt, still), 'choice')
    claimChoice(sim)
    for (let frame = 0; frame < 60; frame++) sim.step(dt, { x: 0, z: -1, attack: true })
  }
  assert.deepEqual(snapshot(r.w), snapshot(restored.w))
})

test('an enemy telegraphs its strike, and a wall stops an incoming projectile until excavated', () => {
  const r = arena(),
    { p } = r.w
  const foe = { ...create(42).enemies.find((e) => e.kind === 'oni'), x: p.x + 1, y: p.y, z: p.z, cd: 0 }
  r.w.enemies.push(foe)
  p.inv = 0
  r.step(dt, still)
  assert.ok(foe.wind > 0)
  assert.equal(p.hp, 100)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.ok(p.hp < 100)
  r.w.enemies = []
  const hp = p.hp
  const shooter = { x: p.x, y: p.y, z: p.z - 3 }
  put(r, 0, 3, 11)
  r.shoot(shooter, 0, false, 10)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.equal(r.w.shots.length, 0)
  assert.equal(p.hp, hp)
  r.drill('dig', 0)
  r.shoot(shooter, 0, false, 10)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.ok(p.hp < hp)
})

test('melee cannot strike through solid terrain or across a large vertical gap', () => {
  const r = arena(),
    p = r.w.p
  const foe = { x: p.x, y: p.y, z: p.z - 2, kind: 'oni', hp: 999 }
  r.w.enemies = [foe]
  put(r, 0, 3, 11)
  r.slash()
  assert.equal(foe.hp, 999)
  r.drill('dig', 0)
  foe.y = p.y + 6
  r.slash()
  assert.equal(foe.hp, 999)
  foe.y = p.y
  r.slash()
  assert.ok(foe.hp < 999)
})

test('mixed controls and frame rates preserve game state bounds', (t) => {
  deterministic(t)
  for (const depth of [1, 2, 3, 10, 12, 24, 52, 100]) {
    const w = floor(create(1).p, depth, depth * 137)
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
      assert.ok(w.enemies.every((e) => e.hp > 0 && e.hp <= e.max))
      assert.ok(w.shots.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z) && q.life > 0))
      if (outcome === 'choice') claimChoice(r)
      if (outcome === 'dead' || outcome === 'descend') break
    }
  }
})

test('fresh ninja clears two islands by mining, fights the third island boss and keeps the reward', (t) => {
  deterministic(t)
  let r = load(create(1))
  const { p } = r.w
  for (let d = 1; d <= 2; d++) {
    let outcome
    for (let i = 0; i < 500; i++) {
      outcome = r.step(dt, { ...still, down: true, attack: true })
      if (outcome === 'choice') claimChoice(r)
      if (outcome === 'descend' || outcome === 'dead') break
    }
    assert.equal(outcome, 'descend')
    p.hp = Math.min(r.s.hp, p.hp + Math.ceil(r.s.hp * 0.28))
    r = load(floor(p, d + 1, d + 1))
  }
  const { mirror } = r.land
  approach(r, 0.5, 9.75, false, true)
  approach(r, 0.5 - mirror, 6.5, true, true)
  approach(r, 0.5 + 2 * mirror, 2.5, true, true)
  approach(r, 0.5, -2.5, true, true)
  for (let i = 0; i < 630 && !r.w.open; i++) {
    const result = r.step(dt, { ...still, attack: true })
    assert.notEqual(result, 'dead')
    if (result === 'choice') claimChoice(r)
  }
  assert.ok(r.w.open && !r.w.through)
  assert.equal(approach(r, r.w.gate.x, r.w.gate.z, false, true), 'descend')
  const next = floor(p, 4, 4)
  assert.ok(next.p.kills && next.p.dug && next.p.level > 1)
  assert.ok([...next.p.bag, ...next.p.equip].some((item) => item?.grade === 3))
  assert.equal(zone(next.d), 1)
})

test('a ninja standing with toes over a cliff can still mine the supporting ledge', () => {
  const r = load(create(1)),
    p = r.w.p
  r.w.enemies = []
  for (let j = 0; j < 65; j++) r.step(dt, { x: 0, z: j < 35 ? -1 : 0 })
  assert.ok(p.grounded && !r.land.get(p.x, p.y - 0.01, p.z))
  r.step(dt, { ...still, down: true })
  assert.ok(p.dug > 0 && !p.grounded)
})
test('recall exits even a shallow pit while keeping the excavation', () => {
  const r = arena(),
    p = r.w.p
  for (let j = 0; j < 34; j++) r.step(dt, { ...still, down: j === 0 })
  assert.ok(p.grounded && p.y === 1)
  r.surface()
  assert.ok(p.grounded && p.y === 3)
  assert.equal(r.land.get(0, 2, 12), 0)
})
