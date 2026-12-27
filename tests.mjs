// Run with Node 22+ from the game directory: node --test tests.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  N,
  R,
  Run,
  create,
  floor,
  zone,
  zones,
  idx,
  loc,
  dist,
  roll,
  stats,
  value,
  sell,
  price,
  traits,
  nextXP,
  arts,
} from './core.js'

const dt = 1 / 60
const still = { x: 0, z: 0 }
const cell = (q) => idx(q.x, q.z)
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
  w.tiles = w.tiles.map((tile) => (tile === 5 ? 5 : 0))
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

test('tile coordinates round trip and every biome recurs', () => {
  for (let i = 0; i < N * N; i++) assert.equal(cell(loc(i)), i)
  for (let d = 1; d <= 3 * zones.length; d++) {
    assert.equal(zone(d), zone(d + 3 * zones.length))
    assert.ok(zones[zone(d)])
  }
})

test('seeded floors have closed rims, clear distinct spawns and reachable goals', () => {
  const p = create(5).p
  const maps = new Set()
  for (const d of [1, 2, 3, 4, 8, 12, 13, 39, 100, 999, 10000]) {
    for (let n = 0; n < 20; n++) {
      const seed = Math.imul(n, 0x9e3779b9) >>> 0
      const w = floor(p, d, seed)
      assert.equal(w.tiles.length, N * N)
      assert.equal(w.boss, d % 3 === 0)
      assert.equal(w.open, false)
      assert.equal(w.enemies.filter((e) => e.kind === 'boss').length, +w.boss)
      assert.equal(w.drops.filter((e) => e.kind === 'jade').length, w.boss ? 0 : 4)
      assert.ok(w.drops.some((e) => e.kind === 'chest'))
      assert.ok(w.drops.some((e) => e.kind === 'potion'))
      const objects = [w.gate, p, ...w.enemies, ...w.drops]
      assert.equal(new Set(objects.map(cell)).size, objects.length)
      for (const q of objects) assert.equal(w.tiles[cell(q)], 0)
      // All interior cells are walkable or diggable, including cells in sealed rooms.
      w.tiles.forEach((v, i) => {
        const { x, z } = loc(i)
        assert.equal(v === 5, Math.max(Math.abs(x), Math.abs(z)) === R * 2)
        assert.ok(Number.isInteger(v) && v >= 0 && v <= 5)
      })
      if (d === 1) maps.add(w.tiles.join(''))
      if (n === 7) assert.deepEqual(w, floor(structuredClone(p), d, seed))
    }
  }
  assert.equal(maps.size, 20)
})

test('holding movement digs a corridor and stops at the map edge', () => {
  const r = arena(),
    { p, tiles } = r.w
  p.ki = 0
  for (let k = 1; k < R; k++) tiles[idx(k * 2, 0)] = 1
  for (let i = 0; i < 300; i++) r.step(dt, { x: 1, z: 0 })
  assert.equal(p.dug, R - 1)
  assert.ok(p.ki > 0)
  assert.equal(cell(p), idx(2 * (R - 1), 0))
  assert.equal(tiles[idx(R * 2, 0)], 5)
  r.step(dt, { x: 1, z: 0, dash: true })
  for (let i = 0; i < 30; i++) r.step(dt, still)
  assert.equal(cell(p), idx(2 * (R - 1), 0))
})

test('a chain reaction mines gold and crystals only once and resets pathfinding', () => {
  const r = arena(),
    { p, tiles } = r.w
  p.hp -= 25
  p.ki = 0
  for (let z = -R + 1; z < R; z++) tiles[idx(2, 2 * z)] = 1
  tiles[idx(2, 0)] = 4
  tiles[idx(4, 0)] = 4
  tiles[idx(6, 0)] = 2
  tiles[idx(4, 2)] = 3
  r.updateFlow()
  assert.equal(r.flow[idx(8, 0)], 999)
  r.dig(idx(2, 0))
  assert.equal(r.pathTimer, 0)
  assert.equal(p.gold, 10)
  assert.equal(p.hp, 80)
  assert.ok(p.ki > 0 && p.ki <= 100)
  const before = p.dug
  r.dig(idx(6, 0))
  assert.equal(p.gold, 10)
  assert.equal(p.dug, before)
  r.step(dt, still)
  assert.equal(r.flow[idx(8, 0)], 4)
})

