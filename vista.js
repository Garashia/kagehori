// Colossal non-colliding outer horizons surrounding the 4km×6km / 6km×4km playable world (radius 3.4km – 8.2km).
import * as T from 'three'

function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

export function buildVista(biome, seed = 1) {
  const group = new T.Group()
  const rand = rng(seed * 73 + biome * 997 + 19)
  const spinning = []
  const drifting = []

  const addBox = (col, x, y, z, w, h, d, ry = 0, basic = false) => {
    const m = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      basic
        ? new T.MeshBasicMaterial({ color: col })
        : new T.MeshLambertMaterial({ color: col, flatShading: true }),
    )
    m.position.set(x, y, z)
    m.rotation.y = ry
    m.name = 'Vista'
    group.add(m)
    return m
  }
  const addCone = (col, x, y, z, r, h, seg = 6, ry = 0) => {
    const m = new T.Mesh(
      new T.ConeGeometry(r, h, seg),
      new T.MeshLambertMaterial({ color: col, flatShading: true }),
    )
    m.position.set(x, y, z)
    m.rotation.y = ry
    m.name = 'Vista'
    group.add(m)
    return m
  }

  // Infinite-feeling floor sea far below every realm (radius 9.5 km)
  const seaCol = [0xffc79e, 0x265961, 0x160a33, 0x17b5bd][biome]
  const sea = new T.Mesh(
    new T.CircleGeometry(9600, 40),
    new T.MeshBasicMaterial({ color: seaCol, transparent: biome !== 3, opacity: biome === 3 ? 1 : 0.78 }),
  )
  sea.rotation.x = -Math.PI / 2
  sea.position.y = biome === 3 ? -3.5 : -68
  sea.name = 'Vista'
  group.add(sea)

  if (biome === 0) {
    // 0: 緋雲の採石郷 — Giant distant terraced apricot/coral mesa ranges surrounding the 6km×4km canyon
    const cols = [0xc96244, 0x3b5f73, 0xe08d58, 0x993e36]
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rand() * 0.25
      const rad = 3600 + rand() * 2600
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad
      const w = 520 + rand() * 680
      const h = 480 + rand() * 820
      addBox(cols[i % cols.length], x, -80 + h * 0.35, z, w, h * 0.7, w * 0.85, rand())
      addBox(0xe8a773, x, -80 + h * 0.78, z, w * 0.76, h * 0.25, w * 0.68, rand())
      addBox(0x36c7a3, x, -80 + h * 0.92, z, w * 0.62, 26, w * 0.56, rand())
    }
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2
      const rad = 1800 + rand() * 3400
      const cloud = addBox(0xffe1c2, Math.cos(a) * rad, 85 + rand() * 140, Math.sin(a) * rad, 480 + rand() * 440, 38, 320 + rand() * 240, rand(), true)
      cloud.material.transparent = true
      cloud.material.opacity = 0.28
      drifting.push({ obj: cloud, speed: 0.4 + rand() * 0.4, baseX: cloud.position.x })
    }
  } else if (biome === 1) {
    // 1: 翠玉の空中城郭 — Colossal jagged teal karst mountain ranges & far floating keeps
    const peakCols = [0x1c4a4e, 0x2a6663, 0x163442, 0x38786e]
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2 + rand() * 0.2
      const rad = 3400 + rand() * 2800
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad
      const h = 650 + rand() * 1150
      addCone(peakCols[i % peakCols.length], x, -80 + h * 0.5, z, 320 + rand() * 420, h, 5 + (i % 3), rand())
      if (i % 5 === 0) {
        addBox(0xd9264e, x, -80 + h * 0.92, z, 110, 90, 110, rand())
        addCone(0x132b30, x, -80 + h * 0.92 + 100, z, 105, 95, 4, Math.PI / 4)
      }
    }
  } else if (biome === 2) {
    // 2: 紫晶の星環遺跡 — Giant floating inverted pyramids & kilometer-wide orbiting golden astrolabe rings!
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rand() * 0.2
      const rad = 3300 + rand() * 2600
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad
      const y = 260 + rand() * 680
      const pyr = addCone(i % 2 ? 0x3b1f63 : 0x5c2f87, x, y, z, 180 + rand() * 240, 480 + rand() * 520, 4, rand())
      if (i % 3 === 0) pyr.rotation.z = Math.PI
    }
    const ring1 = new T.Mesh(
      new T.TorusGeometry(3900, 32, 6, 72),
      new T.MeshBasicMaterial({ color: 0xf2c97c, transparent: true, opacity: 0.45 }),
    )
    ring1.rotation.set(0.45, 0.2, 0.12)
    ring1.position.y = 420
    group.add(ring1)
    const ring2 = new T.Mesh(
      new T.TorusGeometry(4800, 22, 6, 72),
      new T.MeshBasicMaterial({ color: 0x4bf0f5, transparent: true, opacity: 0.35 }),
    )
    ring2.rotation.set(-0.32, 0.5, -0.22)
    ring2.position.y = 620
    group.add(ring2)
    spinning.push({ obj: ring1, speed: 0.015 }, { obj: ring2, speed: -0.012 })
  } else {
    // 3: 白磁の群青宮 — Monumental distant porcelain ziggurats rising from the mirror turquoise ocean!
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + rand() * 0.25
      const rad = 3600 + rand() * 2400
      const x = Math.cos(a) * rad, z = Math.sin(a) * rad
      const w = 360 + rand() * 440
      const h = 380 + rand() * 680
      addBox(0xf5ebdc, x, h * 0.35 - 10, z, w, h * 0.7, w, rand())
      addBox(0x1d4fb8, x, h * 0.72 - 10, z, w * 0.72, h * 0.24, w * 0.72, rand())
      addCone(0xffa638, x, h * 0.88 + 12, z, w * 0.32, 160, 8, rand())
    }
    const sunArch = new T.Mesh(
      new T.TorusGeometry(1250, 46, 8, 56),
      new T.MeshBasicMaterial({ color: 0xffc864, transparent: true, opacity: 0.55 }),
    )
    sunArch.position.set(2800, 320, -4200)
    sunArch.rotation.y = -0.35
    group.add(sunArch)
  }

  function update(time) {
    for (const s of spinning) s.obj.rotation.z = time * s.speed
    for (const d of drifting) d.obj.position.x = d.baseX + Math.sin(time * 0.05 * d.speed + d.baseX * 0.001) * 90
  }
  function dispose() {
    group.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      if (o.material) o.material.dispose()
    })
    group.clear()
  }
  return { group, update, dispose }
}
