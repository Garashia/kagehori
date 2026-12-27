// Small articulated paper-doll rigs. Bake the facets of each rigid section once.
// Instances can leave the scene without destroying the shared mesh resources.
import * as T from 'three'

const geometry = new Map()
const material = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.81,
  metalness: 0.02,
  flatShading: true,
})
// A warm edge catches the light when an enemy can engage. Four shared
// materials let every rig use the same shader while telegraphing independently.
const alerts = [0x200906, 0x580e05, 0x8b2608, 0xb54810].map((tint) => {
  const m = material.clone()
  m.emissive.setHex(tint)
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float rim = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
       outgoingLight += (vec3(0.77,0.18,0.045) + totalEmissiveRadiance) * rim*rim*rim;
       #include <opaque_fragment>`,
    )
  }
  return m
})
const ink = 0x151530,
  trim = 0x44447a,
  silk = 0x2a2956,
  coal = 0x0d0b22
const gold = 0xffb322,
  sun = 0xffed7f,
  snow = 0xfffdda,
  silver = 0x91c6f5
const ruby = 0xe1162c,
  fire = 0xff4825,
  wine = 0x8d1331
const up = new T.Vector3(0, 1, 0),
  one = new T.Vector3(1, 1, 1)
const sq = [
  [-0.65, 1],
  [0.65, 1],
  [1, 0.59],
  [1, -0.59],
  [0.65, -1],
  [-0.65, -1],
  [-1, -0.59],
  [-1, 0.59],
]

function bake(design) {
  const pos = [],
    rgb = [],
    color = new T.Color(),
    v = new T.Vector3()
  let matrix = new T.Matrix4()
  function face(c, ...pts) {
    color.setHex(c)
    if (c === snow || c === sun) color.multiplyScalar(1.5)
    for (let i = 2; i < pts.length; i++) {
      for (const p of [pts[0], pts[i - 1], pts[i]]) {
        v.fromArray(p).applyMatrix4(matrix)
        pos.push(v.x, v.y, v.z)
        rgb.push(color.r, color.g, color.b)
      }
    }
  }
  function place(p, rotation, draw) {
    const old = matrix
    const q = rotation.isQuaternion ? rotation : new T.Quaternion().setFromEuler(new T.Euler(...rotation))
    matrix = old.clone().multiply(new T.Matrix4().compose(new T.Vector3(...p), q, one))
    draw()
    matrix = old
  }
  // Sections: [height, half-width, half-depth, colour up to the next ring].
  function hull(rows, sides = 8) {
    const path =
      sides === 'square'
        ? sq
        : Array.from({ length: sides }, (_, i) => {
            const angle = (Math.PI * 2 * (i - 0.5)) / sides
            return [Math.sin(angle), Math.cos(angle)]
          })
    let last, prev
    for (const [y, w, d, c] of rows) {
      const ring = path.map(([x, z]) => [x * w, y, z * d])
      if (!last) face(c, ...ring.slice().reverse())
      else
        for (let i = 0; i < path.length; i++) {
          const j = (i + 1) % path.length
          face(prev, last[i], last[j], ring[j], ring[i])
        }
      prev = c
      last = ring
    }
    face(prev, ...last)
  }
  function oval(c, p, w, h, d = w, sides = 8) {
    place(p, [], () =>
      hull(
        [
          [-h, 0.48 * w, 0.48 * d, c],
          [-0.44 * h, w, d, c],
          [0.45 * h, w, d, c],
          [h, 0.55 * w, 0.55 * d, c],
        ],
        sides,
      ),
    )
  }
  function rod(c, a, b, r, s = r, n = 7) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a))
    const h = axis.length()
    place(a, new T.Quaternion().setFromUnitVectors(up, axis.normalize()), () => {
      hull(
        [
          [0, r, r, c],
          [h, s, s, c],
        ],
        n,
      )
    })
  }
  // Convex inlays, drawn in the XY plane with the front face at z.
  function plate(c, z, pts, t = 0.025, side = c) {
    let a = pts.map(([x, y]) => [x, y, z])
    const area = a.reduce((sum, [x, y], i) => {
      const [x2, y2] = a[(i + 1) % a.length]
      return sum + x * y2 - x2 * y
    }, 0)
    if (area < 0) a.reverse()
    const b = a.map(([x, y]) => [x, y, z - t])
    face(c, ...a)
    face(side, ...b.slice().reverse())
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      face(side, a[i], b[i], b[j], a[j])
    }
  }
  function gem(c, x, y, z, w, h) {
    plate(
      c,
      z,
      [
        [x - w, y],
        [x, y + h],
        [x + w, y],
        [x, y - h],
      ],
      0.04,
    )
  }
  design({ place, face, hull, oval, rod, plate, gem })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

