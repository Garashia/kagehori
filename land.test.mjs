import test from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import { Raycaster, Vector3 } from './assets/three.js'
import { Run, create, floor } from './core.js'
import { bombs } from './bomb.js'

// Mirror the browser's import map, including on Node 22 without registerHooks.
const three = new URL('./assets/three.js', import.meta.url).href
register(
  'data:text/javascript,' +
    encodeURIComponent(`
  export function resolve(id, context, next) {
    return id === 'three' ? { url: ${JSON.stringify(three)}, shortCircuit: true } : next(id, context)
  }
`),
)
const { landscape } = await import('./land.js')

function render(t, run) {
  const { w, land } = run
  const { group, update, dispose } = landscape(w, land)
  t.after(dispose)
  const meshes = []
  function refresh() {
    update(w.p.x, w.p.y, w.p.z)
    group.updateMatrixWorld(true)
    meshes.length = 0
    group.traverseVisible((obj) => {
      if (obj.isMesh) meshes.push(obj)
    })
  }
  refresh()
  const firstHit = (x, y, z, axis = new Vector3(0, -1, 0)) => {
    const ray = new Raycaster(new Vector3(x, y, z), axis)
    const hit = ray.intersectObjects(meshes, false)[0]
    assert.ok(hit, `Missing terrain at ${x}, ${y}, ${z}`)
    return hit.point
  }
  function checkFloor(x, z, minDepth = 0) {
    const top = land.macroInfo(x, z).h
    const expected = land.surface(x, z, top + 1)
    if (minDepth) assert.ok(top - expected >= minDepth, 'The test cut did not reach the expected depth')
    const y = firstHit(x, top + 6, z).y
    // A 0.75 m cell smooths rounded surfaces. A remaining lid or absent
    // chunk produces a much larger mismatch with the collision field.
    assert.ok(Math.abs(y - expected) < 0.45, `At (${x}, ${z}), mesh y=${y}, collision y=${expected}`)
  }
  return { refresh, firstHit, checkFloor }
}

const realm = (d) => new Run(floor(create(42).p, d, 42))

for (const d of [1, 2, 3, 4]) {
  test(`one press of down opens the visible terrain at realm ${d} spawn`, (t) => {
    const run = realm(d)
    const { x, z } = run.w.p
    const view = render(t, run)
    assert.ok(run.drill('down'))
    view.refresh()
    // The old 2.5 m grid left the spawn corners covered. Probe all four
    // quadrants so a triangle on a shared edge cannot conceal a gap.
    for (const dx of [-0.04, 0.04]) for (const dz of [-0.09, 0.09]) view.checkFloor(x + dx, z + dz, 2)
  })
}

test('a tapped crater stays visible after fast travel and reloading away from it', (t) => {
  const run = realm(2)
  run.w.lit.push(1)
  assert.ok(run.warp(0))
  const { x, y, z } = run.w.p
  const view = render(t, run)
  assert.ok(run.drill('dig', 0, { x, y, z: z + 2.5 }))
  view.refresh()
  view.checkFloor(x + 0.07, z + 2.53, 1)
  assert.ok(run.warp(1))
  view.refresh()
  const loaded = new Run(JSON.parse(JSON.stringify(run.w)))
  const restored = render(t, loaded)
  assert.ok(loaded.warp(0))
  restored.refresh()
  restored.checkFloor(x + 0.07, z + 2.53, 1)
})

test('bomb crater and deeper shaft have continuous floors and walls across chunk seams', (t) => {
  const run = realm(3)
  const p = run.w.p
  // Two intersecting 12m chunk boundaries with a third below the bomb.
  p.x = 0
  p.z = 2304
  p.y = run.land.surface(p.x, p.z)
  run.w.pitch = 1.43
  const view = render(t, run)
  bombs(run, 0.2, true)
  view.refresh()
  for (const dx of [-0.05, 0.05]) for (const dz of [-0.13, 0.13]) view.checkFloor(p.x + dx, p.z + dz, 3)
  // Check the outer quads too. A partial lid can hide the rim while
  // allowing the central probes to reach the bottom.
  for (const dx of [-2.62, 2.62]) view.checkFloor(p.x + dx, p.z + 0.13, 1.5)
  assert.ok(run.land.cut(p, { x: p.x, y: p.y - 9, z: p.z }, 1.34, 3))
  view.refresh()
  for (const y of [107.95, 108.05]) {
    const wall = view.firstHit(0, y, 2304.1, new Vector3(1, 0, 0))
    assert.ok(Math.abs(wall.x - 1.34) < 0.45, `Missing shaft wall near y=${y}`)
  }
})

test('a buried blast leaves a solid, visible roof', (t) => {
  const run = realm(4)
  const { x, y, z } = run.w.p
  const view = render(t, run)
  const center = { x: x + 9, y: y - 12, z: z + 8 }
  assert.ok(run.land.cut(center, center, 3.25, 3))
  view.refresh()
  assert.ok(!run.land.get(center.x, center.y, center.z))
  assert.ok(run.land.get(center.x, y - 1, center.z))
  view.checkFloor(center.x + 0.04, center.z - 0.48)
})

test('a steep terrace edge cannot bridge the visible opening of a shaft', (t) => {
  const run = realm(3)
  const x = 324,
    z = 2168
  const y = run.land.surface(x, z)
  Object.assign(run.w.p, { x, y, z })
  const view = render(t, run)
  run.land.cut({ x, y, z }, { x, y: y - 1, z }, 1.34, 3)
  view.refresh()
  view.checkFloor(x + 0.468, z + 0.92, 2)
  view.checkFloor(x - 0.216, z - 0.902, 1.5)
})

test('sprinting, reversing and returning to a cut keeps each terrain ring aligned with its source', (t) => {
  const run = realm(1)
  const { p } = run.w,
    start = { ...p }
  const { group, update, dispose } = landscape(run.w, run.land)
  t.after(dispose)
  run.drill('down')
  for (const [dx, dz] of [
    [0, 0],
    [7, 7],
    [16, -9],
    [49, -44],
    [71, 44],
    [-6, 8],
    [0, 0],
  ]) {
    update(start.x + dx, start.y, start.z + dz)
    const ring = group.children[0]
    const v = ring.geometry.attributes.position
    for (let i = 0; i < v.count; i += 177) {
      const h = run.land.macroInfo(ring.position.x + v.getX(i), ring.position.z + v.getZ(i)).h
      assert.ok(Math.abs(v.getY(i) - h) < 0.0001)
    }
  }
  group.updateMatrixWorld(true)
  const hit = new Raycaster(new Vector3(p.x, p.y + 3, p.z), new Vector3(0, -1, 0)).intersectObject(group)[0]
  assert.ok(Math.abs(hit.point.y - run.land.surface(p.x, p.z)) < 0.2)
})

test('digging away the base of a prop hides it now and after reloading', async () => {
  const { garden } = await import('./garden.js')
  const run = realm(1)
  const first = garden(run.w)
  const { x, y, z } = first.children[0].position
  first.userData.updateStream(x, z)
  assert.ok(first.children[0].visible)
  run.land.cut({ x, y, z }, { x, y, z }, 1.5, 3)
  first.userData.updateStream(x, z)
  assert.ok(!first.children[0].visible)
  const loaded = new Run(JSON.parse(JSON.stringify(run.w)))
  const restored = garden(loaded.w)
  restored.userData.updateStream(x, z)
  assert.ok(!restored.children[0].visible)
})
