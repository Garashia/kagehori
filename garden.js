// Rigid, seasonally tinted props share baked geometry. Keep the order of
// world.decor so each prop can disappear when its supporting soil crumbles.
import * as T from 'three'

const shared = new Map()
const surface = new T.MeshLambertMaterial({
  vertexColors: true,
  flatShading: false,
  side: T.DoubleSide,
})
const tau = 2 * Math.PI

function build(kind, season, variant) {
  const vertices = [],
    colours = [],
    colour = new T.Color()
  let seed = 34877 + variant * 143341
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const leafNormals = new Map()
  function facet(c, ...corners) {
    colour.setHex(c)
    if (c === 0xffca54) colour.multiplyScalar(2.7)
    for (let i = 2; i < corners.length; i++) {
      for (const p of [corners[0], corners[i - 1], corners[i]]) {
        if (p.normal) leafNormals.set(vertices.length, p.normal)
        vertices.push(...p)
        if (p.tint) {
          const shade = new T.Color(p.tint)
          colours.push(shade.r, shade.g, shade.b)
        } else colours.push(colour.r, colour.g, colour.b)
      }
    }
  }
  function join(a, b, c) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      facet(Array.isArray(c) ? c[i % c.length] : c, a[i], a[j], b[j], b[i])
    }
  }
  function circle(n, x, y, z, r, turn = 0) {
    return Array.from({ length: n }, (_, i) => {
      const a = (tau * i) / n + turn
      return [x + r * Math.sin(a), y, z + r * Math.cos(a)]
    })
  }
  // Cross-sections follow the tangent through each elbow of a bent branch.
  function limb(path, c, n = 5) {
    let previous
    for (let i = 0; i < path.length; i++) {
      const p = new T.Vector3(...path[i])
      const end = new T.Vector3(...path[Math.min(i + 1, path.length - 1)])
      const direction = end.sub(new T.Vector3(...path[Math.max(0, i - 1)])).normalize()
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction)
      const ring = circle(n, 0, 0, 0, path[i][3], 0.32).map((v) =>
        new T.Vector3(...v).applyQuaternion(q).add(p).toArray(),
      )
      if (previous) join(previous, ring, c)
      previous = ring
    }
  }
  // Two offset polygonal rings and a pair of eccentric peaks give every
  // tier of foliage its own silhouette and a lighter upper surface.
  function cluster(x, y, z, w, h, d, palette, n = 6) {
    const phase = random() * tau
    const edge = [],
      ridge = []
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n + phase,
        r = 0.83 + random() * 0.31
      edge.push([x + w * r * Math.cos(a), y + h * (random() * 0.42 - 0.54), z + d * r * Math.sin(a)])
      ridge.push([
        x + w * r * 0.76 * Math.cos(a + 0.31),
        y + h * (random() * 0.39 + 0.29),
        z + d * r * 0.72 * Math.sin(a + 0.31),
      ])
    }
    const bottom = [x - 0.08 * w, y - h * 0.86, z],
      top = [x + w * (random() - 0.5) * 0.56, y + h, z + 0.09 * d]
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      facet(palette[0], bottom, edge[i], edge[j])
      facet(palette[1], edge[i], ridge[i], edge[j])
      facet(random() > 0.72 ? palette[2] : palette[1], ridge[i], ridge[j], edge[j])
      facet(random() > 0.64 ? palette[3] : palette[2], top, ridge[j], ridge[i])
    }
  }
  // Scalloped foliage patches use smooth crown normals. Their branching
  // structure stays readable in silhouette, including on the CPU renderer.
  function spray(x, y, z, w, h, d, palette, n = 6) {
    const [shade, body, lit, glint] = palette
    const edge = [],
      ridge = [],
      phase = tau * random()
    function leaf(u, v, t, tint) {
      const pt = [x + u * w, y + v * h, z + t * d]
      pt.normal = new T.Vector3(u, v * 1.66 + 0.33, t).normalize().toArray()
      pt.tint = tint
      return pt
    }
    const top = leaf(random() * 0.35 - 0.19, 1, 0.06, glint),
      low = leaf(0.05, -0.86, -0.17, shade)
    for (let i = 0; i < n; i++) {
      const a = phase + (i * tau) / n,
        r = 0.85 + random() * 0.27
      edge.push(
        leaf(
          Math.sin(a) * r,
          random() * 0.4 - (n === 5 ? 0.206 : 0.54),
          Math.cos(a) * r,
          i % 3 ? body : shade,
        ),
      )
      const t = a + 0.34,
        q = 0.67 + random() * 0.22
      ridge.push(
        leaf(Math.sin(t) * q, random() * 0.36 + 0.26, Math.cos(t) * q, random() > 0.26 ? lit : glint),
      )
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      if (n === 5) {
        facet(body, edge[j], edge[i], low)
        facet(lit, edge[i], edge[j], top)
        continue
      }
      facet(body, edge[i], edge[j], ridge[j], ridge[i])
      facet(body, edge[j], edge[i], low)
      facet(lit, ridge[i], ridge[j], top)
    }
  }
  function tree() {
    const pine = kind === 'pine',
      cherry = kind === 'sakura' && season !== 1
    const warm = kind === 'maple' || season === 1
    const bark = [
      [0x59342b, 0x3b2023, 0x7d4c38], // 0: Quarry dark cedar-terracotta
      [0x3c2e38, 0x221a28, 0x5c4756], // 1: Citadel slate-ebony
      [0x47286b, 0x271342, 0x7344a6], // 2: Astral violet-obsidian
      [0xe6dac5, 0xbdab94, 0xfff5e4], // 3: Porcelain pale birch-ivory
    ][season]
    const palettes = [
      // 0: 緋雲の採石郷 — Luminous teal-emerald pines + golden amber ginkgos
      [
        [0x134e54, 0x1d8a7e, 0x45dbb5, 0xa8ffe6],
        [0x8f341b, 0xd46028, 0xffaa3b, 0xffe485],
        [0x1b5963, 0x2b9e8f, 0x62e8c0, 0xc7fff0],
      ],
      // 1: 翠玉の空中城郭 — Vivid blazing crimson, magenta & coral-gold maples
      [
        [0x6e0d2e, 0xb81a42, 0xf24455, 0xffa65c],
        [0x871535, 0xd62448, 0xff6259, 0xffc766],
        [0x540e2d, 0x991b4c, 0xe33d6f, 0xff9ec2],
      ],
      // 2: 紫晶の星環遺跡 — Surreal electric cyan, lavender & neon magenta crystal trees
      [
        [0x3f1b73, 0x7e3bc7, 0xe86bf5, 0xffc4ff],
        [0x13426e, 0x2278b8, 0x4ef0ff, 0xd6ffff],
        [0x4e2178, 0x9645d4, 0xc299ff, 0xf2e3ff],
      ],
      // 3: 白磁の群青宮 — Sculptural cobalt, turquoise & coral-saffron oasis trees
      [
        [0x143880, 0x2165c9, 0x35c9c4, 0xbafff7],
        [0x9e303a, 0xe05553, 0xffa53b, 0xffe38f],
        [0x164a78, 0x1b8f9c, 0x4de0c5, 0xd4fff5],
      ],
    ][season]
    const side = variant === 1 ? -1 : 1
    const bend = (pine ? 0.89 : 0.51) * side
    const tall = variant === 2 ? 1.068 : variant === 1 ? 0.936 : 1
    const trunk = [
      [0, -0.26, 0, 0.42],
      [-0.21 * bend, 0.49, 0.04, 0.334],
      [-0.42 * bend, 1.27, 0.03, 0.266],
      [-0.24 * bend, 2.16, -0.12, 0.229],
      [0.54 * bend, 3.08, -0.02, 0.199],
      [0.96 * bend, 3.57, 0.07, 0.17],
      [0.87 * bend, 4.4, 0.12, 0.129],
      [1.56 * bend, 5.21, -0.041, 0.105],
      [1.77 * bend, 5.82, -0.14, 0.047],
    ]
    for (const p of trunk) p[1] *= tall
    limb(trunk, bark, 6)
    for (let j = 0; j < 4; j++) {
      const angle = j * 1.57 + random() * 0.4,
        u = Math.cos(angle),
        v = Math.sin(angle)
      limb(
        [
          [-0.081 * bend, 0.44, 0.03, 0.171],
          [u * 0.34, 0.163, v * 0.34, 0.113],
          [u * 0.84, -0.108, v * 0.84, 0.043],
        ],
        bark,
        4,
      )
    }
    function crown(x, y, z, width, palette) {
      const h = width * (pine ? 0.265 : cherry ? 0.56 : 0.426)
      spray(x, y, z, width, h, width * (pine ? 0.71 : 0.863), palette, 7)
      const phase = random() * tau
      // Secondary tufts and isolated sprays provide a soft, broken edge.
      for (let j = 0; j < 3; j++) {
        const angle = phase + (j * tau) / 3,
          ux = Math.cos(angle),
          uz = Math.sin(angle)
        const u = x + ux * width * 0.675,
          v = y + h * (random() * 0.63 - 0.37),
          e = z + uz * width * 0.67
        const size = width * (0.509 + random() * 0.17)
        spray(u, v, e, size, h * 0.803, size * 0.929, palette, 5)
        for (let k = 0; k < 2; k++) {
          const a = angle + k * 0.82 - 0.41
          const px = u + size * Math.cos(a) * 0.89,
            py = v - h * 0.199,
            pz = e + size * Math.sin(a) * 0.82
          const drop = (pine ? 0.052 : 0.134) + random() * (cherry ? 0.352 : 0.119)
          const lx = px + 0.096 * Math.cos(a),
            lz = pz + 0.096 * Math.sin(a)
          const tips = [lx, py - drop, lz]
          facet(palette[1], [px - 0.11, py + 0.091, pz], [px + 0.099, py - 0.04, pz + 0.051], tips)
          if (!pine) {
            facet(palette[2], [px, py + 0.054, pz - 0.109], [px, py - 0.015, pz + 0.15], tips)
            if (cherry && random() < 0.64) {
              const r = 0.14 + random() * 0.086
              const o = py - drop + 0.067
              facet(
                palette[3],
                [lx - r, o, lz],
                [lx, o - r * 0.68, lz + 0.061],
                [lx + r, o, lz],
                [lx, o + r, lz - 0.044],
              )
              facet(
                palette[2],
                [lx - r * 0.16, o, lz - r],
                [lx - 0.039, o - r * 0.72, lz],
                [lx + r * 0.09, o, lz + r],
                [lx, o + r, lz + 0.061],
              )
            }
          }
        }
      }
    }
    // Angle and reach vary per tree; each branch ends in a leaf cluster.
    const branches = pine
      ? [
          [3, 3.08, 2.19, 2.75, 1.174, 2],
          [4, 0.26, 2.03, 3.44, 1.194, 2],
          [5, 1.93, 1.38, 4.06, 1.152, 1],
          [5, 3.42, 1.58, 4.55, 1.286, 0],
          [6, -0.37, 1.81, 4.88, 1.277, 1],
          [7, 2.53, 0.97, 5.56, 1.34, 0],
          [8, 0.32, 0.57, 5.99, 1.346, 1],
        ]
      : [
          [3, 0.28, 2.56, 3.71, 1.247, 2],
          [4, 3.23, 2.62, 4.01, 1.241, 0],
          [4, 1.86, 1.84, 4.13, 1.236, 2],
          [4, -0.86, 1.96, 4.44, 1.397, 2],
          [5, 0.51, 1.54, 4.89, 1.532, 0],
          [6, -2.45, 1.58, 5.11, 1.395, 0],
          [6, 2.34, 1.673, 5.326, 1.247, 1],
          [7, -0.38, 1.27, 5.737, 1.208, 1],
          [8, 2.64, 0.54, 6.121, 1.414, 0],
        ]
    for (const [i, angle, length, level, width, k] of branches) {
      const [x, y, z] = trunk[i]
      const a = angle + random() * 0.41 - 0.22,
        L = length * (random() * 0.19 + 0.885)
      const u = Math.cos(a) * side,
        v = Math.sin(a),
        h = (level - 0.11 + random() * 0.22) * tall
      const tx = x + u * L,
        tz = z + v * L
      const radius = i < 5 ? 0.148 : i < 7 ? 0.109 : 0.078
      const fork = [x + u * L * 0.61, (y + h) * 0.5 - (pine ? 0.32 : 0.08), z + v * L * 0.61, radius * 0.59]
      limb([[x, y, z, radius], fork, [tx, h, tz, 0.028]], bark, 4)
      if (i < 6) limb([fork, [tx - v * 0.371, h + 0.131, tz + u * 0.434, 0.019]], bark, 3)
      crown(tx, h, tz, width, palettes[k])
    }
  }
  function lantern() {
    const [stone, slate, moss, flame] = [
      [0xc97343, 0x315263, 0x45c9a3, 0xffc64f],
      [0x3e7d75, 0x1a383d, 0xd42f54, 0xffdf75],
      [0x65388f, 0x261342, 0x4ef0f5, 0x8efaff],
      [0xf2e6d5, 0x1d4fb8, 0xffa638, 0xffe478],
    ][season]
    let last
    function level(y, r, c) {
      const ring = []
      for (const [u, v] of [
        [-1, 1],
        [0, 1],
        [1, 1],
        [1, 0],
        [1, -1],
        [0, -1],
        [-1, -1],
        [-1, 0],
      ]) {
        ring.push([r * u, y + (r > 0.3 && u * v ? 0.061 : 0), r * v])
      }
      if (last) join(last, ring, c)
      last = ring
    }
    function square(y, r) {
      return circle(4, 0, y, 0, r * Math.SQRT2, -Math.PI / 4)
    }
    const sections = [
      [-0.142, 0.241],
      [0.11, 0.241, slate],
      [0.202, 0.12, moss],
      [0.583, 0.1, stone],
      [0.674, 0.254, slate],
      [0.762, 0.254, stone],
      [0.773, 0.168, moss],
      [1.064, 0.168, flame],
    ]
    for (let i = 1; i < sections.length; i++)
      join(square(...sections[i - 1]), square(...sections[i]), sections[i][2])
    for (const x of [-0.153, 0.153])
      for (const z of [-0.153, 0.153]) {
        const s = Math.sign(x),
          t = Math.sign(z)
        facet(
          slate,
          [x - s * 0.033, 0.77, z + t * 0.024],
          [x + s * 0.024, 0.77, z + t * 0.024],
          [x + s * 0.024, 1.07, z + t * 0.024],
          [x - s * 0.033, 1.07, z + t * 0.024],
        )
        facet(
          slate,
          [x + s * 0.024, 0.77, z - t * 0.033],
          [x + s * 0.024, 0.77, z + t * 0.024],
          [x + s * 0.024, 1.07, z + t * 0.024],
          [x + s * 0.024, 1.07, z - t * 0.033],
        )
      }
    level(1.052, 0.166)
    level(1.084, 0.367, slate)
    level(1.142, 0.363, stone)
    level(1.196, 0.187, moss)
    level(1.347, 0.058, slate)
    cluster(0, 1.409, 0, 0.087, 0.109, 0.087, [slate, stone, moss, stone], 4)
  }
  function banner() {
    const [pole, clothA, clothB, gold, ivory] = [
      [0x4f2c25, 0xd63e27, 0xf26735, 0xffc857, 0xfff0cc], // 0: Quarry vermilion-amber
      [0x222933, 0xb81d43, 0x2c8a7d, 0xffe075, 0xf0f7ed], // 1: Citadel crimson-jade
      [0x261242, 0x7232c9, 0x2ee0f5, 0xffd782, 0xf5e8ff], // 2: Astral violet-cyan
      [0x132e6e, 0x1d52bd, 0xff9d2e, 0xffdf75, 0xfff8eb], // 3: Palace cobalt-saffron
    ][season]
    limb(
      [
        [0, -0.17, 0, 0.061],
        [0, 3.48, 0, 0.052],
      ],
      pole,
      5,
    )
    limb(
      [
        [-0.191, 3.214, 0, 0.039],
        [1.09, 3.214, 0, 0.041],
      ],
      pole,
      4,
    )
    cluster(0, 3.46, 0, 0.089, 0.16, 0.09, [pole, gold, gold, ivory], 4)
    for (const y of [0.601, 3.24])
      limb(
        [
          [0, y, 0, 0.074],
          [0, y + 0.097, 0, 0.074],
        ],
        gold,
        5,
      )
    for (const x of [0.186, 0.511, 0.858])
      facet(ivory, [x - 0.044, 3.136, 0], [x + 0.044, 3.136, 0], [x + 0.044, 3.24, 0], [x - 0.044, 3.24, 0])
    let prev
    for (const [y, u, z, c] of [
      [3.156, 0, 0],
      [3.054, 0, 0.017, clothA],
      [2.996, 0, 0.027, gold],
      [1.696, 0, 0.145, clothB],
      [1.36, 0.072, 0.18, clothA],
      [0.948, 0.09, 0.015, clothB],
      [0.891, 0.108, -0.01, gold],
      [0.813, 0.124, -0.057, clothA],
    ]) {
      const next = [
        [0.097 + u, y, z],
        [0.947 + u, y, z],
      ]
      if (prev) facet(c, prev[0], next[0], next[1], prev[1])
      prev = next
    }
    for (const x of [0.437, 0.862]) {
      facet(clothA, [x - 0.216, 0.813, -0.057], [x - 0.184, 0.57, -0.08], [x + 0.209, 0.813, -0.057])
    }
    for (const side of [-1, 1]) {
      const point = (x, y) => [x, y, 0.027 + ((2.996 - y) * 0.118) / 1.3 + side * 0.009]
      let prev
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10 - 0.5) * Math.PI * 1.385
        const edge = point(0.521 + 0.309 * Math.sin(a), 2.398 - 0.313 * Math.cos(a))
        const inner = point(0.521 + 0.272 * Math.sin(a), 2.463 - 0.237 * Math.cos(a))
        if (prev) facet(ivory, prev[0], edge, inner, prev[1])
        prev = [edge, inner]
      }
      facet(gold, point(0.52, 2.457), point(0.421, 2.58), point(0.52, 2.762), point(0.619, 2.58))
    }
  }
  function meadow() {
    const colors = [
      [0x156e61, 0x3ed6ae, 0xa8ffe6, 0xffe48f, 0xff8254, 0xfff5d4],
      [0x8c193c, 0xe83b64, 0xffa65c, 0xffd780, 0xff596f, 0x73f5ce],
      [0x3a1c75, 0x7f42db, 0x4bf0f5, 0xf599ff, 0xffe89c, 0x8efaff],
      [0x14828f, 0x26d1bd, 0xffe89c, 0xff7069, 0xfff5e3, 0x2e6be6],
    ][season]
    const [dark, base, tip] = colors
    function blade(x, z, w, h, a) {
      const u = Math.cos(a),
        v = Math.sin(a),
        wind = 0.17 + random() * 0.12
      const low = [x - v * w, -0.11, z + u * w],
        high = [x + v * w, -0.11, z - u * w]
      const mid = [x + u * 0.089, h * 0.53, z + v * 0.089]
      const l = [mid[0] - v * w * 0.7, mid[1], mid[2] + u * w * 0.7],
        r = [mid[0] + v * w * 0.7, mid[1], mid[2] - u * w * 0.7]
      low.tint = high.tint = dark
      l.tint = r.tint = base
      const end = [x + u * wind + 0.107, h, z + v * wind]
      end.tint = tip
      facet(base, low, high, r, l)
      facet(tip, l, r, end)
    }
    for (let j = 0; j < 4; j++) {
      const x = random() * 0.821 - 0.41,
        z = random() * 0.6 - 0.3
      for (let i = 0; i < 6; i++) blade(x, z, 0.038 + random() * 0.034, 0.134 + random() * 0.264, i * 1.04)
    }
    for (let i = 0; i < 3 + variant; i++) {
      const x = random() * 0.82 - 0.41,
        y = 0.309 + random() * 0.224,
        z = random() * 0.57 - 0.281
      const r = 0.069 + random() * 0.05
      facet(dark, [x - 0.036, -0.076, z], [x + 0.035, -0.076, z], [x + 0.07, y, z])
      for (let j = 0; j < 5; j++) {
        const a = (tau * j) / 5,
          u = Math.cos(a) * r,
          v = Math.sin(a) * r
        facet(
          colors[3 + ((i + variant) % 3)],
          [x + 0.07, y, z],
          [x + 0.07 + u - v * 0.52, y + v * 0.52 + 0.078, z + v + u * 0.52],
          [x + 0.07 + u + v * 0.52, y + v * 0.52 + 0.076, z + v - u * 0.52],
        )
      }
      facet(
        0xffca54,
        [x + 0.016, y + 0.056, z - 0.033],
        [x + 0.124, y + 0.043, z - 0.033],
        [x + 0.07, y + 0.015, z + 0.067],
      )
    }
  }
  function rocks() {
    const [rockPal, mossPal] = [
      [[0x733226, 0xc9623b, 0xe8945d, 0xffd08c], [0x1c7566, 0x36b59b, 0x52e0bf, 0xa8ffe6]],
      [[0x1c3d42, 0x316e6b, 0x53a196, 0xb8dbd3], [0x8c193c, 0xc9264e, 0xf24e6b, 0xffa65c]],
      [[0x251245, 0x4b287a, 0x7c4aa8, 0xc996f2], [0x1a788f, 0x2ec9e0, 0x5bf3ff, 0xd4ffff]],
      [[0x173e94, 0x2762cf, 0xd9cbb8, 0xfff5e3], [0x138c99, 0x22c7b8, 0x62f2df, 0xd4fff7]],
    ][season]
    cluster(-0.18, 0.11, -0.05, 0.448, season === 2 ? 0.62 : 0.33, 0.329, rockPal)
    cluster(0.211, 0.084, 0.18, 0.323, 0.201, 0.28, rockPal, 5)
    cluster(0.394, 0.023, -0.216, 0.238, 0.122, 0.16, rockPal, 5)
    cluster(-0.22, season === 2 ? 0.56 : 0.313, -0.045, 0.263, 0.144, 0.19, mossPal, 5)
  }
  if (kind === 'lantern') lantern()
  else if (kind === 'flag') banner()
  else if (kind === 'grass') meadow()
  else if (kind === 'rocks') rocks()
  else tree()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  g.computeVertexNormals()
  for (const [offset, normal] of leafNormals) g.attributes.normal.array.set(normal, offset)
  g.computeBoundingSphere()
  return g
}

