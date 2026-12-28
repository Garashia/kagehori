import { bombs } from './bomb.js?v=7.0.0'
import { direct, visible } from './encounter.js?v=7.0.0'
import { arms, armIds, uniques, relicArm, wield, tend, reel, afterimage } from './arsenal.js?v=7.0.0'
import { foe, lord, wake } from './foes.js?v=7.0.0'
import { kinds, lords, hatch, insight, ranks, affixes } from './bestiary.js?v=7.0.0'
import { relics, boons, boostText, sets, owned, kodamaGifts, errands, draft } from './relics.js?v=7.0.0'
import { glide, land as strike, quake, burst } from './shots.js?v=7.0.0'
import { posts, packs, lookout, ambush, reveal, course, mark, done, flag } from './wilds.js?v=7.0.0'
import { generate, attach, ABYSS, BOTTOM, TOP, HALF_X, HALF_Z, resetBody } from './world.js?v=7.0.0'
import { moveBody, ray, clear } from './motion.js?v=7.0.0'
import { Delve, renewable } from './delve.js?v=7.0.0'
export const TAU = Math.PI * 2
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const zones = ['緋雲の採石郷', '翠玉の空中城郭', '紫晶の星環遺跡', '白磁の群青宮']
export const zone = (d) => (Math.max(1, d | 0) - 1) % zones.length
export const slots = ['刀', '忍装束', '護符']
export const grades = ['並', '上質', '希少', '伝説', '神器'],
  hues = ['#dfd6c1', '#72e5da', '#d4a0ff', '#ffc051', '#ff8d72']
export const traits = [
  ['雷鳴', '斬撃が近くの別の敵に連鎖'],
  ['血桜', '敵を倒すと体力を6%回復'],
  ['疾風', '影走りの再使用時間 −25%'],
  ['火遁', '掘削時に周囲へ爆風ダメージ'],
  ['月光', '会心率 +12%'],
  ['水鏡', '忍術を使うと体力を12%回復'],
  ['星屑', '3段目の斬撃で手裏剣を放つ'],
  ['金剛', '被ダメージ −12%'],
  ['陽炎', '忍術の消費を10軽減'],
  ['大蛇', '土遁で掘る穴の半径 +26cm'],
  ['金穿', '硬岩を一撃で貫く'],
  ['双牙', '土遁が右側の岩もえぐる'],
]
export const arts = [
  ['剣の道', '斬撃・影走り +20%（6段目から逓減）', 'slash'],
  ['地脈', '掘削で得る忍気 +6', 'pick'],
  ['不屈', '最大体力 +25・全回復', 'heart'],
  ['風切', '攻撃速度 +15%', 'dash'],
  ['雷神', '忍術 +35%（6段目から逓減）', 'spell'],
  ['慧眼', '会心率 +8%', 'star'],
  ['居合', '斬撃の届く距離 +0.35', 'slash'],
  ['吸命', '敵を倒すと体力を4回復', 'heart'],
]
export const names = { boss: '獄門将軍', ...Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v.name])) }
export const title = (e) =>
  e.title || (e.kind === 'lord' ? lords[e.form].name : (e.affix ? affixes[e.affix][0] : e.elite ? '荒ぶる' : '') + names[e.kind])
const pick = (a) => a[Math.floor(Math.random() * a.length)]
function shuffle(a, r = Math.random) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[j], a[i]] = [a[i], a[j]]
  }
  return a
}
export const nextXP = (p) => 42 + 12 * p.level
export const value = (it) => Math.ceil(it.power * (1 + it.plus * 0.18))
export const price = (it) => 12 + it.grade * 7 + it.plus * 14
export const sell = (it) => 4 + it.grade * 6 + it.plus * 7
export const attr = ['攻撃', '体力', '忍術']
// Depth pressure approaches 1. Avoid exponential stat inflation beyond the first circuit.
const pressure = (d) => Math.max(0, d - 3) / (d + 6)
const mastery = (n) => (n <= 5 ? n : 5 + 5 * Math.log1p((n - 5) / 10))
export function roll(depth, minGrade = 0, slot = Math.floor(Math.random() * 3), arm) {
  const r = Math.random(),
    grade = Math.max(minGrade, r < 0.055 ? 3 : r < 0.25 ? 2 : r < 0.62 ? 1 : 0)
  // Every kind of weapon can drop; the plain blade is only slightly more common.
  if (!slot) arm ??= Math.random() < 0.12 ? 'katana' : pick(armIds)
  const type = pick(
    [
      arms[arm]?.forms,
      ['鎖帷子', '黒羽織', '陣羽織', '忍装束'],
      ['数珠', '勾玉', '鏡', '護符'],
    ][slot],
  )
  const mods = shuffle(traits.map((_, i) => i)).slice(0, grade === 3 ? 2 : grade >= 1 ? 1 : 0)
  return {
    slot,
    ...(arm ? { arm } : {}),
    grade,
    mods,
    depth,
    plus: 0,
    name: (mods.length ? traits[mods[0]][0] + 'の' : '無銘の') + type,
    power: Math.round((5 + depth * 1.42) * (1 + 0.26 * grade + Math.random() * 0.35) * [1, 3.5, 2][slot]),
  }
}
// ---- The forge ----
// Ten strokes per blade. The fifth and the tenth wake another trait.
export const PLUS = 10
export const temper = (it) => ({
  gold: price(it),
  steel: 1 + Math.floor(it.plus / 2) + (it.grade >= 3 ? 1 : 0),
  star: it.plus < 4 ? 0 : Math.min(3, it.plus - 3),
})
const reward = (it) => (it.plus === 5 || it.plus === 10 ? awaken(it) : null)
function awaken(it, avoid = -1) {
  const free = traits.map((_, i) => i).filter((i) => !it.mods.includes(i) && i !== avoid)
  const id = pick(free)
  it.mods.push(id)
  return id
}
export const affords = (p, c) =>
  p.gold >= (c.gold || 0) && (p.mats?.steel || 0) >= (c.steel || 0) && (p.mats?.star || 0) >= (c.star || 0)
function pay(p, c) {
  if (!affords(p, c)) return false
  p.gold -= c.gold || 0
  p.mats.steel -= c.steel || 0
  p.mats.star -= c.star || 0
  return true
}
export function forge(p, it) {
  if (it.plus >= PLUS || !pay(p, temper(it))) return null
  it.plus++
  return { woke: reward(it) }
}
// Swap one trait for another; the rest of the blade is left alone.
export const reforge = { star: 1 }
export function retrait(p, it, index) {
  if (!it.mods[index] && it.mods[index] !== 0) return null
  if (!pay(p, reforge)) return null
  const old = it.mods.splice(index, 1)[0]
  const id = awaken(it, old)
  it.mods.splice(index, 0, it.mods.pop())
  return id
}
export const scrap = (it) => 1 + it.grade + Math.floor(it.plus / 2)
export const pillCap = (p) => 3 + boons(p).pills

