import * as T from 'three'
import { CHUNK_SPAN, CHUNK_N, CHUNK_STEP } from './world.js?v=7.0.0'

// Distant clipmap rings and local density meshes share the same terrain material.
const nearStep = 1.5
const clamp = (t) => Math.max(0, Math.min(1, t))
const ramp = (t) => (t = clamp(t)) * t * (3 - 2 * t)
const colors = (...values) => values.map((c) => new T.Color(c))

// [earth, loam, grass/turf, moss, quarryStone, caveStone, flagstone, masonry, masonryMortar, trim]
const biomes = [
  // 0: 緋雲の採石郷 (Amber Quarry: apricot-terracotta rock, turquoise-mint turf, teal-slate masonry, ivory paths)
  colors(
    0xdf7d46,
    0xa84333,
    0x3ed6ae,
    0x1c8f7e,
    0xd4764c,
    0x22364d,
    0xf8e4b8,
    0x346978,
    0x162f40,
    0xffd08c,
  ),
  // 1: 翠玉の空中城郭 (Jade Sky-Citadel: celadon-malachite ishigaki, crimson/rose moss, pale alabaster stone)
  colors(
    0x4f8c7a,
    0x244f52,
    0xe83b64,
    0x991e4a,
    0x387872,
    0x192544,
    0xe5e9dc,
    0x2b6e66,
    0x133036,
    0xebd07f,
  ),
  // 2: 紫晶の星環遺跡 (Amethyst Astral Ruins: plum-violet monoliths, electric cyan turf, rose-gold & obsidian)
  colors(
    0x7c459e,
    0x3f2061,
    0x4bf0f5,
    0x8952e8,
    0x5c367d,
    0x160f33,
    0xf4d8b5,
    0x47286b,
    0x1d1138,
    0xf092be,
  ),
  // 3: 白磁の群青宮 (Porcelain Cobalt Palace: gleaming ivory terraces, vivid cobalt-blue walls, saffron & coral)
  colors(
    0xe6d4be,
    0xbd9c7e,
    0x26d1bd,
    0x159ca3,
    0xd9cbb8,
    0x162b5c,
    0xfff5e3,
    0x1d4fb8,
    0x102863,
    0xffa638,
  ),
  // 4-7: the four kinds of labyrinth (sandstone, flooded, amethyst, magma)
  colors(0xc07a4c, 0x9a5138, 0x3ed6ae, 0x1c8f7e, 0xb26a48, 0x3a3350, 0xdcbf94, 0x93705c, 0x3a2836, 0xffd08c),
  colors(0x3f8f92, 0x2a5f72, 0x3fe0c0, 0x1c8f8e, 0x37777f, 0x1c3350, 0xa4d2c8, 0x427f8f, 0x15304a, 0x9ff5e8),
  colors(0x7f52ae, 0x4d2d78, 0x4bf0f5, 0x8952e8, 0x6a4398, 0x1d1440, 0xdcc3ea, 0x6b4a9e, 0x251545, 0xf092be),
  colors(0xa8442f, 0x7a2a2a, 0xffb03c, 0xc7522a, 0x8f3a30, 0x2c1628, 0xe2a878, 0x7a4048, 0x2a1220, 0xffa638),
]
const [slate, cut, clay, bedrockCol] = colors(0x48425e, 0xf28d49, 0xffc680, 0x1e2236)
const gems = colors(0xffb80d, 0x00f5ff, 0xff3b24)

