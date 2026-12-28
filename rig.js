// Shared bench for the paper-doll rigs. Facets of each rigid section are baked
// once and reused, so instances can leave the scene without freeing meshes.
import * as T from 'three'

const geometry = new Map()
export const material = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.81,
  metalness: 0.02,
  flatShading: true,
})
// A warm edge catches the light when an enemy can engage. Four shared
// materials let every rig use the same shader while telegraphing independently.
export const alerts = [0x200906, 0x580e05, 0x8b2608, 0xb54810].map((tint) => {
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
export const ink = 0x151530,
  trim = 0x44447a,
  silk = 0x2a2956,
  coal = 0x0d0b22
export const gold = 0xffb322,
  sun = 0xffed7f,
  snow = 0xfffdda,
  silver = 0x91c6f5
export const ruby = 0xe1162c,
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

export function bake(design) {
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

export const both = [-1, 1]
export function part(parent, key, p, draw) {
  if (!geometry.has(key)) geometry.set(key, bake(draw))
  const m = new T.Mesh(geometry.get(key), material)
  m.position.set(...p)
  m.name = key
  m.castShadow = true
  parent.add(m)
  return m
}
