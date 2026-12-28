// The inside of a labyrinth: chunked density meshes below the roof plane, and
// the stairs, torches, gates and traps. Built when the traveller comes near.
import * as T from 'three'
import { CHUNK_STEP } from './world.js?v=7.0.0'
import { SPAN, WELL } from './crypt.js?v=7.0.0'
import { corner, faces, finish, paintSurface } from './land.js?v=7.0.0'
import { makeBuilder } from './monuments.js?v=7.0.0'

const { floor, hypot, sin, cos, PI } = Math
const N = SPAN / CHUNK_STEP
const SIDE = N + 1
const PLANE = SIDE * SIDE
const offset = corner.map((p) => p.x + p.z * SIDE + p.y * PLANE)
const field = new Float32Array(PLANE * SIDE)
const floorTone = [0, 0, 0], floorInfo = [0, 0, 0]

function mesh(vault, key, biome, mat) {
  const [ci, cj, ck] = key.split(',').map(Number)
  const ox = ci * SPAN, oy = vault.roof + cj * SPAN, oz = ck * SPAN
  let any = 0
  for (let j = 0, n = 0; j < SIDE; j++)
    for (let k = 0; k < SIDE; k++)
      for (let i = 0; i < SIDE; i++, n++) {
        const d = vault.rock(ox + i * CHUNK_STEP, oy + j * CHUNK_STEP, oz + k * CHUNK_STEP)
        field[n] = d
        any |= d > 0 ? 1 : 2
      }
  if (any !== 3) return null
  const pos = [], index = [], cache = new Map()
  function vertex(i, a, b) {
    if (a > b) [a, b] = [b, a]
    const u = i + offset[a], v = i + offset[b]
    const fa = field[u], fb = field[v]
    const id = fa === 0 ? u * 8 : fb === 0 ? v * 8 : u * 8 + (b - a)
    const old = cache.get(id)
    if (old !== undefined) return old
    const t = fa / (fa - fb), col = i % PLANE
    pos.push(
      ((col % SIDE) + corner[a].x + (corner[b].x - corner[a].x) * t) * CHUNK_STEP,
      (floor(i / PLANE) + corner[a].y + (corner[b].y - corner[a].y) * t) * CHUNK_STEP,
      (floor(col / SIDE) + corner[a].z + (corner[b].z - corner[a].z) * t) * CHUNK_STEP,
    )
    cache.set(id, pos.length / 3 - 1)
    return pos.length / 3 - 1
  }
  for (let j = 0; j < N; j++)
    for (let k = 0; k < N; k++)
      for (let i = 0; i < N; i++) {
        const n = j * PLANE + k * SIDE + i
        let mask = 0
        for (let bit = 0; bit < 8; bit++) if (field[n + offset[bit]] > 0) mask |= 1 << bit
        if (!mask || mask === 255) continue
        const list = faces[mask]
        for (let f = 0; f < list.length; f += 3) {
          const a = vertex(n, ...list[f]), b = vertex(n, ...list[f + 1]), c = vertex(n, ...list[f + 2])
          if (a !== b && b !== c && c !== a) index.push(a, b, c)
        }
      }
  if (!index.length) return null
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const normal = g.attributes.normal.array, rgb = [], info = []
  for (let v = 0; v < pos.length; v += 3) {
    const x = ox + pos[v], y = oy + pos[v + 1], z = oz + pos[v + 2]
    // Step into the stone, so a face takes the colour of what it is made of.
    const kind = vault.materialAt(x - normal[v] * 0.2, y - normal[v + 1] * 0.2, z - normal[v + 2] * 0.2)
    const fresh = vault.freshAt(x, y, z), up = normal[v + 1]
    if (kind === 7 || kind === 12) {
      // Flagstones melt into masonry along the cove at the foot of a wall.
      let t = Math.min(1, Math.max(0, (up - 0.5) / 0.46))
      t = t * t * (3 - 2 * t)
      paintSurface(floorTone, floorInfo, 0, x, y, z, 1, 7, biome, fresh)
      paintSurface(rgb, info, v / 3, x, y, z, Math.min(up, 0.3), 12, biome, fresh)
      for (let c = 0; c < 3; c++) {
        rgb[v + c] += (floorTone[c] - rgb[v + c]) * t
        info[v + c] += (floorInfo[c] - info[v + c]) * t
      }
    } else paintSurface(rgb, info, v / 3, x, y, z, up, kind, biome, fresh)
    // Ceilings and the foot of a wall sink into shadow.
    const shade = normal[v + 1] < -0.5 ? 0.6 : 1
    if (shade < 1) for (let c = 0; c < 3; c++) rgb[v + c] *= shade
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setAttribute('mineral', new T.Float32BufferAttribute(info, 3))
  g.computeBoundingSphere()
  const m = new T.Mesh(g, mat)
  m.position.set(ox, oy, oz)
  m.castShadow = m.receiveShadow = true
  m.name = 'Strata'
  return m
}

export function cryptscape(world, vault) {
  const group = new T.Group()
  const clock = { value: 0 }
  const biome = 4 + vault.theme
  const material = finish(clock, biome)
  const built = new Map()
  let queue = [...vault.chunks()]
  const centre = (key) => {
    const [i, j, k] = key.split(',').map(Number)
    return [(i + 0.5) * SPAN, vault.roof + (j + 0.5) * SPAN, (k + 0.5) * SPAN]
  }
  const gap = (key, x, y, z) => {
    const [cx, cy, cz] = centre(key)
    return hypot(cx - x, (cy - y) * 1.6, cz - z)
  }
  function build(key) {
    const old = built.get(key)
    if (old) {
      group.remove(old)
      old.geometry.dispose()
    }
    const m = mesh(vault, key, biome, material)
    if (m) group.add(m)
    built.set(key, m)
  }
  let sorted = 0, high = Infinity
  function update(x, y, z) {
    clock.value = world.time || 0
    for (const key of vault.dirty) {
      build(key)
      queue = queue.filter((q) => q !== key)
    }
    vault.dirty.clear()
    if (queue.length) {
      // A fall through a well needs a fresh order at once.
      if (sorted-- <= 0 || high - y > 6) {
        queue.sort((a, b) => gap(b, x, y, z) - gap(a, x, y, z))
        sorted = 30
        high = y
      }
      const end = performance.now() + 6
      while (queue.length) {
        const far = gap(queue[queue.length - 1], x, y, z)
        if (far > 85 || (far > 30 && performance.now() > end)) break
        build(queue.pop())
      }
    }
    for (const m of group.children) m.visible = hypot(m.position.x + SPAN / 2 - x, m.position.z + SPAN / 2 - z) < 78 && Math.abs(m.position.y + SPAN / 2 - y) < 34
  }
  return {
    group, update, material, vault,
    dispose() {
      for (const m of built.values()) m?.geometry.dispose()
      built.clear()
      material.dispose()
      group.clear()
      group.removeFromParent()
    },
  }
}

// ---- Everything that moves or glows but is not terrain ----
const iron = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
const bright = new T.MeshBasicMaterial({ vertexColors: true })
const flames = [0xffa53c, 0x5fe8ff, 0xd58bff, 0xff7a2e]
const cached = new Map()
function shape(name, draw) {
  if (!cached.has(name)) {
    const a = makeBuilder(), b = makeBuilder()
    draw(a, b)
    cached.set(name, [a.finish('Fixture', iron), b.finish('Glow', bright)])
  }
  const g = new T.Group()
  for (const m of cached.get(name)) if (m) {
    const c = m.clone()
    if (c.name === 'Glow') c.castShadow = c.receiveShadow = false
    g.add(c)
  }
  return g
}
const fixtures = {
  gate: ({ box, prism }, glow) => {
    for (let i = -3; i <= 3; i++) {
      box(0x4a5270, i * 0.66, 2.1, 0, 0.17, 4.5, 0.17)
      prism(0x8f9cc0, i * 0.66, -0.12, 0, 0.02, 0.14, 0.3, 4)
    }
    for (const y of [0.9, 2.2, 3.5]) box(0x343a56, 0, y, 0, 4.7, 0.2, 0.24)
    glow.box(0xff4b6a, 0, 2.2, 0.16, 0.7, 0.7, 0.08, 0, 0, PI / 4)
    glow.box(0xffd1a0, 0, 2.2, 0.21, 0.3, 0.3, 0.06, 0, 0, PI / 4)
    glow.box(0xff4b6a, 0, 2.2, -0.16, 0.7, 0.7, 0.08, 0, 0, PI / 4)
  },
  door: ({ box, prism }, glow) => {
    box(0x5b2a34, 0, 2.1, 0, 4.7, 4.5, 0.36)
    for (const x of [-1.9, -0.75, 0.75, 1.9]) box(0x7d3a3f, x, 2.1, 0, 0.7, 4.4, 0.44)
    for (const y of [0.6, 2.1, 3.6]) box(0xffb731, 0, y, 0, 4.72, 0.26, 0.5)
    for (const s of [-1, 1]) {
      prism(0xffb731, 0, 1.55, s * 0.2, 0.78, 0.78, 1.1, 8)
      glow.box(0x1a0a18, 0, 2.2, s * 0.82, 0.24, 0.3, 0.1)
      glow.box(0x1a0a18, 0, 1.95, s * 0.82, 0.12, 0.4, 0.1)
    }
  },
  torch: ({ box, prism }) => {
    box(0x2b2a40, 0, 0, 0.1, 0.18, 0.5, 0.14)
    box(0x5c4030, 0, 0.18, 0.3, 0.12, 0.5, 0.12, 0, 0.5)
    prism(0x4a5270, 0, 0.36, 0.42, 0.12, 0.22, 0.2, 6)
  },
  well: ({ box }) => {
    for (let i = 0; i < 14; i++) {
      const a = (i * PI) / 7
      box(i % 2 ? 0x6c6f86 : 0x7f8399, (WELL + 0.42) * sin(a), 0.06, (WELL + 0.42) * cos(a), 1.24, 0.3, 0.72, a)
    }
  },
  lid: ({ prism, box }, glow) => {
    prism(0x575a72, 0, -0.62, 0, WELL + 0.1, WELL + 0.1, 0.66, 14)
    for (let i = 0; i < 6; i++) box(0x8b2436, 1.5 * sin((i * PI) / 3), 0.05, 1.5 * cos((i * PI) / 3), 0.5, 0.05, 1.5, (i * PI) / 3)
    glow.prism(0xff4b6a, 0, 0.02, 0, 0.72, 0.72, 0.07, 6)
    glow.box(0xffd1a0, 0, 0.1, 0, 0.42, 0.04, 0.42, PI / 4)
  },
  spring: ({ prism }, glow) => {
    prism(0x7f8399, 0, 0, 0, 2, 1.8, 0.55, 10)
    glow.prism(0x5ff2ff, 0, 0.56, 0, 1.45, 1.45, 0.02, 10)
    prism(0x9ba0b8, 0, 0.5, 0, 0.32, 0.22, 1.1, 8)
    glow.prism(0xc9fdff, 0, 1.55, 0, 0.3, 0.05, 0.5, 8)
  },
  crack: ({ box }, glow) => {
    const c = 0x0c0716
    for (const [x, y, l, a] of [[0, 1.5, 1.5, 0.3], [0.32, 2.25, 0.9, -0.7], [-0.34, 1, 0.9, -0.5], [0.42, 0.95, 0.75, 0.9], [-0.42, 1.95, 0.85, 1.0], [0.1, 0.5, 0.6, -0.2]]) glow.box(c, x, y, 0, 0.09, l, 0.05, 0, 0, a)
    box(0x6c6f86, 0.5, 0.12, 0.35, 0.36, 0.24, 0.3, 0.6)
    box(0x575a72, -0.3, 0.09, 0.5, 0.28, 0.18, 0.24, 1.2)
  },
  spike: ({ prism, box }) => {
    prism(0xb9c6dd, 0, 0, 0, 0.14, 0.01, 0.95, 5)
  },
  plate: ({ box }) => box(0x3b3450, 0, 0, 0, 1, 0.05, 1),
}

// Steps, ribs and the glare of the open sky at the top of the stairs.
function flight(vault) {
  const { box, finish: bake } = makeBuilder()
  const run = vault.stair.e0 - vault.stair.s0, drop = vault.mouth.y - vault.base
  const n = Math.round(drop / 0.34)
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    box(i % 2 ? 0x8b8696 : 0x7a7688, 0, -drop * t - 0.14, -run * t, 4.24, 0.36, run / n + 0.04)
  }
  for (const u of [8.7, 13.5, 18.3, 23.1, 27.9]) {
    const y = (-drop * u) / run
    for (const s of [-1, 1]) box(0x4d4a5e, s * 2.0, y + 1.9, -u, 0.34, 4.3, 0.5)
    box(0x3d394c, 0, y + 3.86, -u, 4.3, 0.36, 0.6)
  }
  const g = new T.Group()
  g.add(bake('Fixture', iron))
  g.position.set(vault.mouth.x, vault.mouth.y, vault.mouth.z)
  g.rotation.y = Math.atan2(-vault.f.x, -vault.f.z)
  const glare = new T.Mesh(new T.PlaneGeometry(4.1, 5), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false, fog: false }))
  glare.position.set(0, -2.2, -8.4)
  g.add(glare)
  return { g, glare }
}
const breeze = new T.CylinderGeometry(1, 1, 1, 18, 1, true)

