import test from 'node:test'
import assert from 'node:assert/strict'
import { moveBody, ray, clear, floorAt } from './motion.js'
import { generate, BOTTOM } from './world.js'

const dt = 1 / 60
const body = (x = 0, y = 0, z = 0) => ({ x, y, z })
const ground = { sample: (x, y) => -y }
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, `Expected ${a} near ${b}`)
const tick = (t, q, vx = 0, vz = 0, jump = false) => moveBody(t, q, dt, vx, vz, jump, true)
function advance(t, q, n, vx = 0, vz = 0) {
  for (let i = 0; i < n; i++) tick(t, q, vx, vz)
}

test('floor queries find the requested layer or the void, even beside an overhang', () => {
  const t = { sample: (x, y, z) => Math.max(Math.min(4.175 - y, y - 2.3), -9.07 - y) }
  near(floorAt(t, 0, 0), 4.175)
  near(floorAt(t, 0, 0, 4.175), 4.175)
  near(floorAt(t, 0, 0, 3), -9.07)
  near(floorAt(t, 0, 0, 1), -9.07)
  assert.equal(floorAt(t, 0, 0, -12), BOTTOM - 1)
  assert.equal(floorAt(t, -4000, 0), BOTTOM - 1)
  assert.equal(floorAt({ sample: () => -4 }, 1, 2), BOTTOM - 1)
})

test('ray coordinates are continuous and distances ignore direction length', () => {
  const t = { sample: (x, y, z) => Math.max(x - 3.123, -5.4 - y, -1.13 - z) }
  const hit = ray(t, 0.5, 0.5, 0.5, 5, 0, 0, 4)
  near(hit.x, 3.123)
  near(hit.y, 0.5)
  near(hit.z, 0.5)
  near(hit.dist, 2.623)
  assert.equal(ray(t, 0.5, 0.5, 0.5, 1, 0, 0, 2.62), null)
  near(ray(t, 0.5, -0.5, 0.5, 0, -12, 0, 7).y, -5.4)
  near(ray(t, 0.5, 0.5, 0, 0, 0, -1, 8).z, -1.13)
  assert.equal(ray(t, 3.5, 0.5, 0.5, 1, -1, 1, 0).dist, 0)
  assert.equal(ray(t, 0, 0, 0, 0, 0, 0, 9), null)
  assert.equal(ray(ground, 0, 0, 0, 0, 1, 0, 3), null)
  near(ray(ground, 0, 0, 0, 0, -1, 0, 3).dist, 0)
})

test('marching and refinement handle curved, non-unit distance gradients', () => {
  const t = { sample: (x, y, z) => 1.53 * (1.65 - Math.hypot(x - 2.2, y + 3.7, z - 1)) }
  const hit = ray(t, 2.2, 0.5, 1.9, 0, -3, 0, 10)
  near(hit.y, -3.7 + Math.sqrt(1.65 ** 2 - 0.9 ** 2))
  near(t.sample(hit.x, hit.y, hit.z), 0)
  const tilted = ray(ground, 1, 2, 3, 3, -4, 0, 2.5)
  near(tilted.dist, 2.5)
  near(tilted.x, 2.5)
})

test('torso visibility changes immediately when a wall is removed', () => {
  let wall = true
  const t = { sample: (x, y, z) => Math.max(-y, wall ? Math.min(0.17 - Math.abs(x), 1.5 - y) : -5) }
  const a = body(-3),
    b = body(3)
  assert.equal(clear(t, a, b), false)
  assert.equal(clear(t, b, a), false)
  assert.ok(clear(t, { ...a, y: 1 }, { ...b, y: 1 }))
  wall = false
  assert.ok(clear(t, a, b) && clear(t, b, a) && clear(t, a, a))
})

test('capsule lands at high velocity on a thin shelf, then falls when it is mined', () => {
  let solid = true
  const t = { sample: (x, y) => (solid ? 0.22 - Math.abs(y + 18.37) : -4) }
  for (const start of [15, 15.1, 15.2, 15.3, 15.4]) {
    const q = body(-0.25, start, -0.3)
    advance(t, q, 150)
    near(q.y, -18.15)
    near(q.vy, 0)
    assert.ok(q.grounded)
  }
  const q = body(0, -18.15)
  tick(t, q)
  solid = false
  advance(t, q, 120)
  assert.ok(q.y < -32 && !q.grounded)
})

test('idle capsules hold on sloped ground and follow it in either direction', () => {
  for (const slope of [-1.1, -0.6, 0.45, 1.1]) {
    const norm = Math.hypot(slope, 1)
    const t = { sample: (x, y) => (x * slope - y) / norm }
    const q = body()
    advance(t, q, 80)
    near(q.x, 0)
    near(q.y, 0.33 * (norm - 1))
    for (let i = 0; i < 120; i++) {
      tick(t, q, i < 60 ? 6 : -6)
      near(q.y, q.x * slope + 0.33 * (norm - 1))
      assert.ok(q.grounded && !q.climbing)
    }
  }
})

