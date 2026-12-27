import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, attach, makeLand, index, STEP, N, XZ, BOTTOM, SIZE } from './world.js'

function near(actual, expected, tolerance = 1e-5) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`)
}

// Uniform stone isolates the shape of the cutter from generated caves and ore.
function solid() {
  const strokes = []
  const t = makeLand(1, 1, strokes)
  t.field.fill(2)
  t.material.fill(1)
  return { t, strokes }
}

test('129³ samples use X-fast indexing and continuous trilinear density in metres', () => {
  const { t } = solid()
  assert.equal(N, 129)
  assert.equal(SIZE, N ** 3)
  assert.equal(index(128, 128, 128), SIZE - 1)
  assert.equal(t.field.length, SIZE)
  assert.equal(t.material.length, SIZE)
  assert.equal(t.fresh.length, SIZE)
  assert.equal(t.sample(-XZ - 1, 0, 0) < 0, true)
  assert.equal(t.get(0, BOTTOM - 1, 0), false)
  // A single high corner contributes exactly u*v*w to the interpolated value.
  const x = 38,
    y = 52,
    z = 13
  t.field[index(x + 1, y + 1, z + 1)] = -6
  for (const [u, v, w] of [
    [0, 0, 0],
    [1, 1, 1],
    [0.25, 0.88, 0.41],
    [0.75, 0.56, 0.87],
  ]) {
    const density = t.sample((x + u) * STEP - XZ, (y + v) * STEP + BOTTOM, (z + w) * STEP - XZ)
    near(density, 2 - 8 * u * v * w)
  }
})

test('generated spawns are supported, with separate jade and boss objectives', () => {
  for (const [seed, d] of [
    [0, 1],
    [1, 2],
    [0xffffffff, 3],
    [809, 4],
    [932681, 8],
    [29003554, 10],
  ]) {
    const w = generate({}, d, seed),
      t = w.land
    assert.equal(w.version, 4)
    assert.equal(t.dirty.size, 0)
    for (const q of [w.p, w.gate, ...w.enemies, ...w.drops]) {
      const { x, y, z } = q
      assert.ok(t.get(x, y - 0.04, z), 'unsupported ' + JSON.stringify(q))
      assert.ok(!t.get(x, y + 1, z), 'blocked ' + JSON.stringify(q))
      near(t.sample(x, y, z), 0)
    }
    const jade = w.drops.filter((q) => q.kind === 'jade')
    assert.equal(
      w.enemies.some((q) => q.kind === 'boss'),
      d % 3 === 0,
    )
    if (w.boss) assert.equal(jade.length, 0)
    else {
      assert.ok(jade.length >= 3)
      assert.ok(jade.some((q) => q.y < 0 && Math.hypot(q.x - w.p.x, q.z - w.p.z) < 1))
      assert.ok(jade.some((q) => q.y > w.p.y))
    }
  }
})

test('solid arch, floating platform and overhanging cave occupy the same density field', () => {
  const t = makeLand(0, 1)
  assert.ok(t.get(8, 9, 1.5))
  assert.ok(!t.get(8, 5, 1.5))
  const [x, y, z] = t.perches[1]
  assert.ok(!t.get(x, y + 1, z))
  assert.ok(t.get(x, y - 1, z))
  assert.ok(!t.get(x, y - 6, z))
  const above = t.surface(0, 14),
    below = t.surface(0, 14, -5)
  assert.ok(above > 0 && below < -5)
  near(t.sample(0, above, 14), 0)
  near(t.sample(0, below, 14), 0)
  assert.ok(t.get(0, 0, 14))
  assert.ok(!t.get(0, -5, 14))
})

test('subcell offsets move the cut surface without snapping to the 40 cm grid', () => {
  const { t, strokes } = solid()
  const a = { x: 0.081, y: 0, z: 0 },
    b = { ...a, x: 0.153 }
  const first = t.cut(a, a, 0.7)
  assert.ok(first.volume > 0)
  near(t.sample(0.781, 0, 0), 0)
  const left = t.sample(-0.4, 0, 0)
  const second = t.cut(b, b, 0.7)
  assert.ok(second.volume > 0)
  near(t.sample(0.853, 0, 0), 0)
  near(t.sample(0.781, 0, 0), -0.072)
  near(t.sample(-0.4, 0, 0), left)
  assert.equal(strokes.length, 2)
})

test('a swept capsule keeps its round endcaps and respects a walking floor', () => {
  const { t } = solid()
  const a = { x: -2, y: 0, z: 0.2 },
    b = { x: 2, y: 0, z: 0.2 }
  const cut = t.cut(a, b, 1.1, 3, -0.4)
  assert.ok(cut.volume > 0)
  assert.ok(t.get(0, -0.6, 0.2))
  near(t.sample(0, -0.4, 0.4), 0)
  assert.ok(!t.get(0, 0, 0.2))
  near(t.sample(0, 0, 1.3), 0)
  // Offset by 0.8 m along X and 0.6 m along Z from the second endpoint.
  near(t.sample(2.8, 0, 0.8), -0.1)
  assert.ok(t.get(3.2, 0, 0.8))
})

test('edits invalidate the local normal halo, including all eight chunks at a corner', () => {
  const { t } = solid()
  const middle = { x: 3.2, y: 3.2, z: 3.2 }
  t.cut(middle, middle, 0.4)
  assert.deepEqual(t.dirty, new Set([4 + 5 * 8 + 4 * 64]))
  t.dirty.clear()
  const origin = { x: 0, y: 0, z: 0 }
  t.cut(origin, origin, 0.8)
  const adjacent = new Set()
  for (const z of [3, 4]) for (const y of [4, 5]) for (const x of [3, 4]) adjacent.add(x + 8 * y + 64 * z)
  assert.deepEqual(t.dirty, adjacent)
})

test('slate cracks twice before releasing, and explosive material reports its position', () => {
  const { t } = solid()
  const q = index(64, 80, 64),
    a = { x: 0, y: 0, z: 0 }
  t.material[q] = 9
  for (let i = 1; i <= 2; i++) {
    const hit = t.cut(a, a, 0.19)
    assert.equal(hit.crack, 1)
    assert.equal(hit.counts[9], 0)
    assert.equal(t.fresh[q], i)
    assert.ok(t.get(0, 0, 0))
  }
  const released = t.cut(a, a, 0.19)
  assert.equal(released.counts[9], 1)
  assert.equal(t.fresh[q], 3)
  assert.ok(!t.get(0, 0, 0))
  const b = { x: 2, y: 0, z: 0 }
  t.material[index(69, 80, 64)] = 4
  const blast = t.cut(b, b, 0.19)
  assert.equal(blast.counts[4], 1)
  assert.deepEqual(blast.blast, b)
})

test('invalid, distant and repeated cuts leave no redundant strokes or dirty chunks', () => {
  const w = generate({}, 1, 0),
    t = w.land
  const a = { x: 0, y: 4.5, z: 14 },
    b = { x: 0, y: 0, z: 14 }
  for (const r of [0, -1, 6.01, NaN, Infinity]) assert.equal(t.cut(a, b, r), null)
  assert.equal(t.cut({ ...a, x: NaN }, b, 1), null)
  const far = { x: XZ + 10, y: 0, z: 0 }
  assert.equal(t.cut(far, far, 1), null)
  assert.equal(w.strokes.length, 0)
  assert.equal(t.dirty.size, 0)
  assert.ok(t.cut(a, b, 1.6, 3).counts[2] > 0)
  t.dirty.clear()
  assert.equal(t.cut(a, b, 1.6, 3), null)
  assert.equal(w.strokes.length, 1)
  assert.equal(t.dirty.size, 0)
})

test('save contains strokes only and replays exact densities, materials and fresh cuts', () => {
  const w = generate({}, 1, 6543)
  const a = { x: 0.0132, y: 4.5112, z: 14 },
    b = { x: 0.1338, y: -4.3131, z: 14 }
  assert.ok(w.land.cut(a, b, 1.45, 3))
  assert.ok(w.land.surface(0, 14) < -5)
  assert.ok(w.land.cut({ x: 0, y: -9, z: 14 }, { x: -4.3, y: -10, z: 12.3 }, 1.8))
  const saved = JSON.parse(JSON.stringify(w))
  assert.equal('land' in saved, false)
  assert.equal('decor' in saved, false)
  assert.equal(saved.strokes.length, 2)
  assert.deepEqual(saved.strokes[0].slice(0, 6), [0.013, 4.511, 14, 0.134, -4.313, 14])
  const loaded = attach(saved)
  assert.equal(attach(saved), loaded)
  assert.equal(loaded.dirty.size, 0)
  assert.deepEqual(saved.decor, w.decor)
  for (const name of ['field', 'material', 'fresh']) assert.deepEqual(loaded[name], w.land[name])
  const c = { x: 0, y: 0, z: -8 }
  assert.ok(loaded.cut(c, c, 0.78, 3))
  assert.equal(saved.strokes.length, 3)
  assert.equal(w.strokes.length, 2)
  const replay = attach(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(replay.field, loaded.field)
})