function storey(vault, n, sprite) {
  const land = vault.hall(n), group = new T.Group()
  const tint = flames[vault.theme]
  const add = (name, x, y, z, turn = 0) => {
    const g = shape(name, fixtures[name])
    g.position.set(x, y, z)
    g.rotation.y = turn
    group.add(g)
    return g
  }
  const gates = land.gates.filter((g) => !g.lid).map((g) => {
    const m = add(g.lock ? 'door' : 'gate', g.x, g.y, g.z, g.along ? PI / 2 : 0)
    return { g, m, k: g.shut ? 1 : 0 }
  })
  const torches = land.torches.map((t) => {
    const m = add('torch', t.x, t.y, t.z, Math.atan2(t.nx, t.nz))
    const at = { x: t.x + t.nx * 0.44, y: t.y + 0.72, z: t.z + t.nz * 0.44 }
    const flame = sprite(group, tint, at.x, at.y, at.z, 1.5, 0.9)
    const core = sprite(group, 0xfff2cf, at.x, at.y - 0.04, at.z, 0.6, 1)
    return { t, m, at, flame, core }
  })
  const lid = land.gates.find((g) => g.lid)
  if (lid) add('well', lid.x, lid.y, lid.z)
  const slab = lid && add('lid', lid.x, lid.y + 0.02, lid.z)
  let wind = null
  if (n) {
    const r = land.rooms[0]
    wind = new T.Mesh(breeze, new T.MeshBasicMaterial({ color: 0x9ff5e8, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }))
    wind.position.set(r.x, r.y + 16, r.z)
    wind.scale.set(WELL * 0.8, 32, WELL * 0.8)
    group.add(wind)
  }
  const cracks = land.secrets.map((s) => ({ wall: s.wall, m: add('crack', s.wall.x + s.wall.nx * 0.03, s.wall.y, s.wall.z + s.wall.nz * 0.03, Math.atan2(s.wall.nx, s.wall.nz)) }))
  for (const r of land.rooms) if (r.kind === 'spring') add('spring', r.x, r.y, r.z)
  const spikes = land.traps.map((t) => {
    const g = new T.Group()
    const base = shape('plate', fixtures.plate)
    base.scale.set(t.hx * 2, 1, t.hz * 2)
    base.position.y = 0.01
    group.add(g)
    g.add(base)
    const points = new T.Group()
    g.add(points)
    const nx = Math.max(1, Math.round(t.hx * 1.15)), nz = Math.max(1, Math.round(t.hz * 1.15))
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        const s = shape('spike', fixtures.spike)
        s.position.set(((i + 0.5) / nx - 0.5) * t.hx * 2, 0, ((k + 0.5) / nz - 0.5) * t.hz * 2)
        points.add(s)
      }
    g.position.set(t.x, t.y, t.z)
    return { t, points }
  })
  return { land, group, gates, torches, lid, slab, wind, cracks, spikes }
}