const both = [-1, 1]
function part(parent, key, p, draw) {
  if (!geometry.has(key)) geometry.set(key, bake(draw))
  const m = new T.Mesh(geometry.get(key), material)
  m.position.set(...p)
  m.name = key
  m.castShadow = true
  parent.add(m)
  return m
}

// Fitted lacquered shell, brass flanges, vermilion sash, sparking hemp fuse.
// Stowed and thrown copies share a single baked mesh and material.
export function powderBomb(root) {
  return part(root, 'powder-bomb', [0, 0, 0], ({ hull, rod, place, gem }) => {
    hull(
      [
        [-0.22, 0.048, 0.048, coal],
        [-0.19, 0.115, 0.115, ink],
        [-0.133, 0.178, 0.178, ink],
        [-0.066, 0.211, 0.211, gold],
        [-0.052, 0.224, 0.224, wine],
        [-0.034, 0.227, 0.227, ruby],
        [0.04, 0.227, 0.227, fire],
        [0.055, 0.223, 0.223, gold],
        [0.068, 0.212, 0.212, 0x272753],
        [0.14, 0.17, 0.17, 0x3a3b70],
        [0.19, 0.112, 0.112, trim],
        [0.216, 0.073, 0.073, gold],
        [0.228, 0.09, 0.09, ink],
        [0.265, 0.087, 0.087, sun],
        [0.278, 0.082, 0.082, gold],
      ],
      12,
    )
    for (let i = 0; i < 4; i++)
      place([0, 0, 0], [0, Math.PI * 0.5 * i, 0], () => {
        gem(sun, 0, 0, 0.225, 0.059, 0.075)
        gem(wine, 0, 0, 0.229, 0.031, 0.041)
      })
    rod(wine, [0, 0.274, 0], [0, 0.285, 0], 0.046)
    rod(sun, [0, 0.282, 0], [0.011, 0.358, 0], 0.024)
    rod(gold, [0.008, 0.349, 0], [0.054, 0.41, 0], 0.024)
    rod(sun, [0.046, 0.402, 0], [0.12, 0.431, 0], 0.023)
    rod(fire, [0.112, 0.43, 0], [0.148, 0.427, 0], 0.025)
  })
}

