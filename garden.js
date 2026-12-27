// Sculpted surface props. Each item is one rigid mesh, independently hideable
// when its supporting voxel is removed. All copies share GPU resources.
import * as T from 'three'

const shared = new Map()
const surface = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.93,
  flatShading: true,
  side: T.DoubleSide,
})
const tau = 2 * Math.PI

function build(kind) {
  const vertices = [],
    colours = [],
    colour = new T.Color()
  let seed = 34877
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function facet(c, ...corners) {
    colour.setHex(c)
    if (c === 0xffca54) colour.multiplyScalar(2.7)
    for (let i = 2; i < corners.length; i++) {
      for (const p of [corners[0], corners[i - 1], corners[i]]) {
        vertices.push(...p)
        colours.push(colour.r, colour.g, colour.b)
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
  function tree() {
    const pine = kind === 'pine',
      flower = kind === 'sakura'
    const wood = flower ? [0x573751, 0x43283e, 0x6e475e] : [0x653f36, 0x4b3439, 0x835039]
    for (const s of [-1, 1])
      limb(
        [
          [s * 0.11, 0.45, 0, 0.235],
          [s * 0.74, -0.05, s * 0.18, 0.039],
        ],
        wood,
        4,
      )
    const foliage = pine
      ? [
          [0x0a4348, 0x10655d, 0x18866a, 0x409868],
          [0x134f52, 0x157961, 0x42a46f, 0x7dbb60],
          [0x103944, 0x175554, 0x21846d, 0x589758],
        ]
      : flower
        ? [
            [0xc34a78, 0xff7ea2, 0xffb9ce, 0xffdce6],
            [0xec7899, 0xffaac8, 0xffd6e6, 0xfff6ed],
            [0xb93976, 0xf86797, 0xff9ab5, 0xffbfcf],
          ]
        : [
            [0x8a163b, 0xce2136, 0xff462d, 0xff8330],
            [0xbc2531, 0xf94225, 0xff6821, 0xffac30],
            [0x73163b, 0xae1b39, 0xe82b36, 0xff592c],
          ]
    if (pine) {
      limb(
        [
          [0, -0.16, 0, 0.425],
          [-0.41, 1.28, -0.05, 0.276],
          [-0.12, 2.55, 0.11, 0.248],
          [0.9, 3.39, 0.02, 0.226],
          [0.76, 4.41, -0.15, 0.16],
          [1.74, 5.32, 0, 0.121],
          [1.93, 6.18, 0.12, 0.06],
        ],
        wood,
      )
      limb(
        [
          [-0.12, 2.33, 0.11, 0.171],
          [-1.54, 2.64, 0.03, 0.115],
          [-2.17, 3.24, 0.01, 0.05],
        ],
        wood,
        4,
      )
      limb(
        [
          [0.67, 3.22, 0.08, 0.143],
          [1.7, 3.01, 0.36, 0.101],
          [2.44, 3.61, 0.5, 0.05],
        ],
        wood,
        4,
      )
      limb(
        [
          [0.84, 4.16, -0.09, 0.119],
          [-0.03, 4.25, -0.66, 0.085],
          [-0.65, 4.72, -0.81, 0.034],
        ],
        wood,
        4,
      )
      limb(
        [
          [1.61, 5.17, 0.01, 0.102],
          [2.54, 4.78, -0.44, 0.079],
          [3.25, 5.08, -0.62, 0.032],
        ],
        wood,
        4,
      )
      limb(
        [
          [0.85, 3.44, 0, 0.117],
          [0.17, 3.77, 1.16, 0.084],
          [0.09, 4.15, 1.46, 0.04],
        ],
        wood,
        4,
      )
      for (const [x, y, z, w, d, k] of [
        [-2.12, 3.22, 0.04, 1.52, 1.07, 2],
        [-1.58, 3.52, -0.24, 1.05, 0.91, 1],
        [2.44, 3.52, 0.42, 1.58, 1.09, 2],
        [2.9, 3.79, 0.53, 1.06, 0.88, 0],
        [0.01, 4.14, 1.33, 1.32, 1.14, 0],
        [-0.64, 4.75, -0.73, 1.77, 1.16, 0],
        [-1.08, 5.03, -0.78, 0.95, 0.71, 1],
        [3.17, 5.09, -0.66, 1.47, 1.14, 1],
        [1.7, 5.99, 0, 2.09, 1.47, 0],
        [2.45, 6.28, 0.21, 1.22, 1.02, 1],
        [1.25, 6.51, -0.03, 1.21, 0.91, 1],
      ])
        cluster(x, y, z, w, 0.31 + w * 0.134, d, foliage[k], 7)
    } else {
      const flip = flower ? -1 : 1
      limb(
        [
          [0, -0.14, 0, 0.421],
          [0.35 * flip, 1.67, -0.1, 0.331],
          [-0.27 * flip, 3.28, 0.15, 0.239],
          [-0.22 * flip, 4.69, 0.17, 0.141],
          [0.51 * flip, 5.85, 0, 0.071],
        ],
        wood,
        6,
      )
      limb(
        [
          [0.26 * flip, 1.57, 0, 0.22],
          [1.41 * flip, 2.57, 0.54, 0.152],
          [2.57 * flip, 3.65, 0.33, 0.069],
        ],
        wood,
      )
      limb(
        [
          [-0.23 * flip, 3.12, 0.12, 0.193],
          [-1.99 * flip, 3.64, -0.21, 0.122],
          [-2.45 * flip, 4.27, -0.31, 0.046],
        ],
        wood,
      )
      limb(
        [
          [-0.21 * flip, 3.14, 0.13, 0.14],
          [0.14 * flip, 3.55, 1.64, 0.086],
          [-0.36 * flip, 3.99, 1.91, 0.04],
        ],
        wood,
      )
      limb(
        [
          [0.09, 2.54, 0, 0.133],
          [0.35 * flip, 3.08, -1.27, 0.091],
          [1.02 * flip, 4.31, -1.8, 0.052],
        ],
        wood,
      )
      limb(
        [
          [-0.25 * flip, 4.06, 0.13, 0.117],
          [-0.92 * flip, 4.73, 1.1, 0.059],
          [-1.3 * flip, 5.41, 1.23, 0.024],
        ],
        wood,
      )
      for (const [x, y, z, w, h, d, k] of [
        [2.71, 3.82, 0.21, 1.41, 0.84, 1.42, 2],
        [1.58, 4.38, 0.66, 1.82, 1.06, 1.37, 0],
        [1.18, 4.48, -1.72, 1.74, 0.92, 1.44, 2],
        [-0.77, 4.98, -1.75, 1.84, 0.98, 1.42, 0],
        [-2.39, 4.32, -0.31, 1.74, 0.96, 1.71, 2],
        [-1.84, 5.04, 0.3, 1.48, 1.16, 1.27, 0],
        [-0.36, 4.11, 1.97, 1.53, 0.84, 1.29, 2],
        [-1.26, 5.39, 1.41, 1.55, 0.94, 1.36, 1],
        [0.68, 5.42, 1.06, 1.65, 1.11, 1.43, 0],
        [-0.66, 5.89, -0.3, 1.89, 1.12, 1.72, 0],
        [1.61, 5.76, -0.32, 1.44, 1.26, 1.49, 1],
        [0.31, 6.41, 0.1, 1.57, 1.01, 1.53, 1],
      ]) {
        cluster(x * flip, y, z, w, h, d, foliage[k])
        for (let i = 0; i < 3; i++) {
          const a = tau * random(),
            u = x * flip + w * Math.cos(a),
            v = y - h * (0.24 + random() * 0.85),
            l = z + d * Math.sin(a)
          facet(
            foliage[k][3],
            [u - 0.144, v + 0.16, l],
            [u + 0.074, v - 0.09, l - 0.136],
            [u + 0.12, v + 0.19, l + 0.19 * Math.cos(a)],
          )
        }
      }
    }
  }
  function lantern() {
    const stone = 0x828d8c,
      slate = 0x505e68,
      moss = 0xa4b486
    let last
    function level(y, r, c) {
      const ring = square(y, r)
      if (last) join(last, ring, c)
      last = ring
    }
    function square(y, r) {
      return circle(4, 0, y, 0, r * Math.SQRT2, -Math.PI / 4)
    }
    const sections = [
      [-0.035, 0.241],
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
    level(1.097, 0.367, slate)
    level(1.165, 0.363, stone)
    level(1.236, 0.181, moss)
    level(1.347, 0.058, slate)
    cluster(0, 1.409, 0, 0.087, 0.109, 0.087, [slate, stone, moss, stone], 4)
  }
  function banner() {
    const pole = 0x50333a,
      gold = 0xf8ba49,
      ivory = 0xffecb9
    limb(
      [
        [0, 0, 0, 0.061],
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
    for (let i = 0; i < 21; i++) {
      const x = random() * 1.15 - 0.575,
        z = random() * 0.77 - 0.385,
        h = random() * 0.23 + 0.114
      const xt = x + random() * 0.26 - 0.13,
        zt = z + random() * 0.26 - 0.13
      facet(
        [0x4ba458, 0x87c65a, 0xc7dc6c, 0x328c5c][i % 4],
        [x - 0.061, -0.015, z],
        [x + 0.061, -0.015, z + 0.036],
        [xt, h, zt],
      )
      facet(0x639744, [x, -0.015, z - 0.051], [x, -0.015, z + 0.055], [xt, h, zt])
    }
    for (let i = 0; i < 5; i++) {
      const x = random() * 0.85 - 0.425,
        z = random() * 0.49 - 0.245,
        y = 0.27 + random() * 0.176
      facet(0x378044, [x - 0.022, 0, z], [x + 0.022, 0, z], [x, y, z])
      for (let j = 0; j < 5; j++) {
        const a = (tau * j) / 5,
          u = Math.sin(a),
          v = Math.cos(a)
        facet(
          i < 3 ? 0xd192ff : 0xfff4c4,
          [x, y, z],
          [x + 0.096 * u - 0.049 * v, y + 0.044, z + 0.096 * v + 0.049 * u],
          [x + 0.096 * u + 0.049 * v, y + 0.044, z + 0.096 * v - 0.049 * u],
        )
      }
      facet(
        0xffba27,
        [x - 0.039, y + 0.019, z - 0.019],
        [x + 0.039, y + 0.019, z - 0.019],
        [x, y + 0.019, z + 0.045],
      )
    }
  }
  function rocks() {
    const grey = [0x40515a, 0x6b8082, 0x899a93, 0xa9b4a3]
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
  g.computeBoundingSphere()
  return g
}

export function garden(world) {
  const group = new T.Group()
  for (const { kind, x, y, z, scale = 1, turn = 0 } of world.decor) {
    if (!shared.has(kind)) shared.set(kind, build(kind))
    const prop = new T.Mesh(shared.get(kind), surface)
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
