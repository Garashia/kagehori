import test from 'node:test'
import assert from 'node:assert/strict'
import { moveBody, ray, clear } from './motion.js'

const dt = 1 / 60
const body = (x = 0.5, y = 0, z = 0.5) => ({ x, y, z })
const voxels = (fn) => ({ get: (x, y, z) => +fn(Math.floor(x), Math.floor(y), Math.floor(z)) })
const ground = voxels((x, y, z) => y < 0)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `Expected ${a} to be near ${b}`)
const tick = (t, q, vx = 0, vz = 0, jump = false) => moveBody(t, q, dt, vx, vz, jump, true)
function advance(t, q, n, vx = 0, vz = 0) {
  for (let i = 0; i < n; i++) tick(t, q, vx, vz)
}

test('feet land on the upper face of a thin floor even at terminal velocity', () => {
  const t = voxels((x, y) => y === -20)
  for (const start of [15, 15.1, 15.2, 15.3, 15.4]) {
    const a = body(-0.25, start, -0.3)
    let hit = false
    for (let i = 0; i < 150; i++) {
      tick(t, a)
      assert.ok(a.y >= -19)
      if (a.y === -19) {
        hit = true
        assert.ok(a.grounded)
        near(a.vy, 0)
      }
    }
    assert.ok(hit)
  }
})

test('removing the floor drops the actor and the outside world stays open', () => {
  let solid = true
  const t = voxels((x, y) => solid && y === -1 && Math.abs(x) < 28)
  const a = body()
  tick(t, a)
  assert.ok(a.grounded)
  solid = false
  advance(t, a, 120)
  assert.ok(a.y < -32 && !a.grounded)
  const b = body(27.44)
  solid = true
  advance(t, b, 90, 6)
  assert.ok(b.x > 28 && b.y < 0)
})

test('ground jumps are immediate, gravity returns to floor, ceiling clips the head', () => {
  const a = body()
  assert.equal(tick(ground, a, 0, 0, true), true)
  assert.ok(a.y > 0 && !a.grounded)
  let max = a.y
  for (let i = 0; i < 70; i++) {
    tick(ground, a)
    max = Math.max(max, a.y)
  }
  assert.ok(max > 2.2 && max < 2.4)
  near(a.y, 0)
  assert.ok(a.grounded)
  const low = voxels((x, y) => y < 0 || y === 2)
  tick(low, a, 0, 0, true)
  advance(low, a, 2)
  near(a.y, 0.48)
  near(a.vy, 0)
  advance(low, a, 30)
  assert.equal(a.grounded, true)
})

test('exactly one air jump per takeoff, then an early press buffers until landing', () => {
  const a = body()
  tick(ground, a, 0, 0, true)
  advance(ground, a, 22)
  assert.ok(tick(ground, a, 0, 0, true))
  assert.equal(tick(ground, a, 0, 0, true), false)
  advance(ground, a, 20)
  assert.ok(a.y > 4.3)
  while (a.y > 0.65) tick(ground, a)
  assert.equal(tick(ground, a, 0, 0, true), false)
  let jumps = 0
  for (let i = 0; i < 10; i++) jumps += +tick(ground, a)
  assert.equal(jumps, 1)
  assert.ok(a.vy > 0)
})

test('coyote window keeps the double jump after crossing a ledge', () => {
  const t = voxels((x, y) => y < 0 && x < 1)
  const a = body()
  advance(t, a, 12, 6)
  assert.ok(a.x > 1.33 && !a.grounded)
  assert.ok(tick(t, a, 6, 0, true))
  advance(t, a, 20, 6)
  assert.ok(tick(t, a, 6, 0, true))
  const b = body()
  advance(t, b, 30, 6)
  assert.ok(tick(t, b, 6, 0, true))
  assert.equal(tick(t, b, 6, 0, true), false)
})

test('walking climbs one-block stairs and rejects a second block or an overhang', () => {
  for (const sign of [1, -1]) {
    const stairs = voxels((x, y) => y < (sign * x < 1 ? 0 : sign * x < 2 ? 1 : sign * x < 3 ? 2 : 4))
    const a = body()
    advance(stairs, a, 60, sign * 6)
    near(a.y, 2)
    near(a.x, sign > 0 ? 2.67 : -1.67)
    near(a.stepLift, 0)
    assert.ok(a.grounded)
    const low = voxels((x, y) => y < 0 || (y === 0 && sign * x >= 1) || (y === 2 && x === 0))
    const b = body()
    advance(low, b, 45, sign * 6)
    near(b.y, 0)
    near(b.x, sign > 0 ? 0.67 : 0.33)
  }
})

