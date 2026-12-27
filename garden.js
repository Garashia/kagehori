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
    const bark =
      season === 3
        ? [0x5d5172, 0x4d3b58, 0x76678b]
        : pine
          ? [0x583237, 0x37273a, 0x7d4540]
          : [0x5a3047, 0x38213b, 0x73424c]
    const palettes =
      season === 3
        ? [
            [0x26517f, 0x427ca6, 0xbef3ff, 0xffffff],
            [0x5176a8, 0x8fcbef, 0xd7fbff, 0xffffff],
            [0x24516e, 0x536faf, 0x9ed7ee, 0xeaffff],
          ]
        : season === 2
          ? pine
            ? [
                [0x162446, 0x274296, 0x3e73a3, 0x5cc9c4],
                [0x252265, 0x3558ae, 0x4d80b0, 0x62d2d2],
                [0x222054, 0x2f4186, 0x6d7ddd, 0xb8d1ff],
              ]
            : [
                [0x68289e, 0x9743c8, 0xf182ef, 0xffc8f6],
                [0x473087, 0x834dcc, 0xc787fd, 0xe8d4ff],
                [0x53226d, 0x7a3baf, 0xcc56d6, 0xfba2fb],
              ]
          : pine
            ? [
                [0x143b4d, 0x166250, 0x329e64, 0x81cd63],
                [0x133547, 0x145858, 0x178c6d, 0x59c797],
                [0x113345, 0x175052, 0x228574, 0x45b77a],
              ]
            : warm
              ? [
                  [0x85123a, 0xc11438, 0xf93c2c, 0xff9832],
                  [0xaf152e, 0xea3322, 0xff7726, 0xffc147],
                  [0x8e1937, 0xc01d39, 0xff432c, 0xff9227],
                ]
              : [
                  [0xc34779, 0xf5719b, 0xffb3c5, 0xfff0df],
                  [0xd85182, 0xff92b6, 0xffd5e5, 0xfff9f3],
                  [0xa62e69, 0xef568b, 0xff9abb, 0xffd7ec],
                ]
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
    const stone = 0x828d8c,
      slate = 0x505e68,
      moss = 0xa4b486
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
      [1.064, 0.168, 0xffca54],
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
    const pole = 0x41273c,
      gold = 0xf8ba49,
      ivory = 0xffecb9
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
      [3.054, 0, 0.017, 0x9b1734],
      [2.996, 0, 0.027, gold],
      [1.696, 0, 0.145, 0xd62b38],
      [1.36, 0.072, 0.18, 0xf34439],
      [0.948, 0.09, 0.015, 0xc3233e],
      [0.891, 0.108, -0.01, gold],
      [0.813, 0.124, -0.057, 0xa41e34],
    ]) {
      const next = [
        [0.097 + u, y, z],
        [0.947 + u, y, z],
      ]
      if (prev) facet(c, prev[0], next[0], next[1], prev[1])
      prev = next
    }
    for (const x of [0.437, 0.862]) {
      facet(0xad1334, [x - 0.216, 0.813, -0.057], [x - 0.184, 0.57, -0.08], [x + 0.209, 0.813, -0.057])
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
      [0x237748, 0x77ce44, 0xbbef69, 0xfffcdd, 0xff92b9, 0xcc8cfe],
      [0xa6343a, 0xe87320, 0xfad64a, 0xffdb81, 0xe43842, 0xfff1ae],
      [0x413875, 0x9a4cc3, 0xe899fa, 0xfba8fd, 0xb3fdff, 0xffe280],
      [0x317f9a, 0x91cfde, 0xe8fffe, 0xfff4ff, 0xadb5ff, 0x92ddff],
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
    const grey = [0x394056, 0x647589, 0x899ea5, 0xaab8a7]
    cluster(-0.18, 0.11, -0.05, 0.448, 0.33, 0.329, grey)
    cluster(0.211, 0.084, 0.18, 0.323, 0.201, 0.28, grey, 5)
    cluster(0.394, 0.023, -0.216, 0.238, 0.122, 0.16, grey, 5)
    cluster(-0.22, 0.313, -0.045, 0.263, 0.144, 0.19, [0x4a6c53, 0x638758, 0x8ba758, 0x94bc62], 5)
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
  for (const { kind, x, y, z, scale = 1, turn = 0 } of world.decor) {
    const biome = Math.floor(((world.d || 1) - 1) / 3) % 4
    const fixed = kind === 'lantern' || kind === 'flag' || kind === 'rocks'
    const variant = fixed ? 0 : Math.abs(Math.floor(x * 13 + z * 7)) % 3
    const key = fixed ? kind : kind + biome + '-' + variant
    if (!shared.has(key)) shared.set(key, build(kind, biome, variant))
    const prop = new T.Mesh(shared.get(key), surface)
    prop.name = kind
    prop.position.set(x, y, z)
    prop.rotation.y = turn
    prop.scale.setScalar(scale)
    prop.castShadow = kind !== 'grass'
    prop.receiveShadow = true
    group.add(prop)
  }
  return group
}
