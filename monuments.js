// Crisp stylized architectural overlays, staircases, bridges, waystones, water & sky-beacons.
// Batches static geometry by vertex-colored material so even 125m citadels stay super fast.
import * as T from 'three'

// [stone, stoneDark, trim, accent, accentLit, wood, water, foam]
const realmPalette = [
  // 0: 緋雲の採石郷 (Amber Quarry)
  [0xd97b4a, 0x264c5c, 0xf7e1b3, 0xe8482f, 0xffc857, 0x5c2d29, 0x2ab8a8, 0xd8fff2],
  // 1: 翠玉の空中城郭 (Jade Sky-Citadel)
  [0x3a7f76, 0x1b3e42, 0xe8e8d8, 0xc91e43, 0xffd166, 0x2a1f2d, 0x268899, 0xdaf7f2],
  // 2: 紫晶の星環遺跡 (Amethyst Astral Ruins)
  [0x613885, 0x24133d, 0xf0c99d, 0x3ef2ff, 0xf599ff, 0x2e1945, 0x6c35c4, 0x9cfaff],
  // 3: 白磁の群青宮 (Porcelain Cobalt Palace)
  [0xf2e6d5, 0x1d4fb8, 0xffab33, 0xf04f58, 0xffe27a, 0x132c6e, 0x16c7c9, 0xe8ffff],
]

