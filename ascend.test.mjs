import test from 'node:test'
import assert from 'node:assert/strict'
import { Run, create, floor } from './core.js'
import { BEDROCK_DEPTH, resetBody } from './world.js'

const dt = 1 / 60
const idle = { x: 0, z: 0 }

function realm(d) {
  const w = floor(create(42).p, d, 42)
  w.enemies = []
  w.drops = []
  w.p.ki = 0
  w.yaw = -1.15
  return new Run(w)
}

function climb(run) {
  const { w, land } = run
  const { p, yaw } = w
  const before = structuredClone({ strokes: w.strokes, checkpoint: w.checkpoint, hp: p.hp, gold: p.gold })
  assert.equal(run.canAscend(), true)
  assert.equal(run.ascend(), true)
  assert.ok(run.ascent)
  assert.equal(run.ascend(), false)
  for (let i = 0; i < 120 && run.ascent; i++) run.step(dt, idle)
  assert.ok(!run.ascent, 'Ascent must finish within two seconds')
  assert.equal(w.yaw, yaw)
  assert.equal(p.ki, 0)
  assert.deepEqual({ strokes: w.strokes, checkpoint: w.checkpoint, hp: p.hp, gold: p.gold }, before)
  // Give normal physics time to expose a landing inside the hole or on an unstable lip.
  for (let i = 0; i < 60; i++) run.step(dt, idle)
  assert.ok(p.grounded)
  assert.equal(run.canAscend(), false)
  assert.ok(Math.abs(p.y - land.macroInfo(p.x, p.z).h) < 0.05)
  for (const [dx, dz] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]]) {
    assert.ok(land.get(p.x + dx, p.y - 0.2, p.z + dz))
    assert.ok(!land.get(p.x + dx, p.y + 1.5, p.z + dz))
  }
}

for (const d of [1, 2, 3, 4]) {
  test(`ascent from bedrock lands beside the open shaft in realm ${d} without filling it`, () => {
    const run = realm(d)
    const { p } = run.w
    const { x, y, z } = p
    const bottom = { x, y: y - BEDROCK_DEPTH, z }
    assert.ok(run.land.cut(p, bottom, 1.34, 3))
    resetBody(p, bottom)
    assert.equal(run.depth(), BEDROCK_DEPTH)
    climb(run)
    assert.ok(Math.hypot(p.x - x, p.z - z) < 6)
    assert.equal(run.land.surface(x, z), bottom.y)
  })
}

test('a saved horizontal tunnel exits through its intact roof directly above the ninja', () => {
  const run = realm(3)
  const { p } = run.w
  // Travel far enough from both the shaft and checkpoint to distinguish ascent from recall.
  const start = { x: p.x, y: p.y - 17, z: p.z }
  const end = { ...start, x: start.x + 100 }
  assert.ok(run.land.cut(p, start, 1.34, 3))
  assert.ok(run.land.cut(start, end, 1.38, 3, start.y - 1))
  resetBody(p, { ...end, y: end.y - 1 })
  const restored = new Run(JSON.parse(JSON.stringify(run.w)))
  const roof = () => restored.land.get(end.x, end.y + 3, end.z)
  assert.ok(roof())
  assert.ok(!restored.land.get(end.x, end.y, end.z))
  climb(restored)
  assert.ok(Math.hypot(restored.w.p.x - end.x, restored.w.p.z - end.z) < 0.05)
  assert.ok(roof())
  assert.ok(!restored.land.get(end.x, end.y, end.z))
})

test('ascent cannot launch from open ground', () => {
  const run = realm(1)
  const before = structuredClone(run.w.p)
  assert.equal(run.canAscend(), false)
  assert.equal(run.ascend(), false)
  assert.ok(!run.ascent)
  assert.deepEqual(run.w.p, before)
  assert.equal(run.w.strokes.length, 0)
})

test('saving mid-ascent resumes at the exit, with no extra actions inside solid rock', () => {
  const run = realm(2)
  const { w, land } = run
  const { x, y, z } = w.p
  const q = { x, y: y - 24, z }
  land.cut(q, q, 1.8, 3, q.y - 1)
  resetBody(w.p, { ...q, y: q.y - 1 })
  const before = structuredClone(w.strokes)
  run.step(dt, { ...idle, ascend: true, attack: true, down: true, bomb: true })
  assert.ok(run.ascent)
  for (let i = 0; i < 25; i++) run.step(dt, { x: 1, z: 0, down: true, dig: true, bomb: true })
  assert.ok(land.get(w.p.x, w.p.y, w.p.z), 'mid-flight test pose must be in solid rock')
  const loaded = new Run(JSON.parse(JSON.stringify(run.snapshot())))
  assert.ok(!loaded.ascent)
  assert.equal(loaded.w.p.y, y)
  assert.ok(loaded.w.p.grounded)
  assert.ok(run.ascent, 'a background save does not interrupt the animation')
  assert.deepEqual(loaded.w.strokes, before)
  assert.equal(loaded.w.bombs?.length ?? 0, 0)
  assert.ok(run.surface())
  assert.ok(!run.ascent)
  const home = { x: w.p.x, z: w.p.z }
  for (let i = 0; i < 75; i++) run.step(dt, idle)
  assert.deepEqual({ x: w.p.x, z: w.p.z }, home)
})

test('an exit avoids tower foundations, lit waystones and wind geysers', () => {
  const run = realm(1)
  const { w, land } = run
  const tower = land.ruins.find((r) => r.kind === 'watchtower')
  for (const [obstacle, radius] of [[tower, 2.4 * tower.scale], [land.checkpoints[0], 3], [land.geysers[0], 5.2]]) {
    const { x, z } = obstacle
    const y = land.macroInfo(x, z).h - 12
    const q = { x, y, z }
    land.cut(q, q, 1.7, 3, y - 1)
    resetBody(w.p, { x, y: y - 1, z })
    assert.ok(run.ascend())
    for (let i = 0; i < 110; i++) run.step(dt, idle)
    assert.ok(w.p.grounded && !run.canAscend())
    assert.ok(Math.hypot(w.p.x - x, w.p.z - z) >= radius)
  }
})

test('a pit at a sloping map edge has a nearby uphill exit', () => {
  const run = realm(3)
  const x = 1815, z = 2943
  const y = run.land.macroInfo(x, z).h
  const q = { x, y, z }
  run.land.cut(q, { ...q, y: y - 2.1 }, 1.34, 3, y - 3)
  resetBody(run.w.p, { ...q, y: y - 3 })
  assert.ok(run.ascend())
  for (let i = 0; i < 120; i++) run.step(dt, idle)
  const p = run.w.p
  assert.ok(p.grounded && p.y > y - 3 && !run.canAscend())
  assert.ok(Math.hypot(p.x - x, p.z - z) < 12)
})
