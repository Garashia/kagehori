import * as T from 'three'

// A face is a tiny local drawing plane. U × V = N, so the same winding works
// on walls, ceilings, the surface and newly opened tunnels.
const faces = [
  [0, 1, 0, 1, 0, 0, 0, 0, -1],
  [0, 0, 1, 1, 0, 0, 0, 1, 0],
  [-1, 0, 0, 0, 0, 1, 0, 1, 0],
  [1, 0, 0, 0, 0, -1, 0, 1, 0],
  [0, 0, -1, -1, 0, 0, 0, 1, 0],
  [0, -1, 0, 1, 0, 0, 0, 0, 1],
]
const colors = (...hex) => hex.map((c) => new T.Color(c))
const seasons = [
  colors(0x79c852, 0x32985a, 0xd5f675, 0xbf784e, 0x69778e, 0x7d947f),
  colors(0xffad42, 0xba5836, 0xffea76, 0xbc5b44, 0x836179, 0xad8566),
  colors(0xc087ef, 0x76519d, 0xffc3e1, 0x9b5d76, 0x625e92, 0x997caa),
  colors(0xc4f4f6, 0x63b4cf, 0xffffff, 0x956e67, 0x567b9e, 0x8ba7bd),
]
const [sand, grout, shadow] = colors(0xf1c991, 0x46434b, 0x412d37)
// The gem facets use linear intensities above one. They stay saturated even
// in a shaft lit only by the hemisphere light, without another draw call.
const ore = [
  colors(0x875038, 0xff9516, 0xffeb5a, 0xfffed3),
  colors(0x305978, 0x079cd4, 0x3efffc, 0xd2ffff),
  colors(0x743749, 0xd91a48, 0xff4539, 0xffdcae),
]
function hash(x, y, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const occlusion = (a, b, corner) => (a && b ? 0.36 : 1 - 0.23 * (!!a + !!b) - (corner ? 0.13 : 0))

// Mesh vertices are local to an 8³ chunk, keeping both rendering backends'
// frustum tests accurate and edit work bounded to the block's neighbourhood.
function meshChunk(get, palette, cx, cy, cz, material) {
  const [grass, edge, light, earth, stone, path] = palette
  const xyz = [],
    rgb = [],
    indices = []
  let ox, oy, oz, nx, ny, nz, ux, uy, uz, vx, vy, vz
  let a, b, c, d
  function vertex(u, v, h, color, gain, ao = true) {
    xyz.push(ox + ux * u + vx * v + nx * h, oy + uy * u + vy * v + ny * h, oz + uz * u + vz * v + nz * h)
    if (ao) gain *= ((1 - u) * a + u * b) * (1 - v) + ((1 - u) * d + u * c) * v
    rgb.push(color.r * gain, color.g * gain, color.b * gain)
  }
  function quad(u0, v0, u1, v1, h, color, gain, flip = false) {
    const k = xyz.length / 3
    vertex(u0, v0, h, color, gain)
    vertex(u1, v0, h, color, gain)
    vertex(u1, v1, h, color, gain)
    vertex(u0, v1, h, color, gain)
    if (flip) indices.push(k + 1, k + 2, k + 3, k + 3, k, k + 1)
    else indices.push(k, k + 1, k + 2, k + 2, k + 3, k)
  }
  function tri(u, v, s, t, p, q, h, color, gain) {
    const k = xyz.length / 3
    vertex(u, v, h, color, gain)
    vertex(s, t, h, color, gain)
    vertex(p, q, h, color, gain)
    indices.push(k, k + 1, k + 2)
  }
  function jewel(u, v, w, h, tilt, tint) {
    const k = xyz.length / 3
    // Four cut planes, a pale glint, and an asymmetric raised ridge.
    vertex(u - tilt, v - h, 0.006, tint[1], 1.65, false)
    vertex(u + w, v, 0.006, tint[2], 2.2, false)
    vertex(u + tilt, v + h, 0.006, tint[3], 2.15, false)
    vertex(u - w, v, 0.006, tint[1], 1.36, false)
    vertex(u - w * 0.2, v + h * 0.19, w * 0.71, tint[2], 2.65, false)
    vertex(u - w * 0.2, v + h * 0.19, w * 0.71, tint[1], 1.34, false)
    vertex(u - w * 0.2, v + h * 0.19, w * 0.71, tint[3], 3.2, false)
    indices.push(k, k + 1, k + 4, k + 1, k + 2, k + 6, k + 2, k + 3, k + 4, k + 3, k, k + 5)
  }
  function surface(type, x, y, z, side, seed) {
    ;[nx, ny, nz, ux, uy, uz, vx, vy, vz] = faces[side]
    const i = x + nx,
      j = y + ny,
      k = z + nz
    if (get(i, j, k)) return
    // Skip the cut at the edge of the underground simulation.
    if (j < -32 || (y < -4 && (i < -28 || i >= 28 || k < -28 || k >= 28))) return
    ox = x - cx + 0.5 + (nx - ux - vx) * 0.5
    oy = y - cy + 0.5 + (ny - uy - vy) * 0.5
    oz = z - cz + 0.5 + (nz - uz - vz) * 0.5
    const l = get(i - ux, j - uy, k - uz),
      r = get(i + ux, j + uy, k + uz)
    const f = get(i - vx, j - vy, k - vz),
      t = get(i + vx, j + vy, k + vz)
    a = occlusion(l, f, get(i - ux - vx, j - uy - vy, k - uz - vz))
    b = occlusion(r, f, get(i + ux - vx, j + uy - vy, k + uz - vz))
    c = occlusion(r, t, get(i + ux + vx, j + uy + vy, k + uz + vz))
    d = occlusion(l, t, get(i - ux + vx, j - uy + vy, k - uz + vz))

    const m = hash(x + side * 71, y + 48, z + 31),
      n = hash(x + 10, y + side * 41, z - 25)
    const vein = type >= 2 && type <= 4
    const rock = type === 5 ? stone : type === 8 ? sand : earth
    const soil = type === 6 && ny === 1 ? grass : type === 7 ? grout : vein ? ore[type - 2][0] : rock
    const strata =
      0.085 * Math.sin(y * 2.1 + x * 0.31 + z * 0.19) + 0.07 * Math.cos(x * 0.6 - z * 0.28 + y * 0.24)
    const shade = (0.81 + seed * 0.28 + strata) * (ny === -1 ? 0.72 : 1)
    quad(0, 0, 1, 1, 0, soil, shade, a + c > b + d)
    if (vein) {
      const cut = ore[type - 2]
      const w = type === 2 ? 0.205 : 0.158,
        h = type === 2 ? 0.21 : 0.312
      jewel(0.45 + m * 0.1, 0.44 + n * 0.11, w, h, 0.125 - m * 0.2, cut)
      jewel(0.18, 0.22 + m * 0.1, 0.09, 0.135, -0.042, cut)
      jewel(0.809, 0.66 + n * 0.12, 0.112, 0.164, 0.035, cut)
      jewel(0.2, 0.784, 0.069, 0.091, 0.013, cut)
      return
    }
    if (ny === -1) return
    if (type === 7) {
      // Flagstones with mortar joints, chipped corners and a sunlit lip.
      const w = 0.07 + 0.08 * m,
        g = shade + 0.12,
        i = xyz.length / 3
      vertex(0.031, w, 0.009, path, g * 0.74)
      vertex(0.105, 0.031, 0.009, path, g * 0.8)
      vertex(0.97 - w, 0.031, 0.009, path, g * 0.9)
      vertex(0.968, 0.104, 0.009, path, g * 0.84)
      vertex(0.968, 0.962 - w * 0.4, 0.009, path, g)
      vertex(0.86, 0.968, 0.009, path, g * 1.22)
      vertex(0.033, 0.968, 0.009, path, g * 1.17)
      vertex(0.48, 0.55, 0.02, path, g * 1.03)
      for (let e = 0; e < 7; e++) indices.push(i + e, i + ((e + 1) % 7), i + 7)
      return
    }
    if (type === 6 && ny === 0) {
      const top = 0.795 + n * 0.072
      quad(0, top - 0.057, 1, 1, 0.002, shadow, 0.72)
      quad(0, top, 1, 1, 0.005, edge, shade)
      quad(0, 0.916, 1, 1, 0.008, grass, shade)
      tri(0.03, top + 0.012, 0.092, top - 0.122 * m, 0.38, top + 0.012, 0.007, edge, shade)
      tri(0.47, top + 0.012, 0.65 + m * 0.21, top - 0.134, 0.976, top + 0.012, 0.007, edge, shade)
      tri(0.41, 0.982, 0.557, 0.809 + n * 0.04, 0.935, 0.982, 0.01, grass, shade)
    }
    if (type === 6 && ny === 1) {
      if (n < 0.58) {
        const p = 0.18 + m * 0.58,
          q = 0.25 + seed * 0.47
        tri(p - 0.106, q, p + 0.097, q + 0.062, p, q + 0.087, 0.005, n < 0.3 ? light : edge, shade * 0.84)
        tri(p + 0.094, q - 0.09, p + 0.157, q - 0.042, p + 0.091, q - 0.047, 0.005, light, shade)
      }
    } else {
      // Streaks of sediment follow the strata, with small angular inclusions.
      if (!ny && m < 0.49) {
        const v = 0.24 + n * 0.25
        tri(0.04, v, 0.63, v - 0.083, 0.87, v + 0.095, 0.004, rock, shade * 0.67)
        tri(0.29, v + 0.015, 0.64, v + 0.1, 0.92, v + 0.18, 0.006, rock, shade * 1.25)
      } else if (m < 0.48) {
        tri(0.09, 0.13, 0.46, 0.19, 0.3, 0.32, 0.003, rock, shade * 0.77)
      }
      if (n > 0.57) {
        const p = 0.23 + m * 0.42,
          q = 0.29 + seed * 0.32
        tri(p, q, p + 0.178, q + 0.041, p + 0.1, q + 0.11, 0.008, rock, shade * 1.38)
      }
    }
  }

  for (let y = cy - 4; y < Math.min(cy + 4, 18); y++) {
    for (let z = cz - 4; z < cz + 4; z++) {
      for (let x = cx - 4; x < cx + 4; x++) {
        const type = get(x, y, z)
        if (!type) continue
        const seed = hash(x, y, z)
        for (let face = 0; face < 6; face++) surface(type, x, y, z, face, seed)
      }
    }
  }
  if (!xyz.length) return null
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  const mesh = new T.Mesh(geometry, material)
  mesh.position.set(cx, cy, cz)
  mesh.matrixAutoUpdate = false
  mesh.updateMatrix()
  mesh.receiveShadow = true
  mesh.name = 'Strata'
  return mesh
}

export function landscape(world, terrain) {
  const group = new T.Group()
  const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
  const palette = seasons[Math.floor((world.d - 1) / 3) % 4]
  const get = (x, y, z) => terrain.get(x, y, z)
  const chunks = new Map(),
    pending = new Set()
  function build(id) {
    const old = chunks.get(id)
    if (old) {
      group.remove(old)
      old.geometry.dispose()
      chunks.delete(id)
    }
    const chunk = meshChunk(
      get,
      palette,
      (id % 7) * 8 - 24,
      Math.floor(id / 49) * 8 - 28,
      (Math.floor(id / 7) % 7) * 8 - 24,
      material,
    )
    if (chunk) {
      group.add(chunk)
      chunks.set(id, chunk)
    }
  }
  // A corner edit can change AO in as many as eight chunks.
  function update(x, y, z) {
    if (terrain.dirty.size) {
      for (const i of terrain.dirty) {
        const bx = i % 56,
          bz = Math.floor(i / 56) % 56,
          by = Math.floor(i / 3136)
        for (let iy = Math.max(0, by - 1) >> 3; iy <= Math.min(49, by + 1) >> 3; iy++)
          for (let iz = Math.max(0, bz - 1) >> 3; iz <= Math.min(55, bz + 1) >> 3; iz++)
            for (let ix = Math.max(0, bx - 1) >> 3; ix <= Math.min(55, bx + 1) >> 3; ix++)
              pending.add(ix + iz * 7 + iy * 49)
      }
      terrain.dirty.clear()
      for (const id of pending) build(id)
      pending.clear()
    }
    const range = y < -4 ? 31 : 58
    for (const chunk of chunks.values()) {
      const p = chunk.position
      const dx = Math.max(0, Math.abs(x - p.x) - 4),
        dy = Math.max(0, Math.abs(y - p.y) - 4),
        dz = Math.max(0, Math.abs(z - p.z) - 4)
      chunk.visible = dx * dx + dy * dy + dz * dz <= range * range
    }
  }
  function dispose() {
    for (const chunk of chunks.values()) chunk.geometry.dispose()
    material.dispose()
    group.clear()
    chunks.clear()
  }
  for (let id = 0; id < 343; id++) build(id)
  return { group, update, dispose }
}
