import * as T from 'three'
import { CHUNK_SPAN, CHUNK_N, CHUNK_STEP } from './world.js?v=6'

// Hybrid 4km×6km / 6km×4km landscape renderer:
// 1. Four snapped concentric clipmap rings covering 9.7 km × 9.7 km at ~40k triangles total.
// 2. Sparse 16³ Dual-Contouring chunks instantiated *only* where the player carves tunnels or craters!
const S = CHUNK_N + 1,
  SS = S * S,
  W = CHUNK_N,
  H = W + 1,
  HH = H * H
const offset = [0, 1, S, S + 1, SS, SS + 1, SS + S, SS + S + 1]
const crossings = Array.from({ length: 256 }, (_, mask) => {
  const list = []
  for (let axis = 1; axis <= 4; axis *= 2)
    for (let i = 0; i < 8; i++) {
      if (i & axis) continue
      if (((mask >> i) ^ (mask >> (i + axis))) & 1) list.push(i, i + axis)
    }
  return list
})
const clamp = (t) => Math.max(0, Math.min(1, t))
const ramp = (t) => (t = clamp(t)) * t * (3 - 2 * t)
const colors = (...values) => values.map((c) => new T.Color(c))

// [earth, loam, grass/turf, moss, quarryStone, caveStone, flagstone, masonry, masonryMortar, trim]
const biomes = [
  // 0: 緋雲の採石郷 (Amber Quarry: apricot-terracotta rock, turquoise-mint turf, teal-slate masonry, ivory paths)
  colors(0xdf7d46, 0xa84333, 0x3ed6ae, 0x1c8f7e, 0xd4764c, 0x22364d, 0xf8e4b8, 0x346978, 0x162f40, 0xffd08c),
  // 1: 翠玉の空中城郭 (Jade Sky-Citadel: celadon-malachite ishigaki, crimson/rose moss, pale alabaster stone)
  colors(0x4f8c7a, 0x244f52, 0xe83b64, 0x991e4a, 0x387872, 0x192544, 0xe5e9dc, 0x2b6e66, 0x133036, 0xebd07f),
  // 2: 紫晶の星環遺跡 (Amethyst Astral Ruins: plum-violet monoliths, electric cyan turf, rose-gold & obsidian)
  colors(0x7c459e, 0x3f2061, 0x4bf0f5, 0x8952e8, 0x5c367d, 0x160f33, 0xf4d8b5, 0x47286b, 0x1d1138, 0xf092be),
  // 3: 白磁の群青宮 (Porcelain Cobalt Palace: gleaming ivory terraces, vivid cobalt-blue walls, saffron & coral)
  colors(0xe6d4be, 0xbd9c7e, 0x26d1bd, 0x159ca3, 0xd9cbb8, 0x162b5c, 0xfff5e3, 0x1d4fb8, 0x102863, 0xffa638),
]
const [slate, cut, clay, bedrockCol] = colors(0x48425e, 0xf28d49, 0xffc680, 0x1e2236)
const gems = colors(0xffb80d, 0x00f5ff, 0xff3b24)