function ninja(rig) {
  const body = part(rig, 'shinobi', [0, 0, 0], ({ hull, place, oval, plate, rod, gem }) => {
    hull(
      [
        [0.16, 0.23, 0.18, ink],
        [0.28, 0.33, 0.23, silk],
        [0.39, 0.265, 0.21, ink],
        [0.49, 0.29, 0.24, trim],
        [0.68, 0.37, 0.245, silk],
        [0.79, 0.24, 0.2, silk],
      ],
      'square',
    )
    plate(ink, 0.252, [
      [-0.21, 0.69],
      [-0.095, 0.73],
      [0.15, 0.49],
      [0.02, 0.48],
    ])
    plate(silk, 0.257, [
      [0.14, 0.72],
      [0.25, 0.68],
      [0.025, 0.47],
      [-0.11, 0.47],
    ])
    gem(gold, 0, 0.439, 0.255, 0.098, 0.076)
    for (const s of both) oval(silk, [s * 0.308, 0.62, 0], 0.166, 0.15, 0.154)
    rod(ink, [0.31, 0.64, 0.02], [0.44, 0.4, 0.16], 0.126, 0.09)
    rod(gold, [0.38, 0.496, 0.107], [0.397, 0.461, 0.13], 0.126)
    oval(ink, [0.425, 0.414, 0.168], 0.109, 0.114, 0.116, 6)
    // A wrapped scabbard worn diagonally across the spine.
    place([0.02, 0.52, -0.25], [0, 0, 0.93], () => {
      hull(
        [
          [-0.67, 0.068, 0.068, gold],
          [-0.6, 0.07, 0.07, ink],
          [0.54, 0.07, 0.07, gold],
          [0.6, 0.073, 0.073, ink],
          [0.77, 0.052, 0.052, gold],
          [0.82, 0.052, 0.052, gold],
        ],
        6,
      )
    })
    hull(
      [
        [0.587, 0.24, 0.26, wine],
        [0.68, 0.417, 0.39, ruby],
        [0.793, 0.398, 0.349, fire],
      ],
      'square',
    )
    oval(ruby, [-0.285, 0.71, -0.315], 0.17, 0.14, 0.182)
  })
  // Turn the mask upward so the eyes are readable at dungeon-camera angles.
  const head = part(body, 'hood', [0, 1.066, 0.012], ({ hull, plate, gem, oval, rod }) => {
    hull(
      [
        [-0.4, 0.31, 0.3, ink],
        [-0.27, 0.443, 0.39, silk],
        [-0.083, 0.497, 0.425, ink],
        [0.161, 0.496, 0.445, silk],
        [0.28, 0.454, 0.414, silk],
        [0.386, 0.32, 0.304, trim],
        [0.427, 0.16, 0.17, trim],
      ],
      'square',
    )
    rod(silk, [0, 0.35, -0.195], [0, 0.535, -0.46], 0.204, 0.002, 7)
    rod(ink, [0.169, 0.313, -0.216], [0.221, 0.398, -0.398], 0.104, 0.003, 6)
    hull(
      [
        [-0.116, 0.485, 0.431, coal],
        [0.108, 0.51, 0.452, coal],
      ],
      'square',
    )
    for (const s of both) {
      const eye = [
        [0.042, -0.021],
        [0.272, 0.076],
        [0.237, -0.048],
        [0.17, -0.091],
        [0.092, -0.072],
      ]
      plate(
        snow,
        0.463,
        eye.map(([x, y]) => [s * x, y]),
        0.022,
        gold,
      )
    }
    hull(
      [
        [-0.37, 0.371, 0.369, wine],
        [-0.278, 0.488, 0.436, ruby],
        [-0.161, 0.495, 0.452, fire],
        [-0.111, 0.487, 0.45, fire],
      ],
      'square',
    )
    plate(ruby, 0.469, [
      [-0.334, -0.118],
      [0, -0.079],
      [0.334, -0.117],
      [0.11, -0.216],
      [-0.13, -0.216],
    ])
    hull(
      [
        [0.092, 0.507, 0.458, ink],
        [0.134, 0.515, 0.464, trim],
        [0.258, 0.484, 0.452, ink],
        [0.275, 0.472, 0.432, silk],
      ],
      'square',
    )
    plate(
      0x63719e,
      0.475,
      [
        [-0.298, 0.107],
        [-0.255, 0.257],
        [0.255, 0.257],
        [0.298, 0.107],
        [0, 0.068],
      ],
      0.048,
      ink,
    )
    for (const s of both) {
      plate(gold, 0.498, [
        [0, 0.081],
        [s * 0.082, 0.115],
        [s * 0.062, 0.174],
        [0, 0.15],
      ])
      plate(sun, 0.499, [
        [s * 0.082, 0.115],
        [s * 0.105, 0.181],
        [s * 0.087, 0.256],
        [s * 0.062, 0.174],
      ])
      gem(silver, s * 0.212, 0.181, 0.487, 0.023, 0.027)
    }
  })
  const arm = part(body, 'throwing-arm', [-0.31, 0.64, 0.02], ({ rod, oval }) => {
    rod(ink, [0, 0, 0], [-0.13, -0.24, 0.14], 0.126, 0.09)
    rod(gold, [-0.07, -0.144, 0.087], [-0.087, -0.179, 0.11], 0.126)
    oval(ink, [-0.115, -0.226, 0.148], 0.109, 0.114, 0.116, 6)
  })
  rig.parent.userData.arm = arm
  const legs = both.map((s) =>
    part(rig, 'tabi', [s * 0.15, 0.248, 0], ({ rod, oval }) => {
      rod(ink, [0, 0.042, 0], [0, -0.145, 0.011], 0.129, 0.11)
      rod(trim, [0, -0.073, 0.007], [0, -0.131, 0.012], 0.123)
      oval(coal, [0, -0.174, 0.06], 0.129, 0.074, 0.176, 'square')
    }),
  )
  const sword = part(body, 'katana', [0.434, 0.43, 0.177], ({ hull, plate, place }) => {
    hull(
      [
        [-0.225, 0.045, 0.045, gold],
        [-0.171, 0.045, 0.045, ink],
        [0.142, 0.042, 0.042, gold],
        [0.16, 0.105, 0.105, gold],
        [0.208, 0.105, 0.105, ink],
        [0.264, 0.049, 0.049, ink],
      ],
      8,
    )
    place([0, 0, 0], [0, -0.55, 0], () => {
      plate(
        silver,
        0.02,
        [
          [-0.052, 0.25],
          [0.061, 0.25],
          [0.064, 0.853],
          [0.036, 1.13],
          [-0.042, 1.01],
        ],
        0.044,
        0x5492d5,
      )
      plate(
        snow,
        0.028,
        [
          [-0.048, 0.25],
          [-0.009, 0.25],
          [0.036, 1.13],
          [-0.049, 1.008],
        ],
        0.015,
      )
    })
  })
  const scarf = part(body, 'ribbon', [-0.26, 0.699, -0.3], ({ face }) => {
    // Fold each tail along its length, so it doesn't vanish edge-on.
    function tail(points) {
      let ring
      for (const [x, y, z, w] of points) {
        const next = [
          [x - 0.29 * w, y + w, z - 0.27 * w],
          [x, y, z + 0.65 * w],
          [x + 0.29 * w, y - w, z + 0.27 * w],
          [x, y, z - 0.65 * w],
        ]
        if (ring)
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4
            face([fire, ruby, wine, ruby][i], ring[i], next[i], next[j], ring[j])
          }
        ring = next
      }
    }
    tail([
      [0.04, 0, 0, 0.08],
      [-0.27, 0.05, -0.24, 0.139],
      [-0.532, 0.244, -0.38, 0.153],
      [-0.788, 0.303, -0.62, 0.174],
      [-1.023, 0.224, -0.723, 0.143],
      [-1.35, 0.279, -0.826, 0.002],
    ])
    tail([
      [0.014, 0, 0, 0.065],
      [-0.32, -0.093, -0.146, 0.09],
      [-0.586, -0.031, -0.25, 0.098],
      [-0.755, 0.081, -0.27, 0.071],
      [-1.055, 0.134, -0.293, 0.002],
    ])
  })
  // The digging kunai has gold collars and three spiral cutting flutes.
  // Its local +Y is the point, so the wrist can follow the camera pitch.
  const steelBlue = 0x356097
  const auger = part(body, 'earth-kunai', [0.427, 0.415, 0.175], ({ hull, face }) => {
    hull(
      [
        [-0.21, 0.055, 0.055, gold],
        [-0.17, 0.052, 0.052, ink],
        [0.115, 0.054, 0.054, steelBlue],
        [0.168, 0.151, 0.151, gold],
        [0.228, 0.175, 0.175, ink],
        [0.286, 0.129, 0.129, steelBlue],
        [0.36, 0.165, 0.165, 0x29f4ed],
        [0.42, 0.161, 0.161, ink],
        [1.18, 0.01, 0.01, snow],
      ],
      8,
    )
    for (let j = 0; j < 3; j++) {
      let previous
      for (let i = 0; i <= 9; i++) {
        const t = i / 9,
          angle = (j * Math.PI * 2) / 3 + t * 4.7,
          y = 0.413 + 0.823 * t,
          r = 0.224 * (1 - t) + 0.003
        const pt = (theta, k) => [r * k * Math.sin(theta), y, r * k * Math.cos(theta)]
        const edge = [pt(angle - 0.87, 0.64), pt(angle, 1.2), pt(angle + 0.97, 0.68)]
        if (previous) {
          face(i % 4 === 1 ? 0xd9ffff : 0x70fff0, previous[0], previous[1], edge[1], edge[0])
          face(i > 5 ? silver : steelBlue, previous[1], previous[2], edge[2], edge[1])
        }
        previous = edge
      }
    }
  })
  return (t, m, a, air = 0, borePitch, aiming, toss = 0) => {
    auger.visible = Number.isFinite(borePitch)
    sword.visible = !auger.visible
    const lift = Math.abs(air),
      step = Math.sin(t * 15) * m * (1 - lift),
      slash = Math.sin(Math.PI * a)
    body.position.y = Math.sin(t * 3.5) * 0.017 + 0.069 * Math.abs(step) - slash * 0.043 + 0.044 * lift
    body.rotation.set(
      0.14 * m + 0.105 * slash - 0.22 * air,
      -0.11 * step + 0.74 * slash + 0.22 * lift,
      -0.079 * step - 0.079 * air,
    )
    head.rotation.set(-0.49 - 0.12 * m, -0.21 * slash, -0.046 * Math.sin(t * 3.6))
    legs[0].rotation.x = step * 0.89 - 0.89 * lift - 0.27 * air
    legs[1].rotation.x = -step * 0.89 + 0.96 * lift
    scarf.rotation.set(
      0.27 * m + Math.sin(6.5 * t) * 0.173 - 0.51 * air,
      Math.sin(t * 4.8) * 0.215,
      -0.084 * Math.cos(t * 5.2),
    )
    sword.rotation.set(
      0.47 + 0.22 * m + 1.02 * slash - 0.26 * air,
      -0.4 * slash,
      -0.98 - 0.13 * step + 1.47 * slash + 0.47 * air,
    )
    arm.rotation.set(-toss * 1.14, 0, aiming ? -1.73 : -0.86 * toss, 'ZXY')
    if (aiming || toss) {
      body.rotation.y += aiming ? -0.13 : 0.55 * toss
      body.rotation.x += 0.28 * toss
      scarf.rotation.x += 0.48 * toss
    }
    if (auger.visible) {
      const down = Math.sin(borePitch),
        strike = Math.sin(Math.PI * Math.min(1, a * 1.28))
      const lean = 0.43 * down + 0.11 + 0.14 * strike
      body.rotation.set(lean, -0.32 + 0.35 * strike, -0.135)
      body.position.y = 0.062 - 0.081 * strike
      head.rotation.set(0.21 * down - 0.23, 0.12, -0.071)
      legs[0].rotation.x = -0.49
      legs[1].rotation.x = 0.52
      scarf.rotation.x = 0.11 + 0.4 * strike - 0.19 * down
      auger.rotation.set(
        Math.PI * 0.5 + borePitch - lean - 0.49 * (1 - strike),
        t * 24,
        -0.23 + 0.155 * strike + Math.min(0, down) * 0.218,
        'XZY',
      )
      auger.position.set(0.427, 0.42 - 0.18 * down * strike, 0.16 + 0.24 * strike * Math.cos(borePitch))
    }
  }
}