export function finish(clock, biomeIdx) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  const mortarHex = biomes[biomeIdx][8]
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.oreTime = clock
    shader.uniforms.mortarCol = { value: mortarHex }
    const common = 'varying vec3 rockPoint; varying vec3 rockInfo; varying vec3 rockNorm;\n'
    shader.vertexShader =
      common +
      'attribute vec3 mineral;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrockPoint=position+modelMatrix[3].xyz; rockInfo=mineral; rockNorm=normalize(normal);',
      )
    shader.fragmentShader =
      common +
      `
      uniform float oreTime;
      uniform vec3 mortarCol;
      float pebble(vec3 p){
        p=fract(p*vec3(.1031,.11369,.13787));
        p+=dot(p,p.yxz+19.19);
        return fract((p.x+p.y)*p.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 q=rockPoint;
      float viewDist=length(vViewPosition);
      float fade=1.0-smoothstep(120.0,720.0,viewDist);
      if(fade>.001){
        float wave=sin(dot(q,vec3(0.45,0.22,0.34)));
        float brush=sin(dot(q,vec3(0.85,1.4,-1.1))+.7*wave);
        float grain=pebble(floor(q*1.8));
        float stain=.032*brush+.042*(grain-.5);
        if(rockInfo.y>.65){
          float horiz=(abs(rockNorm.x)>abs(rockNorm.z)) ? q.z : q.x;
          float row=floor(q.y*0.65);
          float col=horiz*0.38 + mod(row,2.0)*0.5;
          float fx=abs(fract(col)-0.5);
          float fy=abs(fract(q.y*0.65)-0.5);
          float mortar=1.0-smoothstep(0.40,0.47,max(fx,fy));
          float tone=(pebble(vec3(floor(col),row,3.0))-0.5)*0.22;
          outgoingLight=mix(outgoingLight*0.52 + mortarCol*0.28, outgoingLight*(1.0+tone), mortar);
        }else if(rockInfo.y>.15){
          float bed=q.y*.22+.08*sin(q.x*.05+q.z*.04);
          float seam=fract(bed+.018*brush);
          float band=.14*smoothstep(.78,.95,seam)-.09*(1.-smoothstep(.02,.12,seam));
          stain+=rockInfo.y*(band+.04*wave);
        }
        if(rockInfo.z>.65){
          vec2 tile=q.xz*0.24;
          vec2 f=abs(fract(tile)-0.5);
          float grout=1.0-smoothstep(0.43,0.485,max(f.x,f.y));
          float shade=(pebble(vec3(floor(tile),2.0))-0.5)*0.07;
          outgoingLight*=mix(0.87, 1.0+shade, grout);
        }else if(rockInfo.z>.22){
          vec2 patchCoord=0.9*q.xz+vec2(.2*brush,.14*wave);
          vec2 f=fract(patchCoord)-.5;
          float s=pebble(vec3(floor(patchCoord),1.0));
          float fleck=1.0-smoothstep(.16,.26,abs(f.x)+abs(f.y)*1.55);
          stain+=step(.68,s)*fleck*mix(-.16,.20,step(.84,s))*rockInfo.z;
        }
        outgoingLight*=1.0+fade*stain;
      }
      if(rockInfo.x>.08){
        vec3 lattice=vec3(q.x+.37*q.y,q.y-.31*q.z,q.z+.15*q.x)*2.4;
        vec3 cell=floor(lattice);
        vec3 p=abs(fract(lattice)-.5);
        float seed=pebble(cell);
        float gem=1.0-smoothstep(.42,.52,dot(p,vec3(.82,.73,.58)));
        float flash=pow(max(0.0,sin(oreTime*2.8+seed*38.0)),14.0);
        float shine=gem*(.14+seed*.55+step(.82,seed)*flash*1.85);
        outgoingLight+=rockInfo.x*(diffuseColor.rgb*(.24+shine)+vec3(shine*shine*.35));
      }else if(rockInfo.x<-.15){
        float crack=abs(fract(q.y*1.1+.5*sin(q.z*1.7-q.x*1.2))-.5);
        float vein=1.0-smoothstep(.02,.075,crack);
        outgoingLight=mix(outgoingLight, vec3(1.0,0.62,0.22), vein*0.55);
      }else if(rockInfo.x<-.02){
        float band=0.5+0.5*sin(q.y*3.2+sin(q.x*0.3+q.z*0.3)*1.5);
        outgoingLight*=0.72+0.25*band;
      }
      #include <opaque_fragment>`,
      )
  }
  return mat
}

