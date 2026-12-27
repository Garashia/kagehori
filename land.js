import * as T from 'three'

// Uniform dual contouring. Sample (x,y,z) is at 0.4 m pitch. Positive is
// solid, so normals point *against* the density gradient. Every surface cell
// belongs to exactly one chunk, but its vertex can be used by its neighbours.
const S = 129,
  SS = S * S,
  W = 16,
  H = W + 1,
  HH = H * H,
  pitch = 0.4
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
const biomes = [
  colors(0xc26a3d, 0x754541, 0x80d743, 0x208f52, 0x6c748a, 0x333c66),
  colors(0xc5542e, 0x633039, 0xffb543, 0xd54532, 0x93606d, 0x593559),
  colors(0xa65666, 0x542c47, 0xe595ec, 0x7a51ce, 0x7c649d, 0x392f74),
  colors(0xab7668, 0x593e46, 0xe0ffff, 0x6dcce1, 0x7294bb, 0x344b7a),
]
const [path, slate, fossil, cut, clay] = colors(0xf7bc67, 0x45475f, 0xffdf9b, 0xef9350, 0xffc17a)
const gems = colors(0xffac0a, 0x00eefa, 0xff3016)

// A small procedural finish in object-independent world coordinates: layered
// sediment, fractured slate and glinting inclusions. CPU rendering uses the
// baked vertex colours below, without needing any shader or texture sampling.
function finish(clock) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.oreTime = clock
    const common = 'varying vec3 rockPoint; varying vec3 rockInfo;\n'
    shader.vertexShader =
      common +
      'attribute vec3 mineral;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nrockPoint=position+modelMatrix[3].xyz; rockInfo=mineral;',
      )
    shader.fragmentShader =
      common +
      `
      uniform float oreTime;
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
      float fade=1.0-smoothstep(9.0,24.0,length(vViewPosition));
      if(fade>.001){
        float wave=sin(dot(q,vec3(5.2,2.7,3.51)));
        float brush=sin(dot(q,vec3(4.7,7.54,-7.1))+.87*wave);
        float brush2=sin(dot(q,vec3(-10.92,17.32,10.08))+1.7*brush);
        float grain=pebble(floor(q*25.0));
        float stain=.038*brush+.027*brush2+.086*(grain-.5);
        if(rockInfo.y>.09){
          float bed=q.y*.96+.16*sin(q.x*.92+q.z*.41)+.12*sin(q.z*1.08);
          float seam=fract(bed+.024*brush+.012*brush2+.014*grain);
          float band=.13*smoothstep(.82,.965,seam)-.09*(1.-smoothstep(.03,.13,seam));
          stain+=rockInfo.y*(band+.068*wave);
        }
        if(rockInfo.z>.36){
          // Small broken brush dabs in the lawn and chips on the path.
          vec2 patchCoord=6.0*q.xz+vec2(.23*brush,.15*brush2);
          vec2 f=fract(patchCoord)-.5;
          float s=pebble(vec3(floor(patchCoord),1.0));
          f.x+=.55*f.y;
          float leaf=abs(f.x)+abs(f.y)*1.68;
          float fleck=1.0-smoothstep(.15,.24,leaf);
          stain+=step(.71,s)*fleck*mix(-.29,.35,step(.86,s))*rockInfo.z;
        }
        outgoingLight*=1.0+fade*stain;
      }
      if(rockInfo.x>.06){
        vec3 lattice=vec3(q.x+.37*q.y,q.y-.31*q.z,q.z+.15*q.x)*4.3;
        vec3 cell=floor(lattice);
        vec3 p=abs(fract(lattice)-.5);
        float seed=pebble(cell);
        float gem=1.0-smoothstep(.45,.53,dot(p,vec3(.82,.73,.58)));
        float flash=pow(max(0.0,sin(oreTime*2.9+seed*38.0)),16.0);
        float shine=gem*(.12+seed*.53+step(.84,seed)*flash*1.9);
        outgoingLight+=rockInfo.x*(diffuseColor.rgb*(.22+shine)+vec3(shine*shine*.35));
      }else if(rockInfo.x<-.08){
        float crack=abs(fract(q.y*1.41+.6*sin(q.z*3.2-q.x*1.9)+.07*sin(q.x*8.7+q.z*11.0))-.5);
        outgoingLight*=1.0+.66*rockInfo.x*(1.0-smoothstep(.012,.043,crack));
      }
      #include <opaque_fragment>`,
      )
  }
  return mat
}