function ogre(rig, boss) {
  const skin = boss ? 0xc42c47 : 0xf35043,
    red = boss ? 0x951c43 : 0xcb2936
  const face = boss ? 0xf95040 : 0xff7245
  const armor = 0x322040,
    edge = 0x7c4672
  const body = part(rig, boss ? 'shogun' : 'oni', [0, 0, 0], ({ hull, rod, plate, place, oval, gem }) => {
    hull(
      [
        [0.105, 0.231, 0.165, ink],
        [0.25, 0.404, 0.285, armor],
        [0.391, 0.351, 0.288, gold],
        [0.477, 0.362, 0.289, boss ? armor : skin],
        [0.656, 0.45, 0.31, boss ? edge : skin],
        [0.74, 0.37, 0.27, red],
      ],
      'square',
    )
    for (const s of both) {
      oval(red, [s * 0.21, 0.101, 0.053], 0.161, 0.101, 0.202, 6)
      oval(skin, [s * 0.4, 0.58, 0.0], 0.189, 0.191, 0.19, 7)
      oval(red, [s * 0.496, 0.398, 0.138], 0.139, 0.145, 0.185, 7)
      rod(ink, [s * 0.45, 0.52, 0.032], [s * 0.484, 0.437, 0.095], 0.16, 0.161)
      rod(gold, [s * 0.467, 0.48, 0.068], [s * 0.477, 0.45, 0.083], 0.17, 0.169)
      if (boss) {
        place([s * 0.51, 0.566, -0.02], [0, 0, -s * 0.4], () => {
          hull(
            [
              [-0.142, 0.188, 0.245, armor],
              [-0.068, 0.214, 0.265, gold],
              [-0.026, 0.215, 0.259, edge],
              [0.026, 0.184, 0.245, armor],
              [0.125, 0.203, 0.27, gold],
              [0.159, 0.204, 0.272, armor],
              [0.233, 0.167, 0.218, armor],
            ],
            'square',
          )
          rod(sun, [0, 0.194, 0], [s * 0.079, 0.386, -0.022], 0.074, 0.007)
        })
        for (let j = 0; j < 3; j++) {
          place([s * 0.281, 0.35 - 0.08 * j, 0.019], [0, 0, -s * 0.339], () => {
            hull(
              [
                [-0.041, 0.16, 0.27, edge],
                [-0.011, 0.16, 0.28, armor],
                [0.066, 0.143, 0.238, armor],
              ],
              'square',
            )
          })
        }
      }
    }
    gem(gold, 0, 0.41, 0.311, 0.146, 0.115)
    gem(ink, 0, 0.409, 0.326, 0.073, 0.07)
    place([0, 0.973, 0], [-0.45, 0, 0], () => {
      hull(
        [
          [-0.352, 0.32, 0.293, red],
          [-0.262, 0.465, 0.391, skin],
          [-0.1, 0.502, 0.426, face],
          [0.18, 0.506, 0.422, red],
          [0.286, 0.382, 0.329, red],
          [0.313, 0.263, 0.24, skin],
        ],
        'square',
      )
      if (!boss) oval(armor, [0, 0.222, -0.11], 0.409, 0.166, 0.329)
      for (const s of both) {
        rod(red, [s * 0.383, 0, -0.005], [s * 0.657, 0.159, -0.02], 0.155, 0.014)
        rod(gold, [s * 0.257, 0.185, 0.108], [s * 0.328, 0.362, 0.085], 0.126, 0.089)
        rod(sun, [s * 0.321, 0.337, 0.086], [s * 0.31, 0.516, 0.066], 0.094, 0.005)
        plate(coal, 0.441, [
          [s * 0.041, 0.03],
          [s * 0.338, 0.134],
          [s * 0.284, -0.063],
          [s * 0.12, -0.097],
        ])
        plate(sun, 0.452, [
          [s * 0.081, 0.005],
          [s * 0.32, 0.084],
          [s * 0.247, -0.052],
          [s * 0.152, -0.065],
        ])
        rod(ink, [s * 0.055, 0.058, 0.426], [s * 0.32, 0.148, 0.397], 0.05, 0.067, 5)
      }
      plate(
        ink,
        0.443,
        [
          [-0.281, -0.124],
          [0, -0.083],
          [0.281, -0.124],
          [0.17, -0.246],
          [-0.17, -0.246],
        ],
        0.08,
      )
      for (const s of both) rod(snow, [s * 0.17, -0.229, 0.444], [s * 0.204, -0.066, 0.47], 0.055, 0.004, 5)
      oval(red, [0, -0.044, 0.438], 0.098, 0.064, 0.061, 5)
      if (boss) {
        hull(
          [
            [0.125, 0.59, 0.506, ink],
            [0.18, 0.627, 0.538, gold],
            [0.223, 0.627, 0.537, armor],
            [0.29, 0.516, 0.457, ink],
            [0.398, 0.416, 0.395, edge],
            [0.475, 0.271, 0.235, armor],
          ],
          10,
        )
        for (const s of both) {
          place([s * 0.502, 0.046, -0.048], [0, 0, -s * 0.2], () => {
            hull(
              [
                [-0.245, 0.128, 0.327, gold],
                [-0.223, 0.146, 0.35, armor],
                [-0.107, 0.134, 0.343, edge],
                [-0.062, 0.146, 0.352, armor],
                [0.117, 0.114, 0.294, armor],
              ],
              'square',
            )
          })
          plate(
            gold,
            0.562,
            [
              [s * 0.032, 0.141],
              [s * 0.459, 0.28],
              [s * 0.417, 0.419],
              [s * 0.084, 0.302],
            ],
            0.119,
          )
          plate(
            sun,
            0.569,
            [
              [s * 0.417, 0.42],
              [s * 0.457, 0.276],
              [s * 0.568, 0.592],
            ],
            0.082,
            gold,
          )
        }
        rod(armor, [0, 0.258, 0.33], [0, 0.268, 0.534], 0.182, 0.115)
        gem(gold, 0, 0.299, 0.559, 0.169, 0.219)
        gem(ruby, 0, 0.3, 0.582, 0.102, 0.129)
        gem(sun, 0, 0.33, 0.595, 0.044, 0.065)
      }
    })
  })
  const club = part(body, boss ? 'kanabo' : 'club', [0.498, 0.406, 0.177], ({ hull, rod }) => {
    hull(
      [
        [-0.182, 0.056, 0.056, gold],
        [-0.113, 0.06, 0.06, ink],
        [0.238, 0.069, 0.069, gold],
        [0.277, 0.121, 0.121, armor],
        [0.691, 0.146, 0.146, edge],
        [0.756, 0.145, 0.145, boss ? gold : ink],
        [0.818, 0.125, 0.125, armor],
      ],
      7,
    )
    for (let j = 0; j < 5; j++) {
      const c = Math.cos(1.257 * j),
        s = Math.sin(1.257 * j)
      for (const h of [0.389, 0.622])
        rod(
          boss ? sun : silver,
          [0.078 * c, h, 0.078 * s],
          [0.218 * c, h + 0.042, 0.218 * s],
          0.056,
          0.006,
          5,
        )
    }
  })
  if (boss) rig.scale.setScalar(1.324)
  return (t, m, a) => {
    const step = Math.sin(t * (boss ? 8 : 11)) * m,
      ready = Math.sin(Math.min(1, a / 0.58) * Math.PI * 0.5),
      strike = Math.max(0, (a - 0.72) / 0.28) ** 2,
      lift = ready - strike
    body.position.y = 0.096 * Math.abs(step) + 0.012 * (1 + Math.cos(t * 4)) + 0.08 * lift
    body.rotation.set(
      0.093 * m - 0.22 * lift + 0.31 * strike,
      0.151 * step - 0.35 * lift + 0.42 * strike,
      -0.126 * step - 0.11 * lift,
    )
    club.position.y = 0.406 + 0.35 * lift
    club.rotation.set(
      0.13 - 0.76 * lift + 1.69 * strike,
      0.03,
      -0.52 + 0.131 * Math.cos(t * 5) + 0.42 * ready,
    )
  }
}