export function stats(p) {
  const mod = traits.map(() => 0),
    a = p.arts,
    b = boons(p),
    blade = p.equip[0],
    uid = blade?.uid ?? -1
  p.equip.forEach((it) => it?.mods.forEach((i) => mod[i]++))
  const base = 10 + p.level * 2.3 + (blade ? value(blade) : 0)
  const hp = 96 + p.level * 4 + a[2] * 25 + (p.equip[1] ? value(p.equip[1]) : 0) + b.hp
  const might = (1 + mastery(a[0]) * 0.2) * (1 + b.atk / 100) * (uid === 13 ? 2 : 1)
  return {
    hp: uid === 13 ? Math.round(hp / 2) : hp,
    atk: Math.round(base * might),
    spell: Math.round((base * 2.7 + (p.equip[2] ? value(p.equip[2]) : 0)) * (1 + mastery(a[4]) * 0.35) * (1 + b.spell / 100)),
    cost: 60 - mod[8] * 10,
    crit: Math.min(0.95, 0.09 + a[5] * 0.08 + 0.12 * mod[4] + b.crit / 100),
    range: 2.75 + a[6] * 0.35,
    delay: 0.32 / (1 + a[3] * 0.15),
    dash: 2.3 * 0.75 ** mod[2],
    mod,
    arm: blade?.arm ?? 'katana',
    uid,
    digR: b.dig,
    pace: 1 + b.speed / 100,
    rush: b.set[1] >= 3 ? 1.15 : 1,
    triple: b.set[1] >= 6,
    dashes: b.set[3] >= 6 ? 2 : 1,
    gold: 1 + b.gold / 100 + (b.set[3] >= 3 ? 0.5 : 0),
    fuse: b.set[0] >= 3 ? 0.65 : 1,
    volleys: b.set[0] >= 6 ? 3 : 1,
    sight: b.set[2] >= 3 ? 2 : 1,
    flow: b.set[2] >= 6 ? 3.5 : 0,
  }
}
export function create(seed) {
  const p = {
    x: 0,
    z: 0,
    hp: 100,
    ki: 60,
    gold: 0,
    level: 1,
    xp: 0,
    kills: 0,
    dug: 0,
    shards: 0,
    arts: arts.map(() => 0),
    equip: [
      { slot: 0, arm: 'katana', grade: 0, mods: [], depth: 1, plus: 0, power: 5, name: '旅立ちの刀' },
      null,
      null,
    ],
    bag: [],
    choices: [],
  }
  return floor(enrol(p), 1, seed)
}
// Fields added after the first release. Old saves pass through here too.
export function enrol(p) {
  p.mats ??= { steel: 0, star: 0 }
  p.pills ??= 2
  p.relics ??= {}
  p.kodama ??= 0
  p.prayers ??= 0
  p.uniques ??= {}
  p.book ??= {}
  p.spare ??= null
  p.tally ??= { crypts: 0, camps: 0, errands: 0 }
  p.mapDebt ??= 0
  for (const it of [...p.equip, p.spare, ...p.bag]) if (it?.slot === 0) it.arm ??= 'katana'
  draft(p)
  return p
}

export function floor(p, d, seed = Math.floor(Math.random() * 4294967296)) {
  return generate(p, d, seed)
}
// Ground footprints of the scenery in monuments.js. These models don't
// participate in terrain collisions, but appearing inside one obscures play.
const plinths = {
  crane: [1.1, 1.1], watchtower: [2.4, 2.4], keepBack: [6.25, 3.1],
  ruinHouse: [2.45, 2.25], obelisk: [1.2, 1.2], pylon: [0.9, 0.9],
  cobaltDome: [2.7, 2.7], minaret: [1.6, 1.6],
}
function insideLandmark(r, x, z) {
  const dx = x - r.x, dz = z - r.z
  if (Math.abs(dx) > 48 || Math.abs(dz) > 48) return false
  const c = Math.cos(r.turn), s = Math.sin(r.turn)
  const u = Math.abs(c * dx - s * dz) / r.scale
  const v = Math.abs(s * dx + c * dz) / r.scale
  const pad = 0.85 / r.scale
  if (r.kind === 'gate' || r.kind === 'arch') return Math.abs(u - 3.1) < 0.625 + pad && v < 0.625 + pad
  if (r.kind === 'trapPortal') return Math.abs(u - 3.2) < 0.9 + pad && v < 0.7 + pad
  if (r.kind === 'colonnade') return v < 0.48 + pad && Math.abs(u - 2.8 * Math.min(3, Math.round(u / 2.8))) < 0.48 + pad
  const base = plinths[r.kind]
  return base && u < base[0] + pad && v < base[1] + pad
}

// The general's shots stay on the field when the camera swings away.
const wild = { wild: true }