test('ground jumps launch immediately and low arches stop the head', () => {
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
  const low = { sample: (x, y) => Math.max(-y, y - 2) }
  tick(low, a, 0, 0, true)
  advance(low, a, 2)
  near(a.y, 0.48)
  near(a.vy, 0)
  advance(low, a, 30)
  assert.ok(a.grounded)
})

test('one double jump per takeoff, then a pre-landing press is buffered once', () => {
  const a = body()
  tick(ground, a, 0, 0, true)
  advance(ground, a, 22)
  assert.ok(tick(ground, a, 0, 0, true))
  assert.equal(tick(ground, a, 0, 0, true), false)
  advance(ground, a, 20)
  assert.ok(a.y > 4.3)
  for (let i = 0; i < 40 && a.y > 0.65; i++) tick(ground, a)
  assert.equal(tick(ground, a, 0, 0, true), false)
  let jumps = 0
  for (let i = 0; i < 10; i++) jumps += +tick(ground, a)
  assert.equal(jumps, 1)
  assert.ok(a.vy > 0)
})

test('leaving support briefly preserves the first jump', () => {
  const q = body(),
    air = { sample: () => -4 }
  tick(ground, q)
  advance(air, q, 3, 6)
  assert.ok(tick(air, q, 6, 0, true))
  advance(air, q, 20, 6)
  assert.ok(tick(air, q, 6, 0, true))
  const late = body()
  tick(ground, late)
  advance(air, late, 20, 6)
  assert.ok(tick(air, late, 6, 0, true))
  assert.equal(tick(air, late, 6, 0, true), false)
})

test('a dash stops against thin walls, slides along them and ends without skating', () => {
  for (const sign of [-1, 1]) {
    const t = { sample: (x, y, z) => Math.max(-y, 0.23 - Math.abs(z - sign * 3)) }
    const a = body()
    advance(t, a, 25, 5, sign * 22)
    near(a.z, sign * 2.44)
    assert.ok(a.x > 2)
    near(a.y, 0)
    assert.ok(a.grounded)
    const b = body()
    tick(ground, b, 0, sign * 22)
    near(b.z, sign * 22 * dt)
    tick(ground, b)
    near(b.vz, 0)
  }
})

test('a boss keeps its larger capsule and ordinary enemies cannot double jump', () => {
  const wall = { sample: (x, y, z) => Math.max(-y, x - 3) }
  for (const kind of ['boss', 'oni']) {
    const q = { ...body(), kind }
    for (let i = 0; i < 120; i++) moveBody(wall, q, dt, 2, 0)
    near(q.x, 3 - (kind === 'boss' ? 0.59 : 0.33))
    assert.equal(moveBody(ground, q, dt, 0, 0, true), true)
    assert.equal(moveBody(ground, q, dt, 0, 0, true), false)
  }
})

test('holding toward a shaft wall climbs over its rim, repeated kicks reach it faster', () => {
  const shaft = { sample: (x, y, z) => Math.max(-y, Math.min(12 - y, Math.hypot(x, z) - 1.3)) }
  for (const [dx, dz] of [
    [6, 0],
    [-6, 0],
    [0, 6],
    [0, -6],
  ]) {
    for (const kick of [false, true]) {
      const q = body()
      let cling = false,
        kicks = 0
      for (let i = 0; i < (kick ? 180 : 360); i++) {
        if (tick(shaft, q, dx, dz, kick && i % 20 === 0 && i <= 100)) kicks++
        assert.ok(q.y > 11.6 || Math.hypot(q.x, q.z) < 1.01)
        cling ||= q.climbing
      }
      assert.ok(cling && q.grounded && !q.climbing)
      assert.equal(kicks, kick ? 6 : 0)
      near(q.y, 12)
      assert.ok(q.x * dx + q.z * dz > 10)
    }
  }
})

test('the real trilinear field supports a precise landing and escape after a deep cut', () => {
  const { land: t } = generate({}, 1, 42)
  const x = 4,
    z = -15,
    y = floorAt(t, x, z)
  near(t.sample(x, y, z), 0)
  const q = body(x, y, z)
  assert.ok(t.cut(body(x, y + 0.1, z), body(x, y - 9, z), 1.38, 3))
  const below = floorAt(t, x, z)
  assert.ok(below < y - 9)
  near(ray(t, x, y, z, 0, -1, 0, 16).y, below)
  advance(t, q, 120)
  assert.ok(q.grounded)
  near(q.y, below, 0.045)
  for (let i = 0; i < 180 && q.x < x + 2.3; i++) tick(t, q, 6, 0, i % 20 === 0 && q.y < y - 1)
  assert.ok(q.x > x + 2 && q.y > y - 0.4)
})

test('floor queries include the outside rim of a crater, keeping a thin unbroken cap above it', () => {
  const {land:t,p} = generate({},1,42)
  t.cut(p,p,1.34,3)
  const x = p.x + 1.08
  assert.ok(floorAt(t,x,p.z) < p.y - 0.65)
  const cap=generate({},4,42).land
  const cx=-2011,cz=982, h=cap.surface(cx,cz)
  cap.cut(body(cx,h,cz),body(cx,h-1,cz),1.34,3)
  const lip=cx-0.67
  near(floorAt(cap,lip,cz), cap.macroInfo(lip,cz).h)
})