function finish(clock, biomeIdx) {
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

// Paint vertex colors & shader flags for any macro terrain vertex or DC vertex
function paintSurface(colOut, infoOut, idx, x, y, z, ny, matId, biome, freshState = 0) {
  const [earth, loam, grass, moss, stone, cave, flagstone, masonry, , trim] = biomes[biome]
  const wave = Math.sin(x * 0.025 + z * 0.019) + 0.55 * Math.cos(z * 0.038 - x * 0.016)
  const strata = y * 0.35 + 0.25 * wave
  const light = 0.5 + 0.5 * Math.sin(strata)
  const slope = ramp((ny - 0.52) * 2.5)
  const isWall = 1 - slope

  let r = 0, g = 0, b = 0
  let flagX = 0, flagY = 0, flagZ = 0
  const baseCol =
    matId === 1 ? earth :
    matId === 2 ? gems[0] :
    matId === 3 ? gems[1] :
    matId === 4 ? gems[2] :
    matId === 5 ? stone :
    matId === 6 ? grass :
    matId === 7 ? flagstone :
    matId === 8 ? cave :
    matId === 9 ? slate :
    matId === 10 ? trim :
    matId === 11 ? bedrockCol : masonry

  if (matId === 2 || matId === 3 || matId === 4) {
    r = baseCol.r * 1.45; g = baseCol.g * 1.45; b = baseCol.b * 1.45
    flagX = 0.9
  } else if (matId === 9) {
    r = baseCol.r; g = baseCol.g; b = baseCol.b
    flagX = -0.38 - freshState * 0.2
  } else if (matId === 11) {
    r = baseCol.r; g = baseCol.g; b = baseCol.b
    flagX = -0.05
  } else if (matId === 7) {
    r = baseCol.r; g = baseCol.g; b = baseCol.b
    flagZ = 0.85
  } else if (matId === 10) {
    r = baseCol.r; g = baseCol.g; b = baseCol.b
    flagY = 0.4
  } else if (isWall > 0.25 && matId !== 11 && matId !== 9) {
    const wc = matId === 5 ? stone : masonry
    const blend = 0.84 + 0.22 * light + 0.06 * wave
    r = wc.r * blend; g = wc.g * blend; b = wc.b * blend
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
    r = c.r * blend; g = c.g * blend; b = c.b * blend
    flagY = 0.42
  }

  if (freshState === 3 && matId < 2) {
    r = r * 0.45 + cut.r * 0.55
    g = g * 0.45 + cut.g * 0.55
    b = b * 0.45 + cut.b * 0.55
  }
  const j = idx * 3
  colOut[j] = r; colOut[j + 1] = g; colOut[j + 2] = b
  infoOut[j] = flagX; infoOut[j + 1] = flagY; infoOut[j + 2] = flagZ
}

// ---- Sparse Dual Contouring builder for player-carved 12m³ chunks ----
function makeCarvedMesher(terrain, biome, mat) {
  const field = new Float32Array(S * S * S)
  const cells = new Uint16Array(H * HH)
  const positions = new Float32Array(3 * H * HH)
  const normals = new Float32Array(3 * H * HH)
  const rgb = new Float32Array(3 * H * HH)
  const info = new Float32Array(3 * H * HH)
  const indices = new Uint16Array(W * W * W * 6)
  const colTmp = new Float32Array(3), infoTmp = new Float32Array(3)
  let count = 0, size = 0

  return function buildChunk(key) {
    const [cx, cy, cz] = key.split(',').map(Number)
    const ox = cx * CHUNK_SPAN, oy = cy * CHUNK_SPAN, oz = cz * CHUNK_SPAN
    // Populate local 17³ grid (plus 1 sample padding for gradients computed inline via field)
    let posCount = 0, negCount = 0
    for (let z = 0; z < S; z++)
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const f = terrain.sample(ox + x * CHUNK_STEP, oy + y * CHUNK_STEP, oz + z * CHUNK_STEP)
          field[x + y * S + z * SS] = f
          if (f > 0) posCount++; else negCount++
        }
    if (!posCount || !negCount) return null
    count = size = 0
    for (let z = 0; z < W; z++)
      for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
          const i = x + y * S + z * SS
          const mask =
            (field[i] > 0) |
            ((field[i + 1] > 0) << 1) |
            ((field[i + S] > 0) << 2) |
            ((field[i + S + 1] > 0) << 3) |
            ((field[i + SS] > 0) << 4) |
            ((field[i + SS + 1] > 0) << 5) |
            ((field[i + SS + S] > 0) << 6) |
            ((field[i + SS + S + 1] > 0) << 7)
          if (!mask || mask === 255) continue
          const edges = crossings[mask]
          let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0
          for (let e = 0; e < edges.length; e += 2) {
            const a = edges[e], b = edges[e + 1]
            const fa = field[i + offset[a]], fb = field[i + offset[b]]
            const t = clamp(fa / (fa - fb))
            const ax = a & 1, ay = (a >> 1) & 1, az = a >> 2
            const bx = b & 1, by = (b >> 1) & 1, bz = b >> 2
            px += ax + (bx - ax) * t
            py += ay + (by - ay) * t
            pz += az + (bz - az) * t
          }
          const n = edges.length >> 1
          px = ox + (x + px / n) * CHUNK_STEP
          py = oy + (y + py / n) * CHUNK_STEP
          pz = oz + (z + pz / n) * CHUNK_STEP
          const h = 0.25
          nx = terrain.sample(px - h, py, pz) - terrain.sample(px + h, py, pz)
          ny = terrain.sample(px, py - h, pz) - terrain.sample(px, py + h, pz)
          nz = terrain.sample(px, py, pz - h) - terrain.sample(px, py, pz + h)
          const l = Math.hypot(nx, ny, nz) || 1
          nx /= l; ny /= l; nz /= l
          const k = count++
          positions[k * 3] = px - ox
          positions[k * 3 + 1] = py - oy
          positions[k * 3 + 2] = pz - oz
          normals[k * 3] = nx; normals[k * 3 + 1] = ny; normals[k * 3 + 2] = nz
          const matId = terrain.materialAt(px, py, pz)
          paintSurface(colTmp, infoTmp, 0, px, py, pz, ny, matId, biome, terrain.freshAt(px, py, pz))
          rgb[k * 3] = colTmp[0]; rgb[k * 3 + 1] = colTmp[1]; rgb[k * 3 + 2] = colTmp[2]
          info[k * 3] = infoTmp[0]; info[k * 3 + 1] = infoTmp[1]; info[k * 3 + 2] = infoTmp[2]
          cells[x + y * H + z * HH] = k
          if (x && y && z) {
            const sign = mask & 1, change = sign ? 255 - mask : mask
            const emit = (u, v) => {
              const a = cells[x + y * H + z * HH]
              const b = cells[x + y * H + z * HH - (sign ? u : v)]
              const c = cells[x + y * H + z * HH - u - v]
              const d = cells[x + y * H + z * HH - (sign ? v : u)]
              if (size + 6 <= indices.length) {
                indices[size++] = a; indices[size++] = b; indices[size++] = c
                indices[size++] = c; indices[size++] = d; indices[size++] = a
              }
            }
            if (change & 2) emit(H, HH)
            if (change & 4) emit(HH, 1)
            if (change & 16) emit(1, H)
          }
        }
    if (!size) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(positions.slice(0, count * 3), 3))
    g.setAttribute('normal', new T.BufferAttribute(normals.slice(0, count * 3), 3))
    g.setAttribute('color', new T.BufferAttribute(rgb.slice(0, count * 3), 3))
    g.setAttribute('mineral', new T.BufferAttribute(info.slice(0, count * 3), 3))
    g.setIndex(new T.BufferAttribute(indices.slice(0, size), 1))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.position.set(ox, oy, oz)
    mesh.receiveShadow = mesh.castShadow = true
    mesh.name = 'Strata'
    return mesh
  }
}

