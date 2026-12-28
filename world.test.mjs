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
