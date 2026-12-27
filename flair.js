import * as T from 'three'

// One dynamic mesh for the whole wind field. The coordinates wrap around the
// player only at the distant edge of the field, never while a petal is close.
export function flair(scene, w, software = false) {
  const biome = Math.floor(((w.d || 1) - 1) / 3) % 4
  const palette = [
    [0xffbdde, 0xff74a2, 0xffebf3, 0xffa1b8],
    [0xf55124, 0xffc742, 0xff832e, 0xff3519],
    [0xffed97, 0x86fbff, 0xabafff, 0xedccff],
    [0xffffff, 0xdaf5ff, 0xedfcff, 0xc3eaff],
  ][biome]
  const count = software ? 64 : 154
  const geo = new T.BufferGeometry()
  const mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const field = new T.Mesh(geo, mat)
  field.name = 'wind'
  field.userData.dispose = true
  field.frustumCulled = false
  const points = new T.BufferAttribute(new Float32Array(count * 15), 3).setUsage(T.DynamicDrawUsage)
  const indices = [],
    colours = [],
    leaves = []
  let seed = (w.seed || 17) >>> 0
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < count; i++) {
    const k = i * 5
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4)
    const c = new T.Color(palette[i % 4])
    for (const s of [0.76, 0.91, 1.18, 1.22, 0.97]) colours.push(s * c.r, s * c.g, s * c.b)
    leaves.push([
      rnd() * 26,
      rnd() * 12,
      rnd() * 26,
      rnd() * 6.283,
      0.58 + rnd() * 0.89,
      0.034 + rnd() * 0.063,
    ])
  }
  geo.setAttribute('position', points)
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.setIndex(indices)
  scene.add(field)
  const wrap = (x) => x - 26 * Math.floor(x / 26 + 0.5)
  let t = w.time || 0
  return function update(dt, p) {
    t += dt
    field.visible = p.y > -4
    if (!field.visible) return
    field.position.set(p.x, 0, p.z)
    for (let i = 0; i < count; i++) {
      const [u, v, j, a, s, r] = leaves[i]
      const b = a + t * s
      const x = wrap(u - p.x + t * (0.57 + s * 0.38) + Math.sin(b) * 0.86)
      const z = wrap(j - p.z + Math.cos(b * 0.73) * 0.83 + t * 0.21)
      let y = (v - t * s * 0.89) % 12
      if (y < 0) y += 12
      const size = r * Math.min(1, (12 - y) * 1.7, y, 13 - Math.max(Math.abs(x), Math.abs(z)))
      const pitch = b * 2.37,
        turn = 1.5 * b
      const span = size * Math.sin(pitch),
        tx = span * Math.sin(turn),
        tz = span * Math.cos(turn)
      const ty = size * Math.cos(pitch),
        sx = size * 0.59 * Math.cos(turn),
        sz = -size * 0.59 * Math.sin(turn)
      y += Math.sin(b * 2) * 0.146
      const k = i * 5
      points.setXYZ(k, x - tx, y - ty, z - tz)
      points.setXYZ(k + 1, x + sx, y + 0.04 * ty, z + sz)
      points.setXYZ(k + 2, x + 0.38 * sx + tx, y + ty, z + 0.38 * sz + tz)
      points.setXYZ(k + 3, x - 0.38 * sx + 0.89 * tx, y + ty * 0.89, z - 0.38 * sz + 0.89 * tz)
      points.setXYZ(k + 4, x - sx, y + 0.09 * ty, z - sz)
    }
    points.needsUpdate = true
  }
}
