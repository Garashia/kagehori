import test from 'node:test'
import assert from 'node:assert/strict'
import { N, R, BOTTOM, TOP, idx, loc, generate, attach } from './world.js'
import { moveBody, ray } from './motion.js'

const dt = 1 / 60

test('every cell has a unique reversible address, including negative fractional coordinates', () => {
  const size = N * N * (TOP - BOTTOM)
  for (let i = 0; i < size; i++) {
    const { x, y, z } = loc(i)
    assert.ok(x >= -R && x < R && z >= -R && z < R && y >= BOTTOM && y < TOP)
    assert.equal(idx(x + 0.01, y + 0.5, z + 0.99), i)
  }
})

test('seeded spawn positions have support and clear headroom, including underground drops', () => {
  for (let i = 0; i < 36; i++) {
    const seed = (Math.imul(i, 2654435761) + 100) >>> 0
    const d = 1 + (i % 12)
    const { p, gate, decor, enemies, drops, land, boss } = generate({}, d, seed)
    for (const { x, y, z, kind } of [p, gate, ...decor, ...drops, ...enemies]) {
      const label = [seed, d, kind, x, y, z].join(' / ')
      assert.ok(land.get(x, y - 1, z), label)
      assert.equal(land.get(x, y, z), 0, label)
      assert.equal(land.get(x, y + 1, z), 0, label)
    }
    for (const q of [p, ...enemies]) {
      const position = [q.x, q.y, q.z]
      moveBody(land, q, dt, 0, 0)
      assert.deepEqual([q.x, q.y, q.z], position)
      assert.ok(q.grounded)
    }
    if (boss) assert.ok(enemies.some((q) => q.kind === 'boss'))
    else assert.ok(drops.filter((q) => q.kind === 'jade').length >= 3)
  }
})

// Drive the actual collision solver toward a landing spot. No warps, dash or
// edits are used to bridge the ravine. The two jump presses are 1/3 second apart.
function travel(w, x, z, jump) {
  const { land, p } = w
  for (let i = 0; i < 90; i++) {
    const dx = x - p.x,
      dz = z - p.z
    const gain = Math.min(12, 6 / Math.hypot(dx, dz))
    moveBody(land, p, dt, dx * gain, dz * gain, jump && (i === 0 || i === 20), true)
  }
  assert.ok(Math.hypot(x - p.x, z - p.z) < 0.05)
  assert.ok(p.grounded)
  assert.equal(p.y, land.surface(x, z))
}

test('both mirrored routes reach their airborne jade, and the central route reaches the gate', () => {
  for (const d of [1, 2])
    for (const side of [false, true]) {
      const w = generate({}, d, 1),
        m = w.land.mirror
      travel(w, 0.5, 9.75, false)
      travel(w, 0.5 - m, 6.5, true)
      if (side) {
        travel(w, 0.5 - 5 * m, 2.5, true)
        travel(w, 0.5 - 7 * m, -1.5, true)
      } else {
        travel(w, 0.5 + 2 * m, 2.5, true)
      }
      const { p } = w
      assert.ok(
        w.drops.some((q) => q.kind === 'jade' && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 0.05),
      )
      if (!side) {
        travel(w, 0.5, -2.5, true)
        travel(w, w.gate.x, w.gate.z, false)
        assert.equal(p.y, w.gate.y)
      }
    }
})

test('vertical rays agree with solid surfaces over the island, void and cave floors', () => {
  const { land } = generate({}, 2, 67890)
  for (let x = -R - 0.5; x < R + 1; x += 2)
    for (let z = -R - 0.5; z < R + 1; z += 2) {
      for (const y of [TOP + 1, -5.5, -15.5, -25.5]) {
        if (land.get(x, y, z)) continue
        const top = land.surface(x, z, y)
        const hit = ray(land, x, y, z, 0, -3, 0, y - BOTTOM + 1)
        if (top < BOTTOM) assert.equal(hit, null)
        else assert.deepEqual(hit, { x: Math.floor(x), y: top - 1, z: Math.floor(z), dist: y - top })
      }
    }
})

test('a shaft dug underfoot survives saving, falling to its bottom and wall-jumping out', () => {
  const w = generate({}, 1, 0)
  const { p, land } = w
  travel(w, 0.5, 18.5, false)
  const start = p.y
  for (let j = 0; j < 12; j++) {
    const { x, y, z } = ray(land, p.x, start + 0.5, p.z, 0, -1, 0, TOP - BOTTOM)
    const before = land.get(x, y, z)
    assert.ok(before)
    assert.equal(land.cut(x, y, z), before)
    assert.equal(land.cut(x, y, z), 0)
    assert.ok(land.dirty.has(idx(x, y, z)))
    assert.equal(w.removed.length, j + 1)
    assert.equal(w.removed[j], idx(x, y, z))
  }
  assert.ok(land.surface(p.x, p.z) <= start - 12)
  for (let i = 0; i < 120; i++) moveBody(land, p, dt, 0, 0, false, true)
  assert.ok(p.grounded)
  assert.equal(p.y, land.surface(p.x, p.z))

  const saved = JSON.parse(JSON.stringify(w))
  assert.equal('land' in saved, false)
  assert.equal('decor' in saved, false)
  const restored = attach(saved)
  assert.equal(attach(saved), restored)
  assert.deepEqual(restored.blocks, land.blocks)
  assert.deepEqual(saved.decor, w.decor)
  assert.equal(restored.dirty.size, 0)

  const hero = saved.p
  let touchedWall = false
  for (let i = 0; i < 240; i++) {
    moveBody(restored, hero, dt, hero.x < 2 ? 5 : 0, 0, i % 20 === 0 && hero.y < start, true)
    touchedWall ||= hero.climbing
  }
  assert.ok(touchedWall && hero.grounded && hero.x > 1.5)
  assert.equal(hero.y, start)
  assert.equal(saved.removed.length, w.removed.length)
})

test('unloaded edits reproduce exactly, while invalid and repeated cuts leave no extra records', () => {
  const w = generate({}, 7, 0xffffffff)
  const { land } = w
  for (const point of [
    [-R - 1, 0, 0],
    [R, 0, 0],
    [0, BOTTOM - 1, 0],
    [0, TOP, 0],
    [0, 0, -R - 1],
    [0, 0, R],
  ]) {
    assert.equal(land.cut(...point), 0)
  }
  assert.equal(w.removed.length, 0)
  for (let i = 0; i < land.blocks.length; i += 349) {
    const { x, y, z } = loc(i)
    if (land.cut(x + 0.2, y + 0.5, z + 0.8)) assert.equal(land.cut(x, y, z), 0)
  }
  assert.ok(w.removed.length > 0)
  assert.deepEqual(land.dirty, new Set(w.removed))
  const loaded = JSON.parse(JSON.stringify(w))
  const t = attach(loaded)
  assert.deepEqual(t.blocks, land.blocks)
  const next = t.blocks.findIndex(Boolean)
  const { x, y, z } = loc(next)
  assert.ok(t.cut(x, y, z))
  assert.equal(loaded.removed.at(-1), next)
  assert.equal(loaded.removed.length, w.removed.length + 1)
  assert.deepEqual(attach(JSON.parse(JSON.stringify(loaded))).blocks, t.blocks)
})