test('dash stops at a one-block-thick wall and can slide along either horizontal axis', () => {
  for (const sign of [-1, 1]) {
    const t = voxels((x, y, z) => y < 0 || (z === sign * 3 && y < 8))
    const a = body()
    advance(t, a, 25, 5, sign * 22)
    near(a.z, sign > 0 ? 2.67 : -1.67)
    assert.ok(a.x > 2)
    near(a.y, 0)
    assert.ok(a.grounded)
    const b = body()
    tick(ground, b, 0, sign * 22)
    near(b.z, 0.5 + sign * 22 * dt)
    tick(ground, b)
    near(b.vz, 0)
  }
})

test('pressing jump against a wall climbs out of a one-cell-wide twelve metre shaft', () => {
  const shaft = voxels((x, y, z) => y < 0 || (y < 12 && (x !== 0 || z !== 0)))
  for (const [dx, dz] of [
    [6, 0],
    [-6, 0],
    [0, 6],
    [0, -6],
  ]) {
    const a = body()
    let cling = false
    for (let i = 0; i < 170; i++) {
      tick(shaft, a, dx, dz, i % 20 === 0 && i <= 100)
      if (a.y < 12) {
        assert.ok(Math.abs(a.x - 0.5) <= 0.17001 && Math.abs(a.z - 0.5) <= 0.17001)
        cling ||= a.climbing
      }
    }
    assert.ok(cling && a.grounded && !a.climbing)
    near(a.y, 12)
    assert.ok((a.x - 0.5) * dx + (a.z - 0.5) * dz > 3)
  }
})

test('boss uses a wider and taller collider, ordinary enemies cannot double jump', () => {
  const tunnel = voxels((x, y, z) => y < 0 || (z !== 0 && x > 1))
  const boss = { ...body(), kind: 'boss' }
  for (let i = 0; i < 120; i++) moveBody(tunnel, boss, dt, 2, 0)
  near(boss.x, 1.41)
  const a = body()
  for (let i = 0; i < 120; i++) moveBody(tunnel, a, dt, 2, 0)
  assert.ok(a.x > 4)
  const t = voxels((x, y, z) => y < 0 || (x > 1 && y === 2))
  const b = { ...body(), kind: 'boss' }
  for (let i = 0; i < 120; i++) moveBody(t, b, dt, 2, 0)
  near(b.x, 1.41)
  assert.equal(moveBody(ground, a, dt, 0, 0, true), true)
  assert.equal(moveBody(ground, a, dt, 0, 0, true), false)
})

test('DDA reports integer cells and exact world distances along signed directions', () => {
  const t = voxels((x, y, z) => x === 3 || y === -5 || z === -1)
  assert.deepEqual(ray(t, 0.5, 0.5, 0.5, 7, 0, 0, 2.5), { x: 3, y: 0, z: 0, dist: 2.5 })
  assert.equal(ray(t, 0.5, 0.5, 0.5, 7, 0, 0, 2.49), null)
  assert.deepEqual(ray(t, 0.5, -0.5, 0.5, 0, -12, 0, 7), { x: 0, y: -5, z: 0, dist: 3.5 })
  assert.deepEqual(ray(t, 0.5, 0.5, 0, 0, 0, -1, 8), { x: 0, y: 0, z: -1, dist: 0 })
  assert.deepEqual(ray(t, 3.5, 0.5, 0.5, 1, -1, 1, 0), { x: 3, y: 0, z: 0, dist: 0 })
  assert.equal(ray(t, 0, 0, 0, 0, 0, 0, 9), null)
})

test('diagonal rays skip corner-only contacts and hit the first occupied cell', () => {
  const t = voxels((x, y, z) => (x === 1 && y === 0) || (x === 2 && y === 2 && z === 2) || x === 3)
  const hit = ray(t, 0.5, 0.5, 0.5, 2, 2, 2, 8)
  assert.deepEqual([hit.x, hit.y, hit.z], [2, 2, 2])
  near(hit.dist, Math.sqrt(3) * 1.5)
})

test('combat checks line of sight between torsos and responds immediately to digging', () => {
  const a = body(-1.5),
    b = body(3.5)
  let wall = true
  const t = voxels((x, y, z) => y < 0 || (wall && x === 0 && y === 0) || x > 4)
  assert.equal(clear(t, a, b), false)
  assert.equal(clear(t, b, a), false)
  assert.ok(clear(t, { ...a, y: 1 }, { ...b, y: 1 }))
  wall = false
  assert.ok(clear(t, a, b))
  assert.ok(clear(t, b, a))
  assert.ok(clear(t, b, b))
})
