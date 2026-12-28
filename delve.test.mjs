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