function mesher(terrain, biome, mat) {
  const { field, material, fresh } = terrain
  const [earth, loam, grass, moss, stone, cave] = biomes[biome]
  // One scratch arena shared between all 512 chunks and all subsequent cuts.
  const cells = new Uint16Array(H * HH)
  const positions = new Float32Array(3 * cells.length)
  const normals = new Float32Array(positions.length)
  const rgb = new Float32Array(positions.length)
  const info = new Float32Array(3 * cells.length)
  const indices = new Uint16Array(W * W * W * 18)
  const gx = new Float32Array(8),
    gy = new Float32Array(8),
    gz = new Float32Array(8)
  const weights = new Float32Array(11)
  const tint = new T.Color()
  let ox, oy, oz, count, size

  function add(col, s) {
    tint.r += col.r * s
    tint.g += col.g * s
    tint.b += col.b * s
  }
  function paint(index, x, y, z, ny, seed, total, newCut, damage) {
    const wave = Math.sin(x * 0.63 + z * 0.34) + 0.64 * Math.cos(z * 0.93 - x * 0.23)
    const strata = y * 2.38 + 0.56 * wave + 0.33 * Math.cos(x * 0.29 + z * 0.48)
    const light = 0.5 + 0.5 * Math.sin(strata + 0.31 * Math.sin(2.18 * strata))
    const fleck = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) >>> 0) / 4294967296 - 0.5
    const patch = ramp(0.36 + 0.24 * wave + 0.17 * Math.sin(x * 1.72 - z * 0.75) + fleck * 0.14)
    const slope = ramp((ny - 0.24) * 1.4)
    const lawn = ((weights[6] + weights[1] * ramp((y + 2) * 0.62) * patch * 0.42) * slope) / total
    const trail = weights[7] / total,
      ore = (weights[2] + weights[3] + weights[4]) / total
    const dirt = (weights[1] + weights[6]) / total
    const bed = 1 - lawn - trail - ore
    const warm = weights[10] / total
    const freshCut = newCut / total
    const variation = 0.85 + 0.075 * wave + 0.096 * fleck + 0.055 * Math.sin(x * 2.5 + z * 1.7 + y * 0.4)
    const layer = clamp(0.22 + 0.65 * light + 0.1 * wave)
    tint
      .copy(loam)
      .lerp(earth, layer)
      .lerp(cut, freshCut * 0.66)
      .multiplyScalar(dirt)
    add(stone, weights[5] / total)
    add(slate, weights[9] / total)
    add(cave, weights[8] / total)
    add(fossil, warm)
    const brightness = variation * (0.86 + 0.28 * light + (0.1 * newCut) / total)
    tint.multiplyScalar(brightness)
    if (freshCut > 0) tint.lerp(clay, freshCut * 0.08 * (1 - ore))
    if (lawn > 0) {
      tint.multiplyScalar(1 - lawn)
      const cover = clamp(0.26 + 0.63 * patch + 0.12 * light + 0.12 * fleck)
      add(moss, lawn * (1 - cover))
      add(grass, lawn * cover)
    }
    add(path, trail * (0.9 + patch * 0.19 + fleck * 0.14))
    if (ore) {
      const intensity = 1.08 + fleck * 0.82 + 0.43 * light + (fleck > 0.39 ? 1.21 : 0)
      for (let i = 2; i <= 4; i++) if (weights[i]) add(gems[i - 2], (weights[i] * intensity) / total)
    }
    const exposed = damage / total
    tint.multiplyScalar(1 + 0.28 * exposed)
    rgb[index * 3] = tint.r
    rgb[index * 3 + 1] = tint.g
    rgb[index * 3 + 2] = tint.b
    info[index * 3] = ore - exposed * 0.5
    info[index * 3 + 1] = bed
    info[index * 3 + 2] = lawn + trail * 0.88
  }

  // Solve a regularized quadratic error function in cell-local coordinates.
  // Each interpolated crossing contributes a tangent plane n·x = n·p.
  function vertex(base, x, y, z, mask) {
    const edges = crossings[mask]
    const border = x === 0 || x === 127 || y === 0 || y === 127 || z === 0 || z === 127
    for (let i = 0; i < 8; i++) {
      const j = base + offset[i]
      let a = field[j - 1] - field[j + 1],
        b = field[j - S] - field[j + S],
        c = field[j - SS] - field[j + SS]
      if (border) {
        const u = x + (i & 1),
          v = y + ((i >> 1) & 1),
          w = z + (i >> 2)
        if (u === 0) a = 2 * (field[j] - field[j + 1])
        if (u === 128) a = 2 * (field[j - 1] - field[j])
        if (v === 0) b = 2 * (field[j] - field[j + S])
        if (v === 128) b = 2 * (field[j - S] - field[j])
        if (w === 0) c = 2 * (field[j] - field[j + SS])
        if (w === 128) c = 2 * (field[j - SS] - field[j])
      }
      gx[i] = a
      gy[i] = b
      gz[i] = c
    }
    let aa = 0,
      ab = 0,
      ac = 0,
      bb = 0,
      bc = 0,
      cc = 0,
      ax = 0,
      ay = 0,
      az = 0
    let mx = 0,
      my = 0,
      mz = 0,
      nx = 0,
      ny = 0,
      nz = 0,
      newCut = 0,
      damage = 0
    weights.fill(0)
    for (let e = 0; e < edges.length; e += 2) {
      const i = edges[e],
        j = edges[e + 1],
        di = base + offset[i],
        dj = base + offset[j]
      const s = field[di],
        t = s / (s - field[dj]),
        axis = j - i
      const px = (i & 1) + (axis === 1 ? t : 0),
        py = ((i >> 1) & 1) + (axis === 2 ? t : 0),
        pz = (i >> 2) + (axis === 4 ? t : 0)
      let a = gx[i] + (gx[j] - gx[i]) * t,
        b = gy[i] + (gy[j] - gy[i]) * t,
        c = gz[i] + (gz[j] - gz[i]) * t
      const length = Math.sqrt(a * a + b * b + c * c)
      if (length < 1e-7) {
        const sign = s > 0 ? 1 : -1
        a = axis === 1 ? sign : 0
        b = axis === 2 ? sign : 0
        c = axis === 4 ? sign : 0
      } else {
        a /= length
        b /= length
        c /= length
      }
      const h = a * px + b * py + c * pz
      aa += a * a
      ab += a * b
      ac += a * c
      bb += b * b
      bc += b * c
      cc += c * c
      ax += a * h
      ay += b * h
      az += c * h
      mx += px
      my += py
      mz += pz
      nx += a
      ny += b
      nz += c
      const solid = s > 0 ? di : dj,
        type = material[solid] || 1
      weights[type]++
      const state = fresh[solid]
      if (state === 3 || fresh[s > 0 ? dj : di] === 3) newCut++
      if (type === 9 && state < 3) damage += state
    }
    const n = edges.length >> 1
    // Bias towards the mass point. This is well-conditioned even on a plane
    // or straight ridge, where the plane equations alone have no unique fit.
    const reg = 0.155
    aa += reg * n
    bb += reg * n
    cc += reg * n
    ax += reg * mx
    ay += reg * my
    az += reg * mz
    const A = bb * cc - bc * bc,
      B = ac * bc - ab * cc,
      C = ab * bc - ac * bb
    const D = aa * cc - ac * ac,
      E = ab * ac - aa * bc,
      F = aa * bb - ab * ab
    const inv = 1 / (aa * A + ab * B + ac * C)
    const fx = (A * ax + B * ay + C * az) * inv,
      fy = (B * ax + D * ay + E * az) * inv,
      fz = (C * ax + E * ay + F * az) * inv
    // Restrict each dual point to its own cell. A minute inset avoids a
    // zero-area triangle when a sample coincides exactly with the surface.
    const px = (x + 0.002 + 0.996 * clamp(fx)) * pitch - 25.6
    const py = (y + 0.002 + 0.996 * clamp(fy)) * pitch - 32
    const pz = (z + 0.002 + 0.996 * clamp(fz)) * pitch - 25.6
    let len = Math.sqrt(nx * nx + ny * ny + nz * nz)
    if (len < 1e-6) {
      nx = 0
      ny = 1
      nz = 0
      len = 1
    }
    nx /= len
    ny /= len
    nz /= len
    const k = count++
    // Quantization far below pixel scale and integral chunk centres guarantee
    // exactly equal reconstructed world positions on both sides of every seam.
    positions[k * 3] = Math.round(px * 65536) / 65536 - ox
    positions[k * 3 + 1] = Math.round(py * 65536) / 65536 - oy
    positions[k * 3 + 2] = Math.round(pz * 65536) / 65536 - oz
    normals[k * 3] = nx
    normals[k * 3 + 1] = ny
    normals[k * 3 + 2] = nz
    paint(k, px, py, pz, ny, base, n, newCut, damage)
    return k
  }

  function distance(a, b) {
    a *= 3
    b *= 3
    const x = positions[a] - positions[b],
      y = positions[a + 1] - positions[b + 1],
      z = positions[a + 2] - positions[b + 2]
    return x * x + y * y + z * z
  }
  function quad(index, u, v, outward) {
    const a = cells[index],
      b = cells[index - (outward ? u : v)],
      c = cells[index - u - v],
      d = cells[index - (outward ? v : u)]
    if (distance(a, c) <= distance(b, d)) {
      indices[size++] = a
      indices[size++] = b
      indices[size++] = c
      indices[size++] = c
      indices[size++] = d
      indices[size++] = a
    } else {
      indices[size++] = b
      indices[size++] = c
      indices[size++] = d
      indices[size++] = d
      indices[size++] = a
      indices[size++] = b
    }
  }
  return function meshChunk(id) {
    const x0 = (id & 7) * W,
      y0 = ((id >> 3) & 7) * W,
      z0 = (id >> 6) * W
    ox = Math.round((x0 + 8) * pitch - 25.6)
    oy = Math.round((y0 + 8) * pitch - 32)
    oz = Math.round((z0 + 8) * pitch - 25.6)
    size = count = 0
    // An edge belongs to the chunk containing its low endpoint. A one-cell
    // negative halo supplies the other three dual vertices for boundary quads.
    for (let z = Math.max(0, z0 - 1); z < z0 + W; z++)
      for (let y = Math.max(0, y0 - 1); y < y0 + W; y++) {
        const start = Math.max(0, x0 - 1)
        let i = start + y * S + z * SS,
          k = (z - z0 + 1) * HH + (y - y0 + 1) * H + start - x0 + 1
        for (let x = start; x < x0 + W; x++, i++, k++) {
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
          cells[k] = vertex(i, x, y, z, mask)
          if (x < x0 || y < y0 || z < z0) continue
          const sign = mask & 1,
            change = sign ? 255 - mask : mask
          if (change & 2 && y && z) quad(k, H, HH, sign)
          if (change & 4 && z && x) quad(k, HH, 1, sign)
          if (change & 16 && x && y) quad(k, 1, H, sign)
        }
      }
    if (!size) return null
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(positions.slice(0, 3 * count), 3))
    g.setAttribute('normal', new T.BufferAttribute(normals.slice(0, 3 * count), 3))
    g.setAttribute('color', new T.BufferAttribute(rgb.slice(0, 3 * count), 3))
    g.setAttribute('mineral', new T.BufferAttribute(info.slice(0, 3 * count), 3))
    g.setIndex(new T.BufferAttribute(indices.slice(0, size), 1))
    g.computeBoundingSphere()
    const mesh = new T.Mesh(g, mat)
    mesh.position.set(ox, oy, oz)
    mesh.matrixAutoUpdate = false
    mesh.updateMatrix()
    mesh.receiveShadow = mesh.castShadow = true
    mesh.name = 'Strata'
    return mesh
  }
}