test('walk to three jades, choose an art and leave without the fourth', (t) => {
  deterministic(t)
  for (const seed of [0, 1, 5371, 0xffffffff]) {
    const r = load(create(seed)),
      { p, gate, drops } = r.w
    r.w.enemies = []
    const go = (goal) => {
      let result
      for (let i = 0; i < 900; i++) {
        const distance = dist(p, goal)
        if (distance < 1.1) return result
        result = r.step(dt, { x: (goal.x - p.x) / distance, z: (goal.z - p.z) / distance })
        if (result === 'choice') claimChoice(r)
        if (result === 'descend') return result
      }
      assert.fail('Goal unreachable for seed ' + seed)
    }
    assert.equal(go(gate), undefined)
    for (let i = 1; i <= 3; i++) {
      const nearest = drops.filter((q) => q.kind === 'jade').sort((a, b) => dist(p, a) - dist(p, b))[0]
      go(nearest)
      assert.equal(r.w.jade, i)
      assert.equal(r.w.open, i === 3)
    }
    assert.ok(p.level > 1)
    assert.equal(
      p.arts.reduce((a, b) => a + b),
      p.level - 1,
    )
    assert.equal(go(gate), 'descend')
    const next = floor(p, 2, seed)
    assert.equal(next.jade, 0)
    assert.equal(next.open, false)
    assert.equal(next.p, p)
    assert.equal(dist(p, still), 0)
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
    const mushroom = { ...create(0).enemies.find((e) => e.kind === 'mushroom'), elite: true, wind: dt / 2 }
    w.enemies = [boss]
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
  r.w.drops.push({ kind: 'potion', ...still })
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
  const e = { ...create(1).enemies[0], x: 2, z: 0, hp: 999, max: 999, stun: 5 }
  r.w.enemies.push(e)
  for (let i = 0; i < 30; i++) r.step(dt, { x: 1, z: 0, dash: true })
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

test('boss fight opens gate, awards legendary gear and can end in descent', (t) => {
  deterministic(t)
  const w = floor(create(1).p, 3, 13)
  w.enemies = w.enemies.filter((e) => e.kind === 'boss')
  const r = load(w),
    p = w.p
  p.equip[0].power = 110
  r.refresh()
  let spin = false
  for (let i = 0; i < 240 && !w.open; i++) {
    const result = r.step(dt, { x: 0, z: p.z > -3.5 ? -1 : 0, attack: true })
    spin ||= p.combo === 3
    if (result === 'choice') claimChoice(r)
  }
  assert.ok(spin)
  assert.equal(w.open, true)
  assert.equal(p.kills, 1)
  assert.ok([...p.equip, ...p.bag].some((i) => i?.grade === 3))
  let result
  for (let i = 0; i < 120 && result !== 'descend'; i++) result = r.step(dt, { x: 0, z: -1 })
  assert.equal(result, 'descend')
})

test('a serialized world restores pending choices, shots, loot, timers and mined tiles', (t) => {
  deterministic(t)
  const r = arena(),
    p = r.w.p
  r.w.tiles[idx(2, 0)] = 2
  r.step(dt, { x: 1, z: 0, dash: true })
  r.step(dt, still)
  r.dig(idx(2, 0))
  r.shoot(p, 0, true, 27)
  r.loot(3)
  r.level(nextXP(p) + 5)
  const saved = snapshot(r.w)
  const restored = load(snapshot(saved))
  assert.deepEqual(restored.s, r.s)
  assert.deepEqual(restored.w, saved)
  for (const sim of [r, restored]) {
    assert.equal(sim.step(dt, still), 'choice')
    claimChoice(sim)
    for (let frame = 0; frame < 60; frame++) sim.step(dt, { x: 0, z: -1, attack: true })
  }
  assert.deepEqual(snapshot(r.w), snapshot(restored.w))
})

test('an enemy telegraphs its strike, and a wall stops an incoming projectile', () => {
  const r = arena(),
    { p, tiles } = r.w
  const foe = { ...create(42).enemies.find((e) => e.kind === 'oni'), x: 1.5, z: 0, cd: 0 }
  r.w.enemies.push(foe)
  p.inv = 0
  r.step(dt, still)
  assert.ok(foe.wind > 0)
  assert.equal(p.hp, 100)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.ok(p.hp < 100)
  r.w.enemies = []
  const hp = p.hp
  const shooter = { x: 0, z: -4 }
  tiles[idx(0, -2)] = 1
  r.shoot(shooter, 0, false, 10)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.equal(r.w.shots.length, 0)
  assert.equal(p.hp, hp)
  r.dig(idx(0, -2))
  r.shoot(shooter, 0, false, 10)
  for (let i = 0; i < 60; i++) r.step(dt, still)
  assert.ok(p.hp < hp)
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
      })
      assert.ok(p.hp >= 0 && p.hp <= r.s.hp)
      assert.ok(p.ki >= 0 && p.ki <= 100)
      assert.equal(w.tiles[cell(p)], 0)
      assert.ok(w.enemies.every((e) => e.hp > 0 && e.hp <= e.max && w.tiles[cell(e)] !== 5))
      assert.ok(w.shots.every((q) => Number.isFinite(q.x) && Number.isFinite(q.z) && q.life > 0))
      if (outcome === 'choice') claimChoice(r)
      if (outcome === 'dead' || outcome === 'descend') break
    }
  }
})

test('fresh character can finish a complete three-floor cycle using movement and combat', (t) => {
  deterministic(t)
  let w = create(48)
  const p = w.p
  for (let d = 1; d <= 3; d++) {
    const r = load(w)
    let outcome
    for (let frame = 0; frame < 2400; frame++) {
      const nearest = (a, b) => dist(p, a) - dist(p, b)
      const boss = w.enemies.find((e) => e.kind === 'boss')
      const target = w.open ? w.gate : boss || w.drops.filter((q) => q.kind === 'jade').sort(nearest)[0]
      const distance = dist(p, target)
      const direction = target !== boss ? 1 : boss.wind > 0 && distance < 4.2 ? -1 : distance < 1.9 ? 0 : 1
      outcome = r.step(1 / 30, {
        x: (direction * (target.x - p.x)) / (distance || 1),
        z: (direction * (target.z - p.z)) / (distance || 1),
        attack: true,
        spell: w.enemies.some((e) => dist(p, e) < 3.5),
      })
      assert.notEqual(outcome, 'dead')
      if (outcome === 'descend') break
      if (outcome === 'choice') claimChoice(r)
      for (let i = 0; i < p.bag.length; i++) {
        const slot = p.bag[i].slot
        if (value(p.bag[i]) > value(p.equip[slot])) {
          const old = p.equip[slot]
          p.equip[slot] = p.bag[i]
          p.bag[i] = old
          r.refresh()
        }
      }
    }
    assert.equal(outcome, 'descend', 'did not finish floor ' + d)
    w = floor(p, d + 1, (d + 1) * 48)
  }
  assert.ok(p.level > 1 && p.dug > 0 && p.kills > 0)
  assert.ok([...p.equip, ...p.bag].some((item) => item?.grade === 3))
  assert.equal(zone(w.d), 1)
})