// Paint vertex colors & shader flags for any macro terrain vertex or carved vertex
export function paintSurface(colOut, infoOut, idx, x, y, z, ny, matId, biome, freshState = 0) {
  const [earth, loam, grass, moss, stone, cave, flagstone, masonry, , trim] = biomes[biome]
  const wave = Math.sin(x * 0.025 + z * 0.019) + 0.55 * Math.cos(z * 0.038 - x * 0.016)
  const strata = y * 0.35 + 0.25 * wave
  const light = 0.5 + 0.5 * Math.sin(strata)
  const slope = ramp((ny - 0.52) * 2.5)
  const isWall = 1 - slope

  let r = 0,
    g = 0,
    b = 0
  let flagX = 0,
    flagY = 0,
    flagZ = 0
  const baseCol =
    matId === 1
      ? earth
      : matId === 2
        ? gems[0]
        : matId === 3
          ? gems[1]
          : matId === 4
            ? gems[2]
            : matId === 5
              ? stone
              : matId === 6
                ? grass
                : matId === 7
                  ? flagstone
                  : matId === 8
                    ? cave
                    : matId === 9
                      ? slate
                      : matId === 10
                        ? trim
                        : matId === 11
                          ? bedrockCol
                          : masonry

  if (matId === 2 || matId === 3 || matId === 4) {
    r = baseCol.r * 1.45
    g = baseCol.g * 1.45
    b = baseCol.b * 1.45
    flagX = 0.9
  } else if (matId === 9) {
    r = baseCol.r
    g = baseCol.g
    b = baseCol.b
    flagX = -0.38 - freshState * 0.2
  } else if (matId === 11) {
    r = baseCol.r
    g = baseCol.g
    b = baseCol.b
    flagX = -0.05
  } else if (matId === 7) {
    r = baseCol.r
    g = baseCol.g
    b = baseCol.b
    flagZ = 0.85
  } else if (matId === 10) {
    r = baseCol.r
    g = baseCol.g
    b = baseCol.b
    flagY = 0.4
  } else if (isWall > 0.25 && matId !== 11 && matId !== 9) {
    const wc = matId === 5 ? stone : masonry
    const blend = 0.84 + 0.22 * light + 0.06 * wave
    r = wc.r * blend
    g = wc.g * blend
    b = wc.b * blend
    flagY = matId === 5 ? 0.45 : 0.85
  } else if (matId === 6) {
    const patch = ramp(0.42 + 0.28 * wave + 0.16 * Math.sin(x * 0.08 - z * 0.06))
    r = moss.r + (grass.r - moss.r) * patch
    g = moss.g + (grass.g - moss.g) * patch
    b = moss.b + (grass.b - moss.b) * patch
    flagZ = 0.5
  } else {
    const blend = 0.86 + 0.2 * light + 0.06 * wave
    const c = matId === 1 ? loam : baseCol
    r = c.r * blend
    g = c.g * blend
    b = c.b * blend
    flagY = 0.42
  }

  if (freshState === 3 && matId < 2) {
    r = r * 0.45 + cut.r * 0.55
    g = g * 0.45 + cut.g * 0.55
    b = b * 0.45 + cut.b * 0.55
  }
  const j = idx * 3
  colOut[j] = r
  colOut[j + 1] = g
  colOut[j + 2] = b
  infoOut[j] = flagX
  infoOut[j + 1] = flagY
  infoOut[j + 2] = flagZ
}

// Split every density cell along the same body diagonal. Adjacent tiles
// therefore use exactly the same edges, including at negative coordinates.
// Precompute which edges to interpolate, and wind faces towards air.
export const corner = Array.from({ length: 8 }, (_, i) => new T.Vector3(i & 1, (i >> 1) & 1, i >> 2))
const halves = [
  [0, 1, 3, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 6, 4, 7],
  [0, 4, 5, 7],
  [0, 5, 1, 7],
]
export const faces = Array.from({ length: 256 }, (_, mask) => {
  const tris = []
  for (const tetra of halves) {
    const solid = tetra.filter((i) => mask & (1 << i))
    const air = tetra.filter((i) => !(mask & (1 << i)))
    if (!solid.length || !air.length) continue
    const [a, b] = solid,
      [c, d] = air
    const edges =
      solid.length === 2
        ? [
            [a, c],
            [a, d],
            [b, d],
            [b, c],
          ]
        : solid.length === 1
          ? air.map((j) => [a, j])
          : solid.map((j) => [j, c])
    const [p, q, r] = edges.map(([u, v]) => corner[u].clone().lerp(corner[v], 0.5))
    if (q.sub(p).cross(r.sub(p)).dot(corner[c].clone().sub(corner[a])) < 0) edges.reverse()
    for (let i = 1; i < edges.length - 1; i++) tris.push(edges[0], edges[i], edges[i + 1])
  }
  return tris
})

