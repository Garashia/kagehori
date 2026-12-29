// The labyrinths are part of the ground: these tests walk, fall and dig into them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { Raycaster, Vector3, Group, Color } from './assets/three.js'
import { Run, create, floor, forge, temper, value } from './core.js'
import { arms, uniques } from './arsenal.js'
import { lords } from './bestiary.js'
import { relics } from './relics.js'
import { done, marks } from './wilds.js'
import { renewable } from './delve.js'

const three = new URL('./assets/three.js', import.meta.url).href
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(id, context, next) {
    return id === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(id, context)
  }
`))
const { landscape } = await import('./land.js')
const { cryptscape, furnishCrypt } = await import('./cryptview.js')

const dt = 1 / 60
const template = create(42).p
const world = (d = 1, seed = 42) => floor(structuredClone(template), d, seed)
const start = (d = 1, seed = 42) => {
  const heard = []
  const run = new Run(world(d, seed), (type) => heard.push(type))
  return { run, w: run.w, p: run.w.p, land: run.land, heard }
}
const stand = (p, x, y, z) => Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true })
const mouth = ({ p, land }, v, u = 7) => stand(p, v.mouth.x - v.f.x * u, land.surface(v.mouth.x - v.f.x * u, v.mouth.z - v.f.z * u), v.mouth.z - v.f.z * u)
function step(run, n, input = {}) {
  for (let i = 0; i < n; i++) {
    run.w.p.hp = run.s.hp
    run.w.lull = 99
    run.step(dt, { x: 0, z: 0, ...input })
    run.w.p.choices = []
  }
}
const fell = (run, pick = () => true) => {
  for (const e of [...run.w.enemies]) if (e.hp > 0 && pick(e)) {
    Object.assign(e, { armor: 0, under: false, risen: true })
    run.hurt(e, 1e9, false, true)
  }
}
// Put the ninja into a floor as if the floors above were done.
function visit(s, v, n) {
  const r = v.hall(n).rooms[0]
  stand(s.p, r.x, r.y + 0.02, r.z)
  step(s.run, 2)
  return v.hall(n)
}

test('four labyrinths per realm lie below unbroken ground, clear of everything else', () => {
  for (const seed of [3, 42, 901]) for (let d = 1; d <= 4; d++) {
    const { land } = start(d, seed)
    assert.equal(land.vaults.length, 4)
    for (const v of land.vaults) {
      let low = Infinity
      for (let a = -70; a <= 70; a += 7) for (let b = -70; b <= 70; b += 7) low = Math.min(low, land.macroInfo(v.centre.x + a, v.centre.z + b).h)
      assert.ok(low - v.roof >= 3, `roof ${v.id} of realm ${d} is covered by ${(low - v.roof).toFixed(1)} m`)
      for (const s of land.sites) if (s.kind !== 'crypt' && !s.deep) assert.ok(v.rim(s.x, s.z) > 0, `${s.kind} stands on labyrinth ${v.id}`)
      // Every room can be reached, and the way down is never the first room.
      for (let n = 0; n < v.floors; n++) {
        const { rooms, layout } = v.hall(n), reached = new Set([0]), queue = [0]
        while (queue.length) for (const b of rooms[queue.shift()].links) if (!reached.has(b)) queue.push((reached.add(b), b))
        assert.equal(reached.size, rooms.filter((r) => r.kind !== 'secret').length + rooms.filter((r) => r.kind === 'secret' && reached.has(r.id)).length)
        assert.notEqual(layout.goal, 0)
      }
    }
  }
})

test('the ninja walks from the grass into the first hall of the same world', () => {
  const s = start(), { run, w, p, land, heard } = s
  for (const v of land.vaults) {
    mouth(s, v)
    step(run, 3)
    assert.equal(w.crypt, null)
    let last = p.y, drop = 0
    for (let i = 0; i < 60 * 14 && !(w.crypt && v.hall(0).roomAt(p.x, p.z, -1)); i++) {
      step(run, 1, { x: v.f.x, z: v.f.z })
      drop = Math.max(drop, last - p.y)
      last = p.y
    }
    assert.equal(w.crypt?.floor, 1, `stairs of ${v.id}`)
    assert.ok(drop < 0.5, 'no fall on the way')
    assert.equal(run.w, w)
    assert.equal(run.land, land)
    // The same steps lead back into the daylight.
    for (let i = 0; i < 60 * 14 && (w.crypt || p.y < v.mouth.y - 0.4); i++) step(run, 1, { x: -v.f.x, z: -v.f.z })
    assert.equal(w.crypt, null)
  }
  assert.equal(heard.filter((q) => q === 'enter').length, 4)
  assert.equal(heard.filter((q) => q === 'outside').length, 4)
})

test('a shaft dug from the hilltop opens the ceiling of a hall', () => {
  const s = start(), { run, w, p, land } = s, v = land.vaults[0]
  const r = v.hall(0).rooms.find((q) => q.kind === 'fight')
  stand(p, r.x, land.surface(r.x, r.z), r.z)
  for (let i = 0; i < 60 * 30 && !(w.crypt && p.grounded && Math.abs(p.y - r.y) < 0.3); i++) step(run, 1, { down: true })
  assert.equal(w.crypt?.floor, 1)
  assert.ok(Math.abs(p.y - r.y) < 0.3)
  // The hole stays, and leads all the way up.
  for (let y = r.y + 1; y < land.macroInfo(r.x, r.z).h; y += 0.5) assert.ok(!land.get(r.x, y, r.z), `open at ${y - r.y}`)
})

test('a broken seal opens the well, and the draught carries back up', () => {
  const s = start(), { run, w, p, land } = s, v = land.vaults[0]
  const h = visit(s, v, 0), g = h.rooms[h.layout.goal], lid = h.gates.find((q) => q.lid)
  stand(p, g.x, g.y + 0.02, g.z)
  step(run, 5)
  assert.ok(run.delve.wave, 'the guards are awake')
  assert.equal(run.canAscend(), false)
  fell(run)
  step(run, 60)
  assert.equal(w.crypt.floor, 1)
  assert.ok(lid.shut)
  step(run, 200)
  assert.ok(!lid.shut)
  assert.equal(w.crypt.floor, 2)
  assert.ok(p.grounded)
  const below = v.hall(1).rooms[0]
  stand(p, below.x, below.y + 0.02, below.z)
  step(run, 2)
  assert.equal(run.prompt?.kind, 'draught')
  run.use()
  for (let i = 0; i < 600 && (run.delve.lift || !p.grounded); i++) step(run, 1)
  assert.equal(w.crypt.floor, 1)
})

test('a lord leaves its one relic blade, and the way home is straight up', () => {
  const s = start(2), { run, w, p, land } = s, v = land.vaults[1]
  const h = visit(s, v, v.floors - 1), g = h.rooms[h.layout.goal]
  stand(p, g.x, g.y + 0.02, g.z)
  step(run, 5)
  const lord = w.enemies.find((e) => e.kind === 'lord')
  assert.ok(lord && lords[lord.form])
  assert.equal(run.ascend(), false)
  stand(p, g.x - g.hx + 3, g.y + 0.02, g.z)
  fell(run)
  step(run, 2)
  assert.ok(w.crypt.beaten)
  const blade = w.drops.find((q) => q.kind === 'arm')
  assert.equal(blade.uid, 4 + v.id)
  assert.ok(!p.uniques[blade.uid])
  stand(p, blade.x, blade.y + 0.1, blade.z)
  step(run, 120)
  assert.ok(p.uniques[blade.uid])
  assert.ok(run.ascend())
  step(run, 180)
  assert.equal(w.crypt, null)
  assert.ok(p.y > v.roof)
  // Sealed again, its halls are new.
  assert.ok(renewable(w, v.id))
  const old = v.hall(0)
  assert.ok(run.delve.renew(v.id))
  assert.notEqual(v.hall(0), old)
  assert.ok(!renewable(w, v.id))
})

test('a save made in the deep wakes up in the same hall', () => {
  const s = start(1, 7), { run, w, p, land } = s, v = land.vaults[2]
  visit(s, v, 1)
  w.delves[2].floors[2].clear.push(3)
  assert.ok(w.drops.some((q) => q.hall !== undefined))
  const save = JSON.parse(JSON.stringify(run.snapshot()))
  assert.ok(!save.drops.some((q) => q.hall !== undefined) && !save.crypt)
  const heard = [], again = new Run(save, (type) => heard.push(type))
  again.step(dt, { x: 0, z: 0 })
  assert.equal(again.w.crypt.floor, 2)
  assert.ok(again.delve.done.includes(3))
  assert.ok(Math.hypot(again.w.p.x - p.x, again.w.p.y - p.y, again.w.p.z - p.z) < 0.5)
  assert.ok(!heard.includes('enter'))
  assert.equal(again.w.drops.filter((q) => q.hall !== undefined).length, w.drops.filter((q) => q.hall !== undefined).length)
})

test('the fallen wake at the entrance of the floor and fights start afresh', () => {
  const s = start(), { run, w, p, land } = s, v = land.vaults[0]
  const h = visit(s, v, 0), g = h.rooms[h.layout.goal]
  stand(p, g.x, g.y + 0.02, g.z)
  step(run, 5)
  assert.ok(run.delve.wave)
  p.hp = 0
  run.revive()
  assert.equal(run.delve.wave, null)
  assert.ok(p.hp > 0)
  assert.equal(w.crypt.floor, 1)
  assert.ok(!land.get(p.x, p.y + 0.8, p.z))
  // Whoever leaves a fight through the wall has given it up.
  const { rooms } = h, fight = rooms.find((r) => r.kind === 'fight')
  stand(p, fight.x, fight.y + 0.02, fight.z)
  step(run, 5)
  assert.equal(run.delve.wave?.room, fight.id)
  stand(p, g.x, g.y + 0.02, g.z)
  step(run, 5)
  assert.equal(run.delve.wave?.room, g.id)
})

// Seed 1, realm 1, labyrinth 3 has lantern room 8 on both B2 and B3.
// Use the actual generated rooms, furnished props, attack and update paths.
const lanternRoom = (v, n, id = 8) => v.hall(n).rooms.find((r) => r.kind === 'lantern' && r.id === id)
const roomProps = (w, v, n, r) => {
  const belongs = (q) => q.hall === v.id * 8 + n && q.room === r.id
  return {
    lamps: w.pots.filter((q) => q.kind === 'lantern' && belongs(q)),
    chest: w.drops.find((q) => q.kind === 'chest' && belongs(q)),
  }
}
const visitRoom = (s, v, n, room) => {
  visit(s, v, n)
  stand(s.p, room.x, room.y + 0.02, room.z)
  step(s.run, 1)
  assert.equal(s.w.crypt.site, v.id)
  assert.equal(s.w.crypt.floor, n + 1)
  assert.equal(s.w.crypt.room, room.id)
}
const light = (s, lamp) => {
  stand(s.p, lamp.x, lamp.y + 0.02, lamp.z)
  assert.ok(s.run.crush(s.p, 0.1))
  step(s.run, 1)
  assert.ok(lamp.lit > 0)
}
const clearedCount = (s) => s.heard.filter((q) => q === 'cleared').length

test('lantern rooms with the same number clear independently across floors and labyrinths', () => {
  const s = start(1, 1), { w, land } = s, v = land.vaults[3], other = land.vaults[0]
  const a = lanternRoom(v, 1), b = lanternRoom(v, 2), c = lanternRoom(other, 1)
  assert.ok(a && b && c, 'generated rooms share the same number')
  visitRoom(s, other, 1, c)
  const foreign = roomProps(w, other, 1, c)
  visitRoom(s, v, 1, a)
  const upper = roomProps(w, v, 1, a), lower = roomProps(w, v, 2, b)
  for (const q of [upper, lower, foreign]) {
    assert.equal(q.lamps.length, 4)
    assert.ok(q.chest.sealed)
  }
  for (const lamp of upper.lamps.slice(0, 3)) light(s, lamp)
  assert.ok(upper.chest.sealed)
  assert.equal(clearedCount(s), 0)
  light(s, upper.lamps[3])
  assert.equal(upper.chest.sealed, false)
  assert.ok(upper.lamps.every((q) => q.lit > 1e8))
  assert.ok(w.delves[v.id].floors[2].clear.includes(a.id))
  for (const q of [lower, foreign]) {
    assert.ok(q.chest.sealed)
    assert.ok(q.lamps.every((lamp) => lamp.lit === 0))
  }
  assert.ok(!w.delves[v.id].floors[3].clear.includes(b.id))
  assert.ok(!w.delves[other.id].floors[2].clear.includes(c.id))
  assert.equal(clearedCount(s), 1)
  visitRoom(s, v, 2, b)
  for (const lamp of lower.lamps) light(s, lamp)
  assert.ok(!lower.chest.sealed)
  assert.equal(clearedCount(s), 2)
  visitRoom(s, v, 1, a)
  assert.equal(clearedCount(s), 2, 'returning cannot award the room twice')
  assert.ok(foreign.chest.sealed)
  assert.ok(foreign.lamps.every((q) => q.lit === 0))
})

test('two lantern rooms on the same floor keep separate seals and rewards', () => {
  const s = start(1, 1), { w, run, p, land } = s, v = land.vaults[0]
  const [a, b] = v.hall(1).rooms.filter((r) => r.kind === 'lantern')
  assert.ok(a && b)
  visitRoom(s, v, 1, a)
  const first = roomProps(w, v, 1, a), second = roomProps(w, v, 1, b)
  assert.equal(first.lamps.length, 4)
  assert.equal(second.lamps.length, 4)
  for (const lamp of first.lamps) light(s, lamp)
  assert.ok(!first.chest.sealed && second.chest.sealed)
  assert.ok(second.lamps.every((q) => q.lit === 0))
  stand(p, first.chest.x, first.chest.y + 0.02, first.chest.z)
  step(run, 2)
  assert.ok(!w.drops.includes(first.chest))
  assert.ok(w.delves[v.id].floors[2].got.includes(first.chest.tag))
  assert.ok(w.drops.includes(second.chest))
  visitRoom(s, v, 1, b)
  for (const lamp of second.lamps) light(s, lamp)
  assert.ok(!second.chest.sealed)
  assert.equal(clearedCount(s), 2)
})

test('a lantern puzzle requires all four lights while the ninja is in that room', () => {
  const s = start(1, 1), { w, run, p, land } = s, v = land.vaults[3], r = lanternRoom(v, 1)
  visitRoom(s, v, 1, r)
  const { lamps, chest } = roomProps(w, v, 1, r)
  const lower = roomProps(w, v, 2, lanternRoom(v, 2))
  // Even four lit lamps elsewhere cannot substitute for a missing local lamp.
  for (const q of lower.lamps) q.lit = q.burn
  for (const q of lamps.slice(0, 3)) light(s, q)
  w.pots = w.pots.filter((q) => q !== lamps[3])
  run.delve.update(0)
  assert.ok(chest.sealed)
  assert.equal(clearedCount(s), 0)
  w.pots.push(lamps[3])
  run.crush(lamps[3], 0.1)
  // The map remembers the last room, even in the rock outside it.
  stand(p, r.x + r.hx + 0.2, r.y, r.z)
  assert.equal(v.hall(1).roomAt(p.x, p.z, -0.4), undefined)
  run.delve.update(0)
  assert.ok(chest.sealed)
  assert.equal(clearedCount(s), 0)
  stand(p, r.x, r.y + 0.02, r.z)
  run.delve.update(0)
  assert.ok(!chest.sealed)
  assert.equal(clearedCount(s), 1)
  assert.ok(lower.lamps.every((q) => q.lit <= q.burn))
})

test('lantern rooms can be solved after falling and retrying, and renew resets their logs and props', () => {
  const s = start(1, 1), { run, w, p, land } = s, v = land.vaults[3], r = lanternRoom(v, 1)
  visitRoom(s, v, 1, r)
  const old = roomProps(w, v, 1, r)
  light(s, old.lamps[0])
  p.hp = 0
  run.revive()
  assert.equal(w.crypt.floor, 2)
  step(run, 60 * 10)
  assert.ok(old.lamps.every((q) => q.lit <= 0), 'unfinished lamps expire as before')
  assert.ok(old.chest.sealed)
  visitRoom(s, v, 1, r)
  for (const lamp of old.lamps) light(s, lamp)
  assert.ok(!old.chest.sealed)
  // Defeat the master, leave and repeat the labyrinth through the real renewal path.
  const h = visit(s, v, 2), goal = h.rooms[h.layout.goal]
  stand(p, goal.x, goal.y + 0.02, goal.z)
  step(run, 5)
  assert.ok(w.enemies.some((e) => e.kind === 'lord'))
  fell(run)
  step(run, 2)
  assert.ok(renewable(w, v.id))
  mouth(s, v)
  step(run, 2)
  assert.equal(w.crypt, null)
  assert.ok(run.delve.renew(v.id))
  assert.equal(w.delves[v.id].salt, 1)
  assert.ok(!w.delves[v.id].floors[2])
  assert.ok(old.lamps.every((q) => !w.pots.includes(q)))
  assert.ok(!w.drops.includes(old.chest))
  const fresh = v.hall(1).rooms.find((q) => q.kind === 'lantern')
  assert.ok(fresh)
  visitRoom(s, v, 1, fresh)
  const { lamps, chest } = roomProps(w, v, 1, fresh)
  assert.equal(lamps.length, 4)
  assert.ok(chest.sealed && lamps.every((q) => q.lit === 0))
  for (const lamp of lamps) light(s, lamp)
  assert.ok(!chest.sealed)
  assert.ok(w.delves[v.id].floors[2].clear.includes(fresh.id))
})

test('saving and restoring lantern rooms resets unfinished lights but preserves cleared rooms', () => {
  const s = start(1, 1), v = s.land.vaults[3], r = lanternRoom(v, 1)
  visitRoom(s, v, 1, r)
  light(s, roomProps(s.w, v, 1, r).lamps[0])
  const restore = (run) => {
    const heard = [], next = new Run(JSON.parse(JSON.stringify(run.snapshot())), (type) => heard.push(type))
    return { run: next, w: next.w, p: next.w.p, land: next.land, heard }
  }
  const next = restore(s.run), nv = next.land.vaults[3], nr = lanternRoom(nv, 1)
  assert.equal(next.w.crypt.floor, 2)
  const partial = roomProps(next.w, nv, 1, nr)
  assert.equal(partial.lamps.length, 4)
  assert.ok(partial.chest.sealed && partial.lamps.every((q) => q.lit === 0))
  for (const lamp of partial.lamps) light(next, lamp)
  assert.ok(!partial.chest.sealed)
  const again = restore(next.run), av = again.land.vaults[3], ar = lanternRoom(av, 1)
  assert.equal(again.w.crypt.floor, 2)
  const done = roomProps(again.w, av, 1, ar)
  assert.equal(done.lamps.length, 0)
  assert.ok(!done.chest.sealed)
  assert.ok(again.w.delves[av.id].floors[2].clear.includes(ar.id))
  step(again.run, 1)
  assert.equal(clearedCount(again), 0)
  stand(again.p, done.chest.x, done.chest.y + 0.02, done.chest.z)
  step(again.run, 2)
  assert.ok(!again.w.drops.includes(done.chest))
  const collected = restore(again.run), cv = collected.land.vaults[3]
  assert.equal(roomProps(collected.w, cv, 1, lanternRoom(cv, 1)).chest, undefined)
  const br = lanternRoom(av, 2)
  visitRoom(again, av, 2, br)
  const lower = roomProps(again.w, av, 2, br)
  assert.equal(lower.lamps.length, 4)
  assert.ok(lower.chest.sealed)
  for (const lamp of lower.lamps) light(again, lamp)
  assert.ok(!lower.chest.sealed)
  assert.equal(clearedCount(again), 1)
})

test('enemies with the same room number in another hall cannot block a cleared wave', () => {
  const s = start(1, 1), { w, run, land } = s, v = land.vaults[3]
  const r = v.hall(1).rooms.find((q) => q.kind === 'fight')
  visitRoom(s, v, 1, r)
  assert.equal(run.delve.wave.room, r.id)
  const enemy = w.enemies.find((q) => q.hall === v.id * 8 + 1 && q.room === r.id)
  assert.ok(enemy)
  run.delve.wave.left = []
  run.delve.guard()
  assert.ok(run.delve.wave, 'a living local enemy still blocks completion')
  const foreign = { ...enemy, hall: v.id * 8 + 2 }
  const other = { ...enemy, hall: 1 }
  w.enemies = [foreign, other]
  run.delve.guard()
  assert.equal(run.delve.wave, null)
  assert.ok(run.delve.done.includes(r.id))
  assert.ok(w.enemies.includes(foreign) && w.enemies.includes(other))
})

test('lantern puzzles stay independent across 40 seeds and all four labyrinths', (t) => {
  let vaults = 0, floors = 0, pairs = 0, collisions = 0, solved = 0
  for (let seed = 1; seed <= 40; seed++) {
    const { run, w, p, land } = start(1, seed)
    for (const v of land.vaults) {
      vaults++
      for (let n = 0; n < v.floors; n++) {
        floors++
        const rooms = v.hall(n).rooms.filter((r) => r.kind === 'lantern')
        if (n + 1 < v.floors) {
          pairs++
          if (v.hall(n + 1).rooms.some((r) => r.kind === 'lantern' && rooms.some((q) => q.id === r.id))) collisions++
        }
        for (const r of rooms) {
          const where = `seed ${seed}, labyrinth ${v.id}, floor ${n + 1}, room ${r.id}`
          // Use the real furnishing, attack and dwell logic without the physics loop.
          stand(p, r.x, r.y + 0.02, r.z)
          run.delve.update(0)
          assert.equal(w.crypt.site, v.id, where)
          assert.equal(w.crypt.floor, n + 1, where)
          const { lamps, chest } = roomProps(w, v, n, r)
          assert.equal(lamps.length, 4, where)
          assert.ok(chest.sealed, where)
          const others = w.pots.filter((q) => q.kind === 'lantern' && !lamps.includes(q)).map((q) => [q, q.lit])
          for (const lamp of lamps) {
            stand(p, lamp.x, lamp.y + 0.02, lamp.z)
            run.crush(p, 0.1)
            run.delve.update(0)
          }
          assert.ok(!chest.sealed && run.delve.done.includes(r.id), where)
          assert.ok(others.every(([q, lit]) => q.lit === lit), where)
          solved++
        }
      }
    }
  }
  assert.ok(collisions > 0)
  t.diagnostic(`${vaults} labyrinths, ${floors} floors, ${pairs} adjacent floor pairs, ${collisions} pairs sharing a lantern room id, ${solved} solved lantern rooms`)
})

test('terrain and labyrinth meshes meet without a gap at the roof plane', (t) => {
  const s = start(), { run, w, p, land } = s, v = land.vaults[0]
  const ground = landscape(w, land), halls = cryptscape(w, v)
  t.after(() => (ground.dispose(), halls.dispose()))
  const group = new Group().add(ground.group, halls.group), ray = new Raycaster()
  const probe = (x, y, z, dx, dy, dz) => {
    ray.set(new Vector3(x, y, z), new Vector3(dx, dy, dz))
    return ray.intersectObject(group, true).filter((q) => q.object.visible)[0]
  }
  const drop = v.mouth.y - v.base
  for (let u = 1.5; u < 29; u += 1.5) {
    const x = v.mouth.x + v.f.x * u, z = v.mouth.z + v.f.z * u, y = v.mouth.y - (u / 30) * drop
    stand(p, x, y, z)
    for (let i = 0; i < 12; i++) (ground.update(x, y, z), halls.update(x, y, z))
    group.updateMatrixWorld(true)
    const down = probe(x, y + 1.6, z, 0, -1, 0)
    assert.ok(down && Math.abs(down.point.y - land.surface(x, z, y + 1)) < 0.3, `tread at ${u} m`)
    // Both walls stand where the ninja is stopped.
    if (u > 5) for (const side of [-1, 1]) {
      const wall = probe(x, y + 1.6, z, -v.f.z * side, 0, v.f.x * side)
      assert.ok(wall && wall.distance > 1.5 && wall.distance < 3.4, `wall at ${u} m: ${wall?.distance}`)
    }
    if (u > 11) assert.ok(probe(x, y + 1.6, z, 0, 1, 0)?.distance < 5, `ceiling at ${u} m`)
  }
})

test('gates, lids and torches exist for every floor in view', () => {
  const s = start(), { run, w, p, land } = s, v = land.vaults[0]
  const sprite = (root, color, x, y, z) => {
    const g = new Group()
    g.position.set(x, y, z)
    g.material = { dispose() {} }
    root.add(g)
    return g
  }
  const camera = { position: new Vector3() }
  const fit = furnishCrypt(w, v, sprite, [])
  mouth(s, v)
  step(run, 1)
  fit.update(0, w, dt, camera, 0, new Color())
  const before = fit.group.children.length
  visit(s, v, 0)
  camera.position.set(p.x, p.y + 3, p.z + 5)
  fit.update(1, w, dt, camera, 1, new Color())
  assert.ok(fit.group.children.length >= before)
  assert.ok(fit.group.children.filter((g) => g.visible).length >= 2)
  fit.dispose()
})

test('every realm is full of things to find', () => {
  for (let d = 1; d <= 4; d++) {
    const { land } = start(d)
    const count = Object.fromEntries(Object.keys(marks).map((k) => [k, land.sites.filter((s) => s.kind === k).length]))
    assert.equal(count.crypt, 4)
    assert.ok(count.camp >= 10 && count.treasure >= 4 && count.trial >= 3 && count.bounty >= 3 && count.merchant >= 1, JSON.stringify(count))
    assert.ok(land.sites.filter((s) => s.kind === 'kodama').length >= 12)
  }
})

test('a treasure map pins a spot, and digging there pays off', () => {
  const s = start(), { run, w, p, land } = s
  run.chart()
  assert.equal(w.pins.length, 1)
  const [id] = w.pins, site = land.sites[id]
  assert.equal(site.kind, 'treasure')
  stand(p, site.x, land.surface(site.x, site.z), site.z)
  for (let i = 0; i < 60 * 25 && !done(w, id); i++) {
    step(run, 1, { down: true })
    fell(run)
  }
  assert.ok(done(w, id), 'the treasure was reached by digging straight down')
  assert.ok(!w.pins.includes(id))
})

test('sixteen relic blades and the forge give reasons to go on', () => {
  assert.equal(uniques.length, 16)
  assert.equal(new Set(uniques.map((u) => u.gift)).size, 16)
  for (const u of uniques) assert.ok(arms[u.arm])
  assert.equal(new Set(relics.map((r) => r.name ?? r[0])).size, relics.length)
  const { p } = start(), it = p.equip[0]
  assert.equal(forge({ ...p, gold: 0 }, it), null)
  Object.assign(p, { gold: 1e6, mats: { steel: 99, star: 99 } })
  const before = value(it), cost = temper(it)
  assert.ok(forge(p, it))
  assert.equal(p.gold, 1e6 - cost.gold)
  assert.ok(value(it) > before)
})
