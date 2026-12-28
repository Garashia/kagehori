import * as T from 'three'

// One dynamic mesh for airborne realm-themed wind particles (ginkgo leaves, crimson maples,
// cyan stardust motes, golden sun-pollen shards).
export function flair(scene, w, software = false) {
  const biome = w.land?.realm ?? (Math.max(1, w.d | 0) - 1) % 4
  const palette = [
    [0xffd56b, 0xff7b42, 0xffeec2, 0x45e8be], // 0: Quarry amber leaves & mint dust
    [0xff3358, 0xffa63d, 0x73f5ce, 0xffd1e0], // 1: Jade Citadel crimson maples & wisps
    [0x4bf0f5, 0xf28cff, 0xffe89c, 0xa88eff], // 2: Astral cyan/gold stardust
    [0xffe178, 0x42d9f5, 0xffffff, 0xff7a75], // 3: Porcelain sun-pollen & coral flecks
  ][biome]
  const count = software ? 70 : 180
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
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < count; i++) {
    const k = i * 5
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 3, k + 4)
    const c = new T.Color(palette[i % 4])
    for (const s of [0.8, 0.95, 1.2, 1.22, 1.0]) colours.push(s * c.r, s * c.g, s * c.b)
    leaves.push([
      rnd() * 38,
      rnd() * 16,
      rnd() * 38,
      rnd() * 6.283,
      0.5 + rnd() * 0.85,
      0.045 + rnd() * 0.08,
    ])
  }
  geo.setAttribute('position', points)
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.setIndex(indices)
  scene.add(field)
  const wrap = (x) => x - 38 * Math.floor(x / 38 + 0.5)
  let t = w.time || 0
  return function update(dt, p, underground = false) {
    t += dt
    field.visible = !underground
    if (!field.visible) return
    field.position.set(p.x, p.y - 3, p.z)
    for (let i = 0; i < count; i++) {
      const [u, v, j, a, s, r] = leaves[i]
      const b = a + t * s
      const x = wrap(u - p.x + t * (0.65 + s * 0.42) + Math.sin(b) * 1.1)
      const z = wrap(j - p.z + Math.cos(b * 0.72) * 1.0 + t * 0.25)
      let y = (v - t * s * (biome === 2 ? -0.55 : 0.75)) % 16
      if (y < 0) y += 16
      const size = r * Math.min(1, (16 - y) * 1.5, y, 19 - Math.max(Math.abs(x), Math.abs(z)))
      const pitch = b * 2.2,
        turn = 1.4 * b
      const span = size * Math.sin(pitch),
        tx = span * Math.sin(turn),
        tz = span * Math.cos(turn)
      const ty = size * Math.cos(pitch),
        sx = size * 0.6 * Math.cos(turn),
        sz = -size * 0.6 * Math.sin(turn)
      y += Math.sin(b * 1.8) * 0.16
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