export function landscape(world, terrain) {
  const group = new T.Group()
  const biome = terrain.realm ?? (Math.max(1, world.d | 0) - 1) % 4
  const clock = { value: 0 },
    mat = finish(clock, biome)

  // ---- 4 Concentric Snapped Clipmap Rings covering 9.7 km × 9.7 km! ----
  // [stepM, halfCells, holeHalfM, yBias]
  const ringConfigs = [
    { step: 2.5, cells: 36, hole: 0, bias: 0 },         // 180m × 180m ultra-crisp near player
    { step: 10.0, cells: 36, hole: 80, bias: -0.35 },   // 720m × 720m mid-near terraces
    { step: 40.0, cells: 36, hole: 320, bias: -1.1 },   // 2.88km × 2.88km mountain valleys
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

  function rebuildRing(ring, px, pz) {
    const { step, cells, hole, bias, side, pos, nrm, rgb, inf, indexBuf, g } = ring
    const snap = ring.idx === 0 ? 5 : step * 2
    const cx = Math.round(px / snap) * snap
    const cz = Math.round(pz / snap) * snap
    ring.cx = cx
    ring.cz = cz
    ring.mesh.position.set(cx, 0, cz)
    const eps = Math.max(0.8, step * 0.35)
    for (let kz = 0; kz < side; kz++) {
      const lz = (kz - cells) * step
      const wz = cz + lz
      for (let ix = 0; ix < side; ix++) {
        const lx = (ix - cells) * step
        const wx = cx + lx
        const v = kz * side + ix
        const mInfo = terrain.macroInfo(wx, wz)
        const wy = mInfo.h + bias
        pos[v * 3] = lx
        pos[v * 3 + 1] = wy
        pos[v * 3 + 2] = lz
        const hx = terrain.macroInfo(wx + eps, wz).h - terrain.macroInfo(wx - eps, wz).h
        const hz = terrain.macroInfo(wx, wz + eps).h - terrain.macroInfo(wx, wz - eps).h
        const nx = -hx, ny = 2 * eps, nz = -hz
        const len = Math.hypot(nx, ny, nz) || 1
        nrm[v * 3] = nx / len
        nrm[v * 3 + 1] = ny / len
        nrm[v * 3 + 2] = nz / len
        paintSurface(rgb, inf, v, wx, wy, wz, ny / len, mInfo.mat, biome)
      }
    }
    let idx = 0
    for (let kz = 0; kz < side - 1; kz++) {
      const lz = (kz - cells + 0.5) * step
      for (let ix = 0; ix < side - 1; ix++) {
        const lx = (ix - cells + 0.5) * step
        // Punch center hole for higher-res inner clipmap ring!
        if (hole > 0 && Math.abs(lx) < hole && Math.abs(lz) < hole) continue
        // On Ring 0, punch ONLY quads strictly inside the carved crater/tunnel opening!
        if (ring.idx === 0 && terrain.hasStrokeAt(cx + lx, cz + lz, 0.25)) continue
        const a = kz * side + ix
        const b = a + 1
        const c = a + side
        const d = c + 1
        indexBuf[idx++] = a; indexBuf[idx++] = c; indexBuf[idx++] = b
        indexBuf[idx++] = b; indexBuf[idx++] = c; indexBuf[idx++] = d
      }
    }
    g.setDrawRange(0, idx)
    g.attributes.position.needsUpdate = true
    g.attributes.normal.needsUpdate = true
    g.attributes.color.needsUpdate = true
    g.attributes.mineral.needsUpdate = true
    g.index.needsUpdate = true
    g.computeBoundingSphere()
  }

  // ---- Sparse Carved Dual-Contouring Chunks ----
  const carvedChunks = new Map()
  const buildCarved = makeCarvedMesher(terrain, biome, mat)

  function rebuildCarved(key) {
    const prev = carvedChunks.get(key)
    if (prev) {
      group.remove(prev)
      prev.geometry.dispose()
      carvedChunks.delete(key)
    }
    const mesh = buildCarved(key)
    if (mesh) {
      group.add(mesh)
      carvedChunks.set(key, mesh)
    }
  }

  let forceNear = false
  if (terrain.touchedChunks) {
    for (const k of terrain.touchedChunks) rebuildCarved(k)
  }

  function update(x, y, z) {
    clock.value = world.time || 0
    if (terrain.dirty.size) {
      for (const key of terrain.dirty) rebuildCarved(key)
      terrain.dirty.clear()
      forceNear = true
    }
    for (const ring of rings) {
      const thresh = ring.idx === 0 ? 5 : ring.step * 2
      if (
        (ring.idx === 0 && forceNear) ||
        Number.isNaN(ring.cx) ||
        Math.abs(x - ring.cx) >= thresh ||
        Math.abs(z - ring.cz) >= thresh
      ) {
        rebuildRing(ring, x, z)
      }
    }
    forceNear = false
    for (const mesh of carvedChunks.values()) {
      const p = mesh.position
      const dx = x - p.x, dy = y - p.y, dz = z - p.z
      mesh.visible = dx * dx + dy * dy + dz * dz < 140 * 140
    }
  }

  function dispose() {
    for (const ring of rings) ring.g.dispose()
    for (const mesh of carvedChunks.values()) mesh.geometry.dispose()
    mat.dispose()
    carvedChunks.clear()
    group.clear()
  }

  const sp = world.p || { x: 0, z: 0 }
  update(sp.x, sp.y || 0, sp.z)
  return { group, update, dispose, material: mat }
}