export class Run {
  constructor(world, emit = () => {}) {
    this.w = world
    this.emit = emit
    this.land = attach(world)
    this.attacker = this.second = null
    this.tunnelY = null
    // What the contextual button would do right here.
    this.prompt = null
    enrol(world.p)
    this.refresh()
    this.delve = new Delve(this)
  }
  refresh() {
    this.s = stats(this.w.p)
    this.w.p.hp = Math.min(this.s.hp, this.w.p.hp)
  }
  // Where a cut may end at the latest. Bedrock usually stops it much earlier.
  get deepest() {
    return this.w.crypt ? ABYSS : (this.land.bottom ?? BOTTOM) - 5
  }
  depth() {
    const { p } = this.w
    return Math.max(0, (this.land.macroInfo?.(p.x, p.z).h ?? 0) - p.y)
  }
  energy(n) {
    const p = this.w.p
    p.ki = clamp(p.ki + n, 0, 100)
  }
  heal(n) {
    const p = this.w.p,
      old = p.hp
    p.hp = Math.min(this.s.hp, p.hp + Math.round(n))
    if (p.hp > old) this.emit('text', p, '+' + (p.hp - old), '#73ffd0')
  }
  level(n) {
    const p = this.w.p
    p.xp += n
    while (p.xp >= nextXP(p)) {
      p.xp -= nextXP(p)
      p.level++
      this.refresh()
      if (this.w.d <= 3) p.hp = this.s.hp
      else this.heal(this.s.hp * 0.25)
      p.choices.push(
        shuffle(
          arts
            .map((_, i) => i)
            .filter(
              (i) => i === 0 || i === 2 || i === 4 || i === 7 || p.arts[i] < [0, 5, 0, 6, 0, 9, 5][i],
            ),
        ).slice(0, 3),
      )
    }
  }
  // Coins pass through here so relics and weapons can sweeten them.
  earn(n) {
    n = Math.round(n * this.s.gold)
    this.w.p.gold += n
    return n
  }
  stash(it) {
    const p = this.w.p
    if (!p.equip[it.slot]) {
      p.equip[it.slot] = it
      this.refresh()
      if (it.slot === 1) this.heal(value(it))
      this.emit('loot', p, '装備　' + it.name, hues[it.grade])
    } else if (p.bag.length < 24 || it.grade >= 3) {
      p.bag.unshift(it)
      this.emit('loot', p, '入手　' + it.name, hues[it.grade])
    } else {
      p.mats.steel += scrap(it)
      this.emit('loot', p, '袋が満杯　鋳潰して鋼 +' + scrap(it), '#ffcc71')
    }
  }
  loot(min = 0, slot, arm) {
    this.stash(roll(this.w.d, min, slot, arm))
  }
  supply(steel = 0, star = 0, at = this.w.p) {
    const { mats } = this.w.p
    mats.steel += steel
    mats.star += star
    if (steel) this.emit('text', at, '鋼 +' + steel, '#c9dcec')
    if (star) this.emit('loot', at, '星鉄 +' + star, '#ffe27a')
  }
  flask(n = 1) {
    const { p } = this.w, cap = pillCap(p)
    if (p.pills >= cap) return false
    p.pills = Math.min(cap, p.pills + n)
    this.emit('text', p, '丸薬 ' + p.pills + '/' + cap, '#ff9fb0')
    return true
  }
  pill() {
    const { p } = this.w
    if (!p.pills || p.hp >= this.s.hp || p.hp <= 0) return false
    p.pills--
    this.heal(this.s.hp * 0.45)
    this.emit('pill', p)
    return true
  }
  // Two weapons are always at hand; swapping never costs a swing.
  swap() {
    const { p } = this.w
    if (!p.spare) return false
    ;[p.equip[0], p.spare] = [p.spare, p.equip[0]]
    Object.assign(p, { combo: 0, cd: Math.min(p.cd, 0.08), blow: 0, lunge: null })
    this.refresh()
    this.emit('swap', p)
    return true
  }
  // Everything the notebook counts.
  tally(key, n = 1) {
    const { p } = this.w
    for (let i = p.errands.length - 1; i >= 0; i--) {
      const q = p.errands[i], e = errands[q.id]
      if (e.key !== key || (q.have += n) < q.need) continue
      p.errands.splice(i, 1)
      p.lastErrand = q.id
      p.tally.errands++
      const gold = this.earn(e.gold + 14 * this.w.d)
      p.mats.steel += e.steel || 0
      p.mats.star += e.star || 0
      this.emit('errand', p, e.text(q.need), `小判 +${gold}　鋼 +${e.steel || 0}${e.star ? '　星鉄 +' + e.star : ''}`)
      this.level(30 + 8 * this.w.d)
    }
    draft(p)
  }
  discover(site) {
    this.emit('discover', site)
    this.level(6 + 2 * this.w.d)
    this.tally('find')
  }
  // A camp, a citadel, a bounty or an ambush has been settled.
  settled(site) {
    const { w } = this, { p } = w
    this.emit('clear', site)
    if (site.kind === 'camp') {
      p.tally.camps++
      this.tally('camp')
      this.level(24 + 6 * w.d)
    }
    if (site.kind === 'guard') this.level(20 + 6 * w.d)
    if (site.kind === 'bounty') {
      this.tally('bounty')
      this.earn(60 + 25 * w.d)
      this.supply(4, 1)
      this.loot(2)
      this.chart()
    }
    if (site.kind === 'cursed') {
      this.loot(Math.random() < 0.4 ? 3 : 2)
      this.loot(2, 0)
      this.supply(5, 1)
    }
  }
  // Hand over the map to a treasure nobody has marked yet.
  chart(first = false) {
    const { w, land } = this, from = w.p
    const open = land.sites.filter((q) => q.kind === 'treasure' && !done(w, q.id) && !w.pins.includes(q.id))
    if (!open.length) {
      this.supply(3, 1)
      return null
    }
    const near = (q) => Math.hypot(q.x - from.x, q.z - from.z)
    const site = first ? open[0] : open.sort((a, b) => near(a) - near(b))[0]
    w.pins.push(site.id)
    w.p.mapDebt = 0
    this.emit('map', w.p, site)
    return site
  }
  // Break pots, crates and light lanterns within reach. front follows the
  // same convention as a sword arc; -1 means all around.
  crush(center, r, front = -1) {
    const { p, pots } = this.w
    if (!pots?.length) return 0
    let n = 0
    for (let i = pots.length - 1; i >= 0; i--) {
      const q = pots[i], d = dist(q, center)
      if (d > r + 0.45 || (front > -1 && (q.x - p.x) * Math.sin(p.ang) + (q.z - p.z) * Math.cos(p.ang) < front * d)) continue
      n++
      if (q.kind === 'lantern') {
        if (!(q.lit > 0)) this.emit('lantern', q)
        q.lit = q.burn
        continue
      }
      pots.splice(i, 1)
      this.emit('break', q)
      this.tally('pot')
      const luck = Math.random()
      if (luck < 0.07) this.flask()
      else if (luck < 0.24) this.supply(1, 0, q)
      else if (luck < 0.62) this.emit('coin', q, this.earn(1 + Math.floor(Math.random() * (3 + this.w.d))))
      this.energy(4)
    }
    return n
  }
  sleep(e, t) {
    if (e.kind === 'boss' || e.kind === 'lord' || e.hp <= 0) return
    e.doze = Math.max(e.doze || 0, t)
    e.wind = 0
    this.emit('text', e, '眠', '#c7b8ff')
  }
  freeze(e, t) {
    if (e.hp <= 0) return
    e.frost = Math.max(e.frost || 0, e.kind === 'boss' || e.kind === 'lord' ? t * 0.4 : t)
  }
  hurt(e, dmg, crit = false, heavy = false, cause) {
    if (e.hp <= 0 || (e.kind === 'lord' && e.under)) return
    const { p, d } = this.w
    if (e.hide) wake(this, e)
    if (e.under) {
      if (!heavy) return
      e.under = false
      e.open = 3
      e.stun = 1.6
      this.emit('text', e, '引きずり出した！', '#ffe490')
    }
    dmg *= (crit ? 2 : 1) * (1 + insight(p.book[e.kind === 'lord' ? 'lord:' + e.form : e.kind] || 0) * 0.08)
    if (this.s.uid === 12) dmg *= 1 + Math.min(1, p.gold / 2000)
    if (p.fury) dmg *= 1 + p.fury * 0.08
    if (e.doze > 0) {
      dmg *= 3
      e.doze = 0
    }
    if (e.armor > 0) {
      if (heavy) {
        e.armor -= cause === 'boom' ? 2 : 1
        dmg *= 0.6
        if (e.armor <= 0) {
          e.armor = 0
          e.stun = Math.max(e.stun, e.kind === 'lord' ? 2.4 : 1)
          e.wind = 0
          this.emit('shatter', e)
          this.emit('text', e, '鎧砕き！', '#ffe490')
        } else this.emit('armor', e)
      } else {
        dmg *= 0.22
        this.emit('armor', e)
        if (this.w.time - (this.armorMsg ?? -9) > 2.5) {
          this.armorMsg = this.w.time
          this.emit('text', e, '硬い…重い一撃か爆弾を', '#b8cbe0')
        }
      }
    } else if (e.open > 0) dmg *= 1.35
    dmg = Math.max(1, Math.round(dmg))
    e.hp -= dmg
    e.flash = 0.12
    this.emit('hit', e, dmg, crit)
    if (e.hp > 0) {
      if (e.kind === 'lord' && !e.dash && !e.jump && !e.dig && (e.poise = (e.poise || 0) + dmg) > e.max * 0.2) {
        e.poise = 0
        e.stun = Math.max(e.stun, 1.5)
        e.open = 1.5
        e.wind = 0
        e.salvo = null
        this.emit('text', e, '体勢を崩した！', '#ffe490')
      }
      return
    }
    // Bones knit together once, unless something heavy ground them up.
    if (e.kind === 'bone' && !e.risen && !heavy) {
      Object.assign(e, { hp: 1, down: 2.8, risen: true, wind: 0 })
      this.emit('collapse', e)
      return
    }
    e.down = 0
    this.slain(e, cause)
  }
  slain(e, cause) {
    const { w } = this, { p, d } = w
    const boss = e.kind === 'boss', big = e.kind === 'lord', k = kinds[e.kind]
    p.kills++
    this.earn(boss || big ? 60 + 20 * d : e.elite ? 18 + 3 * d : 3 + Math.floor(Math.random() * 4))
    this.heal(this.s.mod[1] * this.s.hp * 0.06 + p.arts[7] * 4 + (this.s.uid === 13 ? this.s.hp * 0.12 : 0))
    this.emit('kill', e)
    const id = big ? 'lord:' + e.form : e.kind
    p.book[id] = (p.book[id] || 0) + 1
    if (!boss && !big && ranks.includes(p.book[id])) this.emit('rank', e, insight(p.book[id]))
    this.tally('kill')
    if (cause === 'boom') this.tally('boom')
    this.level(boss || big ? 60 + 10 * d : (k?.xp ?? 15) + (e.elite ? 14 : 0))
    // A burning elite leaves a readable circle behind; a wisp pops at once.
    if (e.affix === 'fire') quake(this, e, { r: 2.6, delay: 0.75, power: 13, look: 'fire', hostile: true })
    if (e.kind === 'wisp') burst(this, { x: e.x, y: e.y + 0.6, z: e.z }, 2.5, this.s.atk * 0.9, { carve: false })
    if (big) return this.delve.triumph(e)
    if (e.minion) return
    if (boss || e.elite || e.kind === 'mimic' || Math.random() < 0.16 || p.kills === 1)
      this.loot(boss ? 3 : e.kind === 'mimic' ? (Math.random() < 0.3 ? 3 : 2) : e.elite ? (Math.random() < 0.4 ? 2 : 1) : p.kills === 1 ? 2 : 0)
    if (e.elite) this.supply(2 + Math.floor(d / 2), d > 2 && Math.random() < 0.3 ? 1 : 0, e)
    else if (Math.random() < 0.2) this.supply(1, 0, e)
    if (Math.random() < 0.05) this.flask()
    if (e.elite && !w.crypt && !e.chief && Math.random() < 0.1) this.chart()
    if (boss) {
      w.duel = null
      this.supply(6, 3)
      this.open()
    }
  }
  damage(power) {
    const { p, d } = this.w
    if (p.inv > 0 || p.hp <= 0) return
    const n = Math.round(
      power * (1 + (d - 1) * 0.105 + Math.max(0, d - 3) * 0.14) * (1 - this.s.mod[7] * 0.12),
    )
    p.hp = Math.max(0, p.hp - n)
    p.inv = 0.68
    p.hook = p.lunge = null
    this.w.rest = Math.max(this.w.rest || 0, 0.62)
    p.hit = 0.18
    this.emit('hurt', p, n)
  }