function bat(rig) {
  const body = part(rig, 'bat', [0, 0.79, 0], ({ hull, rod, plate, oval }) => {
    hull(
      [
        [-0.321, 0.15, 0.124, ink],
        [-0.16, 0.334, 0.247, 0x54226e],
        [0.042, 0.393, 0.28, 0x702e99],
        [0.204, 0.311, 0.23, 0x9b4baf],
        [0.263, 0.218, 0.156, ink],
      ],
      'square',
    )
    for (const s of both) {
      rod(0x622984, [s * 0.218, 0.14, -0.038], [s * 0.369, 0.449, -0.073], 0.148, 0.003, 5)
      plate(
        0xff6e97,
        0.114,
        [
          [s * 0.176, 0.16],
          [s * 0.308, 0.156],
          [s * 0.352, 0.348],
        ],
        0.064,
      )
      plate(ink, 0.297, [
        [s * 0.021, 0.021],
        [s * 0.248, 0.121],
        [s * 0.213, -0.059],
        [s * 0.076, -0.098],
      ])
      plate(sun, 0.305, [
        [s * 0.051, -0.001],
        [s * 0.207, 0.069],
        [s * 0.156, -0.049],
        [s * 0.103, -0.061],
      ])
      rod(snow, [s * 0.11, -0.11, 0.265], [s * 0.082, -0.221, 0.263], 0.045, 0.002, 5)
    }
    oval(0xf03f82, [0, -0.072, 0.293], 0.055, 0.044, 0.042, 5)
  })
  const wings = both.map((s) =>
    part(body, 'wing' + s, [s * 0.273, -0.003, -0.02], ({ plate, rod }) => {
      const pts = [
        [0, 0.056],
        [0.253, 0.262],
        [0.571, 0.287],
        [0.715, -0.041],
        [0.437, 0.026],
        [0.349, -0.185],
        [0.198, -0.078],
        [0, -0.21],
      ]
      const p = pts.map(([x, y]) => [s * x, y])
      const panel = (c, indices) =>
        plate(
          c,
          0.018,
          indices.map((i) => p[i]),
          0.061,
          0x391749,
        )
      panel(0x9d3383, [0, 1, 6, 7])
      panel(0xe45298, [1, 4, 5, 6])
      panel(0xbc3d87, [1, 2, 3, 4])
      for (const [i, j] of [
        [0, 1],
        [1, 2],
        [2, 3],
        [1, 5],
      ])
        rod(0x582068, [...p[i], 0.02], [...p[j], 0.02], 0.046, 0.018, 5)
    }),
  )
  return (t, m, a) => {
    const lift = Math.sin(Math.PI * a),
      dive = a ** 5
    body.position.y = 0.858 + 0.106 * Math.sin(6 * t) + 0.29 * lift - 0.13 * dive
    body.position.z = -0.18 * lift + 0.32 * dive
    body.rotation.x = -0.46 + 0.12 * m + 0.32 * dive
    for (let i = 0; i < 2; i++)
      wings[i].rotation.z =
        both[i] * (0.602 * Math.sin(t * (13 + m * 5)) * (1 - lift) + 0.93 * lift - 0.081)
  }
}