function makeBuilder() {
  const pos = [],
    col = [],
    c = new T.Color()
  const v = new T.Vector3(),
    m = new T.Matrix4(),
    stack = []
  const q = new T.Quaternion(),
    e = new T.Euler(),
    s = new T.Vector3(),
    p = new T.Vector3()
  function push(tx = 0, ty = 0, tz = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    stack.push(m.clone())
    e.set(rx, ry, rz, 'YXZ')
    q.setFromEuler(e)
    p.set(tx, ty, tz)
    s.set(sx, sy, sz)
    m.multiply(new T.Matrix4().compose(p, q, s))
  }
  function pop() {
    m.copy(stack.pop())
  }
  function tri(hex, a, b, d) {
    c.setHex(hex)
    for (const pt of [a, b, d]) {
      v.fromArray(pt).applyMatrix4(m)
      pos.push(v.x, v.y, v.z)
      col.push(c.r, c.g, c.b)
    }
  }
  function quad(hex, a, b, d, f) {
    tri(hex, a, b, d)
    tri(hex, a, d, f)
  }
  function box(hex, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    push(x, y, z, rx, ry, rz, w * 0.5, h * 0.5, d * 0.5)
    const A = [-1, -1, 1], B = [1, -1, 1], C = [1, 1, 1], D = [-1, 1, 1]
    const E = [-1, -1, -1], F = [1, -1, -1], G = [1, 1, -1], H = [-1, 1, -1]
    quad(hex, A, B, C, D)
    quad(hex, F, E, H, G)
    quad(hex, D, C, G, H)
    quad(hex, E, F, B, A)
    quad(hex, B, F, G, C)
    quad(hex, E, A, D, H)
    pop()
  }
  function prism(hex, x, y, z, rBot, rTop, h, sides = 6, turn = 0) {
    push(x, y, z, 0, turn, 0, 1, 1, 1)
    const bot = [],
      top = []
    for (let i = 0; i < sides; i++) {
      const a = (Math.PI * 2 * i) / sides
      bot.push([Math.sin(a) * rBot, 0, Math.cos(a) * rBot])
      top.push([Math.sin(a) * rTop, h, Math.cos(a) * rTop])
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides
      quad(hex, bot[i], bot[j], top[j], top[i])
      if (rTop > 0.01) tri(hex, [0, h, 0], top[i], top[j])
    }
    pop()
  }
  function dome(hex, x, y, z, r, h, segs = 10, rings = 5) {
    push(x, y, z)
    for (let i = 0; i < rings; i++) {
      const a0 = (Math.PI * 0.5 * i) / rings
      const a1 = (Math.PI * 0.5 * (i + 1)) / rings
      const r0 = Math.cos(a0) * r,
        y0 = Math.sin(a0) * h
      const r1 = Math.cos(a1) * r,
        y1 = Math.sin(a1) * h
      for (let j = 0; j < segs; j++) {
        const b0 = (Math.PI * 2 * j) / segs
        const b1 = (Math.PI * 2 * (j + 1)) / segs
        const A = [Math.sin(b0) * r0, y0, Math.cos(b0) * r0]
        const B = [Math.sin(b1) * r0, y0, Math.cos(b1) * r0]
        const C = [Math.sin(b1) * r1, y1, Math.cos(b1) * r1]
        const D = [Math.sin(b0) * r1, y1, Math.cos(b0) * r1]
        quad(hex, A, B, C, D)
      }
    }
    pop()
  }
  function finish(name, mat) {
    if (!pos.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
  return { push, pop, box, prism, dome, quad, tri, finish }
}

export function buildMonuments(world, terrain) {
  const biome = terrain.realm ?? 0
  const [stone, stoneDark, trim, accent, accentLit, wood, waterCol, foamCol] = realmPalette[biome]
  const group = new T.Group()
  const matLit = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  const matGlow = new T.MeshBasicMaterial({ vertexColors: true, flatShading: true })
  const solid = makeBuilder()
  const lit = makeBuilder()
  const animated = []

  // ---- 1. Crisp Stair Treads, Side Curbs & Landing Posts ----
  for (const st of terrain.stairs || []) {
    const ux = st.x1 - st.x0,
      uz = st.z1 - st.z0
    const len = Math.hypot(ux, uz)
    if (len < 0.5) continue
    const dy = st.y1 - st.y0
    const turn = Math.atan2(ux, uz)
    const steps = Math.max(4, Math.min(34, Math.round(Math.max(Math.abs(dy) / 0.36, len / 0.72))))
    const run = len / steps
    const rise = dy / steps
    const w = st.hw * 2

    solid.push(st.x0, st.y0, st.z0, 0, turn, 0)
    for (let i = 0; i < steps; i++) {
      const f = (i + 0.5) / steps
      const z = f * len
      const yTop = f * dy + 0.08
      const treadCol = i % 2 ? trim : stone
      solid.box(treadCol, 0, yTop - 0.19, z, w, 0.38, run * 1.15)
    }
    // Flanking stepped curb balustrades & bollard posts at top & bottom!
    const slopeAng = -Math.atan2(dy, len)
    const railLen = Math.hypot(len, dy)
    for (const s of [-1, 1]) {
      solid.box(stoneDark, s * (st.hw + 0.34), dy * 0.5 + 0.45, len * 0.5, 0.62, 0.92, railLen + 0.4, 0, slopeAng)
      solid.box(trim, s * (st.hw + 0.34), dy * 0.5 + 0.96, len * 0.5, 0.74, 0.14, railLen + 0.5, 0, slopeAng)
      // Anchor posts
      for (const end of [0, 1]) {
        const ez = end * len
        const ey = end * dy
        solid.box(stoneDark, s * (st.hw + 0.36), ey + 0.85, ez, 0.82, 1.85, 0.82)
        solid.box(accent, s * (st.hw + 0.36), ey + 1.82, ez, 0.96, 0.18, 0.96)
        lit.box(accentLit, s * (st.hw + 0.36), ey + 2.02, ez, 0.32, 0.24, 0.32)
      }
    }
    solid.pop()
  }

  // ---- 2. Arched Bridges, Tall Tapered Piers & Side Parapets ----
  for (const br of terrain.bridges || []) {
    const ux = br.x1 - br.x0,
      uz = br.z1 - br.z0
    const len = Math.hypot(ux, uz)
    if (len < 1) continue
    const dy = br.y1 - br.y0
    const turn = Math.atan2(ux, uz)
    const slopeAng = -Math.atan2(dy, len)
    const spanLen = Math.hypot(len, dy)
    solid.push(br.x0, br.y0, br.z0, 0, turn, 0)
    // Trim deck edges so bridge reads crisp against cliff shadow
    for (const s of [-1, 1]) {
      solid.box(trim, s * (br.hw + 0.14), dy * 0.5 - 0.18, len * 0.5, 0.42, 0.46, spanLen + 0.6, 0, slopeAng)
      if (br.rail) {
        solid.box(stoneDark, s * (br.hw + 0.12), dy * 0.5 + 0.62, len * 0.5, 0.32, 0.82, spanLen + 0.2, 0, slopeAng)
        solid.box(accent, s * (br.hw + 0.12), dy * 0.5 + 1.05, len * 0.5, 0.46, 0.16, spanLen + 0.3, 0, slopeAng)
      }
      // Mid & end posts
      for (const f of [0.06, 0.5, 0.94]) {
        const pz = f * len
        const py = f * dy
        if (br.rail) {
          solid.box(stoneDark, s * (br.hw + 0.15), py + 0.72, pz, 0.52, 1.55, 0.52)
          lit.box(accentLit, s * (br.hw + 0.15), py + 1.58, pz, 0.24, 0.22, 0.24)
        }
      }
    }
    // Arch underside ribs & deep tapered piers plunging into the mist!
    if (br.arch) {
      const segs = 7
      for (let i = 0; i < segs; i++) {
        const f = (i + 0.5) / segs
        const z = f * len
        const deckY = f * dy - 0.9
        const drop = Math.sin(f * Math.PI) * 3.1
        solid.box(stoneDark, 0, deckY - (4.0 - drop) * 0.5, z, br.hw * 1.9, Math.max(0.7, 4.0 - drop), (len / segs) * 1.08)
      }
      for (const f of [0.16, 0.84]) {
        const pz = f * len
        const py = f * dy - 1.0
        solid.prism(stoneDark, 0, py - 14, pz, 1.9, 1.35, 14, 4, Math.PI / 4)
        solid.box(accent, 0, py - 1.2, pz, br.hw * 2.05, 0.4, 1.5)
      }
    }
    solid.pop()
  }

  // ---- 3. Biome-Distinct Architectural Ruins, Towers, Gates & Rings ----
  for (const r of terrain.ruins || []) {
    const sc = r.scale || 1
    solid.push(r.x, r.y, r.z, 0, r.turn || 0, 0, sc, sc, sc)
    lit.push(r.x, r.y, r.z, 0, r.turn || 0, 0, sc, sc, sc)

    if (r.kind === 'gate' || r.kind === 'arch') {
      const w = 3.1
      for (const s of [-1, 1]) {
        solid.box(stoneDark, s * w, 3.0, 0, 0.95, 6.2, 0.95)
        solid.box(trim, s * w, 0.5, 0, 1.25, 1.0, 1.25)
        solid.box(accent, s * w, 5.2, 0, 1.12, 0.45, 1.12)
        lit.box(accentLit, s * (w - 0.58), 3.4, 0, 0.25, 0.65, 0.25)
      }
      solid.box(stoneDark, 0, 6.0, 0, w * 2.65, 0.72, 1.2)
      solid.box(accent, 0, 6.65, 0, w * 3.05, 0.48, 1.55)
      solid.box(trim, 0, 7.05, 0, w * 2.2, 0.3, 0.95)
    } else if (r.kind === 'trapPortal') {
      // Tapered Machu-Picchu / cosmic trapezoidal gateway
      for (const s of [-1, 1]) {
        solid.box(stoneDark, s * 2.8, 3.4, 0, 1.25, 7.2, 1.35, 0, 0, s * 0.14)
        lit.box(accent, s * 2.1, 3.2, 0, 0.18, 5.2, 0.26, 0, 0, s * 0.14)
      }
      solid.box(stone, 0, 6.8, 0, 7.4, 1.2, 1.65)
      solid.box(trim, 0, 7.6, 0, 5.2, 0.42, 1.1)
      lit.box(accentLit, 0, 6.2, 0.75, 1.1, 0.38, 0.2)
    } else if (r.kind === 'crane') {
      // Timber quarry crane / winch frame jutting into canyon air
      solid.box(stoneDark, 0, 1.0, 0, 2.2, 2.0, 2.2)
      for (const sx of [-0.65, 0.65])
        for (const sz of [-0.65, 0.65])
          solid.box(wood, sx, 4.4, sz, 0.36, 7.2, 0.36)
      solid.box(wood, 0, 7.6, 2.6, 0.48, 0.48, 8.2, 0, -0.32)
      solid.box(accent, 0, 7.2, 0, 2.0, 0.32, 2.0)
      solid.box(trim, 0, 5.8, 6.1, 0.14, 5.6, 0.14)
      solid.box(stone, 0, 2.8, 6.1, 1.4, 1.1, 1.4)
      lit.box(accentLit, 0, 8.9, 6.1, 0.35, 0.35, 0.35)
    } else if (r.kind === 'watchtower') {
      // Japanese castle corner turret (yagura) with upturned eaves
      solid.box(stoneDark, 0, 2.0, 0, 4.8, 4.2, 4.8)
      solid.box(trim, 0, 5.6, 0, 3.8, 3.4, 3.8)
      solid.box(wood, 0, 4.1, 0, 5.8, 0.42, 5.8)
      solid.box(stone, 0, 4.42, 0, 5.3, 0.25, 5.3)
      // Tier 2
      solid.box(trim, 0, 8.4, 0, 2.8, 2.4, 2.8)
      solid.prism(stoneDark, 0, 7.3, 0, 3.6, 0.6, 2.2, 4, Math.PI / 4)
      solid.box(accent, 0, 9.65, 0, 0.4, 1.1, 0.4)
      lit.box(accentLit, 0, 6.0, 1.92, 1.0, 0.7, 0.1)
    } else if (r.kind === 'keepBack') {
      // Towering dramatic sky-keep framing the distant summit Torii!
      solid.box(stoneDark, 0, 3.0, 0, 12.5, 6.2, 6.2)
      solid.box(trim, 0, 8.0, 0, 10.2, 4.4, 5.0)
      solid.box(wood, 0, 6.2, 0, 13.8, 0.55, 7.6)
      solid.box(stone, 0, 6.65, 0, 12.8, 0.32, 6.9)
      solid.box(trim, 0, 12.4, 0, 7.8, 3.8, 4.2)
      solid.box(wood, 0, 10.4, 0, 11.4, 0.52, 6.4)
      solid.box(stone, 0, 10.8, 0, 10.5, 0.3, 5.8)
      solid.prism(stoneDark, 0, 14.3, 0, 6.6, 0.9, 3.8, 4, Math.PI / 4)
      solid.box(accent, 0, 18.2, 0, 4.2, 0.5, 0.6)
      lit.box(accentLit, -2.5, 8.4, 2.55, 1.1, 1.1, 0.1)
      lit.box(accentLit, 2.5, 8.4, 2.55, 1.1, 1.1, 0.1)
      lit.box(accentLit, 0, 12.6, 2.15, 1.4, 1.1, 0.1)
    } else if (r.kind === 'keepWall' || r.kind === 'quarryWall') {
      solid.box(stoneDark, 0, 2.1, 0, 1.1, 4.4, 6.2)
      solid.box(trim, 0, 4.5, 0, 1.4, 0.38, 6.5)
      if (r.kind === 'keepWall') {
        solid.box(wood, 0, 4.95, 0, 1.85, 0.35, 6.9)
        solid.box(accent, 0, 5.2, 0, 0.55, 0.25, 7.0)
      }
    } else if (r.kind === 'ruinHouse') {
      // Machu Picchu-style ruined stone gables with open doorway & stepped top
      solid.box(stoneDark, -2.1, 1.9, 0, 0.65, 3.8, 4.2)
      solid.box(stoneDark, 2.1, 1.9, 0, 0.65, 3.8, 4.2)
      solid.box(stone, 0, 1.7, -1.9, 4.6, 3.4, 0.65)
      solid.box(trim, 0, 3.8, -1.9, 4.9, 0.32, 0.85)
      solid.box(stoneDark, -1.5, 1.6, 1.9, 1.4, 3.2, 0.65)
      solid.box(stoneDark, 1.5, 1.6, 1.9, 1.4, 3.2, 0.65)
      // Triangular gable peak hint on back wall
      solid.box(stone, 0, 4.4, -1.9, 2.8, 1.1, 0.62)
      solid.box(stone, 0, 5.3, -1.9, 1.3, 0.9, 0.6)
      lit.box(accentLit, 0, 0.85, -1.35, 0.6, 0.6, 0.4)
    } else if (r.kind === 'parapet') {
      const w = r.w || 10
      const segs = Math.max(3, Math.round(w / 2.2))
      solid.box(stoneDark, 0, 0.62, 0, w, 1.25, 0.72)
      for (let i = 0; i <= segs; i++) {
        const px = -w * 0.5 + (i / segs) * w
        solid.box(trim, px, 1.35, 0, 0.92, 0.38, 0.88)
      }
    } else if (r.kind === 'obelisk') {
      solid.box(stoneDark, 0, 0.9, 0, 2.4, 1.8, 2.4)
      solid.prism(stone, 0, 1.8, 0, 1.15, 0.6, 8.2, 4, Math.PI / 4)
      solid.prism(accent, 0, 10.0, 0, 0.62, 0.04, 1.8, 4, Math.PI / 4)
      lit.box(accentLit, 0, 5.2, 0, 1.55, 0.24, 1.55, Math.PI / 4)
      lit.box(accentLit, 0, 8.2, 0, 1.15, 0.24, 1.15, Math.PI / 4)
    } else if (r.kind === 'pylon') {
      solid.box(stoneDark, 0, 0.7, 0, 1.8, 1.4, 1.8)
      const crystal = new T.Mesh(
        new T.OctahedronGeometry(0.95, 0),
        new T.MeshBasicMaterial({ color: accent }),
      )
      crystal.scale.set(0.75, 2.2, 0.75)
      crystal.position.set(r.x, r.y + 4.4 * sc, r.z)
      crystal.name = 'Monument'
      group.add(crystal)
      animated.push({ obj: crystal, kind: 'bob', baseY: crystal.position.y, speed: 1.8, phase: r.x * 0.5 })
    } else if (r.kind === 'astralRing') {
      const ringGeo = new T.TorusGeometry(6.8 * sc, 0.28 * sc, 6, 36)
      const ringMesh = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: accentLit }))
      ringMesh.position.set(r.x, r.y, r.z)
      ringMesh.rotation.set(0.38, r.turn || 0, 0.14)
      ringMesh.name = 'Monument'
      group.add(ringMesh)
      const innerGeo = new T.TorusGeometry(5.1 * sc, 0.14 * sc, 5, 28)
      const innerMesh = new T.Mesh(innerGeo, new T.MeshBasicMaterial({ color: accent }))
      innerMesh.position.copy(ringMesh.position)
      innerMesh.rotation.set(-0.45, 0.2, -0.25)
      innerMesh.name = 'Monument'
      group.add(innerMesh)
      animated.push({ obj: ringMesh, kind: 'spin', speed: 0.14 })
      animated.push({ obj: innerMesh, kind: 'spin', speed: -0.24 })
    } else if (r.kind === 'cobaltDome') {
      solid.box(stone, 0, 2.2, 0, 5.4, 4.4, 5.4)
      solid.prism(stoneDark, 0, 4.4, 0, 3.1, 3.1, 2.2, 10)
      solid.box(trim, 0, 4.5, 0, 5.8, 0.35, 5.8)
      solid.dome(stoneDark, 0, 6.6, 0, 3.25, 3.6, 12, 5)
      solid.prism(trim, 0, 10.1, 0, 0.32, 0.04, 1.9, 6)
      lit.box(accentLit, 0, 2.2, 2.75, 1.3, 2.4, 0.12)
    } else if (r.kind === 'minaret') {
      solid.box(stoneDark, 0, 1.4, 0, 3.2, 2.8, 3.2)
      solid.prism(stone, 0, 2.8, 0, 1.4, 1.0, 11.5, 8)
      solid.box(stoneDark, 0, 9.2, 0, 2.6, 0.5, 2.6)
      solid.box(trim, 0, 9.55, 0, 2.9, 0.22, 2.9)
      solid.dome(stoneDark, 0, 14.3, 0, 1.15, 2.2, 8, 4)
      lit.box(accentLit, 0, 16.9, 0, 0.26, 1.4, 0.26)
    } else if (r.kind === 'colonnade') {
      for (let i = -3; i <= 3; i++) {
        solid.prism(stone, i * 2.8, 0, 0, 0.48, 0.42, 5.2, 6)
        solid.box(trim, i * 2.8, 5.3, 0, 1.15, 0.34, 1.15)
      }
      solid.box(stone, 0, 5.8, 0, 18.8, 0.68, 1.1)
      solid.box(stoneDark, 0, 6.32, 0, 19.2, 0.38, 1.35)
    }

    solid.pop()
    lit.pop()
  }

  const solidMesh = solid.finish('Monument', matLit)
  if (solidMesh) group.add(solidMesh)
  const litMesh = lit.finish('Monument', matGlow)
  if (litMesh) {
    litMesh.castShadow = false
    group.add(litMesh)
  }

  // ---- 4. Reflective Stylized Oasis Pools & Cliff Waterfalls ----
  for (const w of terrain.water || []) {
    if (w.kind === 'pool') {
      const geo = new T.PlaneGeometry(w.w, w.d)
      const mat = new T.MeshBasicMaterial({
        color: waterCol,
        transparent: true,
        opacity: 0.72,
      })
      const pool = new T.Mesh(geo, mat)
      pool.rotation.x = -Math.PI / 2
      pool.position.set(w.x, w.y, w.z)
      pool.name = 'Water'
      group.add(pool)
      // Subtle geometric shoreline frame glint
      const rim = new T.Mesh(
        new T.RingGeometry(0.1, Math.min(w.w, w.d) * 0.49, 24),
        new T.MeshBasicMaterial({ color: foamCol, transparent: true, opacity: 0.16, depthWrite: false }),
      )
      rim.rotation.x = -Math.PI / 2
      rim.position.set(w.x, w.y + 0.03, w.z)
      rim.name = 'Water'
      group.add(rim)
    } else if (w.kind === 'fall') {
      const geo = new T.PlaneGeometry(w.w, w.h)
      const mat = new T.MeshBasicMaterial({
        color: foamCol,
        transparent: true,
        opacity: 0.45,
        side: T.DoubleSide,
        depthWrite: false,
      })
      const fall = new T.Mesh(geo, mat)
      fall.position.set(w.x, w.y - w.h * 0.5, w.z)
      fall.rotation.y = w.turn || 0
      fall.name = 'Water'
      group.add(fall)
      animated.push({ obj: fall, kind: 'pulse', base: 0.42, amp: 0.12, speed: 3.1, phase: w.x })
    }
  }

  // ---- 5. Waystone Checkpoint Braziers (Fast-Travel Shrines!) ----
  const cpFlames = []
  for (let i = 0; i < (terrain.checkpoints || []).length; i++) {
    const cp = terrain.checkpoints[i]
    if (!Number.isFinite(cp.y) || cp.y < (terrain.bottom ?? -80)) continue
    const b = makeBuilder()
    b.box(stoneDark, 0, 1.2, 0, 3.2, 2.4, 3.2)
    b.prism(stone, 0, 2.4, 0, 1.35, 1.6, 2.8, 6)
    b.box(trim, 0, 5.3, 0, 2.6, 0.5, 2.6)
    const mesh = b.finish('Monument', matLit)
    mesh.position.set(cp.x, cp.y, cp.z)
    group.add(mesh)
    const flame = new T.Mesh(
      new T.OctahedronGeometry(1.1, 0),
      new T.MeshBasicMaterial({ color: accentLit }),
    )
    flame.position.set(cp.x, cp.y + 6.8, cp.z)
    flame.visible = !!(world.lit && world.lit.includes(i))
    group.add(flame)
    const spire = new T.Mesh(
      new T.CylinderGeometry(0.4, 1.8, 56, 8, 1, true),
      new T.MeshBasicMaterial({
        color: accentLit,
        transparent: true,
        opacity: 0.22,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    spire.position.set(cp.x, cp.y + 32, cp.z)
    spire.visible = flame.visible
    group.add(spire)
    const halo = new T.Mesh(
      new T.RingGeometry(2.6, 3.2, 24),
      new T.MeshBasicMaterial({
        color: accentLit,
        transparent: true,
        opacity: 0.55,
        side: T.DoubleSide,
        depthWrite: false,
      }),
    )
    halo.rotation.x = -Math.PI / 2
    halo.position.set(cp.x, cp.y + 0.25, cp.z)
    halo.visible = flame.visible
    group.add(halo)
    cpFlames.push({ idx: i, flame, spire, halo })
  }

  // ---- 5b. Wind-Geyser Updraft Columns (launch pads across canyon cliffs!) ----
  const geyserFX = []
  for (const gy of terrain.geysers || []) {
    if (!Number.isFinite(gy.y)) continue
    const col = new T.Mesh(
      new T.CylinderGeometry(2.4, 4.2, 34, 10, 1, true),
      new T.MeshBasicMaterial({
        color: 0x73fff0,
        transparent: true,
        opacity: 0.2,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    col.position.set(gy.x, gy.y + 17, gy.z)
    group.add(col)
    const r = new T.Mesh(
      new T.TorusGeometry(3.6, 0.25, 6, 20),
      new T.MeshBasicMaterial({ color: 0xbafff8, transparent: true, opacity: 0.65 }),
    )
    r.rotation.x = Math.PI / 2
    r.position.set(gy.x, gy.y + 2, gy.z)
    group.add(r)
    geyserFX.push({ r, baseY: gy.y, phase: gy.x * 0.01 })
  }

  // ---- 6. Colossal Goal Sanctuary Sky-Beacon (visible from 5 km away!) ----
  const beamGeo = new T.CylinderGeometry(9, 34, 680, 12, 1, true)
  const beamMat = new T.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0.3,
    side: T.DoubleSide,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const beam = new T.Mesh(beamGeo, beamMat)
  beam.position.set(world.gate.x, world.gate.y + 340, world.gate.z)
  group.add(beam)

  const crest = new T.Mesh(
    new T.TorusGeometry(46, 3.2, 8, 32),
    new T.MeshBasicMaterial({ color: 0xffe480, transparent: true, opacity: 0.85 }),
  )
  crest.position.set(world.gate.x, world.gate.y + 115, world.gate.z)
  group.add(crest)

  // Tall golden shimmer spires above uncollected Magatama (readable from 2+ km away!)
  const jadeBeacons = []
  for (const q of world.drops) {
    if (q.kind !== 'jade') continue
    const spire = new T.Mesh(
      new T.CylinderGeometry(2.2, 8.5, 190, 8, 1, true),
      new T.MeshBasicMaterial({
        color: 0xffdc55,
        transparent: true,
        opacity: 0.28,
        side: T.DoubleSide,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    spire.position.set(q.x, q.y + 95, q.z)
    group.add(spire)
    jadeBeacons.push({ drop: q, spire })
  }

  function update(time, w) {
    for (const item of animated) {
      if (item.kind === 'bob') item.obj.position.y = item.baseY + Math.sin(time * item.speed + item.phase) * 1.4
      else if (item.kind === 'spin') item.obj.rotation.y = time * item.speed
      else if (item.kind === 'pulse')
        item.obj.material.opacity = item.base + Math.sin(time * item.speed + item.phase) * item.amp
    }
    for (const cp of cpFlames) {
      const litNow = !!(w.lit && w.lit.includes(cp.idx))
      cp.flame.visible = cp.spire.visible = cp.halo.visible = litNow
      if (litNow) {
        cp.flame.rotation.y = time * 2.8 + cp.idx
        cp.flame.scale.setScalar(0.9 + Math.sin(time * 7 + cp.idx) * 0.14)
      }
    }
    for (const g of geyserFX) {
      const k = (time * 0.9 + g.phase) % 1
      g.r.position.y = g.baseY + k * 28
      g.r.scale.setScalar(0.8 + k * 0.65)
      g.r.material.opacity = 0.72 * (1 - k)
    }
    beam.position.set(w.gate.x, w.gate.y + 340, w.gate.z)
    beam.material.color.setHex(w.open ? 0x3dffdc : 0xffcc55)
    beam.material.opacity = (w.open ? 0.42 : 0.28) + Math.sin(time * 2.2) * 0.06
    crest.position.set(w.gate.x, w.gate.y + 115, w.gate.z)
    crest.rotation.y = time * 0.45
    crest.material.color.setHex(w.open ? 0x6bffea : 0xffe480)
    for (const jb of jadeBeacons) {
      jb.spire.visible = !w.open && w.drops.includes(jb.drop)
      if (jb.spire.visible) jb.spire.position.set(jb.drop.x, jb.drop.y + 95, jb.drop.z)
    }
  }

  function dispose() {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      if (o.material && o.material !== matLit && o.material !== matGlow) o.material.dispose()
    })
    matLit.dispose()
    matGlow.dispose()
    group.clear()
  }

  return { group, update, dispose }
}
