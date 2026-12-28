import { section } from './cutaway.js?v=6.1.0'
import { flair } from './flair.js?v=6.1.0'
import { landscape } from './land.js?v=6.1.0'
import { garden } from './garden.js?v=6.1.0'
import { buildMonuments } from './monuments.js?v=6.1.0'
import { buildVista } from './vista.js?v=6.1.0'
import { ray } from './motion.js?v=6.1.0'
import { sky, horizon } from './sky.js?v=6.1.0'
import { SoftwareView } from './software.js?v=6.1.0'
import * as T from 'three'
import { actor, powderBomb } from './actors.js?v=6.1.0'
import { zone, dist, TAU, clamp } from './core.js?v=6.1.0'

const C = (c) => new T.Color(c),
  rand = Math.random
// [ambTop, ambBot, sunCol, rimCol, caveFog, beaconTint]
const palettes = [
  [0xfff0d4, 0x457382, 0xffd196, 0x52ffd8, 0x162436, 0xffcc55], // 0: Amber Quarry
  [0xdff7ed, 0x2a6168, 0xfff0c7, 0xff5e7e, 0x102136, 0x6bffd1], // 1: Jade Sky-Citadel
  [0xf0d6ff, 0x3b2069, 0xf2c2ff, 0x4bf0f5, 0x120a2e, 0x66f5ff], // 2: Amethyst Astral
  [0xfffcf2, 0x245bc2, 0xfff5db, 0x38f2e8, 0x0f204a, 0xffd85e], // 3: Porcelain Cobalt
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
  const cave = view.dark
  const fog = C(horizon(biome)).lerp(C(palettes[biome][4]), cave)
  sc.fog.color.copy(fog)
  sc.fog.near = 480 - 466 * cave
  sc.fog.far = 6200 - 6140 * cave
  view.ambient.intensity = 1.65 - 0.78 * cave
  view.sun.intensity = 2.05 - 1.15 * cave
  view.lamp.intensity = 1.5 + 14 * cave
  view.rim.intensity = 0.85 + 0.55 * cave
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
      this.sun.shadow.dispose()
      cleanup(this.scene)
    }
    this.w = w
    this.entities = new Map()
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
    this.terrain = landscape(w, w.land)
    sc.add(this.terrain.group)
    this.lens = { value: 0 }
    const landMat = this.terrain.material
    const base = landMat.onBeforeCompile
    landMat.onBeforeCompile = (shader, renderer) => {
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
    this.monuments = buildMonuments(w, w.land)
    sc.add(this.monuments.group)
    this.vista = buildVista(this.biome, w.seed)
    sc.add(this.vista.group)
    this.green = garden(w)
    sc.add(this.green)
    this.torii = shrine(sc)
    this.torii.position.set(w.gate.x, w.gate.y, w.gate.z)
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
      const c = q.shard ? 0xffc660 : q.friendly ? 0x7eeaff : 0xf536fe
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
        if (kind === 'mushroom') {
          g.charge = mesh(g, geos.gem, mat(0xff97ff, false))
          g.chargeLight = glow(g, 0xd910ff, 0, 0, 0, 1.6, 0.93)
        }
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
  effect(name, q, v, i) {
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
    if (name === 'take' || name === 'gate' || name === 'waystone') burst(20, 0xffcf36)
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
    const { p, gate, enemies, drops, shots, time, open, bombs = [], ascent } = this.w
    const live = new Set([p, ...enemies, ...drops, ...shots, ...bombs])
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
      const farEnt = this.software ? 48 : 85
      g.visible = q === p || q.kind === 'boss' || (Math.hypot(q.x - p.x, q.z - p.z) < farEnt && Math.abs(q.y - p.y) < 42)
      if (!g.visible) continue
      g.position.set(q.x, q.y - (q.stepLift || 0) * 0.52, q.z)
      if (g.body) {
        const a = g.body,
          hero = q === p
        const delta = (hero && this.aimBomb ? Math.PI - this.w.yaw : q.dash ? q.dir : q.ang) - a.rotation.y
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
          hero && ascent ? 1 : q.grounded ? 0 : q.vy > 0 ? 1 : -1,
          hero && p.boring > 0 ? p.borePitch : undefined,
          hero && this.aimBomb,
          hero ? Math.sin((this.toss / 0.31) * Math.PI) : 0,
        )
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
          a.rotation.x = q.flight ? (q.flight.t - 0.56) * 16 : 0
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
          g.warning.visible = g.warnGlow.visible = !!charging && !g.charge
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
      } else if (g.item) {
        const jade = q.kind === 'jade'
        g.item.rotation.x = jade ? -0.22 : 0
        g.item.rotation.y = (jade ? -this.w.yaw : 0) + (jade ? Math.sin(time * 2 + q.z) * 0.66 : 0.2)
        g.item.position.y = jade ? 1 + Math.sin(time * 3 + q.z) * 0.15 : 0.04
      }
    }
    this.portal.visible = this.portalRing.visible = open
    this.flame.color.setHex(open ? 0x3fffca : 0xff6819)
    this.flame.intensity = 16 + Math.sin(time * 6)
    this.dust.position.set(p.x + Math.sin(time * 0.4) * 1.4, p.y + Math.sin(time * 0.7) * 0.6, p.z)
    this.monuments?.update(time, this.w)
    this.vista?.update(time)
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
    const changed = land.dirty.size
    this.terrain.update(p.x, p.y, p.z)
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
      (dt || ascent ? this.pitchSmooth : w.pitch) + 0.34 * shoulder + 0.72 * this.duel * (1 - shoulder),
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
    const d = title ? (portrait ? 16 : 14) : this.distance + (p.sprint || 0) * 2.2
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
    const underground = !!(roof && p.y < surfH - 2.2)
    this.close = !!hit
    this.dark = underground ? clamp((surfH - 2.0 - p.y) / 8, 0.3, 1) : 0
    this.flow(dt, p, underground)
    // Move the section behind the whole silhouette while travelling through
    // solid rock. Leave the actual terrain and its collision field intact.
    this.lens.value = ascent && (hit || roof || p.y < surfH - 0.05) ? d + 1.32 : hit || roof ? d - 0.58 : 0
    this.scene.userData.cutDepth = this.lens.value
    this.section(this.camera, this.lens.value, changed, p)
    this.cameraDistance = d
    this.entities.get(p).visible = true
    for (const e of enemies) {
      const g = this.entities.get(e)
      if (!g.visible || e.front || e.flight) {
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
    this.torii.position.set(gate.x, gate.y, gate.z)
    this.torii.visible = true
    daylight(this, look)
    this.renderer.render(this.scene, this.camera)
  }
}
