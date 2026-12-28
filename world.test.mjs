import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, attach, makeLand, realmOf, realmBounds, BEDROCK_DEPTH } from './world.js'

function near(actual, expected, tolerance = 1e-4) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`)
}

test('the four realms alternate 6km×4km and 4km×6km with radically different geography and distant goals', () => {
  const layouts = []
  for (const d of [1, 2, 3, 4]) {
    const realm = realmOf(d)
    const bounds = realmBounds(realm)
    assert.ok(
      (bounds.widthKm === 6 && bounds.depthKm === 4) ||
        (bounds.widthKm === 4 && bounds.depthKm === 6),
    )
    const w = generate({}, d, 42 + d)
    const t = w.land
    assert.equal(w.version, 6)
    assert.equal(t.halfX, bounds.widthKm * 500)
    assert.equal(t.halfZ, bounds.depthKm * 500)
    // Goal sanctuary is genuinely kilometers away (4.5 km – 5.2 km)!
    const goalDist = Math.hypot(w.gate.x - w.p.x, w.gate.z - w.p.z)
    assert.ok(goalDist >= 4400, `Realm ${realm} goal too close: ${goalDist}m`)
    assert.ok(t.districts.length >= 6)
    assert.ok(t.roads.length >= 6)
    assert.ok(t.checkpoints.length >= 6)
    assert.ok(t.geysers.length >= 6)
    // Player and goal sit cleanly on solid ground with open sky above.
    assert.ok(t.get(w.p.x, w.p.y - 0.1, w.p.z))
    assert.ok(!t.get(w.p.x, w.p.y + 1.5, w.p.z))
    assert.ok(t.get(w.gate.x, w.gate.y - 0.1, w.gate.z))
    assert.ok(!t.get(w.gate.x, w.gate.y + 1.5, w.gate.z))
    layouts.push(`${w.p.x},${w.p.z}->${w.gate.x},${w.gate.z}:${t.districts[0].name}`)
  }
  assert.equal(new Set(layouts).size, 4)
})

test('digging straight down hits unbreakable bedrock and cannot skip a stage', () => {
  const w = generate({}, 1, 7)
  const t = w.land
  const sx = w.p.x, sz = w.p.z, sy = w.p.y
  const bedrockY = sy - BEDROCK_DEPTH - 2
  const hit = t.cut({ x: sx, y: bedrockY + 2, z: sz }, { x: sx, y: bedrockY - 2, z: sz }, 2.2, 3)
  assert.ok(hit && hit.bedrock > 0)
  assert.equal(t.materialAt(sx, bedrockY, sz), 11)
  assert.ok(t.get(sx, bedrockY, sz))
})

test('the collision field and shaft floor meet at the depth limit and at the world floor', () => {
  for (const [d, x, z] of [[1, -2250, 320], [2, 1380, 1940]]) {
    const strokes = []
    const land = makeLand(42, d, strokes)
    const info = land.macroInfo(x, z)
    const base = Math.max(info.h - BEDROCK_DEPTH, land.bottom + 14)
    assert.ok(land.cut({ x, y: info.h, z }, { x, y: base - 2, z }, 1.6, 3))
    near(land.surface(x, z), base)
    near(land.sample(x, base + 0.01, z), -0.01)
    near(land.sample(x, base - 0.01, z, info), 0.01)
    assert.ok(land.get(x, base - 0.01, z))
    assert.equal(land.materialAt(x, base - 0.01, z), 11)
    const again = land.cut({ x, y: info.h, z }, { x, y: base - 2, z }, 1.6, 3)
    assert.ok(again.bedrock > 0 && again.volume === 0)
    assert.equal(strokes.length, 1)
  }
})

test('slate cracks twice, then opens only where all three ordinary strokes overlap, including after reload', () => {
  const strokes = []
  const land = makeLand(42, 1, strokes)
  const a = { x: -2301.21, y: 22.17, z: 307.24 }
  const { x, y, z } = a
  assert.equal(land.materialAt(x, y, z), 9)
  for (let hit = 1; hit <= 2; hit++) {
    const mark = land.cut(a, a, 1.34)
    assert.ok(mark.crack > 0)
    assert.equal(mark.volume, 0)
    assert.equal(land.freshAt(x, y, z), hit)
    assert.ok(land.get(x, y, z))
  }
  const loaded = makeLand(42, 1, JSON.parse(JSON.stringify(strokes)))
  assert.ok(loaded.get(x, y, z))
  assert.equal(loaded.freshAt(x, y, z), 2)
  const shifted = { ...a, x: x + 0.8 }
  const third = loaded.cut(shifted, shifted, 1.34)
  assert.ok(third.counts[9] > 0 && third.volume > 0)
  assert.equal(loaded.freshAt(x, y, z), 3)
  near(loaded.sample(x, y, z), -0.54)
  assert.ok(loaded.get(x - 0.65, y, z))
  assert.equal(loaded.freshAt(x - 0.65, y, z), 2)
})

test('strong cuts break slate immediately and old nine-field saves keep their openings', () => {
  const x = -2301.21, y = 22.17, z = 307.24
  const land = makeLand(42, 1)
  assert.equal(land.materialAt(x, y, z), 9)
  const strong = land.cut({ x, y, z }, { x, y, z }, 1.34, 3)
  assert.ok(strong.counts[9] > 0 && strong.crack === 0)
  assert.ok(!land.get(x, y, z))
  const old = makeLand(42, 1, [[x, y, z, x, y, z, 1.34, 1, -85]])
  assert.ok(!old.get(x, y, z))
  assert.equal(old.freshAt(x, y, z), 3)
})

test('subcell cuts carve exact spherical depressions without grid snapping', () => {
  const t = makeLand(1, 1, [])
  const x = t.spawn.x + 8, z = t.spawn.z + 8, y = t.surface(x, z)
  const a = { x, y, z }
  const b = { x: x + 0.12, y, z }
  const first = t.cut(a, a, 1.8, 3)
  assert.ok(first && first.volume > 0)
  assert.ok(!t.get(x, y - 0.5, z))
  const second = t.cut(b, b, 1.8, 3)
  assert.ok(second)
  near(t.sample(x + 1.92, y, z), 0, 0.05)
})

test('invalid and out-of-world cuts leave no strokes or dirty chunks', () => {
  const w = generate({}, 2, 11)
  const t = w.land
  const a = { x: 0, y: 100, z: 0 }
  for (const r of [0, -1, 6.01, NaN, Infinity]) assert.equal(t.cut(a, a, r), null)
  assert.equal(t.cut({ x: 99999, y: 0, z: 0 }, { x: 99999, y: 0, z: 0 }, 2), null)
  assert.equal(w.strokes.length, 0)
  assert.equal(t.dirty.size, 0)
})

test('save contains strokes only and replays exact sample, material and cracks', () => {
  const w = generate({}, 1, 6543)
  const x = w.p.x + 4, z = w.p.z, y = w.p.y
  assert.ok(w.land.cut({ x, y, z }, { x, y: y - 4, z }, 1.9, 3))
  const saved = JSON.parse(JSON.stringify(w))
  assert.equal('land' in saved, false)
  assert.equal('decor' in saved, false)
  assert.equal(saved.strokes.length, 1)
  const loaded = attach(saved)
  assert.equal(attach(saved), loaded)
  near(loaded.sample(x, y - 2, z), w.land.sample(x, y - 2, z))
  assert.equal(loaded.materialAt(x, y - 2, z), w.land.materialAt(x, y - 2, z))
  assert.equal(loaded.freshAt(x, y - 2, z), w.land.freshAt(x, y - 2, z))
})

test('boss spawns at the far summit sanctuary every third realm while normal realms place 5 magatama', () => {
  for (const d of [1, 2, 3, 4, 5, 6]) {
    const w = generate({}, d, d * 97)
    const jades = w.drops.filter((q) => q.kind === 'jade')
    const bosses = w.enemies.filter((e) => e.kind === 'boss')
    if (d % 3 === 0) {
      assert.equal(bosses.length, 1)
      assert.equal(jades.length, 0)
      assert.ok(Math.hypot(bosses[0].x - w.gate.x, bosses[0].z - w.gate.z) < 120)
    } else {
      assert.equal(bosses.length, 0)
      assert.equal(jades.length, 5)
      // None buried right under spawn!
      assert.ok(jades.every((j) => Math.hypot(j.x - w.p.x, j.z - w.p.z) > 250))
    }
  }
})
