// Metres, Y up. Density is positive in stone, negative in air.
// True 4km × 6km / 6km × 4km analytic terraced worlds with zero dense voxel RAM bloat!
// Only carved strokes (and sparse hard-slate cracks) occupy memory, hashed spatially.
// Material IDs:
//  0 air, 1 subsoil, 2 gold ore, 3 heal crystal, 4 explosive vein, 5 cliff/quarry rock,
//  6 terrace turf/moss, 7 flagstone road/plaza, 8 deep vault stone, 9 cracked hard slate,
// 10 carved trim/alabaster, 11 unbreakable bedrock, 12 ishigaki/ashlar masonry wall.
import { lairs, scatter, furnish, reveal, PAD, PAD_BLEND } from './wilds.js?v=7.0.0'
import { burrow, site as footprint } from './crypt.js?v=7.0.0'
export const STEP = 0.65,
  INV_STEP = 1 / STEP,
  CHUNK_SPAN = 3,
  CHUNK_N = 8,
  CHUNK_STEP = 0.75 // Vertical mesh spacing and the original material/reward sampling interval

// Default world metrics (updated per realm on land instances)
export const BOTTOM = -80,
  TOP = 380,
  BEDROCK_DEPTH = 38,
  HALF_X = 3000,
  HALF_Z = 2000,
  XZ = 3000

const max = Math.max,
  min = Math.min,
  abs = Math.abs,
  sin = Math.sin,
  cos = Math.cos,
  floor = Math.floor,
  ceil = Math.ceil,
  hypot = Math.hypot,
  sqrt = Math.sqrt
const mix = (a, b, t) => a + t * (b - a)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const round = (n) => Math.round(n * 1000) / 1000

function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

// Fast deterministic integer hash -> [0, 1)
export function hash2(ix, iz, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function hash3(ix, iy, iz, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function valueNoise2(x, z, seed = 0) {
  const ix = floor(x), iz = floor(z)
  const fx = x - ix, fz = z - iz
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz)
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed)
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed)
  return mix(mix(a, b, ux), mix(c, d, ux), uz)
}
function fbm2(x, z, seed = 0, octaves = 4) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2(x * freq, z * freq, seed + i * 31) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.04
  }
  return sum / norm
}
// Stylized stepped terrace quantizer (creates crisp quarry benches / Machu Picchu ridges!)
function terrace(h, step, crisp = 0.68) {
  const t = h / step
  const f = floor(t)
  const u = t - f
  const s = clamp((u - (0.5 - (1 - crisp) * 0.5)) / max(0.08, 1 - crisp), 0, 1)
  return (f + s * s * (3 - 2 * s)) * step
}

function segInfo(px, pz, x0, z0, x1, z1) {
  const ux = x1 - x0, uz = z1 - z0, len2 = ux * ux + uz * uz || 1
  const t = clamp(((px - x0) * ux + (pz - z0) * uz) / len2, 0, 1)
  return { d: hypot(px - (x0 + ux * t), pz - (z0 + uz * t)), t }
}

export function realmOf(d) {
  return (max(1, d | 0) - 1) % 4
}

export function realmBounds(realm) {
  // Alternates 6km × 4km and 4km × 6km!
  if (realm === 0 || realm === 3) return { halfX: 3000, halfZ: 2000, widthKm: 6, depthKm: 4, bottom: -75, top: 340 }
  return { halfX: 2000, halfZ: 3000, widthKm: 4, depthKm: 6, bottom: -85, top: 380 }
}

// Cuts may reach any depth; the bedrock test decides where they end.
export const ABYSS = -999