// Replace an entire edited tile of the near heightfield. This one mesh
// contains the intact lid, if any, as well as the cut, tunnel roof and floor.
// Y never has a chunk boundary that could cut a face in half.
function makeCarvedMesher(terrain, biome, mat) {
  const n = CHUNK_N,
    stride = n + 1,
    plane = stride * stride,
    step = CHUNK_SPAN / n
  const offset = corner.map((p) => p.x + p.z * stride + p.y * plane)
  const cols = Array(plane)
  let field = new Float32Array(0)
  return function build(column, borders) {
    const { cx, cz, low } = column
    const ox = cx * CHUNK_SPAN,
      oz = cz * CHUNK_SPAN
    let lowest = Infinity,
      highest = -Infinity
    for (let k = 0; k <= n; k++)
      for (let i = 0; i <= n; i++) {
        const m = terrain.macroInfo(ox + i * step, oz + k * step)
        cols[k * stride + i] = m
        lowest = Math.min(lowest, m.h)
        highest = Math.max(highest, m.h)
      }
    // Where this tile meets the 1.5 m grid, the intermediate vertex
    // must lie on the coarser edge. Edited neighbours share full detail.
    const skip = nearStep / step
    function interpolate(index, inc, t) {
      const a = cols[index - inc * t],
        b = cols[index + inc * (skip - t)]
      cols[index] = { ...cols[index], h: a.h + ((b.h - a.h) * t) / skip }
    }
    for (let i = 1; i < n; i++) {
      const t = i % skip
      if (!t) continue
      if (borders & 1) interpolate(i * stride, stride, t)
      if (borders & 2) interpolate(i * stride + n, stride, t)
      if (borders & 4) interpolate(i, 1, t)
      if (borders & 8) interpolate(n * stride + i, 1, t)
    }
    const dy = CHUNK_STEP
    // Above a labyrinth the tile ends at the roof plane, open towards the
    // meshes of the halls, and overlaps them by one layer.
    const vault = terrain.vaultAt?.(ox + CHUNK_SPAN / 2, oz + CHUNK_SPAN / 2)
    const oy = vault ? vault.roof - dy : Math.floor(Math.min(lowest, low) / dy) * dy - dy
    const layers = Math.ceil((highest - oy) / dy) + 1
    const required = (layers + 1) * plane
    if (field.length < required) field = new Float32Array(required)
    for (let k = 0; k <= n; k++)
      for (let i = 0; i <= n; i++) {
        const j = k * stride + i,
          m = cols[j],
          x = ox + i * step,
          z = oz + k * step
        const sample = terrain.meshColumn(x, z, m)
        for (let l = 0; l <= layers; l++) {
          const y = oy + l * dy
          field[l * plane + j] = y > m.h + dy || (!vault && y < low - dy) ? m.h - y : sample(y)
        }
      }
    const pos = [],
      index = [],
      colors = [],
      info = [],
      cache = new Map()
    // A lattice edge or an exact zero at a lattice point is shared by
    // every incident triangle. Avoid slivers on flat, grid-aligned floors.
    function vertex(i, a, b) {
      if (a > b) [a, b] = [b, a]
      const u = i + offset[a],
        v = i + offset[b]
      const fa = field[u],
        fb = field[v]
      const key = fa === 0 ? u * 8 : fb === 0 ? v * 8 : u * 8 + (b - a)
      const old = cache.get(key)
      if (old !== undefined) return old
      const t = fa / (fa - fb),
        row = Math.floor(i / plane),
        col = i % plane
      const x = ((col % stride) + corner[a].x + (corner[b].x - corner[a].x) * t) * step
      const y = (row + corner[a].y + (corner[b].y - corner[a].y) * t) * dy
      const z = (Math.floor(col / stride) + corner[a].z + (corner[b].z - corner[a].z) * t) * step
      const id = pos.length / 3
      pos.push(x, y, z)
      cache.set(key, id)
      return id
    }
    for (let l = 0; l < layers; l++)
      for (let k = 0; k < n; k++)
        for (let x = 0; x < n; x++) {
          const i = l * plane + k * stride + x
          let mask = 0
          for (let bit = 0; bit < 8; bit++) if (field[i + offset[bit]] > 0) mask |= 1 << bit
          if (!mask || mask === 255) continue
          const triangles = faces[mask]
          for (let f = 0; f < triangles.length; f += 3) {
            const a = vertex(i, ...triangles[f]),
              b = vertex(i, ...triangles[f + 1]),
              c = vertex(i, ...triangles[f + 2])
            if (a !== b && b !== c && c !== a) index.push(a, b, c)
          }
        }
    if (!index.length) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    const normal = g.attributes.normal.array
    for (let j = 0; j < pos.length; j += 3) {
      const x = ox + pos[j],
        y = oy + pos[j + 1],
        z = oz + pos[j + 2]
      const kind = terrain.materialAt(x, y, z)
      paintSurface(colors, info, j / 3, x, y, z, normal[j + 1], kind, vault?.skin(x, y, z) ? 4 + vault.theme : biome, terrain.freshAt(x, y, z, kind))
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('mineral', new T.Float32BufferAttribute(info, 3))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.position.set(ox, oy, oz)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'Strata'
    return mesh
  }
}

export function landscape(world, terrain) {
  const group = new T.Group()
  const biome = terrain.realm ?? (Math.max(1, world.d | 0) - 1) % 4
  const clock = { value: 0 },
    mat = finish(clock, biome)

  // ---- Four concentric clipmap rings ----
  // [stepM, halfCells, holeHalfM, yBias]
  const ringConfigs = [
    { step: nearStep, cells: 60, hole: 0, bias: 0 }, // 180m × 180m ultra-crisp near player
    { step: 10.0, cells: 36, hole: 80, bias: -0.35 }, // 720m × 720m mid-near terraces
    { step: 40.0, cells: 36, hole: 320, bias: -1.1 }, // 2.88km × 2.88km mountain valleys
    { step: 140.0, cells: 36, hole: 1280, bias: -3.2 }, // 10.08km × 10.08km entire 4×6km realm!
  ]
  const rings = ringConfigs.map((cfg, idx) => {
    const side = cfg.cells * 2 + 1
    const vCount = side * side
    const pos = new Float32Array(vCount * 3)
    const nrm = new Float32Array(vCount * 3)
    const rgb = new Float32Array(vCount * 3)
    const inf = new Float32Array(vCount * 3)
    const indexBuf = new Uint32Array(cfg.cells * 2 * cfg.cells * 2 * 6)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('normal', new T.BufferAttribute(nrm, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3).setUsage(T.DynamicDrawUsage))
    g.setAttribute('mineral', new T.BufferAttribute(inf, 3).setUsage(T.DynamicDrawUsage))
    g.setIndex(new T.BufferAttribute(indexBuf, 1).setUsage(T.DynamicDrawUsage))
    const mesh = new T.Mesh(g, mat)
    mesh.name = 'Strata'
    mesh.receiveShadow = idx <= 1
    mesh.castShadow = idx === 0
    mesh.frustumCulled = false
    group.add(mesh)
    return { ...cfg, idx, side, pos, nrm, rgb, inf, indexBuf, g, mesh, cx: NaN, cz: NaN }
  })

  function rebuildRing(ring, cx, cz) {
    const { step, cells, bias, side, pos, nrm, rgb, inf, g } = ring
    const dx = (cx - ring.cx) / step,
      dz = (cz - ring.cz) / step
    // Keep the samples common to both grid origins. Only evaluate new
    // terrain along exposed strips, even when sprinting diagonally.
    const first = Math.max(0, -dx),
      end = Math.min(side, side - dx)
    const overlap = first < end && Math.abs(dz) < side
    ring.cx = cx
    ring.cz = cz
    ring.mesh.position.set(cx, 0, cz)
    const eps = Math.max(0.8, step * 0.35)
    for (let row = 0; row < side; row++) {
      const kz = dz < 0 ? side - 1 - row : row
      const reuse = overlap && kz + dz >= 0 && kz + dz < side
      if (reuse) {
        const dest = (kz * side + first) * 3
        const src = dest + (dz * side + dx) * 3
        for (const attr of [pos, nrm, rgb, inf]) attr.copyWithin(dest, src, src + (end - first) * 3)
      }
      const lz = (kz - cells) * step
      const wz = cz + lz
      for (let ix = 0; ix < side; ix++) {
        const lx = (ix - cells) * step
        const wx = cx + lx
        const v = kz * side + ix
        pos[v * 3] = lx
        pos[v * 3 + 2] = lz
        if (reuse && ix >= first && ix < end) continue
        const mInfo = terrain.macroInfo(wx, wz)
        const wy = mInfo.h + bias
        pos[v * 3 + 1] = wy
        const hx = terrain.macroInfo(wx + eps, wz).h - terrain.macroInfo(wx - eps, wz).h
        const hz = terrain.macroInfo(wx, wz + eps).h - terrain.macroInfo(wx, wz - eps).h
        const nx = -hx,
          ny = 2 * eps,
          nz = -hz
        const len = Math.hypot(nx, ny, nz) || 1
        nrm[v * 3] = nx / len
        nrm[v * 3 + 1] = ny / len
        nrm[v * 3 + 2] = nz / len
        paintSurface(rgb, inf, v, wx, wy, wz, ny / len, mInfo.mat, biome)
      }
    }
    if (!ring.idx || !g.index.version) updateIndex(ring)
    g.attributes.position.needsUpdate = true
    g.attributes.normal.needsUpdate = true
    g.attributes.color.needsUpdate = true
    g.attributes.mineral.needsUpdate = true
    g.computeBoundingSphere()
  }

  function updateIndex(ring) {
    const { step, side, hole, cells, cx, cz, indexBuf, g } = ring
    let idx = 0
    for (let kz = 0; kz < side - 1; kz++) {
      const lz = (kz - cells + 0.5) * step
      for (let ix = 0; ix < side - 1; ix++) {
        const lx = (ix - cells + 0.5) * step
        // Punch center hole for higher-res inner clipmap ring!
        if (hole > 0 && Math.abs(lx) < hole && Math.abs(lz) < hole) continue
        // A complete tile is replaced, even for a sub-cell tap or a buried tunnel.
        if (
          !ring.idx &&
          active.size &&
          active.has(tileKey(Math.floor((cx + lx) / CHUNK_SPAN), Math.floor((cz + lz) / CHUNK_SPAN)))
        )
          continue
        const a = kz * side + ix
        const b = a + 1
        const c = a + side
        const d = c + 1
        indexBuf[idx++] = a
        indexBuf[idx++] = c
        indexBuf[idx++] = b
        indexBuf[idx++] = b
        indexBuf[idx++] = c
        indexBuf[idx++] = d
      }
    }
    g.setDrawRange(0, idx)
    g.index.needsUpdate = true
  }

  // Keep only nearby edited tiles resident. Restore from touchedColumns
  // lazily on travel, and rebuild the index (not all heights) on a cut.
  const active = new Map()
  const buildCarved = makeCarvedMesher(terrain, biome, mat)
  const tileKey = (cx, cz) => cx + ',' + cz
  const radius = 48 / CHUNK_SPAN
  function release(column) {
    if (column.mesh) {
      group.remove(column.mesh)
      column.mesh.geometry.dispose()
      column.mesh = null
    }
  }
  function refreshTiles(x, z) {
    let membershipChanged = false
    const bx = Math.floor(x / CHUNK_SPAN),
      bz = Math.floor(z / CHUNK_SPAN)
    const near = new Map()
    for (let dz = -radius; dz <= radius; dz++)
      for (let dx = -radius; dx <= radius; dx++) {
        const cx = bx + dx,
          cz = bz + dz,
          key = tileKey(cx, cz)
        const low = terrain.touchedColumns.get(key)
        if (low === undefined) continue
        const col = active.get(key) ?? { cx, cz }
        col.low = low
        near.set(key, col)
      }
    for (const [key, col] of active)
      if (!near.has(key)) {
        release(col)
        active.delete(key)
        membershipChanged = true
      }
    for (const [key, col] of near) {
      const { cx, cz } = col
      const borders =
        Number(!near.has(tileKey(cx - 1, cz))) |
        (Number(!near.has(tileKey(cx + 1, cz))) << 1) |
        (Number(!near.has(tileKey(cx, cz - 1))) << 2) |
        (Number(!near.has(tileKey(cx, cz + 1))) << 3)
      if (!terrain.dirty.has(key) && col.borders === borders && col.mesh) continue
      const prev = !!col.mesh
      release(col)
      col.mesh = buildCarved(col, borders)
      col.borders = borders
      if (col.mesh) {
        group.add(col.mesh)
        active.set(key, col)
      } else active.delete(key)
      if (prev !== !!col.mesh) membershipChanged = true
    }
    return membershipChanged
  }
  let lastX = NaN,
    lastZ = NaN
  function update(x, y, z) {
    clock.value = world.time || 0
    const bx = Math.floor(x / CHUNK_SPAN),
      bz = Math.floor(z / CHUNK_SPAN)
    let updateMask = false
    if (terrain.dirty.size || lastX !== bx || lastZ !== bz) {
      updateMask = refreshTiles(x, z)
      terrain.dirty.clear()
      lastX = bx
      lastZ = bz
    }
    for (const ring of rings) {
      const snap = ring.idx === 0 ? 6 : ring.step
      const cx = Math.round(x / snap) * snap,
        cz = Math.round(z / snap) * snap
      if (cx !== ring.cx || cz !== ring.cz) {
        rebuildRing(ring, cx, cz)
      } else if (!ring.idx && updateMask) updateIndex(ring)
    }
  }

  function dispose() {
    for (const ring of rings) ring.g.dispose()
    for (const col of active.values()) release(col)
    mat.dispose()
    active.clear()
    group.clear()
  }

  const sp = world.p || { x: 0, z: 0 }
  update(sp.x, sp.y || 0, sp.z)
  return { group, update, dispose, material: mat }
}