export function landscape(world, terrain) {
  const group = new T.Group(),
    chunks = new Map()
  const clock = { value: 0 },
    mat = finish(clock)
  const build = mesher(terrain, Math.floor((world.d - 1) / 3) % 4, mat)
  function rebuild(id) {
    const previous = chunks.get(id)
    if (previous) {
      group.remove(previous)
      previous.geometry.dispose()
      chunks.delete(id)
    }
    const mesh = build(id)
    if (mesh) {
      group.add(mesh)
      chunks.set(id, mesh)
    }
  }
  function update(x, y, z) {
    clock.value = world.time || 0
    for (const id of terrain.dirty) rebuild(id)
    terrain.dirty.clear()
    const max = y < -5 ? 34 : 60
    for (const mesh of chunks.values()) {
      const p = mesh.position,
        dx = x - p.x,
        dy = y - p.y,
        dz = z - p.z
      mesh.visible = dx * dx + dy * dy + dz * dz < max * max
    }
  }
  function dispose() {
    for (const mesh of chunks.values()) mesh.geometry.dispose()
    mat.dispose()
    chunks.clear()
    group.clear()
  }
  for (let id = 0; id < 512; id++) rebuild(id)
  terrain.dirty.clear()
  return { group, update, dispose, material: mat }
}