export function makeLand(seed, d, strokes = [], delves = {}) {
  const realm = realmOf(d)
  const bounds = realmBounds(realm)
  const { halfX, halfZ, bottom, top } = bounds
  const random = rng((seed ^ Math.imul(d + 1, 2654435761)) >>> 0)
  const phase = random() * 6.283
  const seedN = (seed ^ (realm * 9973)) | 0

  const districts = []  // Named major terraced citadel complexes (200m–550m across!)
  const roads = []      // Sweeping paved causeways / highways connecting districts
  const bridges = []    // Monumental multi-arch viaduct bridges
  const stairs = []     // Grand ceremonial stone staircases
  const ruins = []      // Landmark towers, keeps, domes, obelisks, cranes, astral rings
  const water = []      // Vast oasis seas, quarry lakes, waterfalls
  const checkpoints = [] // Fast-travel Waystone Shrines
  const geysers = []    // Wind-Geyser updraft launch columns across cliffs
  const jadeSpots = []
  const chestSpots = []
  const potionSpots = []
  const enemySpots = []
  const holes = []
  const pads = []       // Level ground around the labyrinth mouths
  const vaults = []     // The labyrinths themselves, down in the rock
  const decor = []      // Fixed major landmarks near spawn/goal (general flora streams dynamically!)

  let spawn = { x: 0, z: 2300, y: 24 }
  let gatePos = { x: 0, z: -2300, y: 185 }

  // ---- Blueprint Builders (True 4km × 6km and 6km × 4km Monumental Realms!) ----
  if (realm === 0) {
    // 0: 緋雲の採石郷 — 6km × 4km East-West Canyon Quarry!
    spawn = { x: -2250, z: 320, y: 34 }
    gatePos = { x: 2250, z: -280, y: 188 }
    districts.push(
      { name: '西採石の望台', x: -2250, z: 320, r: 220, y: 34, mat: 6, wall: 5, shape: 'rect', tiers: 3 },
      { name: '緋雲の大段丘', x: -1350, z: 180, r: 260, y: 58, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '翡翠の窪み坑', x: -450, z: -420, r: 270, y: 22, mat: 5, wall: 5, shape: 'rect', tiers: 3 },
      { name: '南水道跡', x: -180, z: 880, r: 230, y: 92, mat: 6, wall: 12, shape: 'rect', tiers: 3 },
      { name: '北断崖の砦', x: 520, z: -980, r: 250, y: 132, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '東中枢の広場', x: 1280, z: -60, r: 280, y: 126, mat: 7, wall: 12, shape: 'rect', tiers: 4 },
      { name: '琥珀の大神殿', x: 2250, z: -280, r: 260, y: 188, mat: 7, wall: 12, shape: 'rect', tiers: 5 },
    )
    roads.push(
      { x0: -2250, z0: 320, x1: -1350, z1: 180, hw: 18 },
      { x0: -1350, z0: 180, x1: -450, z1: -420, hw: 16 },
      { x0: -1350, z0: 180, x1: -180, z1: 880, hw: 15 },
      { x0: -450, z0: -420, x1: 520, z1: -980, hw: 15 },
      { x0: -450, z0: -420, x1: 1280, z1: -60, hw: 17 },
      { x0: -180, z0: 880, x1: 1280, z1: -60, hw: 15 },
      { x0: 520, z0: -980, x1: 1280, z1: -60, hw: 15 },
      { x0: 1280, z0: -60, x1: 2250, z1: -280, hw: 20 },
    )
    bridges.push(
      { x0: -860, y0: 52, z0: -160, x1: -610, y1: 36, z1: -320, hw: 14, arch: true, rail: true, mat: 12 },
      { x0: 1580, y0: 132, z0: -130, x1: 1960, y1: 172, z1: -215, hw: 15, arch: true, rail: true, mat: 12 },
    )
    water.push({ x: 0, y: 10, z: 0, w: 5800, d: 3800, kind: 'pool' })
    ruins.push(
      { kind: 'gate', x: -2170, y: 34, z: 307, scale: 3.4, turn: Math.PI / 2 - 0.14 },
      { kind: 'crane', x: -2150, y: 34, z: 220, scale: 3.2, turn: 0.8 },
      { kind: 'crane', x: -1300, y: 58, z: 310, scale: 3.6, turn: -1.2 },
      { kind: 'crane', x: -380, y: 22, z: -260, scale: 3.5, turn: 2.1 },
      { kind: 'ruinHouse', x: -1450, y: 58, z: 40, scale: 3.0, turn: 0.4 },
      { kind: 'ruinHouse', x: -140, y: 92, z: 780, scale: 3.2, turn: 1.5 },
      { kind: 'obelisk', x: -2160, y: 34, z: 405, scale: 3.2, turn: 0 },
      { kind: 'obelisk', x: 2150, y: 188, z: -180, scale: 4.5, turn: 0 },
      { kind: 'obelisk', x: 2150, y: 188, z: -380, scale: 4.5, turn: 0 },
      { kind: 'arch', x: 1380, y: 126, z: -85, scale: 4.2, turn: Math.PI / 2 - 0.22 },
      { kind: 'watchtower', x: 520, y: 132, z: -1080, scale: 3.6, turn: 0 },
      { kind: 'keepBack', x: 2370, y: 188, z: -305, scale: 4.6, turn: -Math.PI / 2 + 0.2 },
    )
    jadeSpots.push(
      { x: -180, z: 880 }, { x: 520, z: -980 }, { x: -450, z: -420 },
      { x: -1350, z: 180 }, { x: 1280, z: -60 },
    )
  } else if (realm === 1) {
    // 1: 翠玉の空中城郭 — 4km × 6km South-North Alpine Castle Ridge!
    spawn = { x: 0, z: 2350, y: 28 }
    gatePos = { x: 0, z: -2350, y: 224 }
    districts.push(
      { name: '大手門城下町', x: 0, z: 2350, r: 230, y: 28, mat: 6, wall: 12, shape: 'rect', tiers: 3 },
      { name: '一の丸曲輪', x: 0, z: 1450, r: 250, y: 66, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '西紅葉の櫓砦', x: -820, z: 480, r: 240, y: 112, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '東枯山水の庭', x: 820, z: 480, r: 240, y: 108, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '中天の石垣城', x: 0, z: -420, r: 290, y: 148, mat: 7, wall: 12, shape: 'rect', tiers: 5 },
      { name: '西断崖の鐘楼', x: -720, z: -1380, r: 220, y: 182, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '東風林の本郭', x: 720, z: -1380, r: 220, y: 182, mat: 6, wall: 12, shape: 'rect', tiers: 4 },
      { name: '翠玉の天守閣', x: 0, z: -2350, r: 270, y: 224, mat: 7, wall: 12, shape: 'rect', tiers: 5 },
    )
    roads.push(
      { x0: 0, z0: 2350, x1: 0, z1: 1450, hw: 18 },
      { x0: 0, z0: 1450, x1: -820, z1: 480, hw: 16 },
      { x0: 0, z0: 1450, x1: 820, z1: 480, hw: 16 },
      { x0: -820, z0: 480, x1: 0, z1: -420, hw: 16 },
      { x0: 820, z0: 480, x1: 0, z1: -420, hw: 16 },
      { x0: 0, z0: -420, x1: -720, z1: -1380, hw: 15 },
      { x0: 0, z0: -420, x1: 720, z1: -1380, hw: 15 },
      { x0: -720, z0: -1380, x1: 0, z1: -2350, hw: 17 },
      { x0: 720, z0: -1380, x1: 0, z1: -2350, hw: 17 },
      { x0: 0, z0: 1450, x1: 0, z1: -420, hw: 12 },
    )
    ruins.push(
      { kind: 'gate', x: 0, y: 28, z: 2210, scale: 3.6, turn: 0 },
      { kind: 'watchtower', x: -135, y: 28, z: 2250, scale: 3.0, turn: 0 },
      { kind: 'watchtower', x: 135, y: 28, z: 2250, scale: 3.0, turn: 0 },
      { kind: 'watchtower', x: -820, y: 112, z: 360, scale: 3.8, turn: 0.4 },
      { kind: 'watchtower', x: 820, y: 108, z: 360, scale: 3.8, turn: -0.4 },
      { kind: 'arch', x: 0, y: 148, z: -560, scale: 4.5, turn: 0 },
      { kind: 'keepBack', x: 0, y: 148, z: -600, scale: 3.5, turn: 0 },
      { kind: 'ruinHouse', x: -720, y: 182, z: -1380, scale: 3.2, turn: 1.57 },
      { kind: 'ruinHouse', x: 720, y: 182, z: -1380, scale: 3.2, turn: -1.57 },
      { kind: 'keepBack', x: 0, y: 224, z: -2490, scale: 5.5, turn: 0 },
    )
    jadeSpots.push(
      { x: -820, z: 480 }, { x: 820, z: 480 }, { x: 0, z: -420 },
      { x: -720, z: -1380 }, { x: 720, z: -1380 },
    )
  } else if (realm === 2) {
    // 2: 紫晶の星環遺跡 — 4km × 6km Giant Caldera Crater & Astral Dais!
    spawn = { x: 0, z: 2300, y: 112 }
    gatePos = { x: 0, z: -2300, y: 210 }
    districts.push(
      { name: '南環の天文台', x: 0, z: 2300, r: 230, y: 112, mat: 7, wall: 12, shape: 'disc', tiers: 3 },
      { name: '星環の中央祭壇', x: 0, z: 120, r: 290, y: 42, mat: 10, wall: 12, shape: 'disc', tiers: 4 },
      { name: '西紫晶の外環', x: -1120, z: 420, r: 240, y: 98, mat: 6, wall: 12, shape: 'disc', tiers: 4 },
      { name: '東紫晶の外環', x: 1120, z: 420, r: 240, y: 98, mat: 6, wall: 12, shape: 'disc', tiers: 4 },
      { name: '西星門の塔', x: -980, z: -1100, r: 220, y: 146, mat: 7, wall: 12, shape: 'disc', tiers: 3 },
      { name: '東星門の塔', x: 980, z: -1100, r: 220, y: 146, mat: 7, wall: 12, shape: 'disc', tiers: 3 },
      { name: '日蝕の神域', x: 0, z: -2300, r: 280, y: 210, mat: 7, wall: 12, shape: 'disc', tiers: 5 },
    )
    roads.push(
      { x0: 0, z0: 2300, x1: 0, z1: 120, hw: 18 },
      { x0: 0, z0: 2300, x1: -1120, z1: 420, hw: 15 },
      { x0: 0, z0: 2300, x1: 1120, z1: 420, hw: 15 },
      { x0: 0, z0: 120, x1: -1120, z1: 420, hw: 15 },
      { x0: 0, z0: 120, x1: 1120, z1: 420, hw: 15 },
      { x0: -1120, z0: 420, x1: -980, z1: -1100, hw: 15 },
      { x0: 1120, z0: 420, x1: 980, z1: -1100, hw: 15 },
      { x0: 0, z0: 120, x1: 0, z1: -2300, hw: 17 },
      { x0: -980, z0: -1100, x1: 0, z1: -2300, hw: 15 },
      { x0: 980, z0: -1100, x1: 0, z1: -2300, hw: 15 },
    )
    ruins.push(
      { kind: 'trapPortal', x: 0, y: 112, z: 2160, scale: 3.8, turn: 0 },
      { kind: 'astralRing', x: 0, y: 195, z: 120, scale: 18, turn: 0.2 },
      { kind: 'astralRing', x: 0, y: 310, z: -2300, scale: 15, turn: -0.3 },
      { kind: 'obelisk', x: -1120, y: 98, z: 420, scale: 5.5, turn: 0 },
      { kind: 'obelisk', x: 1120, y: 98, z: 420, scale: 5.5, turn: 0 },
      { kind: 'obelisk', x: -980, y: 146, z: -1100, scale: 5.0, turn: 0 },
      { kind: 'obelisk', x: 980, y: 146, z: -1100, scale: 5.0, turn: 0 },
      { kind: 'pylon', x: -120, y: 42, z: 20, scale: 4.5, turn: 0 },
      { kind: 'pylon', x: 120, y: 42, z: 20, scale: 4.5, turn: 0 },
      { kind: 'trapPortal', x: 0, y: 210, z: -2140, scale: 4.6, turn: 0 },
    )
    jadeSpots.push(
      { x: -1120, z: 420 }, { x: 1120, z: 420 }, { x: 0, z: 120 },
      { x: -980, z: -1100 }, { x: 980, z: -1100 },
    )
  } else {
    // 3: 白磁の群青宮 — 6km × 4km Turquoise Mirror-Sea Ziggurat Archipelago!
    spawn = { x: -2300, z: 1150, y: 26 }
    gatePos = { x: 2300, z: -1150, y: 178 }
    districts.push(
      { name: '西南白磁の港', x: -2300, z: 1150, r: 230, y: 26, mat: 7, wall: 12, shape: 'rect', tiers: 3 },
      { name: '南碧の柱廊島', x: -860, z: 760, r: 240, y: 46, mat: 6, wall: 12, shape: 'disc', tiers: 3 },
      { name: '西オアシスの円宮', x: -1280, z: -580, r: 230, y: 74, mat: 7, wall: 12, shape: 'disc', tiers: 4 },
      { name: '中央群青の大階段', x: 0, z: 40, r: 290, y: 98, mat: 7, wall: 12, shape: 'rect', tiers: 5 },
      { name: '東珊瑚の段丘', x: 1180, z: 540, r: 230, y: 82, mat: 6, wall: 12, shape: 'rect', tiers: 3 },
      { name: '北天の水道殿', x: 920, z: -860, r: 240, y: 136, mat: 7, wall: 12, shape: 'rect', tiers: 4 },
      { name: '陽冠の群青宮', x: 2300, z: -1150, r: 270, y: 178, mat: 7, wall: 12, shape: 'rect', tiers: 5 },
    )
    roads.push(
      { x0: -2300, z0: 1150, x1: -860, z1: 760, hw: 18 },
      { x0: -2300, z0: 1150, x1: -1280, z1: -580, hw: 15 },
      { x0: -860, z0: 760, x1: 0, z1: 40, hw: 18 },
      { x0: -1280, z0: -580, x1: 0, z1: 40, hw: 16 },
      { x0: 0, z0: 40, x1: 1180, z1: 540, hw: 15 },
      { x0: 0, z0: 40, x1: 920, z1: -860, hw: 18 },
      { x0: 1180, z0: 540, x1: 2300, z1: -1150, hw: 15 },
      { x0: 920, z0: -860, x1: 2300, z1: -1150, hw: 20 },
    )
    water.push({ x: 0, y: -2, z: 0, w: 7200, d: 5200, kind: 'pool' })
    ruins.push(
      { kind: 'minaret', x: -2410, y: 26, z: 1220, scale: 3.6, turn: 0 },
      { kind: 'cobaltDome', x: -860, y: 46, z: 860, scale: 3.8, turn: 0 },
      { kind: 'cobaltDome', x: -1280, y: 74, z: -580, scale: 4.0, turn: 0 },
      { kind: 'colonnade', x: 0, y: 98, z: 160, scale: 4.2, turn: 0 },
      { kind: 'colonnade', x: 920, y: 136, z: -760, scale: 4.0, turn: 0.4 },
      { kind: 'cobaltDome', x: 1180, y: 82, z: 600, scale: 3.6, turn: 0 },
      { kind: 'minaret', x: 2430, y: 178, z: -1280, scale: 4.8, turn: 0 },
      { kind: 'minaret', x: 2430, y: 178, z: -1020, scale: 4.8, turn: 0 },
      { kind: 'cobaltDome', x: 2450, y: 178, z: -1150, scale: 5.0, turn: 0 },
    )
    jadeSpots.push(
      { x: -1280, z: -580 }, { x: 1180, z: 540 }, { x: 0, z: 40 },
      { x: -860, z: 760 }, { x: 920, z: -860 },
    )
  }

  // Register every district center as a Fast-Travel Waystone Checkpoint AND Wind-Geyser hub!
  for (let i = 0; i < districts.length; i++) {
    const dt = districts[i]
    const toGateX = gatePos.x - dt.x, toGateZ = gatePos.z - dt.z
    const gl = hypot(toGateX, toGateZ) || 1
    // Keep spawn's Waystone Shrine cleanly off to the side so the grand sightline stays unobstructed!
    const sideX = -toGateZ / gl, sideZ = toGateX / gl
    const cpX = i === 0 ? dt.x + sideX * 36 + (toGateX / gl) * 18 : dt.x + 28
    const cpZ = i === 0 ? dt.z + sideZ * 36 + (toGateZ / gl) * 18 : dt.z + 24
    checkpoints.push({ name: dt.name, x: cpX, z: cpZ, y: dt.y })
    if (i > 0) {
      chestSpots.push({ x: dt.x - 40, z: dt.z - 25 }, { x: dt.x + 48, z: dt.z + 30 })
      potionSpots.push({ x: dt.x - 18, z: dt.z + 38 })
      enemySpots.push(
        ['oni', dt.x + 22, dt.z + 10],
        ['mushroom', dt.x - 28, dt.z + 18],
        ['bat', dt.x, dt.z - 22],
        ['oni', dt.x + 36, dt.z - 32],
      )
    } else {
      chestSpots.push({ x: dt.x - 18, z: dt.z + 16 }, { x: dt.x + 20, z: dt.z - 14 })
      potionSpots.push({ x: dt.x - 14, z: dt.z - 18 })
    }
    // Wind-Geyser launch pads along cliff bases around mid-map districts!
    geysers.push({ x: dt.x - dt.r * 0.68, z: dt.z + dt.r * 0.45, lift: 52 })
  }

  // ---- Pure Analytic Macro Height & Material Functions (O(1), 0 RAM for 24 km²!) ----
  function macroInfo(x, z) {
    // 1. World edge dropoff (gentle outer rim silhouette past 4km×6km boundary)
    const edgeX = halfX - abs(x), edgeZ = halfZ - abs(z)
    const edge = min(edgeX, edgeZ)
    const outsideFade = ease((edge + 120) / 380)

    // 2. Realm-specific continental mountain/basin height
    const nx = x / 950, nz = z / 950
    const warpX = fbm2(nx * 0.8 + 11, nz * 0.8 - 5, seedN + 13, 3) * 1.1 - 0.55
    const warpZ = fbm2(nx * 0.8 - 7, nz * 0.8 + 19, seedN + 47, 3) * 1.1 - 0.55
    const n1 = fbm2(nx + warpX * 0.55, nz + warpZ * 0.55, seedN, 4)
    const n2 = fbm2(nx * 2.4 + 3.1, nz * 2.4 - 2.3, seedN + 101, 3)

    let h = 0, mat = 6, wall = 12
    if (realm === 0) {
      // Sweeping West-to-East terraced canyon quarry rising dramatically east!
      const rise = clamp((x + 2400) / 4800, 0, 1) * 145
      const canyon = abs(z - sin(x * 0.0011 + phase) * 580)
      const wallRise = ease((canyon - 380) / 850) * 125
      h = -18 + rise + wallRise + (n1 - 0.35) * 95 + (n2 - 0.5) * 26
      h = terrace(h, 14, 0.72) // crisp giant quarry benches!
      wall = h > 95 ? 12 : 5
      mat = canyon < 210 ? 5 : 6
    } else if (realm === 1) {
      // Towering South-to-North alpine fortress ridge flanked by deep mist gorges!
      const rise = clamp((2400 - z) / 4800, 0, 1) * 175
      const ridgeDist = abs(x - sin(z * 0.0009 + phase) * 420)
      const gorge = ease((ridgeDist - 420) / 760)
      const karst = n2 > 0.62 ? (n2 - 0.62) * 290 : 0
      h = 20 + rise - gorge * 125 + karst + (n1 - 0.45) * 80
      h = terrace(h, 12, 0.68)
      wall = 12
      mat = gorge > 0.65 ? 5 : 6
    } else if (realm === 2) {
      // Colossal 2.4km sunken astral caldera crater ringed by stepped temple walls!
      const r = hypot(x, z)
      const crater = ease((r - 1200) / 1150)
      const northRise = clamp((1600 - z) / 3800, 0, 1) * 75
      h = 22 + crater * 88 + northRise + (n1 - 0.45) * 48
      h = terrace(h, 14, 0.7)
      wall = 12
      mat = r < 680 ? 10 : r > 1850 ? 6 : 8
    } else {
      // Turquoise mirror-sea archipelago: low mirror sea floor + tall sculpted ziggurat islands!
      const seaLevel = -2
      const rise = clamp((x + 2500) / 5000, 0, 1) * 88
      const islandNoise = n1 * 0.85 + n2 * 0.35
      h = islandNoise > 0.56 ? seaLevel + (islandNoise - 0.56) * 240 + rise * 0.4 : -22 + islandNoise * 12
      if (h > seaLevel + 2) h = terrace(h, 12, 0.78)
      wall = 12
      mat = h > seaLevel + 3 ? 6 : 5
    }

    // 3. Stamp Monumental Citadel Districts (crisp stepped flat plateaus!)
    for (let i = 0; i < districts.length; i++) {
      const dt = districts[i]
      let dist
      if (dt.shape === 'disc') dist = hypot(x - dt.x, z - dt.z)
      else dist = max(abs(x - dt.x), abs(z - dt.z))
      const outer = dt.r + 120
      if (dist > outer) continue
      const k = 1 - ease((dist - dt.r) / 120)
      const dh = dt.y - h
      // Inside plateau: crisp flat stepped terraces around the grand plaza!
      if (dist <= dt.r) {
        h = dt.y
        mat = dist > dt.r - 18 ? 10 : dt.mat
        wall = dt.wall
      } else {
        const stepped = mix(h, dt.y, k)
        h = mix(stepped, terrace(stepped, 8, 0.72), 0.7)
        if (dh > 0 && k > 0.35) wall = dt.wall
      }
    }

    // 4. Stamp Sweeping Grand Paved Stone Highways / Causeways connecting all districts!
    for (let i = 0; i < roads.length; i++) {
      const rd = roads[i]
      const { d: segD, t } = segInfo(x, z, rd.x0, rd.z0, rd.x1, rd.z1)
      const outer = rd.hw + 32
      if (segD > outer) continue
      // Lookup endpoint heights cleanly from district centers
      const y0 = districtY(rd.x0, rd.z0), y1 = districtY(rd.x1, rd.z1)
      const targetY = mix(y0, y1, ease(t))
      if (segD <= rd.hw) {
        h = targetY
        mat = 7 // gleaming flagstone road!
        wall = 12
      } else {
        const k = 1 - ease((segD - rd.hw) / 32)
        h = max(h, mix(h, targetY - 1.2, k))
        if (k > 0.5) wall = 12
      }
    }

    // 5. No hall may poke out of a hillside: fill the valleys above it, then
    // level the clearing in front of the mouth.
    for (let i = 0; i < vaults.length; i++) {
      const { centre, mouth } = vaults[i]
      const away = max(abs(x - centre.x), abs(z - centre.z)) - centre.half - 4
      if (away > 56) continue
      const roof = mouth.y - 0.5 + 1.4 * sin(x * 0.09) * sin(z * 0.083)
      if (h < roof) h = mix(h, roof, 1 - ease(away / 56))
    }
    for (let i = 0; i < pads.length; i++) {
      const q = pads[i]
      const dx = x - q.x, dz = z - q.z
      if (abs(dx) > PAD + PAD_BLEND || abs(dz) > PAD + PAD_BLEND) continue
      const away = hypot(dx, dz)
      if (away > PAD + PAD_BLEND) continue
      h = mix(h, q.y, 1 - ease((away - PAD) / PAD_BLEND))
      if (away < PAD) mat = away < 13 ? 7 : 6
    }

    if (edge < 260) {
      h = mix(bottom - 10, h, outsideFade)
    }
    return { h, mat, wall }
  }

  const shore = water[0]?.y ?? bottom + 24
  // The block of a labyrinth runs away from its mouth in whichever of eight
  // ways disturbs no road, no citadel and the least of the landscape.
  const ways = [[0, -1], [0, 1], [1, 0], [-1, 0]].flatMap(([x, z]) => [1, 2].map((col) => ({ f: { x, z }, col })))
  // The first floor always stays above the level of the sea.
  const dry = shore + (water.length ? 18 : 3)
  const clearings = lairs[realm].map(({ x, z, floors, theme }, id) => {
    const mouth = { x, z, y: max(macroInfo(x, z).h, dry) }
    let best = null
    for (const { f, col } of ways) {
      const c = footprint(mouth, f, col)
      let cost = (4 * (x * f.x + z * f.z)) / -(hypot(x, z) || 1)
      for (let a = -105; a <= 105; a += 30)
        for (let b = -105; b <= 105; b += 30) {
          const u = c.x + a, v = c.z + b
          if (abs(u) > halfX - 270 || abs(v) > halfZ - 270) cost += 9
          if (roads.some((q) => segInfo(u, v, q.x0, q.z0, q.x1, q.z1).d < q.hw + 18)) cost += 6
          if (districts.some((q) => hypot(u - q.x, v - q.z) < q.r * 1.42 + 14)) cost += 3
          if (macroInfo(u, v).h < mouth.y - 1) cost += 0.25
        }
      if (!best || cost < best.cost) best = { cost, f, col }
    }
    return { id, seed, floors, theme, mouth, f: best.f, col: best.col, salt: delves[id]?.salt || 0 }
  })
  for (const q of clearings) {
    vaults.push(burrow(q))
    pads.push(q.mouth)
  }
  function vaultAt(x, z) {
    for (const v of vaults) if (x > v.box.x0 && x < v.box.x1 && z > v.box.z0 && z < v.box.z1 && v.inside(x, z)) return v
    return null
  }
  // The rim around a block stays solid from both sides, so that the two
  // fields never have to agree on a hole across a vertical seam.
  const sealed = (x, y, z) => vaults.some((v) => y < v.roof && v.rim(x, z) < 1.5)
  function districtY(x, z) {
    let best = 40, bd = Infinity
    for (const dt of districts) {
      const dd = hypot(x - dt.x, z - dt.z)
      if (dd < bd) { bd = dd; best = dt.y }
    }
    return best
  }

  // ---- Spatial-Hashed Strokes Overlay (exact sub-grid carving anywhere in 24 km²!) ----
  const CELL = 16
  const strokeGrid = new Map()
  const cracks = new Map()
  const dirty = new Set()
  const touchedColumns = new Map()

  function gridKey(cx, cz) { return cx + ',' + cz }
  function indexStroke(data) {
    const [ax, , az, bx, , bz, r] = data
    const pad = r + 1.5
    const x0 = floor((min(ax, bx) - pad) / CELL), x1 = floor((max(ax, bx) + pad) / CELL)
    const z0 = floor((min(az, bz) - pad) / CELL), z1 = floor((max(az, bz) + pad) / CELL)
    for (let cz = z0; cz <= z1; cz++)
      for (let cx = x0; cx <= x1; cx++) {
        const k = gridKey(cx, cz)
        let list = strokeGrid.get(k)
        if (!list) { list = []; strokeGrid.set(k, list) }
        list.push(data)
      }
  }

  function isHardSlate(x, y, z) {
    return hash3(floor(x / 6), floor(y / 5), floor(z / 6), seedN + 503) > 0.88
  }

  function materialAt(x, y, z, baseInfo = null) {
    const v = vaultAt(x, z)
    if (v && y < v.roof) return v.materialAt(x, y, z)
    const cut = v?.skin(x, y, z)
    if (cut) return cut
    const info = baseInfo || macroInfo(x, z)
    const depth = info.h - y
    if (!v && depth > 3 && sealed(x, y, z)) return 11
    if (!v && (depth >= BEDROCK_DEPTH || y <= bottom + 14)) return 11 // Unbreakable bedrock!
    if (depth < 1.1) return info.mat
    // Deterministic 3D mineral veins anywhere across 4km×6km!
    const vh = hash3(floor(x / 3.2), floor(y / 2.6), floor(z / 3.2), seedN + 211)
    if (depth > 2.2 && vh > 0.94) return 2 // gold ore!
    if (depth > 3.2 && vh > 0.89 && vh <= 0.94) return 3 // heal crystal!
    if (depth > 4.2 && vh > 0.855 && vh <= 0.89) return 4 // explosive red crystal!
    if (depth > 3.5 && !v && isHardSlate(x, y, z)) return 9 // cracked hard slate!
    if (depth < 3.6) return info.wall
    return depth > 14 ? 8 : 1
  }

  function strokeEdge(data, x, y, z) {
    const [ax, ay, az, bx, by, bz, r, , base] = data
    const u = bx - ax, v = by - ay, w = bz - az
    const inv = 1 / (u * u + v * v + w * w || 1)
    const t = clamp(((x - ax) * u + (y - ay) * v + (z - az) * w) * inv, 0, 1)
    const dx = x - (ax + u * t), dy = y - (ay + v * t), dz = z - (az + w * t)
    return max(sqrt(dx * dx + dy * dy + dz * dz) - r, base - y)
  }

  const rockFloor = (h) => min(h, max(h - BEDROCK_DEPTH, bottom + 14))

  function sample(x, y, z, info = null, strokesHere) {
    const v = vaultAt(x, z)
    if (v && y < v.roof) return v.sample(x, y, z)
    if (abs(x) > halfX || abs(z) > halfZ || y < bottom - 2 || y > top + 4) return -4
    info ??= macroInfo(x, z)
    const depth = info.h - y
    const list = strokesHere ?? strokeGrid.get(gridKey(floor(x / CELL), floor(z / CELL)))
    if (v) {
      // Above a labyrinth there is no bedrock: a shaft reaches its halls.
      let f = min(depth, v.gape(x, y, z))
      if (list) for (const data of list) f = min(f, strokeEdge(data, x, y, z))
      return f
    }
    if (!list?.length || sealed(x, y, z)) return depth
    const slate = depth > 3.5 && materialAt(x, y, z, info) === 9
    let f = depth, first = depth, second = depth
    for (const data of list) {
      let edge = strokeEdge(data, x, y, z)
      if (slate && data[9]) {
        // A point in slate opens where three weak cuts overlap. Keep the
        // third-smallest distance, so even partially overlapping cuts agree
        // between the collision probes and the mesh, including between cells.
        const larger = max(edge, first)
        first = min(edge, first)
        edge = max(larger, second)
        second = min(larger, second)
      }
      f = min(f, edge)
    }
    // Intersect the cut with the rock floor as a continuous signed field.
    // Jumping to full depth at the boundary placed the floor above bedrock.
    return max(f, rockFloor(info.h) - y)
  }
  const get = (x, y, z) => sample(x, y, z) > 0

  function surface(x, z, from = top - 0.1) {
    if (abs(x) > halfX || abs(z) > halfZ) return bottom - 1
    const v = vaultAt(x, z)
    if (v && from < v.roof) return v.surface(x, z, from)
    const info = macroInfo(x, z)
    const list = strokeGrid.get(gridKey(floor(x / CELL), floor(z / CELL))) || (v && (from < info.h - 0.5 || v.gape(x, info.h, z) < 0.5) ? [] : null)
    // Fast path: 99.99% of untouched 24 km² returns exact analytic height in O(1)!
    if (!list) return info.h
    // A sloping rock lip may be thinner than one sampling step.
    if (from >= info.h && sample(x, info.h - 0.001, z, info) > 0) return info.h
    let y = min(from, info.h + 0.2)
    let a = sample(x, y, z, info)
    if (a > 0) {
      for (let i = 0; i < 6 && a > 0; i++) {
        y += STEP
        a = sample(x, y, z, info)
      }
      if (a > 0) return y
    }
    const yFloor = v ? v.roof : rockFloor(info.h)
    while (y > yFloor) {
      const cy = max(yFloor, y - STEP)
      const b = sample(x, cy, z, info)
      if (b > 0) return mix(y, cy, a / (a - b))
      y = cy
      a = b
    }
    if (v) return v.surface(x, z, v.roof - 0.01)
    return yFloor
  }

  function freshAt(x, y, z, kind = materialAt(x, y, z)) {
    const v = vaultAt(x, z)
    if (v && y < v.roof) return v.freshAt(x, y, z)
    if (kind === 9) {
      // The coarse fresh-dirt marker can include a cut's outer rim. Only
      // hits at this precise point count towards breaking the slate.
      let hits = 0
      const list = strokeGrid.get(gridKey(floor(x / CELL), floor(z / CELL)))
      if (!list) return 0
      for (const data of list) {
        if (strokeEdge(data, x, y, z) > 0) continue
        if (!data[9] || ++hits === 3) return 3
      }
      return hits
    }
    const k = floor(x / CHUNK_STEP) + ',' + floor(y / CHUNK_STEP) + ',' + floor(z / CHUNK_STEP)
    return cracks.get(k) || 0
  }

  function edit(data, record) {
    const [ax, ay, az, bx, by, bz, r] = data
    const pad = r + 1.1
    const x0 = floor((min(ax, bx) - pad) / CHUNK_STEP) * CHUNK_STEP
    const x1 = ceil((max(ax, bx) + pad) / CHUNK_STEP) * CHUNK_STEP
    const y0 = max(bottom, floor((min(ay, by) - pad) / CHUNK_STEP) * CHUNK_STEP)
    const y1 = min(top, ceil((max(ay, by) + pad) / CHUNK_STEP) * CHUNK_STEP)
    const z0 = floor((min(az, bz) - pad) / CHUNK_STEP) * CHUNK_STEP
    const z1 = ceil((max(az, bz) + pad) / CHUNK_STEP) * CHUNK_STEP
    let volume = 0, crack = 0, bedrock = 0, changed = false, blast = null
    const counts = Array(13).fill(0)
    const cellVol = CHUNK_STEP ** 3

    const parts = vaults.map((v) => v.edit(data, record)).filter(Boolean)
    for (let z = z0; z <= z1; z += CHUNK_STEP)
      for (let x = x0; x <= x1; x += CHUNK_STEP) {
        const info = macroInfo(x, z)
        if (y0 > info.h + 1) continue
        const v = vaultAt(x, z)
        if (v && y1 < v.roof) continue
        const yFloor = v ? v.roof - 0.01 : sealed(x, min(y0, info.h), z) ? max(rockFloor(info.h), ...vaults.filter((q) => q.rim(x, z) < 1.5).map((q) => q.roof)) : rockFloor(info.h)
        for (let y = y0; y <= min(y1, info.h + 0.8); y += CHUNK_STEP) {
          const raw = strokeEdge(data, x, y, z)
          if (raw > 0.65) continue
          if (y <= yFloor) {
            if (!v && raw <= 0 && info.h > y) bedrock++
            continue
          }
          // Match sample() so hitting the same floor twice yields no more
          // volume, energy or saved strokes.
          const edge = max(raw, yFloor - y)
          const f = sample(x, y, z, info)
          if (f <= edge) continue
          const kind = materialAt(x, y, z, info)
          if (kind === 9 && data[9]) {
            if (edge > 0 || f <= 0) continue
            if (freshAt(x, y, z, kind) < 2) {
              crack++
              changed = true
              continue
            }
          }
          if (edge <= 0 && f > 0) {
            counts[kind]++
            if (kind === 4 && !blast) blast = { x, y, z }
          }
          volume += (ease((f + 0.3) * 1.5) - ease((edge + 0.3) * 1.5)) * cellVol
          cracks.set(floor(x / CHUNK_STEP) + ',' + floor(y / CHUNK_STEP) + ',' + floor(z / CHUNK_STEP), 3)
          changed = true
        }
      }
    for (const q of parts) {
      volume += q.volume
      bedrock += q.bedrock
      blast ??= q.blast
      q.counts.forEach((n, i) => (counts[i] += n))
      // Both sides of the roof plane have to know about a cut across it.
      if (q.volume > 0) changed = true
      else if (changed && record) q.keep()
    }
    if (!changed && record) return bedrock > 0 ? { volume: 0, counts, blast: null, crack: 0, bedrock, kind: 11 } : null
    indexStroke(data)
    // Rebuild every intersected surface tile, including a band around
    // the rim. A column only needs its lowest edit to include all roofs.
    const margin = r + 0.85
    const c0x = floor((min(ax, bx) - margin) / CHUNK_SPAN), c1x = floor((max(ax, bx) + margin) / CHUNK_SPAN)
    const c0z = floor((min(az, bz) - margin) / CHUNK_SPAN), c1z = floor((max(az, bz) + margin) / CHUNK_SPAN)
    for (let cz = c0z; cz <= c1z; cz++)
      for (let cx = c0x; cx <= c1x; cx++) {
        const v = vaultAt((cx + 0.5) * CHUNK_SPAN, (cz + 0.5) * CHUNK_SPAN)
        if (v && y1 < v.roof - 1) continue
        const key = gridKey(cx, cz)
        touchedColumns.set(key, min(touchedColumns.get(key) ?? Infinity, y0))
        if (record) dirty.add(key)
      }
    if (record) strokes.push(data)
    return { volume, counts, blast, crack, bedrock, kind: counts.indexOf(max(...counts)) || 5 }
  }

  function cut(a, b, r, strength = 1, base = ABYSS) {
    const data = [a.x, a.y, a.z, b.x, b.y, b.z, r, strength, base].map(round)
    if (!data.every(Number.isFinite) || r <= 0 || r > 6) return null
    if (abs(data[0]) > halfX + 6 || abs(data[3]) > halfX + 6 || abs(data[2]) > halfZ + 6 || abs(data[5]) > halfZ + 6) return null
    // Tag only new weak strokes. Nine-field saves previously opened slate in
    // one hit, so treating them as complete cuts keeps old tunnels passable.
    if (strength < 3) data.push(1)
    return edit(data, true)
  }

  // Only strokes close to this vertical line can cross the mesh. Include
  // the next lattice diagonal as well so the edge interpolation stays smooth.
  function meshColumn(x, z, info) {
    const bucket = strokeGrid.get(gridKey(floor(x / CELL), floor(z / CELL)))
    const nearby = bucket?.filter(([ax, , az, bx, , bz, radius]) =>
      segInfo(x, z, ax, az, bx, bz).d <= radius + 1.5,
    )
    if (!nearby?.length && !vaultAt(x, z)) return (y) => info.h - y
    return (y) => sample(x, y, z, info, nearby)
  }

  // The stairs break the surface, so their tiles need the carved mesher.
  for (const v of vaults) {
    const { stair: q } = v
    for (let u = q.s; u < q.e; u += 1.5)
      for (const w of [-3, 0, 3]) {
        const [x, z] = q.along ? [u, q.c + w] : [q.c + w, u]
        if (v.gape(x, v.roof + 0.4, z) < 3 || v.gape(x, v.mouth.y, z) < 2)
          touchedColumns.set(gridKey(floor(x / CHUNK_SPAN), floor(z / CHUNK_SPAN)), v.roof)
      }
  }

  // Replay saved strokes deterministically!
  for (const s of strokes) edit(s, false)

  // Materialize checkpoint & landmark Y heights cleanly from analytic terrain
  checkpoints.forEach((cp) => { cp.y = macroInfo(cp.x, cp.z).h })
  geysers.forEach((gy) => { gy.y = macroInfo(gy.x, gy.z).h })
  ruins.forEach((r) => { if (r.kind !== 'astralRing') r.y = macroInfo(r.x, r.z).h })

  // Place landmark trees/lanterns around spawn & gate (general world flora streams dynamically in garden.js!)
  for (const dt of [districts[0], districts[districts.length - 1]]) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3
      const rad = 36 + (i % 2) * 18
      const px = dt.x + cos(a) * rad, pz = dt.z + sin(a) * rad
      decor.push({ kind: i % 2 ? 'lantern' : 'flag', x: px, y: macroInfo(px, pz).h - 0.05, z: pz, scale: 1.65, turn: a })
    }
  }

  const land = {
    realm,
    halfX,
    halfZ,
    widthKm: bounds.widthKm,
    depthKm: bounds.depthKm,
    bottom,
    top,
    seed: seedN,
    sample,
    get,
    surface,
    cut,
    macroInfo,
    materialAt,
    freshAt,
    meshColumn,
    vaults,
    vaultAt,
    renew(id, salt) {
      const gone = new Set(vaults[id].renew(salt))
      for (let i = strokes.length - 1; i >= 0; i--) if (gone.has(strokes[i])) strokes.splice(i, 1)
    },
    dirty,
    touchedColumns,
    districts,
    roads,
    bridges,
    stairs,
    ruins,
    water,
    checkpoints,
    geysers,
    holes,
    decor,
    spawn,
    gatePos,
    jadeSpots,
    chestSpots,
    potionSpots,
    enemySpots,
    perches: jadeSpots.slice(0, 4).map((q) => [q.x, macroInfo(q.x, q.z).h, q.z, 2]),
    mirror: 1,
  }
  land.sites = scatter(land, seed, d)
  return land
}

