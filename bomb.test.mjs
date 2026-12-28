import test from 'node:test'
import assert from 'node:assert/strict'
import { arc, bombs, RELOAD } from './bomb.js'
import { create, Run } from './core.js'

const dt = 1 / 60
const xyz = ({ x, y, z }) => ({ x, y, z })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, `${a} differs from ${b}`)

function finish(r) {
  for (let i = 0; i < 90 && r.w.bombs.length; i++) bombs(r, dt, false)
  assert.equal(r.w.bombs.length, 0)
}

test('a v4 save can throw without charging, follow its preview across a reload and excavate only once', () => {
  const w = create(7)
  w.p.ki = 0
  w.enemies = []
  delete w.bombs
  delete w.p.bombCd
  const events = []
  const emit = (kind, at, value) => events.push({ kind, at: xyz(at), value })
  const run = new Run(w, emit)
  const before = JSON.stringify(w)
  const { points, target, radius } = arc(run)
  assert.equal(JSON.stringify(w), before)
  assert.equal(events.length, 0)
  const fwdX = Math.sin(w.yaw), fwdZ = -Math.cos(w.yaw)
  const ahead = (target.x - w.p.x) * fwdX + (target.z - w.p.z) * fwdZ
  assert.ok(ahead > 5 && ahead < 11, `ahead=${ahead}`)
  assert.ok(points[2].y > points[0].y)
  near(w.land.sample(target.x, target.y, target.z), 0)
  bombs(run, dt, true)
  assert.equal(w.p.bombCd, RELOAD)
  assert.deepEqual(xyz(w.bombs[0]), points[1])
  bombs(run, dt, true)
  assert.equal(w.bombs.length, 1)
  const replay = new Run(JSON.parse(JSON.stringify(w)), emit)
  // Turning to look elsewhere after release must not steer a projectile.
  replay.w.yaw += Math.PI
  replay.w.pitch = 1.43
  for (let i = 3; i < points.length; i++) {
    bombs(replay, dt, false)
    if (i !== points.length - 1) assert.deepEqual(xyz(replay.w.bombs[0]), points[i])
  }
  assert.equal(replay.w.bombs.length, 0)
  assert.equal(events.filter((e) => e.kind === 'toss').length, 1)
  assert.deepEqual(
    events.filter((e) => e.kind === 'boom'),
    [{ kind: 'boom', at: target, value: radius }],
  )
  assert.ok(replay.w.p.dug > 12)
  assert.ok(replay.land.sample(target.x, target.y, target.z) < -2)
  for (let i = points.length - 1; i < Math.round(RELOAD / dt); i++) bombs(replay, dt, false)
  near(replay.w.p.bombCd, dt)
  bombs(replay, dt, true)
  assert.equal(replay.w.bombs.length, 1)
})

test('a point-blank blast bores through hard rock without self-damage or recoil and throws nearby foes', () => {
  const w = create(21)
  const { p } = w
  w.pitch = 1.43
  p.inv = 0
  const nearMob = { x: p.x + 1, y: p.y, z: p.z, hp: 100, kind: 'oni' }
  const boss = { ...nearMob, kind: 'boss' }
  const farMob = { ...nearMob, x: p.x + 6 }
  w.enemies = [nearMob, farMob, boss]
  const run = new Run(w)
  const { target, radius } = arc(run)
  near(target.x, p.x)
  near(target.z, p.z)
  const probe = () => w.land.get(p.x, p.y - radius + 0.5, p.z)
  assert.ok(probe())
  const hp = p.hp
  bombs(run, dt, true)
  finish(run)
  assert.ok(!probe())
  assert.equal(p.hp, hp)
  assert.deepEqual([p.vx, p.vy, p.vz], [0, 0, 0])
  assert.ok(nearMob.hp < 100 && nearMob.flight.x > 0)
  assert.ok(boss.hp < 100 && !boss.flight)
  assert.ok(farMob.hp === 100 && !farMob.flight)
})

// Analytic planes isolate the trajectory from the island generator.
function range(sample) {
  const hits = []
  return {
    w: { p: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0.312, enemies: [] },
    land: { sample },
    s: { atk: 10 },
    emit() {},
    breakRock(center) {
      hits.push(center)
    },
    hits,
  }
}
test('yaw, steep pitch, a thin wall and a ceiling resolve to the first surface', () => {
  const run = range((x, y) => Math.max(0.04 - Math.abs(x - 2.75), y - 3, -y))
  run.w.yaw = Math.PI / 2
  const wall = arc(run).target
  near(wall.x, 2.71)
  near(wall.z, 0)
  bombs(run, 1 / 30, true)
  finish(run)
  assert.deepEqual(run.hits, [wall])
  run.w.pitch = -1.43
  const roof = arc(run).target
  near(roof.x, 0)
  near(roof.y, 3)
})

test('destroyed walls no longer stop in-flight bombs and a missed throw has a finite fuse', () => {
  let solid = true
  const run = range((_x, _y, z) => (solid ? -z - 2 : -5))
  near(arc(run).target.z, -2)
  bombs(run, dt, true)
  solid = false
  const air = arc(run)
  assert.ok(air.points.length <= 85)
  finish(run)
  assert.deepEqual(run.hits, [air.target])
  assert.ok(run.hits[0].z < -10)
})