  direction(mode = 'dig', tilt) {
    // Moving updates p.ang before mining. At rest the last facing persists,
    // independent of the camera. Inclination only comes from drill controls.
    const { p } = this.w
    const a = mode === 'dash' ? p.dir : p.ang
    const b =
      mode === 'down'
        ? Math.PI / 2
        : mode === 'up'
          ? -Math.PI / 2
          : mode === 'dig' && Math.abs(tilt ?? 0) > 0.001
            ? clamp(tilt, -Math.PI / 2, Math.PI / 2)
            : 0
    return { x: Math.sin(a) * Math.cos(b), y: -Math.sin(b), z: Math.cos(a) * Math.cos(b), pitch: b }
  }
  aim(mode = 'dig', tilt) {
    const { p } = this.w,
      v = this.direction(mode, tilt)
    return ray(
      this.land,
      p.x,
      p.y + 0.8,
      p.z,
      v.x,
      v.y,
      v.z,
      mode === 'down' ? 3.2 : mode === 'up' ? 7.6 : 6.25,
    )
  }
  // Erode the stroke, then propagate explosive veins. No grid snapping.
  breakRock(a, b, r, strength = 1, floor = this.deepest, special = false) {
    const { w, land, s } = this,
      { p, enemies } = w
    const wave = [[a, b, r]],
      victims = new Set()
    let volume = 0,
      crack = 0,
      bedrock = 0,
      stone = 0,
      ore = 0,
      blue = 0
    for (let j = 0; j < wave.length; j++) {
      const [u, v, size] = wave[j]
      const mark = land.cut(u, v, size, j ? 3 : strength, j ? this.deepest : floor)
      if (!mark) continue
      const { counts, blast, kind } = mark
      crack += mark.crack
      bedrock += mark.bedrock || 0
      if (mark.volume > 0.04) {
        volume += mark.volume
        stone += counts[5] + counts[9] + counts[1] + counts[6] + counts[8] + counts[7] + counts[12]
        ore += counts[2]
        blue += counts[3]
        const center = { x: (u.x + v.x) * 0.5, y: (u.y + v.y) * 0.5, z: (u.z + v.z) * 0.5 }
        this.emit('dig', center, kind, {
          size,
          volume: mark.volume,
          dir: { x: v.x - u.x, y: v.y - u.y, z: v.z - u.z },
        })
        if (blast && wave.length < 6 && !wave.some(([p], i) => i > 0 && dist(p, blast) < 1.7))
          wave.push([blast, blast, 2.8])
        if (j || s.mod[3]) {
          this.emit('blast', center, j ? 4.1 : 2.2)
          for (const e of enemies)
            if (e.hp > 0 && !victims.has(e) && dist(e, center) < (j ? 4.6 : 3.4)) {
              victims.add(e)
              this.hurt(e, s.atk * (j ? 2.75 : s.mod[3] * 0.7))
            }
        }
      }
    }
    if (bedrock > 0 && !volume && !crack) {
      this.emit('crack', b)
      if (w.time - (this.bedrockMsg || -9) > 1.2) {
        this.bedrockMsg = w.time
        this.emit('text', b, '盤石', '#a6d2ff')
      }
      return false
    }
    if (crack > 0) {
      this.emit('crack', b)
      if (volume < 0.4) this.emit('text', b, '硬岩', '#ffe695')
    }
    if (!volume) return crack > 0
    p.dug = Math.round((p.dug + volume) * 100) / 100
    if (!special) this.energy(5 + Math.min(8, Math.ceil(volume)) + p.arts[1] * 6)
    if (stone > 7 && !special) p.shards = Math.min(3, p.shards + 1)
    if (blue) {
      this.heal(Math.min(14, Math.ceil(blue / 4)))
      this.energy(12)
    }
    if (ore) {
      const n = Math.ceil(ore / 3)
      this.emit('coin', p, this.earn(n))
      if (Math.random() < 0.3) this.supply(1, 0, b)
    }
    if (wave.length > 1) this.emit('text', a, '火脈連鎖 ×' + (wave.length - 1), '#ffac59')
    if (!w.crypt && volume > 1 && this.depth() > 1 && Math.random() < 0.012) this.loot(1)
    return true
  }
  drill(mode, tilt, target) {
    const p = this.w.p,
      d = this.direction(mode, tilt)
    const level = mode === 'dig' && d.pitch === 0 && !target
    // Keep one floor plane for the whole pass. Reusing each successive
    // contact height here would accumulate tiny vertical errors.
    if (!level) this.tunnelY = null
    else if (this.tunnelY == null || Math.abs(p.y - this.tunnelY) > 0.38) this.tunnelY = p.y
    let a = { x: p.x, y: (this.tunnelY ?? p.y) + 0.84, z: p.z },
      b,
      base = this.deepest
    if (!target && mode !== 'down' && d.pitch <= 0) base = this.tunnelY ?? p.y
    let r = mode === 'down' ? 1.34 : 1.38
    let force = 1
    const advance = (t) => ({ x: a.x + d.x * t, y: a.y + d.y * t, z: a.z + d.z * t })
    if (target) {
      if (dist(p, target) > 8.7) return false
      a = b = { x: target.x, y: target.y, z: target.z }
      p.ang = Math.atan2(b.x - p.x, b.z - p.z)
      d.pitch = Math.atan2(p.y + 0.84 - b.y, Math.hypot(b.x - p.x, b.z - p.z))
      r = 1.24
    } else if (mode === 'down') {
      a.y = p.y + 0.04
      b = advance(1.12)
      if (p.vy < -9) return false
    } else if (mode === 'up' || d.pitch < -1.21) {
      const hit = this.aim(mode, tilt)
      if (!hit && p.boreTime <= 0) return false
      b = advance(clamp((hit?.dist ?? 1.8) + 0.56, 2.15, 7.9))
    } else {
      const hit = this.aim(mode, tilt)
      b = advance(clamp((hit?.dist ?? 1.85) + 0.33, 1.68, 3.85))
    }
    if (this.s.mod[9] && !target) r += this.s.mod[9] * 0.26
    r += this.s.digR
    if (this.s.mod[10]) force = 3
    const changed = this.breakRock(a, b, r, force, base)
    if (changed || (level && p.grounded)) {
      p.swing = 0.21
      p.borePitch = d.pitch
      p.dig = mode === 'down' ? 0.205 : 0.164
      p.boring = 0.23
      if (!target) p.boreTime = 0.27
      if (this.s.mod[11] && mode === 'dig') {
        const c = { x: b.x - Math.cos(p.ang) * 1.3, y: b.y, z: b.z + Math.sin(p.ang) * 1.3 }
        this.breakRock(b, c, 1.04, force, base, true)
      }
    } else p.dig = 0.07
    return changed
  }
  get ascent() {
    return this.w.ascent
  }
  canAscend(depth = this.depth()) {
    return !this.ascent && this.w.p.hp > 0 && !this.w.through && !this.delve.wave && !this.delve.lift && depth >= 0.5 && !this.delve.stairs()
  }
  ascend() {
    if (!this.canAscend()) return false
    const { w } = this, { p } = w
    const from = { x: p.x, y: p.y, z: p.z }
    const to = this.landingNear(from, true)
    if (!to) return false
    const duration = clamp(0.52 + dist(from, to) * 0.019, 0.55, 1.25)
    // Hold physics during the short passage. No dig strokes, pickups, or
    // mid-rock checkpoint activations. The view uses this transient pose.
    Object.defineProperty(w, 'ascent', { configurable: true, value: { from, to, duration, t: 0 } })
    this.tunnelY = null
    w.diving = w.looking = false
    w.pitch = clamp(w.pitch, 0.12, 0.42)
    Object.assign(p, {
      vx: 0, vy: 0, vz: 0, walk: 0, sprint: 0, grounded: false, climbing: false,
      jumpBuffer: 0, wallKick: 0, coyote: 0, doubleReady: true, stepLift: 0,
      dash: 0, hit: 0, swing: 0, strike: 0, dig: 0, boring: 0, boreTime: 0, mineExit: false,
      inv: Math.max(p.inv, 0.75),
    })
    this.emit('ascend', p)
    return true
  }
  // Backgrounding a phone or going to the title mid-animation must never
  // save the temporary pose inside stone. The chosen exit is already safe.
  snapshot() {
    const { w, ascent } = this
    const loose = (q) => q.hall === undefined
    const kept = { ...w, drops: w.drops.filter(loose), pots: w.pots?.filter(loose), enemies: w.enemies.filter(loose) }
    if (ascent) kept.p = { ...w.p, ...ascent.to, grounded: true }
    return kept
  }
  advanceAscent(dt) {
    const { w, ascent } = this, { p } = w
    const { from, to } = ascent
    ascent.t = Math.min(1, ascent.t + dt / ascent.duration)
    const t = ascent.t
    const ease = t * t * (3 - 2 * t)
    p.x = from.x + (to.x - from.x) * ease
    p.z = from.z + (to.z - from.z) * ease
    p.y = from.y + (to.y - from.y) * ease + 0.58 * Math.sin(Math.PI * t)
    if (t < 1) return
    Object.assign(p, to, { grounded: true })
    delete w.ascent
    this.emit('emerge', p)
  }
  landingNear(anchor, rising = false) {
    const { land, w } = this
    const hx = land.halfX ?? HALF_X
    const hz = land.halfZ ?? HALF_Z
    const bot = land.bottom ?? BOTTOM
    const top = land.top ?? TOP
    // Start beside a waystone so its raised plinth never hides the ninja.
    const side = rising ? Math.PI / 2 - w.p.ang : w.gate ? Math.atan2(w.gate.x - anchor.x, anchor.z - w.gate.z) : 0
    const support = (x, z) => {
      const h = land.macroInfo?.(x, z).h ?? land.surface(x, z, top - 0.1)
      if (h < bot + (rising ? 1 : 16) || !land.get(x, h - 0.35, z)) return -Infinity
      if (rising) return land.get(x, h - 0.02, z) ? h : -Infinity
      return land.surface(x, z, h + 0.2)
    }
    // The rim must support the whole body, including on diagonal slopes.
    const offsets = [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]
    if (rising) offsets.push([0.55, 0.55], [0.55, -0.55], [-0.55, 0.55], [-0.55, -0.55])
    const tolerance = rising ? 0.65 : 0.35
    // Probe straight overhead first. For an open shaft, search the intact
    // rim with a forward preference, independent of the camera's yaw.
    for (let ring = 0; ring <= (rising ? 64 : 32); ring += rising && ring < 8 ? 1 : 2) {
      const count = Math.min(1 + ring * 4, rising ? 80 : 129)
      for (let i = 0; i < count; i++) {
        const a = side + (i * TAU) / count
        const x = clamp(anchor.x + ring * Math.cos(a), -hx + 10, hx - 10)
        const z = clamp(anchor.z + ring * Math.sin(a), -hz + 10, hz - 10)
        if (land.checkpoints?.some((cp) => Math.hypot(cp.x - x, cp.z - z) < 3)) continue
        if (rising && land.geysers?.some((g) => Math.hypot(g.x - x, g.z - z) < 5.6)) continue
        if (rising && land.ruins?.some((r) => insideLandmark(r, x, z))) continue
        const y = support(x, z)
        if (!Number.isFinite(y) || (rising && y < anchor.y + 0.1)) continue
        if (offsets.every(([dx, dz]) => Math.abs(support(x + dx, z + dz) - y) <= tolerance))
          return { x, y, z }
      }
    }
    return null
  }
  surface(anchor = this.w.checkpoint || this.land.spawn, warp = false) {
    const { p, gate } = this.w
    let best = this.landingNear(anchor)
    if (!best) {
      if (warp) return false
      // A whole district can be excavated. Prefer another safe point if needed.
      for (const point of [this.land.spawn, ...(this.land.checkpoints || [])]) {
        if (point && (best = this.landingNear(point))) break
      }
      if (!best) return false
    }
    this.tunnelY = null
    delete this.w.ascent
    const aimYaw = gate ? Math.atan2(gate.x - best.x, best.z - gate.z) : 0
    resetBody(p, best, Math.PI - aimYaw)
    Object.assign(p, { hook: null, lunge: null, blow: 0, slow: 0 })
    Object.assign(this.w, { yaw: aimYaw, pitch: 0.22, through: false, diving: false, trial: null })
    this.emit('return', p)
    return true
  }
  warp(idx) {
    const cp = this.land.checkpoints?.[idx]
    if (!cp || !this.w.lit?.includes(idx) || !this.surface(cp, true)) return false
    this.w.checkpoint = { x: cp.x, y: cp.y, z: cp.z }
    return true
  }
  throwStone() {
    const { p, enemies } = this.w
    const target = enemies
      .filter((e) => e.hp > 0 && dist(e, p) < 12 && visible(this, e))
      .sort((a, b) => dist(a, p) - dist(b, p))[0]
    const a = target ? Math.atan2(target.x - p.x, target.z - p.z) : Math.PI - this.w.yaw
    const b = target
      ? Math.atan2(p.y - target.y, Math.hypot(target.x - p.x, target.z - p.z))
      : this.w.pitch * 0.75
    this.w.shots.push({
      x: p.x,
      y: p.y + 0.82,
      z: p.z,
      vx: Math.sin(a) * 18 * Math.cos(b),
      vy: -18 * Math.sin(b),
      vz: Math.cos(a) * 18 * Math.cos(b),
      power: this.s.atk * 1.15,
      friendly: true,
      shard: true,
      life: 0.86,
    })
    this.emit('shard', p)
    p.shards--
  }
  launch(e, origin, force) {
    if (e.kind === 'boss' || e.kind === 'lord' || e.flight || e.under || e.hide) return
    if (e.kind === 'golem') {
      if (e.armor > 0) return
      force *= 0.6
    }
    delete e.rush
    const a = Math.atan2(e.x - origin.x, e.z - origin.z)
    e.flight = { x: Math.sin(a) * force, z: Math.cos(a) * force, y: 4.8, t: 0.56 }
    e.stun = 0.33
    e.wind = 0
    e.grounded = false
  }
  fly(e, dt) {
    const f = e.flight
    f.y -= 23 * dt
    f.t -= dt
    const speed = Math.hypot(f.x, f.y, f.z)
    const q = ray(this.land, e.x, e.y + 0.68, e.z, f.x, f.y, f.z, speed * dt + 0.51)
    const enemy = this.w.enemies.find(
      (b) =>
        b !== e && !b.flight && b.hp > 0 && (b.x - e.x) * f.x + (b.z - e.z) * f.z > 0 && dist(e, b) < 1.08,
    )
    if (q || enemy || f.t <= 0) {
      delete e.flight
      if (enemy) {
        this.launch(enemy, e, 14)
        this.hurt(enemy, this.s.atk * 1.6)
        this.emit('blast', enemy, 2.25)
      }
      if (q) {
        this.emit('smash', q, 2.25)
        this.emit('text', q, '激突', '#ffe490')
      }
      if (q || enemy) this.tally('smash')
      if (q || enemy) this.hurt(e, this.s.atk * 0.88, false, true)
      e.vy = 1
      e.vx = 0
      e.vz = 0
    } else {
      e.x += f.x * dt
      e.y += f.y * dt
      e.z += f.z * dt
    }
  }
  slash() {
    wield(this)
  }
  shoot(q, a, friendly, power, speed = friendly ? 11 : 5.4, more) {
    this.w.shots.push({
      x: q.x,
      y: q.y + 0.77,
      vy:
        !friendly && (kinds[q.kind]?.ranged || more?.wild)
          ? clamp(((this.w.p.y - q.y) * speed) / Math.max(1, dist(q, this.w.p)), -4, 4)
          : 0,
      z: q.z,
      vx: Math.sin(a) * speed,
      vz: Math.cos(a) * speed,
      friendly,
      origin: friendly || more?.wild ? undefined : { x: q.x, y: q.y, z: q.z, kind: q.kind },
      power,
      life: 2.4,
      ...more,
    })
  }
  // Store follow-up volleys on the enemy, so pause, death and save/resume stay in sync.
  volley(e, pattern, angle, second = false) {
    if (pattern === 2) {
      for (let i = -3; i <= 3; i++) this.shoot(e, angle + (i + (second ? 0.5 : 0)) * 0.24, false, 12, 7, wild)
      return
    }
    const n = [8, 10, 0, 16][pattern]
    for (let i = 0; i < n; i++) {
      const speed = pattern === 3 ? (i % 2 ? 3.6 : 7) : 5.4
      this.shoot(e, angle + ((i + (second ? 0.5 : 0)) * TAU) / n, false, 12, speed, wild)
    }
  }
  bossSmash(e) {
    if (this.w.d === 3) {
      for (let i = 0; i < 10; i++) this.shoot(e, e.ang + (TAU * i) / 10, false, 12, undefined, wild)
      return
    }
    const pattern = zone(this.w.d)
    this.volley(e, pattern, e.ang)
    if (pattern === 1 || pattern === 2) e.echo = { delay: 0.46, pattern, angle: e.ang }
    if (pattern === 0) {
      e.double = !e.double
      if (e.double) e.cd = 0.12
    }
  }
  open() {
    const { w } = this
    if (w.open) return
    w.open = true
    // The sanctuary waystone answers at once, so nobody walks an empty road.
    const last = (this.land.checkpoints?.length || 0) - 1
    if (last > 0) {
      w.lit ??= []
      if (!w.lit.includes(last)) w.lit.push(last)
    }
    this.emit('gate', w.gate)
  }
  // Three seals finish a realm. In every third realm they also call down the
  // general, on the spot, inside a ring that closes behind the ninja.
  gem() {
    const { w } = this
    w.jade++
    this.level(18)
    if (w.jade !== 3) return
    this.loot(3)
    // The general waits for the ninja to come up for air.
    if (!w.crypt) this.fulfil()
  }
  fulfil() {
    const { w } = this
    if (w.open || w.duel || w.jade < 3) return
    if (!w.boss) return this.open()
    const { p } = w
    w.duel = { x: p.x, y: p.y, z: p.z, r: 26, on: false }
    this.descend()
  }
  descend() {
    const { w, land } = this, { p, d, duel } = w
    const a = Math.PI - w.yaw
    const x = duel.x + Math.sin(a) * 11, z = duel.z + Math.cos(a) * 11
    const strain = Math.max(0, d - 3) / (d + 6)
    const hp = Math.round(1600 * (1 + strain * 2.4) * (1 + (d - 1) * 0.55))
    this.scatter()
    duel.on = true
    w.trial = null
    w.enemies = [
      { ...hatch('oni', { x, y: land.surface(x, z, p.y + 20), z }, d), kind: 'boss', hp, max: hp, cd: 1.6, ang: a + Math.PI },
    ]
    this.emit('general', w.enemies[0])
  }
  // Send every yokai home. Guarded places fill up again on the next visit.
  scatter() {
    const { w } = this
    w.enemies = []
    w.shots = []
    w.marks = []
    for (const id in w.live) {
      const s = this.land.sites?.[id]
      if (s?.kind === 'cursed') w.drops.push({ x: s.x, y: this.land.surface(s.x, s.z), z: s.z, kind: 'chest', site: s.id, curse: true })
    }
    w.live = {}
  }
  // Falling in battle costs a purse, never the world the ninja has opened up.
  revive() {
    const { w } = this, { p } = w
    const loss = Math.floor(p.gold * 0.1)
    p.gold -= loss
    p.hp = this.s.hp
    p.ki = Math.max(p.ki, 60)
    p.pills = Math.max(p.pills, 1)
    if (w.duel) w.duel.on = false
    w.trial = null
    if (w.crypt) this.delve.regroup()
    else {
      this.scatter()
      this.surface()
    }
    w.lull = 16
    return loss
  }
  // A second sight for whatever the hills and the walls are hiding.
  sense() {
    const { w, land } = this, { p } = w
    if (p.senseCd > 0) return false
    p.senseCd = 5
    const far = this.s.sight
    w.pings = []
    const ping = (q, kind, t = 7) => w.pings.push({ x: q.x, y: q.y, z: q.z, kind, t })
    if (!w.crypt)
      for (const s of land.sites)
        if (!done(w, s.id) && Math.hypot(s.x - p.x, s.z - p.z) < 420 * far && s.kind !== 'treasure' && s.kind !== 'kodama' && s.kind !== 'cache' && s.kind !== 'guard') {
          if (!(flag(w, s.id) & 1)) {
            mark(w, s.id, 1)
            this.discover(s)
          }
          ping(s, s.kind)
        }
    for (const q of w.drops) if (dist(q, p) < (w.crypt ? 34 : 75) * far) ping(q, q.kind)
    for (const q of (w.crypt && this.delve.hall.secrets) || []) if (!q.found && dist(q, p) < 40 * far) ping(q, 'secret')
    this.emit('sense', p, w.pings.length)
    return true
  }
  // The contextual button. Returns what the interface has to do next.
  use() {
    const { w } = this, act = this.prompt
    if (!act) return null
    if (act.kind === 'trial') {
      w.trial = { id: act.site.id, next: 0, ...course(this.land, act.site) }
      w.trial.total = w.trial.time
      this.emit('trial', act.site, 'start')
      return null
    }
    if (act.kind === 'renew' || act.kind === 'draught') {
      this.delve[act.kind](act.site?.id)
      this.prompt = null
      return null
    }
    return act
  }
  look() {
    const { w, land } = this, { p } = w
    this.prompt = null
    if (w.duel?.on) return
    if (w.crypt) {
      this.prompt = this.delve.reach()
      return
    }
    for (const s of land.sites || []) {
      const r = s.kind === 'crypt' ? 6.5 : s.kind === 'merchant' ? 4.4 : s.kind === 'trial' ? 5 : s.kind === 'hokora' ? 3 : 0
      if (!r || Math.hypot(s.x - p.x, s.z - p.z) > r || Math.abs(s.y - p.y) > 5) continue
      if (s.kind === 'hokora') {
        if (done(w, s.id)) continue
        mark(w, s.id, 3)
        p.prayers++
        this.refresh()
        p.hp = this.s.hp
        this.level(14 + 4 * w.d)
        this.emit('prayer', s)
      } else if (s.kind === 'crypt') this.prompt = renewable(w, s.id) ? { kind: 'renew', site: s, label: '封を解き、もう一度挑む' } : null
      else if (s.kind === 'merchant') this.prompt = { kind: 'merchant', site: s, label: '行商・鍛冶' }
      else if (!done(w, s.id) && !w.trial) this.prompt = { kind: 'trial', site: s, label: '試練に挑む' }
    }
  }
  race(dt) {
    const { w } = this, { p, trial } = w
    if (!trial) return
    trial.time -= dt
    const ring = trial.rings[trial.next]
    if (Math.hypot(ring.x - p.x, ring.z - p.z) < 6.5 && Math.abs(ring.y - p.y) < 9) {
      trial.next++
      this.emit('ring', ring, trial.next)
      if (trial.next === trial.rings.length) {
        const s = this.land.sites[trial.id]
        w.trial = null
        mark(w, s.id, 3)
        this.tally('trial')
        w.drops.push({ x: ring.x + 3, y: this.land.surface(ring.x + 3, ring.z), z: ring.z, kind: 'chest', prize: true })
        this.emit('trial', s, 'win')
        return
      }
    }
    if (trial.time <= 0) {
      const s = this.land.sites[trial.id]
      w.trial = null
      this.emit('trial', s, 'lose')
    }
  }
  // What each kind of chest is worth. The better ones are always guarded.
  unseal(q) {
    const { w } = this, { p } = w
    const site = this.land.sites?.[q.site]
    if (q.curse) {
      ambush(this, site)
      this.emit('curse', q)
      return
    }
    if (site) mark(w, site.id, 3)
    this.tally('chest')
    p.gold += 15
    if (q.small) {
      this.earn(6 + Math.floor(Math.random() * 14))
      this.supply(1 + (Math.random() < 0.4))
      if (Math.random() < 0.45) this.loot(0)
      if (Math.random() < 0.4) this.flask()
      return
    }
    if (q.first) {
      this.supply(3)
      if (q.first === 1) {
        this.loot(1, 1)
        this.chart(true)
      } else this.loot(2, 0, pick(armIds.slice(1)))
      return
    }
    this.supply(2 + Math.floor(Math.random() * 3), q.prize || q.rich ? 1 : 0)
    this.loot(Math.random() < (q.lock ? 0.12 : 0.25) ? 3 : q.lock ? 1 : 2)
    if (q.prize || q.rich) this.loot(2)
    if (Math.random() < 0.5) this.flask()
    // Maps never stay away for longer than one camp.
    p.mapDebt = (p.mapDebt || 0) + (q.lock || q.prize ? 1 : 0.34)
    if (Math.random() < p.mapDebt * 0.55) this.chart()
  }
  // Touching something. Returns false when it stays where it is.
  take(q) {
    const { w } = this, { p } = w
    const guards = q.site !== undefined && w.live?.[q.site] && w.enemies.some((e) => e.site === q.site && e.hp > 0)
    if (guards || (q.lock && !done(w, q.site)) || q.sealed) {
      if (w.time - (this.sealMsg ?? -9) > 1.6) {
        this.sealMsg = w.time
        this.emit('text', q, q.sealed ? '仕掛けで封じられている' : '守り手を討てば封が解ける', '#ffb59a')
      }
      return false
    }
    if (q.kind === 'potion' && p.hp >= this.s.hp && !this.flask()) return false
    this.emit('take', q)
    if (q.hall !== undefined) this.delve.took(q)
    if (q.kind === 'jade') this.gem()
    if (q.kind === 'potion' && p.hp < this.s.hp) this.heal(this.s.hp * 0.36)
    if (q.kind === 'chest') this.unseal(q)
    if (q.kind === 'star') {
      if (q.site !== undefined) mark(w, q.site, 3)
      this.supply(1, 2, q)
    }
    if (q.kind === 'kodama') {
      if (q.site !== undefined) mark(w, q.site, 3)
      p.kodama++
      this.energy(40)
      const gift = kodamaGifts.find(([n]) => n === p.kodama)
      if (gift) this.refresh()
      this.level(10 + 2 * w.d)
      this.tally('kodama')
      this.emit('kodama', q, gift?.[1])
    }
    if (q.kind === 'relic') {
      if (q.site !== undefined) {
        mark(w, q.site, 3)
        w.pins = w.pins.filter((id) => id !== q.site)
      }
      const r = relics[q.relic], twice = p.relics[q.relic]
      p.relics[q.relic] = 1
      this.refresh()
      this.earn(25 + 10 * w.d)
      this.supply(2, twice ? 3 : 1)
      if (twice) this.loot(2)
      this.level(30 + 6 * w.d)
      this.tally('dig')
      const n = owned(p, r.set)
      this.emit('relic', q, r, twice ? null : n === 3 ? sets[r.set].at3 : n === 6 ? sets[r.set].at6 : null)
    }
    if (q.kind === 'arm') this.bestow(q.uid)
    return true
  }
  // Named arms are unique. Finding one again hammers it to the present depth.
  bestow(uid) {
    const { p, d } = this.w
    const held = [...p.equip, p.spare, ...p.bag].find((it) => it?.uid === uid)
    p.uniques[uid] = 1
    if (held) {
      held.power = Math.max(held.power, relicArm(uid, d).power)
      held.depth = d
      this.refresh()
      this.supply(4, 3)
      this.emit('relicarm', p, held, true)
      return
    }
    const it = relicArm(uid, d)
    p.bag.unshift(it)
    this.emit('relicarm', p, it, false)
  }