export function furnishCrypt(world, vault, sprite, lights) {
  const group = new T.Group(), { land } = world
  const stairs = flight(vault)
  group.add(stairs.g)
  const levels = []
  let pick = -1, shown = []
  function update(time, w, dt, camera, inside, sky) {
    const { p } = w
    const here = w.crypt?.site === vault.id ? w.crypt.floor - 1 : 0
    const mine = here || w.crypt?.site === vault.id || vault.rim(p.x, p.z) < 30
    shown = mine ? [here, here + 1].filter((n) => n < vault.floors) : []
    for (const n of shown)
      if (!levels[n]) {
        levels[n] = storey(vault, n, sprite)
        group.add(levels[n].group)
      }
    levels.forEach((s, n) => (s.group.visible = shown.includes(n)))
    stairs.g.visible = here === 0
    stairs.glare.visible = here === 0 && inside > 0.05
    stairs.glare.material.color.copy(sky)
    // Only from further down: never a white sheet between the lens and the ninja.
    const down = (q) => (q.x - vault.mouth.x) * vault.f.x + (q.z - vault.mouth.z) * vault.f.z
    const depth = Math.min(down(camera.position), down(p) + 1)
    stairs.glare.material.opacity = Math.min(0.92, inside) * Math.min(1, Math.max(0, (depth - 9.5) / 4))
    const vx = camera.position.x - p.x, vz = camera.position.z - p.z, reach = hypot(vx, vz) || 1
    const slot = floor(time * 4), look = slot !== pick
    pick = slot
    for (const n of shown) {
      const { gates, spikes, torches, lid, slab, wind, cracks } = levels[n]
      for (const q of gates) {
        const goalK = q.g.shut ? 1 : 0
        q.k += (goalK - q.k) * (1 - Math.exp(-dt * 11))
        q.m.position.y = q.g.y + (1 - q.k) * 4.3
        const dx = q.g.x - p.x, dz = q.g.z - p.z, far = hypot(dx, dz)
        // A gate between the lens and the ninja would fill the whole screen.
        const inWay = far < reach + 1.2 && (dx * vx + dz * vz) / reach > Math.max(0.2, far * 0.6)
        q.m.visible = q.k > 0.03 && far < 60 && !inWay
      }
      for (const s of spikes) {
        const k = (time + s.t.phase) % s.t.period, up = s.t.period - 0.95
        // The tips peek out half a second before they strike.
        const y = k > up ? 0 : k > up - 0.5 ? -0.78 : k < 0.18 ? -0.95 * (k / 0.18) : -1.05
        s.points.position.y = y
        s.points.visible = y > -1
      }
      if (slab) {
        slab.visible = lid.shut
        const k = lid.fuse > 0 ? 1 - lid.fuse / 2 : 0
        slab.position.set(lid.x + 0.07 * k * sin(time * 71), lid.y + 0.02 + 0.06 * k * Math.abs(sin(time * 53)), lid.z + 0.07 * k * sin(time * 63))
      }
      if (wind) {
        wind.rotation.y = time * 2
        wind.material.opacity = 0.1 + 0.035 * sin(time * 3)
      }
      if (!look) continue
      for (const { wall, m } of cracks) m.visible = land.get(wall.x - wall.nx * 0.4, wall.y + 1.4, wall.z - wall.nz * 0.4)
      for (const t of torches) {
        t.d = hypot(t.at.x - p.x, (t.at.y - p.y) * 2, t.at.z - p.z)
        t.on = land.get(t.t.x - t.t.nx * 0.3, t.t.y, t.t.z - t.t.nz * 0.3)
        t.m.visible = t.flame.visible = t.core.visible = t.on && t.d < 62
      }
    }
    if (look && mine) {
      const close = shown.flatMap((n) => levels[n].torches).filter((t) => t.on && t.d < 40).sort((a, b) => a.d - b.d)
      lights.forEach((l, i) => {
        l.userData.at = close[i]?.at
        l.color.setHex(flames[vault.theme])
      })
    }
    for (const n of shown)
      levels[n].torches.forEach((t, i) => {
        if (!t.flame.visible) return
        const f = 1 + 0.14 * sin(time * 12 + i * 1.7)
        t.flame.scale.set(1.3 * f, 1.75 * f, 1)
        t.core.scale.set(0.42, 0.62 * f, 1)
      })
  }
  return {
    group, update,
    dispose() {
      group.traverse((o) => o.isSprite && o.material.dispose())
      for (const s of levels) s?.wind?.material.dispose()
      stairs.g.children.forEach((m) => m.geometry.dispose())
      stairs.glare.material.dispose()
      group.clear()
      group.removeFromParent()
    },
  }
}
// The pooled lamps flicker with whichever torches are closest.
export function flicker(lights, time, inside) {
  lights.forEach((l, i) => {
    const { at } = l.userData
    l.intensity = at ? inside * (20 + 3.5 * sin(time * 11 + i * 2) + 2 * sin(time * 23 + i)) : 0
    if (at) l.position.set(at.x, at.y + 0.1, at.z)
  })
}