export function attach(w) {
  if (!w.land) {
    const land = makeLand(w.seed, w.d, w.strokes, w.delves)
    Object.defineProperties(w, { land: { value: land }, decor: { value: land.decor } })
  }
  return w.land
}

export function resetBody(p, at, yaw = Math.PI) {
  Object.assign(p, {
    x: at.x,
    y: at.y,
    z: at.z,
    jumpBuffer: 0,
    wallKick: 0,
    stepLift: 0,
    coyote: 0,
    climbing: false,
    doubleReady: true,
    ang: yaw,
    grounded: true,
    vx: 0,
    vy: 0,
    vz: 0,
    inv: 1.6,
    dash: 0,
    cool: 0,
    cd: 0,
    dig: 0,
    hit: 0,
    swing: 0,
    strike: 0,
    bombCd: 0,
    combo: 0,
    chain: 0,
    walk: 0,
    boring: 0,
    boreTime: 0,
    fly: 0,
    sprint: 0,
    mineExit: false,
  })
}

export function generate(p, d, seed) {
  const w = {
    version: 7,
    p,
    d,
    seed,
    strokes: [],
    time: 0,
    boss: d % 3 === 0,
    gate: null,
    checkpoint: null,
    lit: [0],
    jade: 0,
    open: false,
    shots: [],
    enemies: [],
    drops: [],
    pots: [],
    marks: [],
    sites: {},
    live: {},
    pins: [],
    delves: {},
    yaw: 0,
    pitch: 0.22,
  }
  const t = attach(w),
    random = rng(seed + 7157)
  const point = (x, z) => ({ x, y: t.surface(x, z), z })

  w.gate = point(t.gatePos.x, t.gatePos.z)
  const start = point(t.spawn.x, t.spawn.z)
  const aimYaw = Math.atan2(w.gate.x - start.x, start.z - w.gate.z)
  w.yaw = aimYaw
  w.checkpoint = { ...start }

  function place(kind, x, z, extra) {
    const q = point(x, z)
    if (q.y <= t.bottom + 2 || w.drops.some((b) => hypot(x - b.x, z - b.z) < 4)) return
    w.drops.push({ ...q, kind, ...extra })
  }
  // The garrison of a citadel seals its jade. Guard sites share the index of
  // the district they protect.
  for (const s of t.jadeSpots) {
    const guard = t.sites.find((q) => q.kind === 'guard' && q.x === s.x && q.z === s.z)
    place('jade', s.x, s.z, guard && { site: guard.id })
  }
  t.chestSpots.forEach((s, i) => place('chest', s.x, s.z, i < 2 ? { first: i + 1 } : undefined))
  for (const s of t.potionSpots) place('potion', s.x, s.z)
  furnish(w, t, random)
  resetBody(p, start, Math.PI - aimYaw)
  reveal(w, t, start.x, start.z, 520)
  return w
}
