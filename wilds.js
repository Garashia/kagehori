// What fills the four realms between the landmarks: labyrinth mouths, camps,
// buried treasure, wayside shrines and the packs that roam in between.
import { hatch, fauna, kinds, affixes } from './bestiary.js?v=7.0.0'

const TAU = Math.PI * 2
const hyp = Math.hypot
const lerp = (a, b, t) => a + (b - a) * t
function rng(seed) {
  let s = seed >>> 0 || 1
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

// Four labyrinths per realm. Index within the realm + 4 * realm is also the
// index of the named weapon kept at the bottom.
const lair = (x, z, name, lord, theme, floors = 2) => ({ x, z, name, lord, theme, floors })
export const lairs = [
  [
    lair(-1780, 620, '鬼瓦の坑道', 'mole', 0),
    lair(-950, -620, '崩れ山の胎内', 'golem', 0),
    lair(330, 160, '烏宿りの石窟', 'spider', 1),
    lair(1720, 640, '龍脈の大空洞', 'bone', 3, 3),
  ],
  [
    lair(560, 1900, '朧月の地下牢', 'bone', 1),
    lair(-700, 1150, '天狗の風穴', 'tengu', 0),
    lair(900, -350, '霧雨の水牢', 'spider', 1),
    lair(-900, -2250, '黒縄の奈落', 'golem', 3, 3),
  ],
  [
    lair(640, 1900, '星屑の観測坑', 'tengu', 2),
    lair(-560, -420, '沈んだ錨の間', 'golem', 1),
    lair(560, -900, '迦具土の火室', 'mole', 3),
    lair(-1350, -2000, '蛍の迷い路', 'spider', 2, 3),
  ],
  [
    lair(-1650, 480, '小判の隠し蔵', 'mole', 0),
    lair(-350, -700, '影喰いの石室', 'bone', 2),
    lair(500, 900, '北斗の海蝕洞', 'tengu', 1),
    lair(2150, 200, '胡蝶の夢殿', 'spider', 2, 3),
  ],
]
export const PAD = 24
export const PAD_BLEND = 34

const campNames = ['酒盛り場', '見張り場', '隠れ里跡', '物見櫓', '荷揚げ場', '狩り場', '賭場跡', '焼け野営', '骨塚']
const bountyNames = [
  ['oni', '羅生門の'], ['weasel', '辻斬り'], ['golem', '千人崩しの'], ['bone', '落武者'], ['tengu', '僧正坊の'],
  ['spider', '八束脛の'], ['wisp', '不知火の'], ['mole', '岩砕きの'],
]
// [icon, label on the map, colour]
export const marks = {
  crypt: ['迷', '迷宮', '#c79bff'],
  camp: ['営', '妖の野営', '#ff8a66'],
  bounty: ['首', '賞金首', '#ff5f6d'],
  cursed: ['呪', '呪いの葛籠', '#e07bff'],
  hokora: ['祠', '祈りの祠', '#8fffd2'],
  trial: ['風', '風渡りの試練', '#8fdcff'],
  meteor: ['星', '落ちた星鉄', '#ffe27a'],
  merchant: ['商', '行商と鍛冶', '#ffc56b'],
  treasure: ['宝', '宝の地図の印', '#ffd64f'],
}

// Everything is placed from the seed alone, so a save only stores progress.
export function scatter(land, seed, d) {
  const { realm, halfX, halfZ, districts, roads } = land
  const random = rng((seed ^ Math.imul(d + 7, 1540483477)) >>> 0)
  const sites = []
  const floor = (land.water[0]?.y ?? land.bottom + 26) + 2.5
  const h = (x, z) => land.macroInfo(x, z).h
  const pick = (list) => list[Math.floor(random() * list.length)]
  const flat = (x, z, r, tol) => {
    const y = h(x, z)
    if (y < floor) return false
    for (let i = 0; i < 4; i++) if (Math.abs(h(x + r * Math.cos(i * 1.571), z + r * Math.sin(i * 1.571)) - y) > tol) return false
    return true
  }
  const nearRoad = (x, z, pad) =>
    roads.some((q) => {
      const ux = q.x1 - q.x0, uz = q.z1 - q.z0
      const t = Math.max(0, Math.min(1, ((x - q.x0) * ux + (z - q.z0) * uz) / (ux * ux + uz * uz)))
      return hyp(x - q.x0 - ux * t, z - q.z0 - uz * t) < q.hw + pad
    })
  // Nothing is buried in the ceiling of a labyrinth.
  const above = (x, z) => land.vaults?.some((v) => Math.max(Math.abs(x - v.centre.x), Math.abs(z - v.centre.z)) < v.centre.half + 8)
  const taken = (x, z, gap) => above(x, z) || sites.some((s) => hyp(s.x - x, s.z - z) < Math.min(gap, s.kind === 'crypt' ? 110 : gap))
  const add = (kind, x, z, extra) => {
    const site = { id: sites.length, kind, x, z, y: h(x, z), ...extra }
    sites.push(site)
    return site
  }
  // Rejection sampling with a relaxing gap: always returns something usable.
  function spot({ gap = 260, r = 6, tol = 1.2, road = 10, near, from = 0, to = 0, center, town = 60 }) {
    for (let i = 0; i < 90; i++) {
      const slack = 1 - i / 130
      let x, z
      if (near) {
        const a = random() * TAU, e = lerp(from, to, Math.sqrt(random()))
        x = near.x + e * Math.cos(a)
        z = near.z + e * Math.sin(a)
      } else {
        x = (random() * 2 - 1) * (halfX - 330)
        z = (random() * 2 - 1) * (halfZ - 330)
      }
      if (Math.abs(x) > halfX - 300 || Math.abs(z) > halfZ - 300) continue
      if (taken(x, z, gap * slack) || nearRoad(x, z, road)) continue
      if (!center && districts.some((q) => hyp(q.x - x, q.z - z) < q.r + town * slack)) continue
      if (flat(x, z, r, tol / slack)) return { x, z }
    }
    return null
  }
  const put = (kind, n, rule, extra = () => ({})) => {
    for (let i = 0; i < n; i++) {
      const at = spot(typeof rule === 'function' ? rule(i) : rule)
      if (at) add(kind, at.x, at.z, { idx: i, ...extra(i, at) })
    }
  }
  const home = land.spawn
  lairs[realm].forEach((q, idx) => add('crypt', q.x, q.z, { idx, ...q }))
  // Guards keep the jade in every citadel; each citadel also has a crowd.
  districts.forEach((q, idx) => idx && idx < districts.length - 1 && add('guard', q.x, q.z, { idx, name: q.name }))
  put('merchant', 3, (i) => ({ near: districts[[0, 2, 4][i]], from: 46, to: 78, gap: 40, road: 4, center: true, tol: 0.4 }))
  put('camp', 18, (i) => (i ? (i < 4 ? { near: home, from: 480, to: 1250, gap: 260, r: 9 } : { gap: 330, r: 9 }) : { near: home, from: 270, to: 380, gap: 120, r: 9, tol: 2 }), (i) => ({
    name: pick(campNames),
    pack: 4 + Math.min(3, Math.floor(i / 5)) + (random() < 0.5 ? 1 : 0),
  }))
  put('bounty', 3, { gap: 420, r: 10 }, (i) => {
    const [kind, title] = bountyNames[(realm * 3 + i + d) % bountyNames.length]
    return { beast: kind, name: title + kinds[kind].name }
  })
  put('cursed', 5, { gap: 280, r: 7 }, () => ({ name: '呪いの葛籠' }))
  put('hokora', 4, { gap: 420, r: 4 }, () => ({ name: '忘れられた祠' }))
  put('trial', 3, { gap: 420, r: 5, road: 30 }, () => ({ name: '風渡りの試練' }))
  put('meteor', 4, { gap: 330, r: 4 }, () => ({ name: '落ちた星鉄' }))
  put('cache', 16, (i) => (i < 3 ? { near: home, from: 230, to: 900, gap: 110, r: 2, road: 3 } : { gap: 190, r: 2, road: 3, town: 10 }), () => ({ fake: random() < 0.16 }))
  // The first map always leads somewhere close, to teach the whole loop.
  put('treasure', 6, (i) => (i ? { gap: 300, r: 3, tol: 1.6 } : { near: home, from: 205, to: 300, gap: 70, r: 3, tol: 1.6, town: -60 }), (i) => ({
    relic: realm * 6 + i,
    deep: i ? 3.4 + random() * 2.2 : 2.6,
  }))
  // Kodama sit where somebody who looks around would climb, or would dig.
  for (let i = 0; i < 20; i++) {
    let x = (random() * 2 - 1) * (halfX - 380),
      z = (random() * 2 - 1) * (halfZ - 380)
    if (i < 4) {
      const a = random() * TAU, e = 120 + random() * 560
      x = Math.max(-halfX + 320, Math.min(halfX - 320, home.x + e * Math.cos(a)))
      z = Math.max(-halfZ + 320, Math.min(halfZ - 320, home.z + e * Math.sin(a)))
    }
    const below = i % 10 > 6
    let y = h(x, z)
    if (!below)
      for (let s = 26; s > 3; s *= 0.62)
        for (const [u, v] of [[s, 0], [-s, 0], [0, s], [0, -s]]) {
          const q = h(x + u, z + v)
          if (q > y) { x += u; z += v; y = q; break }
        }
    if (y < floor || taken(x, z, 26)) continue
    add('kodama', x, z, { idx: i, deep: below ? 2.8 + random() * 2 : 0 })
  }
  return sites
}

// ---- Progress flags: 1 = discovered, 2 = finished ----
export const flag = (w, id) => w.sites?.[id] || 0
export const mark = (w, id, bit) => ((w.sites ??= {})[id] = flag(w, id) | bit)
export const done = (w, id) => !!(flag(w, id) & 2)

// Fog of war over 125 m cells, thirty to an integer.
export const CELL = 125
const size = (land) => [Math.ceil((2 * land.halfX) / CELL), Math.ceil((2 * land.halfZ) / CELL)]
export function reveal(w, land, x, z, r) {
  const [nx, nz] = size(land)
  w.fog ??= Array(Math.ceil((nx * nz) / 30)).fill(0)
  let fresh = false
  const i0 = Math.max(0, Math.floor((x - r + land.halfX) / CELL)), i1 = Math.min(nx - 1, Math.floor((x + r + land.halfX) / CELL))
  const k0 = Math.max(0, Math.floor((z - r + land.halfZ) / CELL)), k1 = Math.min(nz - 1, Math.floor((z + r + land.halfZ) / CELL))
  for (let k = k0; k <= k1; k++)
    for (let i = i0; i <= i1; i++) {
      if (hyp((i + 0.5) * CELL - land.halfX - x, (k + 0.5) * CELL - land.halfZ - z) > r) continue
      const n = k * nx + i, bit = 1 << n % 30
      if (w.fog[Math.floor(n / 30)] & bit) continue
      w.fog[Math.floor(n / 30)] |= bit
      fresh = true
    }
  if (fresh) w.fogVersion = (w.fogVersion || 0) + 1
  return fresh
}
export function seen(w, land, x, z) {
  const [nx, nz] = size(land)
  const i = Math.floor((x + land.halfX) / CELL), k = Math.floor((z + land.halfZ) / CELL)
  if (i < 0 || k < 0 || i >= nx || k >= nz || !w.fog) return false
  const n = k * nx + i
  return !!(w.fog[Math.floor(n / 30)] & (1 << n % 30))
}

// Turn the sites into things that can be picked up. Called once per realm.
export function furnish(w, land, random) {
  const ground = (x, z) => ({ x, y: land.surface(x, z), z })
  for (const s of land.sites) {
    if (s.kind === 'camp' || s.kind === 'cursed') w.drops.push({ ...ground(s.x, s.z), kind: 'chest', site: s.id, ...(s.kind === 'cursed' ? { curse: true } : { lock: true }) })
    if (s.kind === 'cache' && !s.fake) w.drops.push({ ...ground(s.x, s.z), kind: 'chest', site: s.id, small: true })
    if (s.kind === 'kodama') w.drops.push({ x: s.x, y: s.y - s.deep, z: s.z, kind: 'kodama', site: s.id, deep: s.deep })
    if (s.kind === 'treasure') w.drops.push({ x: s.x, y: s.y - s.deep, z: s.z, kind: 'relic', site: s.id, relic: s.relic, deep: s.deep })
    if (s.kind === 'meteor') w.drops.push({ x: s.x, y: s.y - 1.5, z: s.z, kind: 'star', site: s.id, deep: 1.5 })
    if (s.kind === 'camp' || s.kind === 'guard')
      for (let i = 0; i < (s.kind === 'camp' ? 3 : 7); i++) {
        const a = random() * TAU, r = (s.kind === 'camp' ? 5 : 15) + random() * 9
        w.pots.push({ ...ground(s.x + r * Math.cos(a), s.z + r * Math.sin(a)), kind: random() < 0.6 ? 'pot' : 'crate' })
      }
  }
}

const near = (w, x, z, r) => hyp(w.p.x - x, w.p.z - z) < r
function group(run, site, list, radius) {
  const { w, land } = run
  list.forEach(([kind, more], i) => {
    const a = (i / list.length) * TAU + site.id * 1.7
    const r = radius * (0.72 + 0.28 * Math.cos(i * 2.4))
    const x = site.x + r * Math.cos(a), z = site.z + r * Math.sin(a)
    const y = land.surface(x, z, site.y + 6)
    if (y < site.y - 5 || y < land.bottom + 2) return
    const lift = kinds[kind].fly ? 1.2 : 0
    w.enemies.push(hatch(kind, { x, y: y + lift, z }, w.d, { site: site.id, home: { x, z }, ...more }))
  })
}
const species = (w, random = Math.random) => {
  const pool = [...fauna[(w.d - 1) % 4], ...(w.d > 4 ? fauna[w.d % 4] : [])]
  return () => pool[Math.floor(random() * pool.length)]
}
const affix = () => Object.keys(affixes)[Math.floor(Math.random() * 3)]

// Spawn, retire and settle every guarded place near the player.
export function posts(run) {
  const { w, land } = run
  w.live ??= {}
  for (const s of land.sites) {
    const guarded = s.kind === 'camp' || s.kind === 'guard' || s.kind === 'bounty' || (s.kind === 'cache' && s.fake)
    if (!guarded && !w.live[s.id]) continue
    if (!w.live[s.id]) {
      if (done(w, s.id) || !near(w, s.x, s.z, 165)) continue
      w.live[s.id] = 1
      const next = species(w)
      if (s.kind === 'cache') w.enemies.push(hatch('mimic', { x: s.x, y: land.surface(s.x, s.z), z: s.z }, w.d, { site: s.id, hide: true }))
      else if (s.kind === 'bounty') {
        group(run, s, [[s.beast, { elite: true, affix: affix(), title: s.name, chief: true }], [s.beast, {}], [next(), {}]], 5)
        const chief = w.enemies.find((e) => e.site === s.id && e.chief)
        if (chief) chief.hp = chief.max = Math.round(chief.max * 1.9)
      } else {
        const n = s.kind === 'guard' ? 7 : s.pack
        const list = Array.from({ length: n }, () => [next(), {}])
        list[0] = [s.kind === 'guard' ? 'oni' : list[0][0], { elite: true, ...(w.d > 1 || s.idx > 4 ? { affix: affix() } : {}) }]
        group(run, s, list, s.kind === 'guard' ? 17 : 9)
      }
      continue
    }
    const left = w.enemies.reduce((n, e) => n + (e.site === s.id && e.hp > 0), 0)
    if (!left) {
      delete w.live[s.id]
      mark(w, s.id, 3)
      run.settled(s)
    } else if (!near(w, s.x, s.z, 270)) {
      w.enemies = w.enemies.filter((e) => e.site !== s.id)
      delete w.live[s.id]
      // A cursed chest that was left behind waits for the next visitor.
      if (s.kind === 'cursed') w.drops.push({ x: s.x, y: land.surface(s.x, s.z), z: s.z, kind: 'chest', site: s.id, curse: true })
    }
  }
}

export function ambush(run, site) {
  const { w } = run
  w.live ??= {}
  w.live[site.id] = 1
  const next = species(w)
  group(run, site, Array.from({ length: 6 }, (_, i) => [next(), i ? {} : { elite: true, affix: affix() }]), 8)
}

// Packs keep the road alive. They gather ahead of the traveller, never next
// to a lit waystone, and give up once they are left far behind.
export function packs(run, dt) {
  const { w, land } = run, { p } = w
  const strays = w.enemies.filter((e) => e.stray)
  for (const e of strays) if (!near(w, e.x, e.z, 175)) e.gone = true
  if (strays.some((e) => e.gone)) w.enemies = w.enemies.filter((e) => !e.gone)
  w.lull = (w.lull ?? 14) - dt
  if (w.lull > 0) return
  w.lull = 2
  if (strays.length > 3 || w.duel || w.trial) return
  if (w.enemies.some((e) => e.hp > 0 && !e.hide && near(w, e.x, e.z, 60))) return
  const calm = [land.spawn, ...(w.lit || []).map((i) => land.checkpoints[i])]
  const speed = hyp(p.vx || 0, p.vz || 0)
  const a = speed > 2 ? Math.atan2(p.vx, p.vz) + (Math.random() - 0.5) * 0.9 : Math.random() * TAU
  const r = speed > 20 ? 95 + Math.random() * 25 : 42 + Math.random() * 14
  const x = p.x + r * Math.sin(a), z = p.z + r * Math.cos(a)
  if (calm.some((c) => c && hyp(c.x - x, c.z - z) < 130)) return
  if (land.sites.some((s) => (s.kind === 'crypt' || s.kind === 'camp' || s.kind === 'merchant') && hyp(s.x - x, s.z - z) < 60)) return
  const y = land.macroInfo(x, z).h
  if (y < (land.water[0]?.y ?? land.bottom + 20) + 1 || Math.abs(y - p.y) > 26) return
  const next = species(w), n = 3 + Math.floor(Math.random() * 3)
  const main = next()
  const before = w.enemies.length
  group(run, { id: undefined, x, z, y }, Array.from({ length: n }, (_, i) => [i < 2 ? main : next(), { stray: true, ...(i === 0 && Math.random() < 0.18 + 0.03 * w.d ? { elite: true, affix: affix() } : {}) }]), 5)
  w.lull = w.enemies.length > before ? 20 + Math.random() * 12 : 2
}

// Report places the traveller can now see for themselves.
export function lookout(run, r = 95) {
  const { w, land } = run, { p } = w
  for (const s of land.sites) {
    if (!marks[s.kind] || s.kind === 'treasure' || flag(w, s.id) & 1 || !near(w, s.x, s.z, s.kind === 'crypt' ? r * 1.8 : r)) continue
    mark(w, s.id, 1)
    run.discover(s)
  }
}

// ---- The ring race ----
export function course(land, site) {
  let best = null
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU, rings = []
    let cost = 0, last = site.y
    for (let i = 1; i <= 8; i++) {
      const turn = a + Math.sin(i * 0.8 + site.id) * 0.5, r = i * 62
      const x = site.x + r * Math.sin(turn), z = site.z + r * Math.cos(turn)
      const y = land.macroInfo(x, z).h
      cost += Math.max(0, y - last) * 1.6 + Math.abs(y - last) + (y < (land.water[0]?.y ?? -60) ? 60 : 0)
      if (Math.abs(x) > land.halfX - 200 || Math.abs(z) > land.halfZ - 200) cost += 900
      last = y
      rings.push({ x, y: y + 1.6, z })
    }
    if (!best || cost < best.cost) best = { rings, cost }
  }
  return { rings: best.rings, time: 17 + Math.min(12, best.cost * 0.06) }
}