function mushroom(rig) {
  rig.scale.setScalar(1.081)
  const body = part(rig, 'toadstool', [0, 0, 0], ({ hull, oval, plate, rod, place }) => {
    const mint = 0x9cfb89,
      jade = 0x008d78,
      dark = 0x153748,
      cap = 0x2ac49a
    for (const s of both) {
      oval(dark, [s * 0.179, 0.104, 0.061], 0.148, 0.104, 0.189, 6)
      rod(jade, [s * 0.221, 0.366, 0.02], [s * 0.462, 0.49, 0.109], 0.105, 0.071, 6)
      oval(mint, [s * 0.448, 0.484, 0.107], 0.096, 0.098, 0.09, 5)
    }
    place([0, 0.439, 0.018], [-0.406, 0, 0], () => {
      hull(
        [
          [-0.312, 0.216, 0.198, jade],
          [-0.213, 0.331, 0.255, 0x56ca87],
          [0.035, 0.29, 0.277, mint],
          [0.26, 0.244, 0.213, mint],
        ],
        'square',
      )
      for (const s of both) {
        plate(dark, 0.291, [
          [s * 0.049, -0.011],
          [s * 0.183, 0.064],
          [s * 0.158, -0.085],
          [s * 0.083, -0.097],
        ])
        plate(snow, 0.296, [
          [s * 0.081, -0.016],
          [s * 0.155, 0.016],
          [s * 0.126, -0.058],
          [s * 0.096, -0.058],
        ])
      }
      rod(jade, [0, -0.141, 0.233], [0, -0.144, 0.39], 0.084, 0.096, 7)
      rod(dark, [0, -0.144, 0.39], [0, -0.144, 0.401], 0.065, 0.068, 7)
      hull(
        [
          [0.095, 0.243, 0.209, 0xffde8d],
          [0.127, 0.488, 0.428, 0xffb452],
          [0.208, 0.607, 0.545, dark],
          [0.268, 0.609, 0.541, jade],
          [0.497, 0.48, 0.439, cap],
          [0.658, 0.296, 0.283, cap],
          [0.715, 0.139, 0.138, cap],
        ],
        10,
      )
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3
        place([0.423 * Math.sin(angle), 0.499, 0.397 * Math.cos(angle)], [-0.0, angle, 0], () => {
          place([0, 0, 0], [0.793, 0, 0], () =>
            oval(i % 2 ? mint : 0xffed88, [0, 0, 0], 0.122, 0.046, 0.14, 6),
          )
        })
      }
      oval(sun, [0, 0.706, 0], 0.17, 0.034, 0.167, 7)
    })
  })
  return (t, m, a) => {
    const bounce = Math.abs(Math.sin(t * 6)) * m,
      puff = Math.sin(Math.min(1, a / 0.69) * Math.PI * 0.5) - 1.25 * a ** 7
    body.position.y = 0.134 * bounce
    body.scale.set(
      1 + 0.128 * puff,
      1 + Math.sin(t * 4) * 0.036 + 0.063 * bounce - 0.173 * puff,
      1 + 0.128 * puff,
    )
    body.rotation.set(0.067 * m + 0.188 * puff, 0, 0.126 * Math.sin(t * 6) * m)
  }
}

export function actor(kind) {
  const root = new T.Group(),
    rig = new T.Group()
  root.add(rig)
  root.name = kind
  const update =
    kind === 'ninja'
      ? ninja(rig)
      : kind === 'bat'
        ? bat(rig)
        : kind === 'mushroom'
          ? mushroom(rig)
          : ogre(rig, kind === 'boss')
  root.userData.animate = update
  if (kind !== 'ninja') {
    let current = material
    root.userData.alert = (front, charge) => {
      const next = front ? alerts[charge > 0 ? Math.min(3, 1 + Math.floor(charge * 3)) : 0] : material
      if (next === current) return
      current = next
      rig.traverse((o) => {
        if (o.isMesh) o.material = next
      })
    }
  }
  update(0, 0, 0)
  return root
}
