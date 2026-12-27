import { SoftwareView } from './software.js'
import * as T from 'three'
import { actor } from './actors.js'
import { loc, zone, dist, TAU, clamp, yaw } from './core.js'

const C = (c) => new T.Color(c),
  rand = Math.random
const palettes = [
  [0x273e54, 0x673842, 0x986045, 0x188177, 0x031633, 0x55dfff],
  [0x48303d, 0x8c413b, 0xd77343, 0xbb4931, 0x300e29, 0xff9842],
  [0x413359, 0x704462, 0xad6687, 0x75489b, 0x200d36, 0xe775ff],
  [0x345268, 0x50607a, 0x7894a4, 0x63aac1, 0x061934, 0x67f6f9],
]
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
function cleanup(obj) {
  obj.traverse((a) => {
    if (a.isInstancedMesh) a.dispose()
    if (a.userData.dispose) {
      a.geometry.dispose()
      a.material.dispose()
    }
    if (a.isSprite) a.material.dispose()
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
function treasure(root, kind) {
  const g = new T.Group()
  root.add(g)
  if (kind === 'chest') {
    mesh(g, geos.cube, mat(0x9c3217), 0, 0.39, 0, 1.09, 0.73, 0.76)
    for (let y of [0.14, 0.48, 0.74]) mesh(g, geos.box, mat(0xffab26), 0, y, 0, 1.16, 0.085, 0.81)
    for (let x of [-0.4, 0.4]) mesh(g, geos.box, mat(0xffb332), x, 0.4, 0, 0.102, 0.81, 0.813)
    mesh(g, geos.box, mat(0xffdf71, false), 0, 0.47, 0.42, 0.23, 0.24, 0.06)
    mesh(g, geos.box, mat(0x392438), 0, 0.47, 0.46, 0.075, 0.114, 0.025)
    glow(g, 0xffb227, 0, 0.73, 0.05, 2, 0.45)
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
        yaw,
        s > 0 ? 1.57 : 0,
      )
    glow(g, 0xff2058, 0, 0.32, 0, 1.4, 0.51)
  }
  return g
}
// Everything attached to a rock shares its tile index. Digging hides just those instances.
function terrain(scene, w) {
  const colors = palettes[zone(w.d)],
    data = {},
    tmp = new T.Object3D()
  let id = -1,
    cell = 0
  function add(k, c, x, y, z, a, b = a, d = a, rx = 0, ry = 0, rz = 0) {
    tmp.position.set(x, y, z)
    tmp.rotation.set(rx, ry, rz)
    tmp.scale.set(a, b, d)
    tmp.updateMatrix()
    ;(data[k] ??= []).push([tmp.matrix.clone(), C(c), id, cell])
  }
  const group = new T.Group()
  scene.add(group)
  let seed = w.seed
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const tint = (hex, amp = 0.23) => C(hex).multiplyScalar(1 - amp + 2 * amp * r())
  const halos = new Map()
  for (let i = 0; i < w.tiles.length; i++) {
    const { x, z } = loc(i),
      k = w.tiles[i]
    id = -1
    cell = i
    add('cube', tint(colors[0], 0.15), x, -0.36, z, 2.02, 0.72, 2.02)
    for (let j = 0; j < 3; j++) {
      const s = 0.045 + r() * 0.11
      add(
        'gem',
        tint(r() < 0.6 ? colors[0] : 0x7e7371, 0.4),
        x + r() * 1.8 - 0.9,
        0.012,
        z + r() * 1.8 - 0.9,
        s,
        s * 0.5,
        s * 0.73,
        0,
        5 * r(),
      )
    }
    id = i
    const h = k === 5 ? 1.9 + r() * 1.6 : 1.04 + r() * 0.28
    const stone = k === 5,
      top = stone ? 0x3f4b5f : colors[2],
      side = stone ? 0x272f48 : colors[1]
    if (!k) continue
    add('ao', 0, x, 0.012, z, 3.6, 3.6, 1, -Math.PI / 2)
    add('cube', tint(side), x, h * 0.36, z, 1.99, h * 0.84, 1.99)
    add('cube', tint(top), x, h * 0.835, z, 2, h * 0.37, 2)
    for (let j = 0; j < 5; j++) {
      const s = r() * 0.2 + 0.08
      add(
        'gem',
        tint(r() < 0.55 ? side : top, 0.45),
        x + r() * 1.56 - 0.78,
        h * 1.01,
        z + r() * 1.56 - 0.78,
        s * 1.18,
        s * 0.52,
        s,
        0.2,
        r() * 5,
      )
    }
    for (let j = 0; j < 2; j++) {
      const a = r() * 1.52 - 0.76,
        b = 0.29 + r() * 0.4
      add('cube', tint(side, 0.45), x + a, b, z + 0.98, r() * 0.4 + 0.2, 0.11 + r() * 0.21, 0.085)
      add('cube', tint(side, 0.45), x + 0.98, b, z + a, 0.085, 0.11 + r() * 0.21, r() * 0.4 + 0.2)
    }
    if ((k === 1 && r() < 0.35) || stone) {
      for (let j = 0; j < 5; j++)
        add(
          'gem',
          tint(colors[3], 0.45),
          x + r() * 1.2 - 0.6,
          h + 0.02,
          z + r() * 1.2 - 0.6,
          0.51,
          0.1 + r() * 0.18,
          0.41,
          0.11,
          r() * 4,
        )
      for (let j = 0; j < 5; j++)
        add(
          'spike',
          tint(colors[3], 0.6),
          x + r() - 0.5,
          h + 0.19,
          z + r() - 0.5,
          0.08,
          r() * 0.38 + 0.21,
          0.1,
          0.5,
          r() * 6,
          0.49,
        )
    }
    if (k === 2)
      for (let j = 0; j < 8; j++) {
        const s = r() * 0.13 + 0.13
        add(
          'cube',
          tint(0xffb213, 0.5),
          x + r() * 1.1 - 0.55,
          h + 0.05,
          z + r() * 1.1 - 0.55,
          s * 1.6,
          s * 1.5,
          s,
          0.37,
          r() * 5,
          0.42,
        )
        add('gem', 0xffbc1c, x + r() * 1.5 - 0.75, 0.52 + r() * 0.48, z + 0.985, s, s, 0.13)
      }
    if (k === 3 || k === 4 || (stone && r() < 0.46)) {
      const ruby = k === 4
      for (let j = -1; j <= 1; j++) {
        const cx = x + j * 0.32,
          cy = h + 0.27,
          cz = z + (j ? 0.06 : -0.1),
          b = j ? 0.63 : 0.99
        const tint1 = ruby ? 0xff3825 : zone(w.d) === 2 ? 0xbe64ff : 0x00c9ea,
          tilt = -j * 0.54
        add('shaft', tint1, cx, cy, cz, 0.22, b, 0.22, 0, 0, tilt)
        add(
          'spike',
          ruby ? 0xffa337 : 0x7bffff,
          cx - 0.62 * b * Math.sin(tilt),
          cy + 0.62 * b * Math.cos(tilt),
          cz,
          0.225,
          0.31 * b,
          0.225,
          0,
          0,
          tilt,
        )
      }
      halos.set(i, glow(group, ruby ? 0xff3300 : 0x00e5ff, x, h + 0.72, z, 4.2, 0.83))
    }
  }
  const batches = []
  for (const [k, list] of Object.entries(data)) {
    const mesh = new T.InstancedMesh(
      k === 'ao' ? geos.plane : geos[k],
      k === 'ao' ? geos.shadow : mat(0xffffff),
      list.length,
    )
    mesh.frustumCulled = false
    batches.push({ mesh, list })
    group.add(mesh)
  }
  // Cull cells before uploading the instance attributes. This avoids drawing the
  // small facets of every distant rock on phones. No allocation in steady state.
  const centres = w.tiles.map((_, i) => loc(i))
  let cache = ''
  return (cx, cz, camera, dirty) => {
    const a = Math.round(cx / 2),
      b = Math.round(cz / 2),
      f = camera.fov,
      ratio = camera.aspect
    const key = a + ',' + b + ',' + f + ',' + ratio
    if (!dirty && key === cache) return
    cache = key
    const dx = Math.cos(yaw),
      dz = Math.sin(yaw),
      size = (camera.position.y / 0.76) * Math.tan((f * Math.PI) / 360)
    const visible = centres.map(({ x, z }) => {
      const v = (x - a * 2) * dz + (z - b * 2) * dx,
        u = (x - a * 2) * dx - (z - b * 2) * dz
      const h = size - 0.65 * v * Math.tan((f * Math.PI) / 360)
      return Math.abs(u) < h * ratio + 5 && Math.abs(v * 0.76) < h + 5
    })
    for (const [i, sprite] of halos) sprite.visible = visible[i] && w.tiles[i] !== 0
    for (const { mesh, list } of batches) {
      let n = 0
      for (const [m, c, i, j] of list)
        if (visible[j] && (i < 0 || w.tiles[i])) {
          mesh.setMatrixAt(n, m)
          mesh.setColorAt(n, c)
          n++
        }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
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
    this.camera = new T.PerspectiveCamera(40, 1, 0.1, 80)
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
      spike: new T.ConeGeometry(1, 1, 5),
      shaft: new T.CylinderGeometry(1, 1, 1, 5),
      gem: new T.IcosahedronGeometry(1),
      box: new T.BoxGeometry(),
    })
    this.resize()
  }
  resize() {
    const a = innerWidth / innerHeight
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(1850000 / (innerWidth * innerHeight))),
    )
    this.renderer.setSize(innerWidth, innerHeight, false)
    this.camera.aspect = a
    this.distance = clamp(28 / (1 + a * 0.53), 15, 24)
    this.camera.fov =
      a < 0.72 ? Math.min(70, (2 * Math.atan(5.4 / (this.distance * a)) * 180) / Math.PI) : 40
    this.camera.updateProjectionMatrix()
  }
  setup(w) {
    if (this.scene) cleanup(this.scene)
    this.w = w
    this.entities = new Map()
    this.fx = []
    this.shake = 0
    const sc = (this.scene = new T.Scene()),
      palette = palettes[zone(w.d)]
    sc.background = C(palette[4])
    sc.fog = new T.Fog(palette[4], this.distance - 3, this.distance + 13)
    sc.add(new T.HemisphereLight(0xfff1eb, 0xb28ed4, 1.03))
    const sun = new T.DirectionalLight(0xffe1a7, 1.92)
    sun.position.set(-6, 9, 4)
    sc.add(sun)
    const rim = new T.DirectionalLight(palette[5], 2.32)
    rim.position.set(3, 4, -6)
    sc.add(rim)
    this.lamp = new T.PointLight(0xffb453, 21, 8, 1.7)
    sc.add(this.lamp)
    this.terrain = terrain(sc, w)
    this.torii = shrine(sc)
    this.torii.position.set(w.gate.x, 0, w.gate.z)
    this.torii.rotation.y = yaw
    this.portal = glow(this.torii, 0x00ffce, 0, 1, 0, 3, 1)
    this.portalRing = ring(this.torii, 1.48, 0x40ffda, 1, 0.095)
    this.portalRing.position.y = 0.25
    this.flame = new T.PointLight(0xff6819, 12, 5, 1.55)
    this.flame.position.set(0, 1.6, 0.71)
    this.torii.add(this.flame)
    this.cx = w.p.x
    this.cz = w.p.z
    const geo = new T.BufferGeometry(),
      pos = []
    for (let i = 0; i < 420; i++) pos.push(rand() * 44 - 22, rand() * 3, rand() * 44 - 22)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    this.dust = new T.Points(
      geo,
      new T.PointsMaterial({ size: 0.052, color: 0xffbd47, transparent: true, opacity: 0.82 }),
    )
    this.dust.userData.dispose = true
    sc.add(this.dust)
  }
  add(q) {
    const g = new T.Group(),
      hero = q === this.w.p,
      kind = hero ? 'ninja' : q.kind
    this.scene.add(g)
    this.entities.set(q, g)
    if (q.vx != null) {
      const c = q.friendly ? 0x7eeaff : 0xf536fe
      mesh(g, geos.gem, mat(c, false), 0, 0.62, 0, 0.22)
      glow(g, c, 0, 0.62, 0, 1.44)
    } else if (q.hp != null) {
      const a = (g.body = actor(kind))
      g.add(a)
      shadow(g, kind === 'boss' ? 2.6 : 1.88)
      if (hero) g.marker = ring(g, 0.88, 0xffdb75, 0.91, 0.046)
      else {
        g.warning = ring(g, 1, 0xff3928, 1, 0.066)
        g.warnGlow = mesh(
          g,
          new T.CircleGeometry(1, 40),
          new T.MeshBasicMaterial({
            color: 0xfe351b,
            transparent: true,
            opacity: 0.33,
            depthWrite: false,
            side: T.DoubleSide,
          }),
          0,
          0.03,
          0,
        )
        g.warnGlow.rotation.x = -Math.PI / 2
        g.warnGlow.userData.dispose = true
        if (q.elite) ring(g, 0.94, 0xb96cff, 0.75, 0.076)
      }
    } else {
      shadow(g, 1.55)
      g.item = treasure(g, q.kind)
      if (q.kind === 'jade') g.item.rotation.order = 'YXZ'
      if (q.kind === 'jade') ring(g, 0.65, 0xffdf43, 0.8, 0.04)
    }
    return g
  }
  project(q, height = 1.72) {
    const v = zero.set(q.x, height, q.z).project(this.camera)
    return [(v.x + 1) * innerWidth * 0.5, (1 - v.y) * innerHeight * 0.5]
  }
  effect(name, q, v, i) {
    const x = q.x,
      z = q.z
    const add = (obj, life, run) => {
      this.fx.push({ obj, life, t: 0, run })
      obj.position.set(x, 0.06, z)
    }
    const burst = (n, c, power = 1) => {
      for (let j = 0; j < n; j++) {
        const a = rand() * TAU,
          sp = (1 + rand() * 3) * power,
          u = Math.sin(a) * sp,
          b = Math.cos(a) * sp,
          h = rand() * 5 + 2
        const bit = mesh(this.scene, geos.box, mat(c, false))
        add(bit, 0.24 + rand() * 0.29, (o, t, k) => {
          o.position.set(x + u * t, 0.4 + t * h - t * t * 14, z + b * t)
          o.rotation.set(k * 7, a, k * 4)
          o.scale.setScalar((1 - k) * 0.18 * power)
        })
      }
    }
    if (name === 'dig') {
      this.dirty = true
      burst(10, [0, 0xb57548, 0xffd150, 0x51fefe, 0xff5c1e][v])
      this.shake = 0.055
    }
    if (name === 'slash') {
      const a = q.ang,
        sign = q.combo === 2 ? -1 : 1,
        r = i + (v ? 0.55 : 0)
      for (let h = 0; h < 2; h++) {
        const geo = new T.RingGeometry(0.91 - h * 0.066, 1 - h * 0.058, 48, 1, -1.44, v ? TAU : 2.88)
        const m = new T.MeshBasicMaterial({
          color: h ? 0xffb12a : 0xfff7ce,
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
          o.position.y = 0.69 + h * 0.1
          o.material.opacity = 1 - k * k
        })
      }
    }
    if (name === 'hit' || name === 'kill')
      burst(name === 'kill' ? 18 : 5, name === 'kill' ? 0xff9239 : 0xffeca8)
    if (name === 'take' || name === 'gate') burst(20, 0xffcf36)
    if (name === 'hurt') this.shake = 0.24
    if (name === 'dash') burst(12, 0xbdf2ff)
    if (['spell', 'smash', 'blast', 'link'].includes(name)) {
      const c = name === 'spell' || name === 'link' ? 0x61faff : 0xff5d13
      if (name === 'link') {
        const bolt = mesh(this.scene, geos.box, mat(c, false))
        add(bolt, 0.16, (o, t, k) => {
          o.position.set((x + v.x) / 2, 0.8, (z + v.z) / 2)
          o.rotation.y = Math.atan2(v.x - x, v.z - z)
          o.scale.set(0.11 * (1 - k), 0.11 * (1 - k), Math.hypot(v.x - x, v.z - z))
        })
      } else {
        this.shake = name === 'spell' ? 0.22 : 0.1
        burst(14, c, 1.65)
        for (let j = 0; j < 3; j++) {
          const circle = ring(this.scene, 1, c, 1, 0.09 - j * 0.02)
          add(circle, 0.32 + j * 0.07, (o, t, k) => {
            o.position.y = 0.09 + j * k * 0.54
            o.scale.setScalar((name === 'spell' ? 6.8 : v || 4.8) * Math.sqrt(k))
            o.material.opacity = 1 - k
          })
        }
      }
    }
  }
  draw(dt) {
    const { p, gate, enemies, drops, shots, time, open } = this.w
    const live = new Set([p, ...enemies, ...drops, ...shots])
    for (const [q, g] of this.entities)
      if (!live.has(q)) {
        cleanup(g)
        this.entities.delete(q)
      }
    for (const q of live) {
      const g = this.entities.get(q) || this.add(q)
      g.visible = dist(q, p) < 18
      if (!g.visible) continue
      g.position.set(q.x, 0, q.z)
      if (g.body) {
        const a = g.body,
          hero = q === p
        const delta = (q.dash ? q.dir : q.ang) - a.rotation.y
        a.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * (hero && p.swing > 0 ? 1 : clamp(dt * 24, 0, 1))
        const size = hero ? 1.19 : q.elite ? 1.17 : 1
        a.scale.setScalar(size)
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
        )
        if (hero) {
          a.rotation.z = p.dash ? -0.21 : 0
          a.visible = p.inv <= 0 || p.inv > 0.4 || Math.sin(time * 45) > -0.52
        } else {
          g.warning.visible = g.warnGlow.visible = q.wind > 0
          if (q.wind > 0) {
            g.warning.scale.setScalar(q.radius)
            g.warnGlow.scale.setScalar(q.radius * (1 - q.wind / q.duration))
          }
        }
      } else if (g.item) {
        const jade = q.kind === 'jade'
        g.item.rotation.x = jade ? -0.72 : 0
        g.item.rotation.y = yaw + (jade ? Math.sin(time * 2 + q.z) * 0.66 : 0.2)
        g.item.position.y = jade ? 1 + Math.sin(time * 3 + q.z) * 0.15 : 0.04
      }
    }
    this.portal.visible = this.portalRing.visible = open
    this.flame.color.setHex(open ? 0x3fffca : 0xff6819)
    this.flame.intensity = 14 + Math.sin(time * 6)
    this.dust.position.y = Math.sin(time) * 0.2
    this.dust.position.x = Math.sin(time * 0.5) * 0.45
    this.lamp.position.set(p.x, 0.0 + 3.1, p.z + 1.1)
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]
      f.t += dt
      if (f.t >= f.life) {
        cleanup(f.obj)
        this.fx.splice(i, 1)
      } else f.run(f.obj, f.t, f.t / f.life)
    }
    const k = 1 - Math.exp(-dt * 11)
    this.cx += (p.x - this.cx) * k
    this.cz += (p.z - this.cz) * k
    const x = this.cx + (rand() - 0.5) * this.shake,
      z = this.cz + (rand() - 0.5) * this.shake,
      d = this.distance
    this.shake *= Math.exp(-dt * 17)
    this.camera.position.set(x + Math.sin(yaw) * d * 0.65, d * 0.76 + 0.7, z + Math.cos(yaw) * d * 0.65)
    this.camera.lookAt(x, 0.7, z)
    this.scene.fog.near = d - 3
    this.scene.fog.far = d + 12
    this.terrain(x, z, this.camera, this.dirty)
    this.dirty = false
    // Keep the player visible when passing behind the gate.
    const offset = (p.x - gate.x) * Math.sin(yaw) + (p.z - gate.z) * Math.cos(yaw)
    this.torii.scale.y =
      1 - 0.75 * clamp((3 - dist(p, gate)) * 1.7, 0, 1) * clamp((0.61 - offset) * 2, 0, 1)
    this.renderer.render(this.scene, this.camera)
  }
}
