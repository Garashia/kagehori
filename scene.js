import { landscape } from './land.js?v=3'
import { garden } from './garden.js?v=3'
import { ray } from './motion.js?v=3'
import { sky, horizon } from './sky.js?v=3'
import { SoftwareView } from './software.js?v=3'
import * as T from 'three'
import { actor } from './actors.js?v=3'
import { zone, dist, TAU, clamp } from './core.js?v=3'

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
        0,
        s > 0 ? 1.57 : 0,
      )
    glow(g, 0xff2058, 0, 0.32, 0, 1.4, 0.51)
  }
  return g
}

function daylight(view, angle) {
  const { w, scene: sc, camera, biome } = view
  const cave = clamp((-w.p.y - 1) / 5, 0, 1)
  const fog = C(horizon(biome)).lerp(C(palettes[biome][4]), cave)
  sc.fog.color.copy(fog)
  sc.fog.near = 16 - 10 * cave
  sc.fog.far = 49 - 28 * cave
  view.ambient.intensity = 1.77 - 0.82 * cave
  view.sun.intensity = 2.14 - 1.21 * cave
  view.lamp.intensity = 2 + 13 * cave
  view.rim.intensity = 0.78 + 0.55 * cave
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
    this.camera = new T.PerspectiveCamera(58, 1, 0.055, 110)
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

    this.distance = a < 0.8 ? 5.4 : 5.15
    this.camera.fov = Math.min(77, 56 + Math.max(0, 1 - a) * 38)
    this.camera.updateProjectionMatrix()
    this.canvas.width = Math.round(clamp(a * 512, 180, 1440))
    this.canvas.height = 512
    this.skyKey = ''
  }
  setup(w) {
    if (this.scene) {
      this.terrain.dispose()
      this.sun.shadow.dispose()
      cleanup(this.scene)
    }
    this.w = w
    this.entities = new Map()
    this.fx = []
    this.shake = 0
    this.biome = zone(w.d)
    this.sky = sky(this.biome)
    this.skyKey = ''
    const sc = (this.scene = new T.Scene())
    sc.fog = new T.Fog(0xffe9cc, 16, 49)
    this.ambient = new T.HemisphereLight(0xfff4e7, 0x8a99cb, 1.56)
    sc.add(this.ambient)
    this.sun = new T.DirectionalLight(0xffe3b0, 2.12)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    Object.assign(this.sun.shadow.camera, {
      left: -16,
      right: 16,
      top: 16,
      bottom: -16,
      near: 0.5,
      far: 62,
    })
    this.sun.shadow.normalBias = 0.032
    this.sun.shadow.bias = -0.00032
    sc.add(this.sun, this.sun.target)
    this.rim = new T.DirectionalLight(0x83ddff, 0.86)
    this.rim.position.set(3, 6, -7)
    sc.add(this.rim)
    this.lamp = new T.PointLight(0xffc589, 12, 9, 1.52)
    sc.add(this.lamp)
    this.terrain = landscape(w, w.land)
    sc.add(this.terrain.group)
    this.terrain.group.children.forEach((c) => {
      c.castShadow = true
    })
    this.green = garden(w)
    sc.add(this.green)
    this.torii = shrine(sc)
    this.torii.position.set(w.gate.x, w.gate.y, w.gate.z)
    this.torii.scale.setScalar(1.89)
    this.torii.traverse((o) => {
      if (o.isMesh) o.castShadow = true
    })
    this.portal = glow(this.torii, 0x00ffce, 0, 1, 0, 3, 1)
    this.portalRing = ring(this.torii, 1.48, 0x40ffda, 1, 0.095)
    this.portalRing.position.y = 0.25
    this.flame = new T.PointLight(0xff6819, 12, 5, 1.55)
    this.flame.position.set(0, 1.6, 0.71)
    this.torii.add(this.flame)
    this.cameraDistance = this.distance
    this.tilt = 0
    this.diveTime = 0
    this.air = 0
    this.rocks = new T.Group()
    sc.add(this.rocks)
    for (const h of w.land.holes) {
      for (let j = 0; j < 3; j++) {
        const t = j * 2.1 + h[0],
          x = Math.round(h[0] + Math.cos(t) * h[3] * 0.72) + 0.5,
          z = Math.round(h[2] + Math.sin(t) * h[5] * 0.72) + 0.5
        const y = w.land.surface(x, z, h[1])
        if (y < -32 || w.land.get(x, y + 1, z)) continue
        const cluster = new T.Group()
        this.rocks.add(cluster)
        cluster.position.set(x, y, z)
        for (let i = -1; i <= 1; i++) {
          const ht = i === 0 ? 1.28 : 0.73
          const a = mesh(
            cluster,
            geos.shaft,
            mat(i === 0 ? 0x1ba5c0 : 0x1971b2),
            i * 0.21,
            ht * 0.41,
            0,
            0.18,
            ht,
            0.18,
          )
          a.rotation.z = -i * 0.42
          const b = mesh(cluster, geos.spike, mat(0x80ffff, false), i * 0.38, ht, 0, 0.18, 0.35, 0.18)
          b.rotation.z = -i * 0.42
        }
        glow(cluster, 0x23ddff, 0, 0.95, 0, 3.9, 0.74)
      }
    }
    const geo = new T.BufferGeometry(),
      pos = []
    for (let i = 0; i < 850; i++) pos.push(rand() * 44 - 22, rand() * 42 - 31, rand() * 44 - 22)
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    this.dust = new T.Points(
      geo,
      new T.PointsMaterial({ size: 0.045, color: 0xffdb77, transparent: true, opacity: 0.8 }),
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
    if (q.friendly != null) {
      const c = q.friendly ? 0x7eeaff : 0xf536fe
      mesh(g, geos.gem, mat(c, false), 0, 0, 0, 0.22)
      glow(g, c, 0, 0, 0, 1.44)
    } else if (q.hp != null) {
      const a = (g.body = actor(kind))
      g.add(a)
      a.rotation.y = q.ang
      a.traverse((o) => {
        if (o.isMesh) o.castShadow = true
      })
      g.blob = shadow(g, kind === 'boss' ? 2.6 : 1.88)
      if (hero) g.marker = ring(g, 0.51, 0xffda73, 0.8, 0.027)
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

  // Unproject a tap into a dig ray. The body must be able to reach the selected face.
  pick(x, y) {
    const dir = new T.Vector3((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight, 0.5)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize()
    const o = this.camera.position,
      w = this.w,
      p = w.p
    const hit = ray(w.land, o.x, o.y, o.z, dir.x, dir.y, dir.z, 16)
    if (!hit || dist(p, hit) > 8.5) return null
    return ray(
      w.land,
      p.x,
      p.y + 0.87,
      p.z,
      hit.x + 0.5 - p.x,
      hit.y + 0.5 - p.y - 0.87,
      hit.z + 0.5 - p.z,
      9,
    )
  }
  project(q, height = 1.72) {
    const v = zero.set(q.x, q.y + height, q.z).project(this.camera)
    if (v.z > 1 || v.z < -1) return [-1000, -1000]
    return [(v.x + 1) * innerWidth * 0.5, (1 - v.y) * innerHeight * 0.5]
  }
  effect(name, q, v, i) {
    const x = q.x,
      z = q.z,
      y = q.y
    const add = (obj, life, run) => {
      this.fx.push({ obj, life, t: 0, run })
      obj.position.set(x, y + 0.06, z)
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
          o.position.set(x + u * t, y + 0.36 + t * h - t * t * 14, z + b * t)
          o.rotation.set(k * 7, a, k * 4)
          o.scale.setScalar((1 - k) * 0.18 * power)
        })
      }
    }
    if (name === 'dig') {
      this.dirty = true
      burst(7, [0, 0xb57548, 0xffd150, 0x51fefe, 0xff5c1e, 0x626477, 0x80bd39, 0x8897a1, 0xc3a472][v])
      this.shake = 0.055
    }
    if (name === 'jump') burst(4, 0xffedb1, 0.55)
    if (name === 'land') {
      burst(12, 0xe7ae72, 0.8)
      this.shake = 0.12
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
          o.position.y = y + 0.69 + h * 0.1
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
      g.visible = dist(q, p) < (this.software ? 22 : 30) && Math.abs(q.y - p.y) < (this.software ? 13 : 21)
      if (!g.visible) continue
      g.position.set(q.x, q.y - (q.stepLift || 0) * 0.52, q.z)
      if (g.body) {
        const a = g.body,
          hero = q === p
        const delta = (q.dash ? q.dir : q.ang) - a.rotation.y
        a.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) * (hero && p.swing > 0 ? 1 : clamp(dt * 24, 0, 1))
        const size = hero ? 1 : q.elite ? 1.17 : 1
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
          q.grounded ? 0 : q.vy > 0 ? 1 : -1,
        )
        const ground = this.w.land.surface(q.x, q.z, q.y - 0.001)
        g.blob.position.y = ground + 0.024 - g.position.y
        g.blob.visible = ground > -33 && q.y - ground < 10
        if (hero) {
          g.marker.position.y = ground + 0.036 - g.position.y
          g.marker.visible = !p.grounded && ground > -33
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
        g.item.rotation.x = jade ? -0.22 : 0
        g.item.rotation.y = (jade ? -this.w.yaw : 0) + (jade ? Math.sin(time * 2 + q.z) * 0.66 : 0.2)
        g.item.position.y = jade ? 1 + Math.sin(time * 3 + q.z) * 0.15 : 0.04
      }
    }
    this.portal.visible = this.portalRing.visible = open
    this.flame.color.setHex(open ? 0x3fffca : 0xff6819)
    this.flame.intensity = 14 + Math.sin(time * 6)
    this.dust.position.y = Math.sin(time) * 0.2
    this.dust.position.x = Math.sin(time * 0.5) * 0.45
    this.lamp.position.set(p.x, p.y + 1.82, p.z + 0.12)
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
    this.sun.position.set(p.x - 12, p.y + 23, p.z + 9)
    const changed = land.dirty.size
    this.terrain.update(p.x, p.y, p.z)
    if (this.software)
      for (const c of this.terrain.group.children) {
        const v = c.position,
          d = dist(v, p)
        if (d > 36 || (p.y < -5 && d > 23) || (p.y > 1 && v.y < -10 && d > 19)) c.visible = false
      }
    if (changed)
      this.terrain.group.children.forEach((o) => {
        o.castShadow = true
      })
    if (land.get(p.x, p.y + 2, p.z)) this.lamp.position.y = p.y + 1.1
    this.shake *= Math.exp(-dt * 15)
    // In a shaft, look down at the ninja. If a wall closes in, switch to eye height.
    const a = w.yaw
    this.diveTime = w.diving ? 0.44 : Math.max(0, this.diveTime - dt)
    if (w.looking) this.diveTime = 0
    const bore = this.diveTime > 0
    const tilt = bore ? 1.383 : p.vy < -14 && !w.looking ? 1.08 : 0
    this.tilt += (tilt - this.tilt) * (1 - Math.exp(-dt * (tilt ? 16 : 5.6)))
    this.air +=
      ((!p.grounded && p.vy > -12 && w.pitch > 0.14 && w.pitch < 0.62 && !w.looking ? 0.15 : 0) -
        this.air) *
      (1 - Math.exp(-dt * 6))
    const b = this.tilt > 0.01 ? Math.max(w.pitch + this.air, this.tilt) : w.pitch + this.air
    const ux = -Math.sin(a) * Math.cos(b),
      uy = Math.sin(b),
      uz = Math.cos(a) * Math.cos(b)
    const x = p.x,
      y = p.y + 1.22 - (p.stepLift || 0) * 0.42,
      z = p.z
    let max = this.distance
    for (const off of [-0.16, 0, 0.16]) {
      const hit = ray(land, x + off * Math.cos(a), y, z + off * Math.sin(a), ux, uy, uz, max + 0.28)
      if (hit) max = Math.min(max, Math.max(0, hit.dist - 0.27))
    }
    const d = (this.cameraDistance = Math.min(
      max,
      this.cameraDistance + (max - this.cameraDistance) * Math.min(1, dt * 8),
    ))
    this.close = d < 1.88
    const shake = this.shake * (rand() - 0.5)
    this.camera.position.set(x + ux * d + shake, y + uy * d + shake, z + uz * d)
    const look = b - (this.close ? 0 : 0.11 * clamp(d / this.distance, 0.1, 1))
    this.camera.rotation.set(-look, -a, 0, 'YXZ')
    this.camera.updateMatrixWorld()
    this.entities.get(p).visible = !this.close
    for (const plant of this.green.children) {
      const v = plant.position
      const size = ['maple', 'sakura', 'pine'].includes(plant.name) ? 6 : plant.name === 'flag' ? 3 : 1
      const far = size === 1 ? 16 : this.software ? 28 : 43
      plant.visible = land.get(v.x, v.y - 0.02, v.z) !== 0 && dist(v, p) < far && p.y > -7
      if (!plant.visible || size === 1) continue
      const along = (v.x - x) * ux + (v.z - z) * uz
      if (
        along > 0 &&
        along < d + 1.5 &&
        Math.hypot(v.x - x - ux * along, v.z - z - uz * along) < size * 0.4 &&
        v.y < y + uy * along + 1 &&
        v.y + size * plant.scale.y > y + uy * along - 1
      )
        plant.visible = false
    }
    for (const c of this.rocks.children) {
      const v = c.position
      c.visible = dist(v, p) < 19 && !!land.get(v.x, v.y - 0.1, v.z)
    }
    this.torii.visible = !(
      Math.abs(this.camera.position.z - gate.z) < 1.7 &&
      Math.abs(this.camera.position.x - gate.x) < 3.5 &&
      Math.abs(this.camera.position.y - gate.y - 3) < 3.4
    )
    daylight(this, look)
    this.renderer.render(this.scene, this.camera)
  }
}