  foe(e, dt, prepared = false) {
    if (e.kind === 'lord') lord(this, e, dt)
    else foe(this, e, dt, prepared)
  }
  // Nobody stands inside a giant. Dashing and leaping still pass through.
  shoulder(e, dt) {
    const { p } = this.w, room = e.girth + 0.75
    if (e.under || e.jump || e.hp <= 0 || p.dash || Math.abs(p.y - e.y) > e.girth * 2.2) return
    let x = p.x - e.x, z = p.z - e.z, d = Math.hypot(x, z)
    if (d >= room) return
    if (d < 0.05) [x, z, d] = [Math.sin(p.ang + Math.PI), Math.cos(p.ang + Math.PI), 1]
    const step = Math.min(room - Math.min(d, room), 15 * dt)
    const nx = p.x + (x / d) * step, nz = p.z + (z / d) * step
    const free = (qx, qz) => ![0.35, 0.9, 1.5].some((h) => this.land.get(qx + (x / d) * 0.34, p.y + h, qz + (z / d) * 0.34))
    if (free(nx, nz)) Object.assign(p, { x: nx, z: nz })
    else if (!this.land.get(e.x - (x / d) * (step + e.girth), e.y + 1, e.z - (z / d) * (step + e.girth))) {
      e.x -= (x / d) * step
      e.z -= (z / d) * step
    }
  }
  lordKit(e) {
    return lords[e.form]
  }
  step(dt, input) {
    const w = this.w,
      { p, enemies, drops } = w,
      shots = w.shots,
      s = this.s
    w.time += dt
    if (this.ascent || (input.ascend && this.ascend())) return this.advanceAscent(dt)
    p.strike = Math.max(0, (p.strike || 0) - dt)
    // Combat wins when two thumbs or keys overlap. Only an explicit throw
    // or a deliberate mining action may ever edit the density field.
    if (input.attack || input.spell || input.dash || p.strike || p.dash) {
      input = { ...input, down: false, dig: false, up: false, target: null }
      p.boring = 0
      w.diving = false
    }
    p.boreTime = Math.max(0, p.boreTime - dt)
    p.boring = Math.max(0, p.boring - dt)
    if (input.jump || !(input.down || input.dig || input.up)) p.boreTime = 0
    for (const key of ['cd', 'inv', 'hit', 'dash', 'cool', 'dig', 'swing', 'slow', 'senseCd'])
      p[key] = Math.max(0, (p[key] || 0) - dt)
    if (s.flow) this.energy(s.flow * dt)
    if ((p.chain = (p.chain || 0) - dt) <= 0) p.combo = 0
    const moving = Math.hypot(input.x, input.z) > 0.05
    if (moving && !p.dash) p.ang = Math.atan2(input.x, input.z)
    else if (input.dig && Number.isFinite(input.heading)) p.ang = input.heading
    if (!input.dig || input.tilt || input.down || input.up || input.jump || input.target)
      this.tunnelY = null
    // A rising spiral catches the walls of a freshly drilled shaft. Once
    // the head clears the surface it loses lift, so it can't fly over a level.
    const ascending = input.up || (input.dig && (input.tilt ?? 0) < -1.2)
    const surfH = this.land.macroInfo ? this.land.macroInfo(p.x, p.z).h : 1e6
    if (
      ascending &&
      p.y < (this.land.top ?? TOP) - 3 &&
      (p.y < surfH - 1.0 ||
        this.land.get(p.x + 1.7, p.y + 0.9, p.z) ||
        this.land.get(p.x - 1.7, p.y + 0.9, p.z) ||
        this.land.get(p.x, p.y + 1.6, p.z + 1.7) ||
        this.land.get(p.x, p.y + 1.6, p.z - 1.7))
    ) {
      p.boreTime = 0.13
      p.boring = 0.15
      p.borePitch = -Math.PI / 2
    }
    if (input.dash && p.cool <= s.dash * (s.dashes - 1) && !p.dash) {
      afterimage(this)
      p.dash = 0.19
      p.inv = Math.max(p.inv, 0.38)
      p.cool += s.dash
      p.slow = 0
      p.hook = p.lunge = null
      p.dir = moving ? p.ang : Math.PI - w.yaw
      for (const e of enemies) e.tag = false
      this.emit('dash', p)
    }
    if (input.spell && p.ki >= s.cost) {
      this.energy(-s.cost)
      p.inv = 0.62
      this.heal(s.mod[5] * s.hp * 0.12)
      this.emit('spell', p)
      for (const e of enemies)
        if (dist(p, e) < 6.8) {
          this.hurt(e, s.spell, Math.random() < s.crit, true)
          if (e.kind !== 'lord' && (e.kind !== 'boss' || w.d <= 3)) {
            e.wind = 0
            e.stun = 0.6
          }
        }

      for (const e of enemies) if (dist(p, e) < 6.8 && e.hp > 0) this.launch(e, p, 18)
      this.crush(p, 6.8)
      for (let i = shots.length - 1; i >= 0; i--) if (!shots[i].friendly && dist(shots[i], p) < 7.4) shots.splice(i, 1)
    }
    // Gale-Run sprint (疾風走) for thrilling multi-kilometer travel while preserving crisp 6.1 m/s combat!
    const onRoad = this.land.macroInfo?.(p.x, p.z).mat === 7
    const wantSprint = !!(input.sprint && moving && !input.attack && !input.dig && !input.down && !input.up && !p.strike)
    p.sprint = wantSprint ? Math.min(1, (p.sprint || 0) + dt * 2.2) : Math.max(0, (p.sprint || 0) - dt * 5.0)
    const rush = w.crypt ? 4.6 : w.duel?.on ? 3 : onRoad ? 62 : 46
    const maxSpeed = (6.1 * s.pace + p.sprint * rush * s.rush) * (p.slow ? 0.5 : 1)
    let dx = input.x * maxSpeed,
      dz = input.z * maxSpeed
    if (p.dash) {
      dx = Math.sin(p.dir) * 23
      dz = Math.cos(p.dir) * 23
      p.vy = 0
      for (const e of enemies)
        if (!e.tag && dist(e, p) < 1.7 + (e.girth || 0)) {
          e.tag = true
          this.hurt(e, s.atk * 1.6)
        }
    } else {
      if ((input.dig || input.down || input.up || input.target) && !p.dig) {
        const mode = input.down ? 'down' : input.up ? 'up' : 'dig'
        if (mode !== 'down' || p.vy >= -11) this.drill(mode, input.tilt, input.target)
      }
      if (p.boreTime > 0 && !input.down && !input.jump) {
        const v = this.direction(input.up ? 'up' : 'dig', input.tilt)
        const thrust = 6.9
        if (v.pitch === 0) {
          if (!moving && p.grounded && this.land.get(p.x + v.x * 0.75, p.y - 0.32, p.z + v.z * 0.75)) {
            dx = v.x * thrust
            dz = v.z * thrust
          }
        } else {
          dx = v.x * thrust
          dz = v.z * thrust
          if (p.vy > -12 || v.y > 0.15) p.vy = thrust * v.y + 0.45
        }
      }
      if (input.attack && !p.cd && !p.hook) {
        this.slash()
        p.chain = 0.94 + p.cd
      }
    }
    tend(this, dt)
    if (p.hook) {
      const pull = reel(this, dt)
      if (pull) {
        dx = pull.x
        dz = pull.z
      }
    } else if (p.lunge) {
      dx = Math.sin(p.lunge.a) * 25
      dz = Math.cos(p.lunge.a) * 25
      if ((p.lunge.t -= dt) <= 0) p.lunge = null
    }
    if (p.grounded) {
      p.triple = s.triple
      p.gale = 2.6
    }
    // An iron fan opens into a wing; the tengu's own fan even climbs.
    if (s.arm === 'fan' && input.hold && !p.grounded && !p.climbing && p.vy < 1.5 && !p.dash) {
      if (s.uid === 5 && p.gale > 0) {
        p.gale -= dt
        p.vy = Math.min(3.4, Math.max(p.vy, -3) + 62 * dt)
      } else p.vy = Math.max(p.vy, -2.1)
      p.gliding = 0.12
    } else p.gliding = Math.max(0, (p.gliding || 0) - dt)
    const before = p.vy
    if (moveBody(this.land, p, dt, dx, dz, input.jump, true)) {
      this.emit('jump', p)
      if (!p.doubleReady && p.triple) {
        p.triple = false
        p.doubleReady = true
      }
    }
    // Neither side leaves the ring before the duel is settled.
    if (w.duel?.on)
      for (const q of [p, ...enemies]) {
        const ex = q.x - w.duel.x, ez = q.z - w.duel.z, r = Math.hypot(ex, ez), max = w.duel.r - 0.6
        if (r <= max) continue
        q.x = w.duel.x + (ex / r) * max
        q.z = w.duel.z + (ez / r) * max
        if (q === p && w.time - (this.ringMsg ?? -9) > 1.4) {
          this.ringMsg = w.time
          this.emit('ward', p)
        }
      }
    // Wind-Geyser updraft launch streams across cliff faces!
    const geysers = this.land.geysers
    if (geysers?.length) {
      for (const gy of geysers) {
        if (
          Math.hypot(p.x - gy.x, p.z - gy.z) < 5.2 &&
          p.y >= gy.y - 0.35 &&
          p.y < gy.y + 18 &&
          p.vy < gy.lift * 0.85 &&
          !this.land.get(p.x, p.y + 1.8, p.z)
        ) {
          p.vy = gy.lift
          p.grounded = false
          p.doubleReady = true
          this.emit('dash', p)
        }
      }
    }
    if (p.grounded) p.mineExit = false
    if (before < -13 && p.grounded) {
      if (input.down) p.dig = Math.max(p.dig, 0.44)
      this.emit('land', p, 2.9)
      for (const e of enemies) if (dist(p, e) < 3.2) this.hurt(e, s.atk * 1.35, false, true)
      this.crush(p, 2.4)
    }
    p.walk = +(moving || p.boreTime > 0)
    const botLimit = (this.land.bottom ?? BOTTOM) - 1.5
    if (p.y < botLimit && !w.crypt) this.surface()
    if (w.through) return 'descend'
    this.delve.update(dt)
    // Activate waystone shrines along the multi-kilometer trek (also unlocks map Fast-Travel!).
    const cps = this.land.checkpoints
    if (cps?.length) {
      w.lit ??= []
      for (let i = 0; i < cps.length; i++) {
        if (w.lit.includes(i)) continue
        const cp = cps[i]
        if (Math.hypot(p.x - cp.x, p.z - cp.z) < 16 && Math.abs(p.y - (cp.y ?? p.y)) < 22) {
          w.lit.push(i)
          w.checkpoint = { x: cp.x, y: cp.y ?? p.y, z: cp.z }
          reveal(w, this.land, cp.x, cp.z, 900)
          p.hp = this.s.hp
          p.pills = Math.max(p.pills, pillCap(p) - 1)
          this.level(16 + 4 * w.d)
          this.emit('waystone', cp)
        }
      }
    }
    // If the shrine is undermined it settles together with the loot.
    if (w.gate && !this.land.get(w.gate.x, w.gate.y - 0.09, w.gate.z)) {
      const h = this.land.surface(w.gate.x, w.gate.z, w.gate.y + 0.02)
      if (h > (this.land.bottom ?? BOTTOM)) w.gate.y = Math.max(h, w.gate.y - dt * 14)
      else if (w.open) {
        const safe = this.land.surface(p.x, p.z)
        if (safe > (this.land.bottom ?? BOTTOM)) Object.assign(w.gate, { x: p.x, z: p.z, y: safe })
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const q = drops[i]
      if (Math.hypot(p.x - q.x, p.z - q.z) > 120) continue
      if (!this.land.get(q.x, q.y - 0.1, q.z)) {
        const ground = this.land.surface(q.x, q.z, q.y)
        if (ground > (this.land.bottom ?? BOTTOM)) q.y = Math.max(ground, q.y - dt * 10)
      }
      if (dist(p, q) > (q.kind === 'jade' || q.kind === 'arm' ? 2.4 : 1.75) || !clear(this.land, p, q)) continue
      if (q.kind === 'potion' && p.hp >= s.hp && p.pills >= pillCap(p)) continue
      if (!this.take(q)) continue
      drops.splice(drops.indexOf(q), 1)
      if (w.drops !== drops) break
    }
    bombs(this, dt, input.bomb)
    direct(this, dt)
    for (const e of w.enemies) {
      if (e.kind !== 'boss' && Math.hypot(e.x - p.x, e.z - p.z) > (w.crypt ? 46 : 150)) continue
      this.foe(e, dt, true)
      if (e.girth) this.shoulder(e, dt)
    }
    glide(this, dt)
    strike(this, dt)
    for (const q of w.pots || []) if (q.lit > 0) q.lit -= dt
    if (w.pings) for (let i = w.pings.length - 1; i >= 0; i--) if ((w.pings[i].t -= dt) <= 0) w.pings.splice(i, 1)
    w.enemies = w.enemies.filter((e) => e.hp > 0 || e.flight)
    this.race(dt)
    // Places are checked a few times a second; nobody notices the difference.
    if ((w.tick = (w.tick || 0) - dt) <= 0) {
      w.tick = 0.2
      this.look()
      if (!w.crypt && this.land.sites && w.sites) {
        if (!w.duel?.on) {
          posts(this)
          packs(this, 0.2)
        }
        lookout(this)
        reveal(w, this.land, p.x, p.z, 270)
        if (w.duel && !w.duel.on && Math.hypot(p.x - w.duel.x, p.z - w.duel.z) < 14 && Math.abs(p.y - w.duel.y) < 12) this.descend()
      }
    }
    if (p.hp <= 0) return 'dead'
    if (p.choices.length) return 'choice'
    if (w.open && w.gate && dist(p, w.gate) < 3.8) return 'descend'
  }
}