export function garden(world) {
  const group = new T.Group()
  const biome = world.land?.realm ?? (Math.max(1, world.d | 0) - 1) % 4
  const getGeo = (kind, variant) => {
    const key = kind + biome + '-' + variant
    if (!shared.has(key)) shared.set(key, build(kind, biome, variant))
    return shared.get(key)
  }
  // Fixed landmark props placed by world.js
  for (const { kind, x, y, z, scale = 1, turn = 0 } of world.decor) {
    const fixed = kind === 'lantern' || kind === 'flag' || kind === 'rocks'
    const variant = fixed ? 0 : Math.abs(Math.floor(x * 13 + z * 7)) % 3
    const prop = new T.Mesh(getGeo(kind, variant), surface)
    prop.name = kind
    prop.position.set(x, y, z)
    prop.rotation.y = turn
    prop.scale.setScalar(scale)
    prop.castShadow = kind !== 'grass'
    prop.receiveShadow = true
    group.add(prop)
  }
  // Streaming procedural flora cells across the entire 4km×6km / 6km×4km landscape!
  const streamGroup = new T.Group()
  group.add(streamGroup)
  const cells = new Map()
  const CELL = 32
  const treeKinds = [['pine'], ['maple'], ['sakura', 'pine'], ['pine']][biome]
  let lastCx = NaN, lastCz = NaN
  const land = world.land
  const hash = (ix, iz, s) => {
    let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041)) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
  }
  group.userData.updateStream = (px, pz) => {
    if (!land?.macroInfo) return
    const cx = Math.floor(px / CELL), cz = Math.floor(pz / CELL)
    if (cx === lastCx && cz === lastCz && !land.dirty.size) return
    lastCx = cx; lastCz = cz
    const rad = 5 // 352m × 352m active flora ring around the ninja!
    const keep = new Set()
    for (let kz = cz - rad; kz <= cz + rad; kz++)
      for (let kx = cx - rad; kx <= cx + rad; kx++) {
        const k = kx + ',' + kz
        keep.add(k)
        if (cells.has(k)) continue
        const bucket = new T.Group()
        for (let i = 0; i < 4; i++) {
          const r1 = hash(kx, kz, i * 17 + 1)
          const r2 = hash(kx, kz, i * 17 + 2)
          const r3 = hash(kx, kz, i * 17 + 3)
          const x = (kx + r1) * CELL, z = (kz + r2) * CELL
          if (Math.abs(x) > (land.halfX || 3000) - 80 || Math.abs(z) > (land.halfZ || 2000) - 80) continue
          const info = land.macroInfo(x, z)
          if (info.mat !== 6 || info.h < (biome === 3 ? 2 : 12)) continue
          const kind = r3 < 0.36 ? treeKinds[i % treeKinds.length] : r3 < 0.8 ? 'grass' : 'rocks'
          const variant = kind === 'rocks' ? 0 : i % 3
          const prop = new T.Mesh(getGeo(kind, variant), surface)
          prop.name = kind
          prop.position.set(x, info.h - 0.08, z)
          prop.rotation.y = r1 * Math.PI * 2
          prop.scale.setScalar(kind === 'grass' ? 1.0 + r2 * 0.9 : kind === 'rocks' ? 1.1 + r2 * 1.1 : 1.3 + r2 * 1.4)
          prop.castShadow = kind !== 'grass'
          prop.receiveShadow = true
          bucket.add(prop)
        }
        streamGroup.add(bucket)
        cells.set(k, bucket)
      }
    for (const [k, bucket] of cells) {
      if (!keep.has(k)) {
        streamGroup.remove(bucket)
        cells.delete(k)
      }
    }
    // A crater can remove a prop's support without crossing a streaming cell.
    if (world.strokes.length) group.traverse((node) => {
      if (!node.isMesh) return
      const {x, y, z} = node.position
      node.visible = land.get(x, y - 0.05, z)
    })
  }
  return group
}
