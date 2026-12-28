import { section } from './cutaway.js?v=7.0.0'
import { flair } from './flair.js?v=7.0.0'
import { landscape } from './land.js?v=7.0.0'
import { garden } from './garden.js?v=7.0.0'
import { buildMonuments } from './monuments.js?v=7.0.0'
import { buildVista } from './vista.js?v=7.0.0'
import { ray } from './motion.js?v=7.0.0'
import { sky, horizon } from './sky.js?v=7.0.0'
import { SoftwareView } from './software.js?v=7.0.0'
import * as T from 'three'
import { actor, powderBomb } from './actors.js?v=7.0.0'
import { weapon, finishes } from './armory.js?v=7.0.0'
import { uniques } from './arsenal.js?v=7.0.0'
import { buildProps, model, isProp } from './props.js?v=7.0.0'
import { cryptscape, furnishCrypt, flicker } from './cryptview.js?v=7.0.0'
import { zone, dist, TAU, clamp } from './core.js?v=7.0.0'

const C = (c) => new T.Color(c),
  rand = Math.random
// [ambTop, ambBot, sunCol, rimCol, caveFog, beaconTint]
const palettes = [
  [0xfff0d4, 0x457382, 0xffd196, 0x52ffd8, 0x162436, 0xffcc55], // 0: Amber Quarry
  [0xdff7ed, 0x2a6168, 0xfff0c7, 0xff5e7e, 0x102136, 0x6bffd1], // 1: Jade Sky-Citadel
  [0xf0d6ff, 0x3b2069, 0xf2c2ff, 0x4bf0f5, 0x120a2e, 0x66f5ff], // 2: Amethyst Astral
  [0xfffcf2, 0x245bc2, 0xfff5db, 0x38f2e8, 0x0f204a, 0xffd85e], // 3: Porcelain Cobalt
]
// Air, light and lamp of the four kinds of labyrinth.
const caves = [
  [0x2a1f2c, 0xffd9ae, 0x4a3550, 0xffc78c],
  [0x0e2436, 0xb8f4ff, 0x1d4a63, 0x9feaff],
  [0x1c1238, 0xe4ccff, 0x3d2a72, 0xd9b0ff],
  [0x2c1018, 0xffc9a0, 0x5a2030, 0xff9d5c],
]
const affixTint = { fire: 0xff7a26, steel: 0xb8d0ec, swift: 0x5ff5ff }
function bevel() {
  const a = [],
    path = [
      [-0.5, -0.39],
      [-0.39, -0.5],
      [0.39, -0.5],
      [0.5, -0.39],
      [0.5, 0.39],
      [0.39, 0.5],
      [-0.39, 0.5],
      [-0.5, 0.39],
    ]
  const pt = (k, y, m) => [path[k][0] * m, y, path[k][1] * m]
  for (let j = 0; j < 8; j++) {
    const k = (j + 1) % 8
    a.push(...pt(j, 0.5, 0.9), 0, 0.5, 0, ...pt(k, 0.5, 0.9))
    for (const [y, h, r, s] of [
      [-0.5, 0.36, 1, 1],
      [0.36, 0.5, 1, 0.9],
    ]) {
      a.push(...pt(j, y, r), ...pt(j, h, s), ...pt(k, y, r), ...pt(k, y, r), ...pt(j, h, s), ...pt(k, h, s))
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(a, 3))
  g.computeVertexNormals()
  return g
}
function gradient(shadow = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  for (const [k, a] of shadow
    ? [
        [0, 0.95],
        [0.55, 0.62],
        [1, 0],
      ]
    : [
        [0, 1],
        [0.16, 0.56],
        [0.48, 0.17],
        [1, 0],
      ])
    g.addColorStop(k, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 96, 96)
  return new T.CanvasTexture(c)
}
const mats = new Map(),
  geos = {},
  zero = new T.Vector3()
function mat(c, lit = true) {
  const k = c + ':' + lit
  if (!mats.has(k))
    mats.set(
      k,
      lit
        ? new T.MeshLambertMaterial({ color: c, flatShading: true })
        : new T.MeshBasicMaterial({ color: c }),
    )
  return mats.get(k)
}
function mesh(root, g, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const a = new T.Mesh(g, m)
  a.position.set(x, y, z)
  a.scale.set(sx, sy, sz)
  root.add(a)
  return a
}
function ring(root, r, c, opacity = 1, thick = 0.045) {
  const m = new T.MeshBasicMaterial({
    color: c,
    transparent: true,
    opacity,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const a = mesh(root, new T.RingGeometry(r - thick, r, 52), m, 0, 0.035, 0)
  a.rotation.x = -Math.PI / 2
  a.userData.dispose = true
  return a
}
function shadow(root, size = 1.8) {
  const a = mesh(root, geos.plane, geos.shadow, 0, 0.018, 0, size)
  a.rotation.x = -Math.PI / 2
  return a
}
// Paint the warning on the same ground the player stands on, including
// fresh craters. A single flat decal disappears into even a modest slope.
function groundWarning(mesh, radius, pos, terrain) {
  const vertices = mesh.geometry.attributes.position
  mesh.scale.set(radius, radius, 1)
  for (let j = 0; j < vertices.count; j++) {
    const x = pos.x + radius * vertices.getX(j),
      z = pos.z - radius * vertices.getY(j)
    const ground = terrain.surface(x, z, pos.y + 0.28)
    vertices.setZ(j, clamp(ground - pos.y, -1.53, 1.53))
  }
  vertices.needsUpdate = true
  mesh.geometry.computeBoundingSphere()
}
function glow(root, color, x, y, z, size, o = 0.55) {
  const a = new T.Sprite(
    new T.SpriteMaterial({
      map: geos.light,
      color,
      transparent: true,
      opacity: o,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  a.scale.set(size, size, 1)
  a.position.set(x, y, z)
  root.add(a)
  return a
}
// A single, reusable mesh of tapered ribbons. All movement is local to the
// ninja, so the wind follows even a rapid climb under a sloping surface.
function risingWind(hero) {
  const group = new T.Group()
  hero.add(group)
  const positions = [], colors = [], indices = []
  for (let j = 0; j < 4; j++) {
    const thin = j % 2
    const tint = C(thin ? 0xffbd34 : 0x19ffce)
    for (let i = 0; i <= 32; i++) {
      const k = i / 32, a = k * 5 + j * TAU / 4
      const r = 0.32 + k * 0.49 + 0.32 * Math.sin(k * Math.PI) + thin * 0.14
      const y = -2.2 + k * (thin ? 3.56 : 4.12)
      const width = (thin ? 0.046 : 0.102) * Math.sin(k * Math.PI)
      const n = positions.length / 3
      for (const side of [-1, 1]) {
        positions.push(r * Math.sin(a), y + width * side, r * Math.cos(a))
        const white = side === 1 ? 0.56 * k : 0
        colors.push(tint.r + white, tint.g + white, tint.b + white)
      }
      if (i) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  const ribbons = mesh(group, geo, new T.MeshBasicMaterial({
    transparent: true, vertexColors: true, side: T.DoubleSide, depthWrite: false,
  }))
  ribbons.userData.dispose = true
  const light = glow(group, 0x30ffd5, 0, 0.09, 0, 3.2)
  const waves = [ring(group, 1, 0x79ffe9), ring(group, 1, 0xffda74)]
  const sparks = Array.from({ length: 8 }, (_, i) =>
    mesh(group, geos.gem, mat(i % 3 ? 0x8bffef : 0xffdb71, false)),
  )
  return (ascent) => {
    group.visible = !!ascent
    if (!ascent) return
    const t = ascent.t, power = Math.min(1, 0.3 + 7 * t, 0.45 + 4 * (1 - t))
    ribbons.rotation.y = -t * TAU * 2
    ribbons.material.opacity = 0.79 * power
    light.material.opacity = 0.93 * power
    for (let i = 0; i < sparks.length; i++) {
      const a = 2.4 * i + t * 1.2
      const k = (t * (2 + (i % 3) * 0.33) + i * 0.618) % 1
      const size = Math.sin(k * Math.PI) * power
      sparks[i].position.set(1.35 * Math.sin(a), 3.9 - 6.8 * k, 1.35 * Math.cos(a))
      sparks[i].scale.set(0.025 * size, 0.26 * size, 0.025 * size)
    }
    for (let j = 0; j < waves.length; j++) {
      const phase = (t * 2 + 0.5 * j) % 1
      waves[j].position.y = 0.24 - phase * 2.35
      waves[j].scale.setScalar(0.5 + 0.94 * phase)
      waves[j].material.opacity = power * Math.sin(phase * Math.PI)
    }
  }
}
// Every travelling thing has its own outline. +Z is the flight direction.
function missile(g, q) {
  const bit = (geo, c, x, y, z, sx, sy, sz) => mesh(g, geo, mat(c, false), x, y, z, sx, sy, sz)
  switch (q.look) {
    case 'arrow':
      bit(geos.box, 0xfff3cf, 0, 0, -0.1, 0.045, 0.045, 1.1)
      bit(geos.gem, 0xffd45e, 0, 0, 0.5, 0.08, 0.08, 0.2)
      return glow(g, 0xffd980, 0, 0, 0.3, 0.9, 0.5)
    case 'crow':
      bit(geos.gem, 0x1a1428, 0, 0, 0, 0.13, 0.12, 0.34)
      bit(geos.gem, 0x2b2340, 0.3, 0.05, -0.04, 0.32, 0.03, 0.14)
      bit(geos.gem, 0x2b2340, -0.3, 0.05, -0.04, 0.32, 0.03, 0.14)
      bit(geos.gem, 0xffb03c, 0, 0, 0.34, 0.04, 0.04, 0.13)
      return glow(g, 0xff4b3c, 0, 0, 0, 1.2, 0.45)
    case 'ice':
      bit(geos.gem, 0xe4ffff, 0, 0, 0, 1.05, 0.05, 0.16)
      bit(geos.gem, 0x7fdcff, 0, 0, -0.14, 0.8, 0.035, 0.14)
      return glow(g, 0x6fe0ff, 0, 0, 0, 2.2, 0.5)
    case 'shell':
      bit(geos.chip, 0x2b2540, 0, 0, 0, 0.24)
      bit(geos.box, 0xffb731, 0, 0, 0, 0.5, 0.12, 0.5)
      return glow(g, 0xff8b2c, 0, 0, -0.2, 1.7, 0.8)
    case 'mote':
      bit(geos.gem, 0xf4ffc0, 0, 0, 0, 0.085)
      return glow(g, 0xb8ff5e, 0, 0, 0, 1.1, 0.95)
    case 'gale':
      for (let i = 0; i < 3; i++) bit(geos.gem, i % 2 ? 0xffffff : 0x9cffe4, 0, -0.4 + i * 0.5, 0, 0.95 - i * 0.18, 0.045, 0.24)
      return glow(g, 0x8effe0, 0, 0, 0, 3, 0.36)
    case 'web':
      bit(geos.gem, 0xf3f0ff, 0, 0, 0, 0.27)
      bit(geos.box, 0xcfc8ea, 0, 0, 0, 0.62, 0.05, 0.05)
      bit(geos.box, 0xcfc8ea, 0, 0, 0, 0.05, 0.62, 0.05)
      return glow(g, 0xd9ccff, 0, 0, 0, 1.4, 0.55)
    case 'bone':
      bit(geos.box, 0xf6ecd0, 0, 0, 0, 0.13, 0.13, 0.6)
      for (const z of [-0.32, 0.32]) bit(geos.gem, 0xf6ecd0, 0, 0, z, 0.17, 0.1, 0.1)
      return glow(g, 0xff5a6a, 0, 0, 0, 1.6, 0.6)
    case 'rock':
      bit(geos.chip, 0xb98a5e, 0, 0, 0, 0.27)
      return glow(g, 0xff6a3c, 0, 0, 0, 1.6, 0.6)
    case 'fire':
      bit(geos.gem, 0xd8f6ff, 0, 0, 0, 0.17)
      bit(geos.gem, 0x3fb8ff, 0, 0, -0.26, 0.13, 0.13, 0.32)
      return glow(g, 0x3aa8ff, 0, 0, 0, 1.8, 0.9)
  }
  const c = q.shard ? 0xffc660 : q.friendly ? 0x7eeaff : 0xf536fe
  bit(geos.gem, c, 0, 0, 0, 0.22, 0.22, 0.22)
  glow(g, c, 0, 0, 0, 1.44)
}
// A telegraphed strike from below or above.
const strikes = {
  rock: [0xff4837, 0xffb06a], bone: [0xff4837, 0xffe2b0], web: [0xe07bff, 0xf4dcff], gale: [0x4fd8ff, 0xd8ffff],
  fire: [0xff6a1f, 0xffd75e], shade: [0xff3f5f, 0x2a0d2c], star: [0xffe27a, 0xffffff],
}
function omen(scene, m, terrain) {
  const g = new T.Group()
  g.position.set(m.x, m.y, m.z)
  scene.add(g)
  const c = m.hostile ? strikes[m.look]?.[0] ?? 0xff4837 : m.look === 'fire' ? 0xffb23c : 0x7ff0ff
  g.rim = ring(g, 1, c, 0.95, 0.07)
  g.rim.position.y = 0.09
  g.fill = mesh(g, new T.RingGeometry(0, 1, 30, 3), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.15, depthWrite: false, side: T.DoubleSide }), 0, 0.07, 0)
  g.fill.rotation.x = -Math.PI / 2
  g.fill.userData.dispose = true
  groundWarning(g.rim, m.r, g.position, terrain)
  groundWarning(g.fill, m.r, g.position, terrain)
  g.pulse = ring(g, 1, 0xfff2d0, 0.8, 0.05)
  g.pulse.position.y = 0.16
  return g
}
function litBomb(parent) {
  const shell = powderBomb(parent)
  const spark = mesh(shell, geos.gem, mat(0xffffb2, false), 0.148, 0.427, 0, 0.051)
  const flare = glow(shell, 0xff9225, 0.148, 0.427, 0, 0.86, 0.87)
  const embers = []
  for (let i = 0; i < 4; i++) embers.push(mesh(shell, geos.gem, mat(i % 2 ? 0xff9127 : 0xffea58, false)))
  shell.flicker = (time) => {
    spark.scale.setScalar(0.036 + 0.023 * Math.abs(Math.sin(time * 33)))
    flare.material.opacity = 0.81 + 0.16 * Math.cos(time * 21)
    for (let j = 0; j < embers.length; j++) {
      const a = time * 2.3 + j * 1.87,
        k = (time * 6 + j * 0.25) % 1
      const bit = embers[j]
      bit.position.set(0.148 + 0.19 * k * Math.cos(a), 0.427 + 0.18 * k, 0.2 * k * Math.sin(a))
      bit.rotation.set(0.65 * Math.sin(a), 0, -0.97 * Math.cos(a))
      bit.scale.set(0.017 * (1 - k), 0.065 * (1 - k), 0.017 * (1 - k))
    }
  }
  return shell
}
function cleanup(obj) {
  obj.traverse((a) => {
    if (a.isInstancedMesh) a.dispose()
    if (a.userData.dispose) {
      a.geometry.dispose()
      a.material.dispose()
    }
    if (a.isSprite || a.userData.own) a.material.dispose()
  })
  obj.removeFromParent()
}
function shrine(root) {
  const g = new T.Group()
  root.add(g)
  function bar(c, x, y, z, w, h, d, lit = true) {
    return mesh(g, geos.box, mat(c, lit), x, y, z, w, h, d)
  }
  for (let s of [-1, 1]) {
    bar(0xb52224, s * 1.08, 1.08, 0, 0.23, 2.18, 0.23)
    bar(0x242034, s * 1.08, 0.22, 0, 0.32, 0.44, 0.32)
    bar(0xeab24a, s * 1.08, 0.46, 0, 0.26, 0.08, 0.26)
    bar(0x272039, s * 1.08, 2.09, 0, 0.34, 0.22, 0.34)
    bar(0x221a2c, s * 1.55, 2.42, 0, 0.74, 0.18, 0.54).rotation.z = 0.17 * s
    bar(0xb52526, s * 1.51, 2.3, 0, 0.61, 0.14, 0.45).rotation.z = 0.17 * s
    bar(0xffb029, s * 1.46, 1.32, 0, 0.29, 0.45, 0.29, false)
    for (let y of [1.06, 1.58]) bar(0x302335, s * 1.46, y, 0, 0.32, 0.09, 0.32)
    glow(g, 0xff6114, s * 1.46, 1.32, 0.13, 1.85, 0.75)
  }
  bar(0xca2221, 0, 2.22, 0, 2.7, 0.23, 0.44)
  bar(0x202137, 0, 2.36, 0, 2.65, 0.15, 0.54)
  bar(0xc32623, 0, 1.73, 0, 3.3, 0.13, 0.17)
  bar(0xffbd3c, 0, 1.95, 0.16, 0.38, 0.55, 0.14)
  bar(0x2d2531, 0, 1.95, 0.22, 0.29, 0.44, 0.09)
  bar(0xffd573, 0, 1.95, 0.29, 0.12, 0.12, 0.03, false).rotation.z = Math.PI / 4
  shadow(g, 3.5)
  for (let i = 0; i < 3; i++)
    bar(0x514b57, 0, 0.02 + i * 0.065, 0.4 - i * 0.33, 2.14 - i * 0.16, 0.13, 0.53)
  return g
}
function treasure(root, kind, q = {}) {
  const g = new T.Group()
  root.add(g)
  if (kind === 'arm') {
    const u = uniques[q.uid], c = finishes[q.uid]
    const w = weapon(g, u.arm, q.uid)
    w.position.y = 0.95
    w.rotation.z = 0.28
    w.scale.setScalar(1.35)
    glow(g, c.glow, 0, 1.3, 0, 4.2, 0.8)
    const pillar = mesh(g, new T.CylinderGeometry(0.5, 0.8, 9, 9, 1, true), new T.MeshBasicMaterial({ color: c.glow, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }), 0, 4.5, 0)
    pillar.userData.dispose = true
    return g
  }
  if (kind === 'chest' && q.small) {
    g.add(model('cache'))
    glow(g, 0xffc14d, 0, 0.5, 0, 1.3, 0.35)
    return g
  }
  if (isProp(kind)) {
    g.add(model(kind))
    const [c, size, o] = { kodama: [0xb8ffc4, 1.7, 0.7], relic: [0xffdc55, 2.2, 0.7], star: [0x7de8ff, 2, 0.8], key: [0xffd44d, 1.8, 0.8] }[kind] || [0, 0, 0]
    if (o) glow(g, c, 0, 0.45, 0, size, o)
    if (kind === 'lantern') {
      g.flame = glow(g, 0xffb84a, 0, 1.26, 0, 2.6, 0.95)
      g.core = mesh(g, geos.gem, mat(0xffe9a8, false), 0, 1.24, 0, 0.15, 0.2, 0.15)
    }
    return g
  }
  if (kind === 'chest') {
    mesh(g, geos.cube, mat(0x9c3217), 0, 0.39, 0, 1.09, 0.73, 0.76)
    for (let y of [0.14, 0.48, 0.74]) mesh(g, geos.box, mat(0xffab26), 0, y, 0, 1.16, 0.085, 0.81)
    for (let x of [-0.4, 0.4]) mesh(g, geos.box, mat(0xffb332), x, 0.4, 0, 0.102, 0.81, 0.813)
    mesh(g, geos.box, mat(0xffdf71, false), 0, 0.47, 0.42, 0.23, 0.24, 0.06)
    mesh(g, geos.box, mat(0x392438), 0, 0.47, 0.46, 0.075, 0.114, 0.025)
    glow(g, q.curse ? 0xd35bff : 0xffb227, 0, 0.73, 0.05, 2, q.curse ? 0.8 : 0.45)
    if (q.lock || q.sealed || q.curse) {
      // Paper charms and a rope: somebody still has to be beaten first.
      g.seal = new T.Group()
      g.add(g.seal)
      const c = q.curse ? 0xb46bff : 0xf7ecd0
      mesh(g.seal, geos.box, mat(q.curse ? 0x4a1f66 : 0xc9262b), 0, 0.52, 0, 1.24, 0.09, 0.9)
      for (const x of [-0.42, 0, 0.42]) mesh(g.seal, geos.box, mat(c, false), x, 0.42, 0.47, 0.2, 0.46, 0.02).rotation.z = x * 0.3
    }
  } else if (kind === 'jade') {
    const s = new T.Shape()
    s.moveTo(0, 0.56)
    s.bezierCurveTo(-0.57, 0.51, -0.64, -0.26, 0.07, -0.52)
    s.bezierCurveTo(-0.11, -0.29, -0.02, -0.16, 0.13, -0.12)
    s.bezierCurveTo(0.59, 0.04, 0.48, 0.58, 0, 0.56)
    const hole = new T.Path()
    hole.absarc(0.012, 0.244, 0.099, 0, TAU, true)
    s.holes.push(hole)
    geos.jade ??= new T.ExtrudeGeometry(s, {
      depth: 0.11,
      bevelThickness: 0.04,
      bevelSize: 0.03,
      bevelSegments: 1,
      curveSegments: 6,
    })
    mesh(g, geos.jade, mat(0xffdb44, false))
    glow(g, 0xffbb06, 0, 0, 0, 2.9, 0.7)
  } else {
    mesh(g, geos.gem, mat(0xfe385a, false), 0, 0.34, 0, 0.29, 0.34, 0.29)
    mesh(g, geos.box, mat(0xffb432), 0, 0.66, 0, 0.25, 0.17, 0.25)
    for (const s of [1, -1])
      mesh(g, geos.box, mat(0xfff4d8, false), 0.13, 0.34, 0.255, 0.09, 0.31, 0.054).rotation.set(
        0,
        0,
        s > 0 ? 1.57 : 0,
      )
    glow(g, 0xff2058, 0, 0.32, 0, 1.4, 0.51)
  }
  return g
}

const tone = new T.Color()
// The light of the open world, dimmed by digging and replaced step by step on
// the stairs of a labyrinth. `inside` runs from the grass to the first hall.
function daylight(view, angle) {
  const { w, scene: sc, camera, biome, inside: k } = view
  const mix = (a, b) => a + (b - a) * k
  const cave = Math.max(view.dark, k)
  const fog = C(horizon(biome)).lerp(C(palettes[biome][4]), cave)
  const [air, top, low, lampTint] = caves[view.theme]
  fog.lerp(tone.setHex(air), k)
  sc.fog.color.copy(fog)
  sc.fog.near = mix(480 - 466 * cave, 13)
  sc.fog.far = mix(6200 - 6140 * cave, 84)
  view.ambient.color.setHex(palettes[biome][0]).lerp(tone.setHex(top), k)
  view.ambient.groundColor.setHex(palettes[biome][1]).lerp(tone.setHex(low), k)
  view.ambient.intensity = mix(1.65 - 0.78 * view.dark, 1.6)
  view.sun.color.setHex(palettes[biome][2]).lerp(tone.setHex(top), k)
  view.sun.intensity = mix(2.05 - 1.15 * view.dark, 0.9)
  view.lamp.color.setHex(0xffcf94).lerp(tone.setHex(lampTint), k)
  view.lamp.intensity = mix(1.5 + 14 * view.dark, 13)
  view.lamp.distance = 14 + 2 * k
  view.rim.intensity = mix(0.85 + 0.55 * view.dark, 0.5)
  if (cave === 1) {
    sc.background = fog
    sc.userData.skyCanvas = null
    return
  }
  const canvas = view.canvas
  const width = canvas.width,
    height = canvas.height
  const off = Math.round(-angle * height * 0.66),
    horiz = Math.round(Math.sin(w.yaw) * width * 0.15)
  const key = off + ':' + horiz + ':' + Math.round(cave * 25) + ':' + width
  if (view.skyKey !== key) {
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#309bd9'
    ctx.fillRect(0, 0, width, height)
    const wide = Math.max(width, Math.round(height * 1.72))
    const left = (width - wide) * 0.5 - horiz
    const top = off + height * 0.065
    ctx.fillStyle = '#' + fog.getHexString()
    ctx.fillRect(0, top + height - 1, width, height)
    ctx.drawImage(view.sky, 0, 0, 1024, 3, 0, 0, width, Math.max(0, top + 1))
    ctx.drawImage(view.sky, left, top, wide, height)
    for (const sign of [-1, 1]) {
      ctx.save()
      ctx.translate(sign < 0 ? left : left + wide, 0)
      ctx.scale(-1, 1)
      ctx.drawImage(view.sky, sign < 0 ? 0 : -wide, top, wide, height)
      ctx.restore()
    }
    if (cave) {
      ctx.globalAlpha = cave
      ctx.fillRect(0, 0, width, height)
      ctx.globalAlpha = 1
    }
    view.skyTexture.needsUpdate = true
    sc.userData.skyVersion = (sc.userData.skyVersion || 0) + 1
    view.skyKey = key
  }
  sc.background = view.skyTexture
  sc.userData.skyCanvas = canvas
}
export class View {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    })
    this.renderer = !gl
      ? new SoftwareView(canvas)
      : new T.WebGLRenderer({
          context: gl,
          canvas,
          alpha: false,
          antialias: true,
          powerPreference: 'high-performance',
        })
    this.camera = new T.PerspectiveCamera(58, 1, 0.22, 9800)
    geos.light = gradient()
    geos.shadow = new T.MeshBasicMaterial({
      transparent: true,
      map: gradient(true),
      color: 0x000000,
      opacity: 0.88,
      depthWrite: false,
    })
    Object.assign(geos, {
      plane: new T.PlaneGeometry(),
      cube: bevel(),
      chip: new T.DodecahedronGeometry(1),
      spike: new T.ConeGeometry(1, 1, 5),
      shaft: new T.CylinderGeometry(1, 1, 1, 5),
      gem: new T.IcosahedronGeometry(1),
      box: new T.BoxGeometry(),
    })

    this.canvas = document.createElement('canvas')
    this.skyTexture = new T.CanvasTexture(this.canvas)
    this.skyTexture.colorSpace = T.SRGBColorSpace
    this.skyTexture.minFilter = T.LinearFilter
    this.skyTexture.generateMipmaps = false
    this.software = !gl
    if (gl) {
      this.renderer.shadowMap.enabled = true
      this.renderer.shadowMap.type = T.PCFShadowMap
    }
    this.resize()
  }
  resize() {
    const a = innerWidth / innerHeight
    this.renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        1.6,
        Math.sqrt(
          (matchMedia('(pointer:coarse)').matches ? 1000000 : 1800000) / (innerWidth * innerHeight),
        ),
      ),
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.camera.aspect = a

    this.distance = a < 0.8 ? 5.35 : 5.46
    this.camera.fov = Math.min(77, 56 + Math.max(0, 1 - a) * 38)
    this.camera.updateProjectionMatrix()
    this.canvas.width = Math.round(clamp(a * 512, 180, 1440))
    this.canvas.height = 512
    this.skyKey = ''
  }
  setup(w) {
    if (this.scene) {
      this.terrain.dispose()
      this.monuments?.dispose()
      this.vista?.dispose()
      this.props?.dispose()
      for (const v of this.vaults.values()) this.fill(v)
      this.sun.shadow.dispose()
      cleanup(this.scene)
    }
    this.w = w
    this.entities = new Map()
    this.omens = new Map()
    this.fx = []
    this.toss = 0
    this.shoulder = 0
    this.duel = 0
    this.shake = 0
    this.biome = zone(w.d)
    this.sky = sky(this.biome)
    this.skyKey = ''
    const pal = palettes[this.biome]
    const sc = (this.scene = new T.Scene())
    sc.fog = new T.Fog(horizon(this.biome), 480, 6200)
    this.ambient = new T.HemisphereLight(pal[0], pal[1], 1.6)
    sc.add(this.ambient)
    this.sun = new T.DirectionalLight(pal[2], 2.05)
    this.sun.castShadow = !this.software
    this.sun.shadow.mapSize.set(2048, 2048)
    Object.assign(this.sun.shadow.camera, {
      left: -38,
      right: 38,
      top: 38,
      bottom: -38,
      near: 1,
      far: 140,
    })
    this.sun.shadow.normalBias = 0.05
    this.sun.shadow.bias = -0.0004
    sc.add(this.sun, this.sun.target)
    this.rim = new T.DirectionalLight(pal[3], 0.85)
    this.rim.position.set(12, 18, -22)
    sc.add(this.rim)
    this.lamp = new T.PointLight(0xffcf94, 10, 14, 1.5)
    sc.add(this.lamp)
    this.flash = new T.PointLight(0xff7621, 0, 11, 1.6)
    sc.add(this.flash)
    // Torches share four lights that exist from the start: adding a light on
    // the stairs would make every material compile again.
    this.torchlight = Array.from({ length: this.software ? 0 : 4 }, () => {
      const l = new T.PointLight(0xffa53c, 0, 19, 1.35)
      l.visible = false
      sc.add(l)
      return l
    })
    this.vaults = new Map()
    this.inside = w.crypt ? 1 : 0
    this.lean = 0
    this.theme = 0
    this.terrain = landscape(w, w.land)
    sc.add(this.terrain.group)
    this.lens = { value: 0 }
    this.lensed(this.terrain.material)
    this.monuments = buildMonuments(w, w.land)
    this.vista = buildVista(this.biome, w.seed)
    this.green = garden(w)
    this.props = buildProps(w, w.land)
    this.outdoors = [this.monuments.group, this.vista.group, this.green, this.props.group]
    sc.add(...this.outdoors)
    // The ring of the duel, the hoops of a race and the grappling line wait
    // here, so a fight never has to build geometry.
    this.ward = mesh(sc, new T.CylinderGeometry(1, 1, 1, 48, 1, true), new T.MeshBasicMaterial({ color: 0xff3350, transparent: true, opacity: 0.2, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }))
    this.ward.userData.dispose = true
    this.hoops = [0xffe06a, 0x8fdcff].map((c) => {
      const o = mesh(sc, new T.TorusGeometry(4.2, 0.26, 6, 30), new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95 }))
      o.userData.dispose = true
      return o
    })
    this.rope = mesh(sc, geos.box, mat(0xc9d3ea, false))
    this.wing = mesh(sc, geos.gem, mat(0xc8fff0, false))
    this.ward.visible = this.rope.visible = this.wing.visible = this.hoops[0].visible = this.hoops[1].visible = false
    this.torii = shrine(sc)
    if (w.gate) this.torii.position.set(w.gate.x, w.gate.y, w.gate.z)
    this.torii.scale.setScalar(6.5)
    this.torii.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    this.portal = glow(this.torii, 0x00ffce, 0, 1, 0, 3.8, 1)
    this.portalRing = ring(this.torii, 1.55, 0x40ffda, 1, 0.11)
    this.portalRing.position.y = 0.25
    this.flame = new T.PointLight(0xff6819, 14, 18, 1.5)
    this.flame.position.set(0, 1.6, 0.71)
    this.torii.add(this.flame)
    this.section = section(sc, w.land, this.software)
    this.flow = flair(sc, w, this.software)
    this.dark = 0
    this.occlusion = 0
    this.pitchSmooth = w.pitch
    this.focusY = w.p.y
    this.cameraDistance = this.distance
    this.tilt = 0
    this.diveTime = 0
    this.air = 0
    this.rocks = new T.Group()
    sc.add(this.rocks)
    const geo = new T.BufferGeometry(),
      pos = []
    for (let i = 0; i < 600; i++) pos.push(rand() * 64 - 32, rand() * 32 - 8, rand() * 64 - 32)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    this.dust = new T.Points(
      geo,
      new T.PointsMaterial({ size: 0.085, color: pal[5], transparent: true, opacity: 0.72 }),
    )
    this.dust.userData.dispose = true
    sc.add(this.dust)
  }
  // Cut a window through whatever rock stands between the lens and the ninja.
  lensed(material) {
    const base = material.onBeforeCompile
    material.onBeforeCompile = (shader, renderer) => {
      base(shader, renderer)
      shader.uniforms.cutDepth = this.lens
      shader.fragmentShader =
        'uniform float cutDepth;\n' +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          `
      #include <clipping_planes_fragment>
      if(cutDepth>0.&&vViewPosition.z<cutDepth){
        vec2 delta=vViewPosition.xy/max(.24,vViewPosition.z)-vec2(0.,.10);
        float r2=dot(delta,delta);
        float opening=.155+max(0.,cutDepth-vViewPosition.z)*.137;
        if(r2<opening) discard;
        if(r2<opening+.065&&fract(dot(floor(gl_FragCoord.xy),vec2(.25,.5)))>(r2-opening)/.065) discard;
      }`,
        )
    }
  }
  // Labyrinths exist as meshes only while the traveller is close to one.
  dig(v) {
    const { w, scene: sc } = this
    const scape = cryptscape(w, v)
    this.lensed(scape.material)
    const fittings = furnishCrypt(w, v, glow, this.torchlight)
    sc.add(scape.group, fittings.group)
    this.vaults.set(v.id, { scape, fittings, salt: v.salt })
  }
  fill({ scape, fittings }) {
    scape.dispose()
    fittings.dispose()
    this.vaults.delete(scape.vault.id)
  }
  underground(dt) {
    const { w } = this, { p, land, crypt } = w
    let goal = crypt ? 1 : 0, lean = 0
    for (const v of land.vaults || []) {
      const far = v.rim(p.x, p.z), had = this.vaults.get(v.id)
      if (had && (far > 190 || had.salt !== v.salt)) this.fill(had)
      if (far < 130 && !this.vaults.has(v.id)) this.dig(v)
      if (far > 0) continue
      this.theme = v.theme
      // Going down, the lens has to clear the steps behind the ninja.
      if (p.y > v.base + 0.8 && v.gape(p.x, p.y + 0.9, p.z) < 0.2) {
        const ahead = Math.sin(w.yaw) * v.f.x - Math.cos(w.yaw) * v.f.z
        lean = ahead > 0 ? 0.5 * ahead : 0.16 * ahead
      }
      if (!crypt && p.y < v.mouth.y - 0.8 && v.gape(p.x, p.y + 0.9, p.z) < 0.2) goal = clamp((v.mouth.y - 1.2 - p.y) / 5, 0, 1)
    }
    this.lean = dt ? this.lean + (lean - this.lean) * (1 - Math.exp(-dt * 6)) : lean
    this.inside = dt ? this.inside + (goal - this.inside) * (1 - Math.exp(-dt * 5)) : goal
    if (Math.abs(goal - this.inside) < 0.004) this.inside = goal
    // Nothing of the open world can be seen from the lower halls.
    const roof = crypt && land.vaults[crypt.site].roof
    this.terrain.group.visible = !crypt || p.y > roof - 20
    for (const g of this.outdoors) g.visible = this.inside < 0.5
    for (const l of this.torchlight) l.visible = this.inside > 0
  }
  add(q, bomb) {
    const g = new T.Group(),
      hero = q === this.w.p,
      kind = hero ? 'ninja' : q.kind
    this.scene.add(g)
    this.entities.set(q, g)
    if (bomb) {
      g.bomb = litBomb(g)
      g.rotation.y = Math.atan2(-q.vx, -q.vz)
    } else if (q.friendly != null) {
      g.shot = true
      missile(g, q)
    } else if (q.hp != null) {
      const a = (g.body = actor(kind, q.form))
      g.add(a)
      a.rotation.y = q.ang
      a.traverse((o) => {
        if (o.isMesh) o.castShadow = true
      })
      g.blob = shadow(g, kind === 'boss' ? 2.6 : q.girth ? q.girth * 2.9 : 1.88)
      if (hero) {
        g.marker = ring(g, 0.51, 0xffda73, 0.8, 0.027)
        g.shards = []
        for (let j = 0; j < 3; j++) {
          const chunk = mesh(g, geos.gem, mat(0xffc15d, false), 0, 1, 0, 0.078, 0.182, 0.078)
          g.shards.push(chunk)
        }
      } else {
        g.warning = ring(g, 1, 0xff4837, 1, 0.054)
        g.warning.position.y = 0.085
        g.warnGlow = mesh(
          g,
          new T.RingGeometry(0, 1, 36, 7),
          new T.MeshBasicMaterial({
            color: 0xfe351b,
            transparent: true,
            opacity: 0.33,
            depthWrite: false,
            side: T.DoubleSide,
          }),
          0,
          0.069,
          0,
        )
        g.warnGlow.rotation.x = -Math.PI / 2
        g.warnGlow.userData.dispose = true
        if (q.girth) {
          g.lane = mesh(g, geos.plane, new T.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide }))
          g.lane.userData.own = true
        }
        g.chill = glow(g, 0x7fe6ff, 0, 0.8, 0, 2.4 * (q.girth || 1), 0.55)
        g.chill.visible = false
        if (['mushroom', 'spider', 'wisp'].includes(kind)) {
          g.charge = mesh(g, geos.gem, mat(0xff97ff, false))
          g.chargeLight = glow(g, 0xd910ff, 0, 0, 0, 1.6, 0.93)
        }
        if (q.elite) ring(g, 0.94, affixTint[q.affix] || 0xb96cff, 0.85, 0.076)
      }
    } else {
      if (!q.deep) shadow(g, 1.4)
      g.item = treasure(g, q.kind, q)
      if (q.kind === 'jade') g.item.rotation.order = 'YXZ'
      if (q.kind === 'jade') ring(g, 0.65, 0xffdf43, 0.8, 0.04)
    }
    return g
  }

  // Unproject a tap into a dig ray. The body must be able to reach the selected face.
  pick(x, y) {
    const dir = new T.Vector3((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize()
    const o = this.camera.position,
      w = this.w,
      p = w.p
    const skip = this.lens.value ? this.lens.value * 0.985 : 0
    const hit = ray(
      w.land,
      o.x + dir.x * skip,
      o.y + dir.y * skip,
      o.z + dir.z * skip,
      dir.x,
      dir.y,
      dir.z,
      16,
    )
    if (!hit || dist(p, hit) > 8.5) return null
    return ray(w.land, p.x, p.y + 0.87, p.z, hit.x - p.x, hit.y - p.y - 0.87, hit.z - p.z, 9)
  }
  handPoint() {
    const prop = this.entities.get(this.w.p)?.held
    return prop?.visible ? this.project(prop.getWorldPosition(zero), 0) : null
  }
  project(q, height = 1.72) {
    const v = zero.set(q.x, q.y + height, q.z).project(this.camera)
    if (v.z > 1 || v.z < -1) return [-1000, -1000]
    return [(v.x + 1) * innerWidth * 0.5, (1 - v.y) * innerHeight * 0.5]
  }
  effect(name, q, v, i, k3) {
    const x = q.x,
      z = q.z,
      y = q.y
    const add = (obj, life, run) => {
      this.fx.push({ obj, life, t: 0, run })
      obj.position.set(x, y + 0.06, z)
    }
    const burst = (n, c, power = 1) => {
      if (this.fx.length > 156) return
      if (this.software) n = Math.ceil(n * 0.62)
      for (let j = 0; j < n; j++) {
        const a = rand() * TAU,
          sp = (1 + rand() * 3) * power,
          u = Math.sin(a) * sp,
          b = Math.cos(a) * sp,
          h = rand() * 5 + 2
        const bit = mesh(this.scene, geos.chip, mat(c, false))
        add(bit, 0.24 + rand() * 0.29, (o, t, k) => {
          o.position.set(x + u * t, y + 0.36 + t * h - t * t * 14, z + b * t)
          o.rotation.set(k * 7, a, k * 4)
          o.scale.setScalar((1 - k) * 0.18 * power)
        })
      }
    }
    const wave = (r, c, life = 0.34, h = 0.1, n = 2) => {
      for (let j = 0; j < n; j++) {
        const o = ring(this.scene, 1, c, 1, 0.1 - j * 0.04)
        add(o, life + j * 0.07, (m, t, k) => {
          m.position.y = y + h + j * k * 0.4
          m.scale.setScalar(r * Math.sqrt(k))
          m.material.opacity = 1 - k
        })
      }
    }
    const line = (to, c, width = 0.1, life = 0.17) => {
      const bolt = mesh(this.scene, geos.box, mat(c, false))
      add(bolt, life, (o, t, k) => {
        o.position.set((x + to.x) / 2, (y + to.y) / 2 + 0.85, (z + to.z) / 2)
        o.lookAt(to.x, to.y + 0.85, to.z)
        o.scale.set(width * (1 - k), width * (1 - k), Math.hypot(to.x - x, to.y - y, to.z - z))
      })
    }
    // Shards of rock (or stars, or fire) thrown up by a strike.
    const fangs = (r, c, tall = 1) => {
      const n = this.software ? 4 : 7
      for (let j = 0; j < n; j++) {
        const a = (j * TAU) / n + rand(), e = r * (0.25 + 0.6 * rand())
        const o = mesh(this.scene, geos.spike, mat(c, c !== 0xffe27a))
        const size = (0.24 + rand() * 0.2) * Math.min(1.6, r * 0.6)
        add(o, 0.5, (m, t, k) => {
          const up = k < 0.2 ? k / 0.2 : 1 - ((k - 0.2) / 0.8) ** 3
          m.position.set(x + e * Math.cos(a), y + (size * 2.6 * tall * up) / 2 - 0.1, z + e * Math.sin(a))
          m.rotation.set(0.4 * Math.sin(a), 0, -0.4 * Math.cos(a))
          m.scale.set(size, size * 2.6 * tall * up + 0.01, size)
        })
      }
    }
    if (name === 'impact') {
      const tone = strikes[i] || strikes.rock
      this.shake = Math.max(this.shake, q.hostile ? 0.1 : 0.05)
      if (i === 'star' || i === 'fire') {
        const beam = mesh(this.scene, geos.shaft, mat(i === 'star' ? 0xfff6c8 : 0xffb04a, false))
        add(beam, 0.24, (o, t, k) => {
          o.position.y = y + 5
          o.scale.set(0.3 * (1 - k), 10, 0.3 * (1 - k))
        })
        burst(7, tone[1], 1.1)
      } else if (i === 'web' || i === 'gale' || i === 'shade') burst(9, tone[1] === 0x2a0d2c ? 0x7a3d8a : tone[1], 1.2)
      else fangs(v, i === 'bone' ? 0xefe4c4 : 0x8f7462, 1)
      wave(v * 1.05, tone[0], 0.3)
    }
    if (name === 'slam') {
      this.shake = Math.max(this.shake, 0.16)
      fangs(v * 0.8, 0x8a7a72, 0.6)
      wave(v, 0xffc46b, 0.36)
    }
    if (name === 'gather') wave(v, 0x5fffe2, 0.3, 0.3, 3)
    if (name === 'bolt') {
      const o = mesh(this.scene, geos.shaft, mat(0xfff5b8, false))
      add(o, 0.14, (m, t, k) => {
        m.position.y = y + 4
        m.scale.set(0.16 * (1 - k), 8, 0.16 * (1 - k))
      })
    }
    if (name === 'hook') line(v, 0xc9d3ea, 0.07, 0.24)
    if (name === 'break') burst(9, q.kind === 'crate' ? 0xb98350 : 0xb5603f, 0.9)
    if (name === 'shatter') {
      burst(16, 0xc5d3e4, 1.5)
      wave(2.4, 0xdfeaff)
      this.shake = Math.max(this.shake, 0.16)
    }
    if (name === 'armor') burst(3, 0xdfeaff, 0.8)
    if (name === 'collapse') burst(9, 0xefe4c4, 0.8)
    if (name === 'rise' || name === 'dive') {
      burst(7, name === 'dive' ? 0xa87650 : 0xb58cff, 0.9)
      wave(1.5, name === 'dive' ? 0xd9a36a : 0xb58cff, 0.4)
    }
    if (name === 'sense') wave(26, 0x8dffe6, 0.85, 0.5, 3)
    if (name === 'prayer' || name === 'spring' || name === 'pill') {
      burst(12, 0x8fffd2, 0.9)
      wave(2.6, 0x8fffd2, 0.5)
    }
    if (name === 'ring') {
      burst(12, 0xffe06a, 1.2)
      wave(4, 0xffe06a, 0.4, 1.5)
    }
    if (name === 'lantern') burst(6, 0xffc85a, 0.7)
    if (name === 'lord' || name === 'general' || name === 'roar') {
      this.shake = 0.3
      wave(9, 0xff3f5f, 0.6, 0.2, 3)
      burst(16, 0xff5a4c, 1.8)
    }
    if (name === 'triumph') {
      this.shake = 0.3
      burst(40, 0xffd45e, 2.2)
      wave(10, 0xffe27a, 0.8, 0.3, 3)
    }
    if (name === 'toss') this.toss = 0.31
    if (name === 'boom') {
      const r = v || 3.25
      this.shake = Math.max(this.shake, 0.175)
      this.flash.position.set(x, y + 0.49, z)
      this.flash.intensity = 85
      const bloom = glow(this.scene, 0xffb21b, x, y, z, r * 2, 0.85)
      add(bloom, 0.36, (o, t, k) => {
        o.position.y = y + 0.48
        o.scale.setScalar(r * (2.5 + k * 1.8))
        o.material.opacity = 1 - k
      })
      // A horizontal shockwave reads on soil; a second arc faces the player
      // when the explosion strikes a vertical surface.
      for (let j = 0; j < 2; j++) {
        const wave = ring(this.scene, 1, j ? 0xff7121 : 0xffe476, 1, j ? 0.036 : 0.078)
        if (j) wave.quaternion.copy(this.camera.quaternion)
        add(wave, 0.42 + j * 0.05, (o, t, k) => {
          o.position.y = y + 0.16 + 0.28 * k
          o.scale.setScalar(r * Math.sqrt(k) * (j ? 1 : 1.22))
          o.material.opacity = (1 - k) ** 1.4
        })
      }
      const jets = this.software ? 9 : 15
      for (let i = 0; i < jets; i++) {
        const a = (TAU * (i + rand() * 0.4)) / jets,
          speed = r * (0.72 + rand() * 0.68)
        const rise = 1.5 + rand() * 8
        const spark = mesh(this.scene, geos.gem, mat(i % 3 ? 0xffde54 : 0xff7b0d, false))
        add(spark, 0.33 + rand() * 0.28, (o, t, k) => {
          const d = speed * (1 - (1 - k) ** 2)
          o.position.set(x + d * Math.sin(a), y + 0.32 + t * rise - 9 * t * t, z + d * Math.cos(a))
          o.rotation.set(Math.atan2(18 * t - rise, speed * 4 * (1 - k)), a, 0, 'YXZ')
          const width = 0.066 * (1 - k)
          o.scale.set(width, width, width * (5.4 - 3 * k))
        })
      }
      for (let j = 0; j < 7; j++) {
        const a = (TAU * j) / 7,
          size = r * (0.16 + rand() * 0.135)
        const fire = mesh(this.scene, geos.chip, mat(0xffef7f, false))
        add(fire, 0.36 + rand() * 0.19, (o, t, k) => {
          const d = (0.04 + 0.56 * k) * r
          o.position.set(x + d * Math.sin(a), y + 0.23 + ((j % 3) + 2) * k * 0.67, z + d * Math.cos(a))
          o.rotation.set(a + 0.7 * k, a, 2 * k)
          o.scale.setScalar(size * (1 - k * k))
          o.material = k < 0.27 ? mat(0xffeb7b, false) : k < 0.55 ? mat(0xff7926, false) : mat(0x6d485b)
        })
      }
    }
    if (name === 'crack') burst(6, 0x7977aa, 0.74)
    if (name === 'dig') {
      const colors = [
        0x9c7d7b, 0xc37c45, 0xffc13a, 0x68faff, 0xff5e37, 0x897f87, 0x8ed551, 0xf8bf68, 0x656a99, 0x353b50,
        0xffeacf, 0x1e2236, 0x537f8b,
      ]
      const hard = [5, 8, 9, 11, 12].includes(v),
        gold = v === 2 || v === 3 || v === 4
      const heading = Math.atan2(i.dir.x, i.dir.z),
        energy = clamp(i.volume * 0.095 + 0.46, 0.5, 1.6)
      for (let j = 0; j < Math.ceil((this.software ? 8 : 15) * energy) && this.fx.length < 150; j++) {
        const a = heading + Math.PI + (rand() - 0.5) * 5.6
        const sp = (1.6 + rand() * 4.4) * energy
        const u = Math.sin(a) * sp,
          b = Math.cos(a) * sp,
          h = rand() * 5 + 3
        const size = (0.065 + rand() * 0.136) * (hard ? 1.24 : 1)
        const piece = mesh(
          this.scene,
          j % 4 ? geos.chip : geos.gem,
          mat(j % 5 ? colors[v] : gold ? 0xffec9a : 0xffc677, !gold),
        )
        add(piece, 0.32 + rand() * 0.34, (o, t, k) => {
          o.position.set(x + u * t, y + 0.25 + t * h - t * t * 13, z + b * t)
          o.rotation.set(a + k * 6, k * 8, k * 10)
          o.scale.setScalar(size * (1 - k * k))
          o.scale.y *= hard ? 0.8 : 0.6
          o.scale.z *= gold ? 0.6 : 1.3
        })
      }
      this.shake = Math.max(this.shake, 0.048 * energy)
    }
    if (name === 'jump') burst(4, 0xffedb1, 0.55)
    if (name === 'emerge') {
      burst(10, 0x5bffdb, 0.78)
      burst(6, 0xffdd79, 0.64)
      for (const j of [0, 1]) {
        const wave = ring(this.scene, 1, j ? 0xffdf82 : 0x56ffdb, 1, j ? 0.034 : 0.065)
        add(wave, 0.42 + 0.14 * j, (o, t, k) => {
          o.position.y = y + 0.12 + 0.44 * j * k
          o.scale.setScalar(0.55 + 1.86 * (1 - (1 - k) ** 3))
          o.material.opacity = 1 - k
        })
      }
    }
    if (name === 'land') {
      burst(12, 0xe7ae72, 0.8)
      this.shake = 0.12
    }
    if (name === 'slash' && (k3 === 'bow' || k3 === 'cannon')) {
      const c = k3 === 'cannon' ? 0xffa53c : 0xffe9b0
      const o = glow(this.scene, c, x, y, z, 2, 0.9)
      add(o, 0.13, (m, t, k) => {
        m.position.set(x + Math.sin(q.ang) * 0.9, y + 0.86, z + Math.cos(q.ang) * 0.9)
        m.scale.setScalar((k3 === 'cannon' ? 3 : 1.4) * (1 - k * 0.6))
        m.material.opacity = 1 - k
      })
    } else if (name === 'slash' && k3 === 'lance') {
      line({ x: x + Math.sin(q.ang) * (i + 0.6), y, z: z + Math.cos(q.ang) * (i + 0.6) }, 0xfff3c0, 0.3, 0.15)
      line({ x: x + Math.sin(q.ang) * i, y: y + 0.1, z: z + Math.cos(q.ang) * i }, 0x63f0e0, 0.5, 0.12)
    } else if (name === 'slash') {
      const a = q.ang,
        sign = q.combo === 2 ? -1 : 1,
        r = i + (v ? 0.55 : 0)
      for (let h = 0; h < 2; h++) {
        const geo = new T.RingGeometry(0.91 - h * 0.066, 1 - h * 0.058, 48, 1, -1.44, v ? TAU : 2.88)
        const m = new T.MeshBasicMaterial({
          color: h ? (finishes[this.signature]?.glow ?? 0xffb12a) : 0xfff7ce,
          side: T.DoubleSide,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        })
        const arc = mesh(this.scene, geo, m)
        arc.userData.dispose = true
        add(arc, 0.19, (o, t, k) => {
          o.rotation.set(-1.57, 0.18 * sign, -a - 1.57 + (k - 0.5) * sign * 1.18, 'YXZ')
          o.scale.setScalar(r * (0.5 + 0.5 * Math.sqrt(k)))
          o.position.y = y + 0.69 + h * 0.1
          o.material.opacity = 1 - k * k
        })
      }
    }
    if (name === 'hit' || name === 'kill')
      burst(name === 'kill' ? 18 : 5, name === 'kill' ? 0xff9239 : 0xffeca8)
    if (name === 'take' || name === 'gate' || name === 'waystone' || name === 'unlock' || name === 'secret') burst(20, 0xffcf36)
    if (name === 'hurt') this.shake = 0.24
    if (name === 'dash') burst(12, 0xbdf2ff)
    if (['spell', 'smash', 'blast', 'link'].includes(name)) {
      const c = name === 'spell' || name === 'link' ? 0x61faff : 0xff5d13
      if (name === 'link') {
        const bolt = mesh(this.scene, geos.box, mat(c, false))
        add(bolt, 0.16, (o, t, k) => {
          o.position.set((x + v.x) / 2, y + 0.8, (z + v.z) / 2)
          o.rotation.y = Math.atan2(v.x - x, v.z - z)
          o.scale.set(0.11 * (1 - k), 0.11 * (1 - k), Math.hypot(v.x - x, v.z - z))
        })
      } else {
        this.shake = name === 'spell' ? 0.22 : 0.1
        burst(14, c, 1.65)
        for (let j = 0; j < 3; j++) {
          const circle = ring(this.scene, 1, c, 1, 0.09 - j * 0.02)
          add(circle, 0.32 + j * 0.07, (o, t, k) => {
            o.position.y = y + 0.09 + j * k * 0.54
            o.scale.setScalar((name === 'spell' ? 6.8 : v || 4.8) * Math.sqrt(k))
            o.material.opacity = 1 - k
          })
        }
      }
    }
  }
  // Telegraphs, the duelling ring, race hoops and the grappling line.
  stage(dt, time, marks) {
    const { w } = this, { p, duel, trial, land } = w
    for (const [m, g] of this.omens)
      if (!marks.includes(m)) {
        cleanup(g)
        this.omens.delete(m)
      }
    for (const m of marks) {
      let g = this.omens.get(m)
      if (!g) this.omens.set(m, (g = omen(this.scene, m, land)))
      const k = clamp(1 - m.t / m.total, 0, 1)
      g.fill.material.opacity = 0.1 + 0.38 * k
      g.pulse.scale.setScalar(m.r * (1.02 - k * 0.98))
      g.rim.material.color.setHex(m.hostile && k > 0.72 ? 0xffdf6f : m.hostile ? strikes[m.look]?.[0] ?? 0xff4837 : 0x7ff0ff)
    }
    this.ward.visible = !!duel
    if (duel) {
      this.ward.position.set(duel.x, duel.y + 4, duel.z)
      this.ward.scale.set(duel.r, 34, duel.r)
      this.ward.material.opacity = (duel.on ? 0.2 : 0.09) + 0.05 * Math.sin(time * 3)
    }
    this.hoops.forEach((o, i) => {
      const ring = trial?.rings[trial.next + i]
      o.visible = !!ring
      if (!ring) return
      const from = trial.rings[trial.next + i - 1] ?? p
      o.position.set(ring.x, ring.y + 1.9, ring.z)
      o.rotation.y = Math.atan2(ring.x - from.x, ring.z - from.z)
      o.scale.setScalar(i ? 0.8 : 1 + 0.05 * Math.sin(time * 8))
      o.material.opacity = i ? 0.4 : 0.95
    })
    this.rope.visible = !!p.hook
    if (p.hook) {
      const a = { x: p.x, y: p.y + 0.9, z: p.z }, b = p.hook
      this.rope.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
      this.rope.lookAt(b.x, b.y, b.z)
      this.rope.scale.set(0.05, 0.05, dist(a, b))
    }
    this.wing.visible = p.gliding > 0
    if (p.gliding > 0) {
      this.wing.position.set(p.x, p.y + 1.95, p.z)
      this.wing.rotation.set(0.1 * Math.sin(time * 9), p.ang, 0.12 * Math.sin(time * 7), 'YXZ')
      this.wing.scale.set(1.25, 0.05, 0.5)
    }
  }
  draw(dt) {
    const { p, gate, enemies, drops, shots, time, open, bombs = [], ascent } = this.w
    const { pots = [], marks = [] } = this.w
    this.underground(dt)
    const crypt = this.inside > 0.3
    const farEnt = this.software ? 48 : 95
    const close = (q) => Math.abs(q.x - p.x) < farEnt && Math.abs(q.z - p.z) < farEnt
    // Only what is near exists as a mesh. A realm holds hundreds of things.
    const live = new Set([p, ...enemies.filter((e) => e.girth || close(e)), ...drops.filter(close), ...pots.filter(close), ...shots, ...bombs])
    this.flash.intensity *= Math.exp(-dt * 8.8)
    if (this.flash.intensity < 0.01) this.flash.intensity = 0
    if (this.software) this.flash.visible = this.flash.intensity > 0
    this.toss = Math.max(0, this.toss - dt)
    for (const [q, g] of this.entities)
      if (!live.has(q)) {
        cleanup(g)
        this.entities.delete(q)
      }
    for (const q of live) {
      const g = this.entities.get(q) || this.add(q, bombs.includes(q))
      g.visible = q === p || q.kind === 'boss' || (Math.hypot(q.x - p.x, q.z - p.z) < farEnt && Math.abs(q.y - p.y) < 42)
      if (!g.visible) continue
      g.position.set(q.x, q.y - (q.stepLift || 0) * 0.52, q.z)
      if (g.body) {
        const a = g.body,
          hero = q === p
        const delta = (hero && this.aimBomb ? Math.PI - this.w.yaw : q.dash ? q.dir : q.ang) - a.rotation.y
        a.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * (hero && p.swing > 0 ? 1 : clamp(dt * 24, 0, 1))
        const size = hero ? 1 : q.scale || (q.elite ? 1.24 : 1)
        a.scale.setScalar(size)
        if (q.down > 0) a.scale.y = q.down > 0.35 ? 0.2 : 1 - q.down * 2.2
        a.position.y = q.hit > 0 || q.flash > 0 ? 0.13 : 0
        a.userData.animate(
          time,
          q.walk || 0,
          hero
            ? p.swing > 0
              ? clamp(1 - p.swing / 0.235, 0, 1)
              : 0
            : q.wind > 0
              ? 1 - q.wind / q.duration
              : 0,
          hero && ascent ? 1 : q.grounded ? 0 : q.vy > 0 ? 1 : -1,
          hero && p.boring > 0 ? p.borePitch : undefined,
          hero && this.aimBomb,
          hero ? Math.sin((this.toss / 0.31) * Math.PI) : 0,
        )
        if (hero) a.userData.wield(this.armed ?? 'katana', this.signature)
        else {
          a.userData.armor?.(q.armor || 0)
          a.userData.under?.(!!q.under)
          a.userData.hide?.(!!q.hide)
        }
        if (hero) {
          if (ascent) g.wind ??= risingWind(g)
          g.wind?.(ascent)
          if (ascent) {
            a.visible = true
            a.rotation.z = 0
            g.marker.visible = g.blob.visible = false
            if (g.held) g.held.visible = false
            for (const shard of g.shards) shard.visible = false
            continue
          }
        }
        const ground = this.w.land.surface(q.x, q.z, q.y + 0.13)
        const t = this.w.land
        const gx = t.sample(q.x - 0.09, ground, q.z) - t.sample(q.x + 0.09, ground, q.z)
        const gz = t.sample(q.x, ground, q.z - 0.09) - t.sample(q.x, ground, q.z + 0.09)
        const gy = t.sample(q.x, ground - 0.09, q.z) - t.sample(q.x, ground + 0.09, q.z)
        const n = new T.Vector3(gx, Math.max(0.035, gy), gz).normalize()
        g.blob.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n)
        g.blob.position.y = ground + 0.024 - g.position.y
        g.blob.visible = ground > (t.bottom ?? -80) && q.y - ground < 10
        if (hero) {
          if (this.aimBomb && !g.held) {
            g.held = litBomb(a.userData.arm)
            g.held.position.set(-0.28, -0.47, 0.12)
            g.held.rotation.z = 2.14
          }
          if (g.held) {
            g.held.visible = !!this.aimBomb
            if (g.held.visible) g.held.flicker(time)
          }
          for (let j = 0; j < 3; j++) {
            const a = time * 2.95 + j * 2.094
            g.shards[j].visible = p.shards > j
            g.shards[j].position.set(
              Math.sin(a) * 0.97,
              0.86 + 0.16 * Math.sin(a * 2.4),
              Math.cos(a) * 0.97,
            )
            g.shards[j].rotation.set(0.3, a * 1.7, 0.35)
          }
          g.marker.quaternion.copy(g.blob.quaternion)
          g.marker.position.y = ground + 0.036 - g.position.y
          g.marker.visible = !p.grounded && ground > (t.bottom ?? -80)
          a.rotation.z = p.dash ? -0.21 : 0
          a.visible = p.inv <= 0 || p.inv > 0.4 || Math.sin(time * 45) > -0.52
        } else {
          a.rotation.x = q.flight ? (q.flight.t - 0.56) * 16 : q.rush || q.dash ? 0.34 : 0
          a.rotation.z = q.doze > 0 ? 0.5 + 0.06 * Math.sin(time * 2) : q.stun > 0.4 && !q.flight ? 0.12 * Math.sin(time * 16) : 0
          if (q.jump) a.rotation.x = -0.3 + 0.5 * q.jump.t
          g.chill.visible = q.frost > 0
          if (q.under) g.blob.visible = false
          if (q.flight) a.position.y = 0.72
          const charging = q.wind > 0 && q.front && !q.flight
          const charge = charging ? clamp(1 - q.wind / q.duration, 0.001, 1) : 0
          a.userData.alert(q.front && !q.flight, charge)
          if (g.charge) {
            g.chargeLight.visible = g.charge.visible = !!charging
            if (charging) {
              g.charge.position.set(0.55 * Math.sin(q.ang), 0.56, 0.55 * Math.cos(q.ang))
              g.chargeLight.position.copy(g.charge.position)
              g.chargeLight.scale.setScalar(0.5 + 1.4 * charge)
              g.charge.scale.setScalar(0.048 + 0.21 * charge)
              g.charge.rotation.set(0, time * 8, time * 4)
            }
          }
          g.warning.visible = g.warnGlow.visible = !!charging && !g.charge && !q.lane
          if (g.lane) {
            g.lane.visible = !!charging && !!q.lane
            if (g.lane.visible) {
              g.lane.rotation.set(-Math.PI / 2, 0, q.ang)
              g.lane.scale.set(2 * q.girth + 1, q.lane, 1)
              g.lane.position.set((Math.sin(q.ang) * q.lane) / 2, 0.1, (Math.cos(q.ang) * q.lane) / 2)
              g.lane.material.opacity = 0.16 + 0.34 * charge
            }
          }
          if (g.warning.visible) {
            groundWarning(g.warning, q.radius, g.position, t)
            groundWarning(g.warnGlow, q.radius * charge, g.position, t)
            g.warnGlow.material.opacity = 0.13 + 0.23 * charge
            g.warning.material.color.setHex(charge > 0.77 ? 0xffdf6f : 0xff4837)
          }
        }
      } else if (g.bomb) {
        g.bomb.rotation.set(-0.17 + (q.life - 1.4) * 4, 0.5 * time, 0.38, 'ZXY')
        g.bomb.flicker(time)
      } else if (g.shot) {
        g.rotation.set(-Math.atan2(q.vy, Math.hypot(q.vx, q.vz)), Math.atan2(q.vx, q.vz), q.look === 'gale' || q.look === 'bone' ? time * 14 : 0, 'YXZ')
      } else if (g.item && isProp(q.kind)) {
        const float = q.kind === 'relic' || q.kind === 'star' || q.kind === 'key'
        g.item.rotation.y = float ? time * 1.4 : q.kind === 'kodama' ? Math.sin(time * 1.6 + q.x) * 0.7 - this.w.yaw : 0
        g.item.position.y = float && !q.deep ? 0.12 + 0.09 * Math.sin(time * 2.4 + q.x) : 0
        if (q.kind === 'kodama') g.item.rotation.z = 0.24 * Math.sin(time * 5 + q.z) * Math.max(0, Math.sin(time * 0.9 + q.x))
        if (g.item.flame) {
          const lit = q.lit > 0
          g.item.flame.visible = g.item.core.visible = lit
          if (lit) g.item.flame.scale.setScalar((q.lit < 2.5 ? 1.2 + 0.6 * Math.abs(Math.sin(time * 14)) : 2.5) + 0.2 * Math.sin(time * 13))
        }
      } else if (g.item) {
        const jade = q.kind === 'jade'
        if (g.item.seal) g.item.seal.visible = !!(q.curse || q.sealed || (q.lock && !(this.w.sites?.[q.site] & 2)))
        if (q.kind === 'arm') {
          g.item.rotation.y = time * 1.1
          g.item.position.y = 0.2 + 0.12 * Math.sin(time * 2)
          continue
        }
        g.item.rotation.x = jade ? -0.22 : 0
        g.item.rotation.y = (jade ? -this.w.yaw : 0) + (jade ? Math.sin(time * 2 + q.z) * 0.66 : 0.2)
        g.item.position.y = jade ? 1 + Math.sin(time * 3 + q.z) * 0.15 : 0.04
      }
    }
    this.stage(dt, time, marks)
    this.portal.visible = this.portalRing.visible = open
    this.flame.color.setHex(open ? 0x3fffca : 0xff6819)
    this.flame.intensity = 16 + Math.sin(time * 6)
    this.dust.position.set(p.x + Math.sin(time * 0.4) * 1.4, p.y + Math.sin(time * 0.7) * 0.6, p.z)
    this.monuments?.update(time, this.w)
    this.vista?.update(time)
    this.props?.update(time, this.w)
    for (const v of this.vaults.values()) v.fittings.update(time, this.w, dt, this.camera, this.inside, C(horizon(this.biome)))
    flicker(this.torchlight, time, this.inside)
    this.green?.userData.updateStream?.(p.x, p.z)
    this.lamp.position.set(p.x, p.y + 1.78, p.z + 0.12)
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]
      f.t += dt
      if (f.t >= f.life) {
        cleanup(f.obj)
        this.fx.splice(i, 1)
      } else f.run(f.obj, f.t, f.t / f.life)
    }

    const w = this.w,
      land = w.land
    this.sun.target.position.set(p.x, p.y, p.z)
    this.sun.position.set(p.x - 28, p.y + 52, p.z + 24)
    const changed = land.dirty.size + (land.vaults || []).reduce((n, v) => n + v.dirty.size, 0)
    if (this.terrain.group.visible) this.terrain.update(p.x, p.y, p.z)
    for (const v of this.vaults.values()) v.scape.update(p.x, p.y, p.z)
    if (land.get(p.x, p.y + 2, p.z)) this.lamp.position.y = p.y + 1.1
    this.shake *= Math.exp(-dt * 15)
    if (ascent || this.shake < 0.00005) this.shake = 0
    const a = w.yaw
    this.diveTime = w.diving ? 0.24 : Math.max(0, this.diveTime - dt)
    if (ascent || w.looking) this.diveTime = 0
    const diving = this.diveTime > 0
    const rise = !p.grounded && p.vy > 1 && w.pitch > 0.15 && !w.looking ? 0.14 : 0
    const target = ascent ? 0.18 : diving ? 1.02 : p.vy < -14 && !w.looking ? 0.97 : w.pitch + rise
    this.pitchSmooth += (target - this.pitchSmooth) * (1 - Math.exp(-dt * (w.looking ? 24 : 9)))
    this.shoulder += ((this.aimBomb ? 1 : 0) - this.shoulder) * (1 - Math.exp(-dt * 17))
    if (this.title || !dt || this.shoulder < 0.001) this.shoulder = 0
    let closeFight = 0
    if (!this.title && !ascent && !diving && !p.boring && !this.aimBomb && !w.looking) {
      for (const e of enemies)
        if (e.front && e.hp > 0 && !e.flight) {
          const d = dist(e, p)
          closeFight = Math.max(closeFight, clamp((5 - d) / 3, 0, 1))
        }
      closeFight *= clamp(1 - Math.abs(w.pitch - 0.312) * 1.6, 0, 1)
    }
    this.duel += (closeFight - this.duel) * (1 - Math.exp(-dt * (closeFight > this.duel ? 8 : 5)))
    if (this.title || this.duel < 0.001) this.duel = 0
    // Dynamic sprint FOV kick makes Gale-Run across 4km×6km feel thrilling!
    const baseFov = Math.min(77, 56 + Math.max(0, 1 - innerWidth / innerHeight) * 38)
    const targetFov = baseFov + (p.sprint || 0) * 14
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = targetFov
      this.camera.updateProjectionMatrix()
    }
    const shoulder = this.shoulder,
      angle = 0.325 * shoulder
    const b = clamp(
      (dt || ascent ? this.pitchSmooth : w.pitch) + (ascent || diving ? 0 : this.lean) + 0.34 * shoulder + 0.5 * this.duel * (1 - shoulder),
      -1.45,
      1.48,
    )
    const ux = -Math.sin(a) * Math.cos(b) * Math.cos(angle) + Math.cos(a) * Math.sin(angle),
      uy = Math.sin(b) * Math.cos(angle),
      uz = Math.cos(a) * Math.cos(b) * Math.cos(angle) + Math.sin(a) * Math.sin(angle)
    this.focusY = dt && !ascent ? p.y + clamp((this.focusY - p.y) * Math.exp(-dt * 19), -0.35, 0.35) : p.y
    const x = p.x,
      y = this.focusY + (this.title ? 4.8 : 1.02),
      z = p.z
    const title = !!this.title
    const portrait = innerWidth / innerHeight < 0.955
    let d = title ? (portrait ? 16 : 14) : this.distance + (p.sprint || 0) * (crypt ? 0.6 : 2.2) + this.duel * 1.5
    // Halls are roomy: swing the camera in front of a wall instead of
    // cutting it open. Narrow tunnels still use the section view.
    let wall = false
    if (crypt) {
      const big = this.w.enemies.some((e) => e.girth && e.hp > 0)
      const want = this.distance + (big ? 3.2 : 1.1) + this.duel * 1.2
      const q = ray(land, p.x, p.y + 1.02, p.z, ux, uy, uz, want + 0.4)
      wall = !!q && q.dist < 2.1
      const room = wall ? this.distance : q ? Math.min(want, q.dist - 0.34) : want
      this.arm = !dt || !this.arm || room < this.arm ? room : this.arm + (room - this.arm) * (1 - Math.exp(-dt * 5))
      d = this.arm
    }
    if (title && !portrait)
      this.camera.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.14, 0, innerWidth, innerHeight)
    else if (this.camera.view?.enabled) this.camera.clearViewOffset()
    if (title) this.entities.get(p).body.rotation.y = Math.PI - a + 0.1 * Math.sin(time * 0.45)
    else if (!dt) this.entities.get(p).body.rotation.y = p.ang
    const shake = this.shake * (rand() - 0.5)
    this.camera.position.set(x + ux * d + shake, y + uy * d + shake, z + uz * d)
    const look =
      b -
      (title ? (portrait ? 0.08 : 0.14) : 0.098 + 0.049 * shoulder + 0.063 * this.duel * (1 - shoulder))
    this.camera.rotation.set(-look, -a, 0, 'YXZ')
    if (shoulder) {
      this.camera.rotateY(0.168 * shoulder)
      this.camera.rotateZ(clamp(Math.atan(Math.tan(look) * Math.sin(0.168 * shoulder)), -0.154, 0.154))
    }
    this.camera.updateMatrixWorld()
    const hit = ray(land, p.x, p.y + 0.92, p.z, ux, uy, uz, d + 0.18)
    const roof = ray(land, p.x, p.y + 0.89, p.z, 0, 1, 0, 5.5)
    const surfH = land.macroInfo ? land.macroInfo(p.x, p.z).h : p.y
    const underground = crypt || !!(roof && p.y < surfH - 2.2)
    this.close = !!hit
    this.dark = crypt || this.inside ? 0 : underground ? clamp((surfH - 2.0 - p.y) / 8, 0.3, 1) : 0
    this.flow(dt, p, underground)
    // Move the section behind the whole silhouette while travelling through
    // solid rock. Leave the actual terrain and its collision field intact.
    this.lens.value = crypt ? (wall ? d - 0.58 : 0) : ascent && (hit || roof || p.y < surfH - 0.05) ? d + 1.32 : hit || roof ? d - 0.58 : 0
    this.scene.userData.cutDepth = this.lens.value
    this.section(this.camera, this.lens.value, changed, p)
    this.cameraDistance = d
    this.entities.get(p).visible = true
    for (const e of enemies) {
      const g = this.entities.get(e)
      if (!g) continue
      if (!g.visible || e.front || e.flight || e.girth) {
        g.occluding = false
        continue
      }
      const dx = e.x - x,
        dy = e.y + (e.kind === 'boss' ? 1.12 : 0.78) - y,
        dz = e.z - z
      const along = dx * ux + dy * uy + dz * uz
      const radius = (e.kind === 'boss' ? 1.65 : 1.06) + (g.occluding ? 0.18 : 0)
      const behind = dz * Math.cos(a) - dx * Math.sin(a) > 0.15
      g.occluding =
        (behind && Math.hypot(dx, dz) < (g.occluding ? 3.9 : 3.6)) ||
        (along > 0.24 &&
          along < d + radius &&
          Math.hypot(dx - ux * along, dy - uy * along, dz - uz * along) < radius)
      if (g.occluding) g.visible = false
    }
    if (gate) this.torii.position.set(gate.x, gate.y, gate.z)
    this.torii.visible = !!gate && !crypt
    this.flame.visible = !!gate
    daylight(this, look)
    this.renderer.render(this.scene, this.camera)
  }
}
