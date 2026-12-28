import { bombs } from './bomb.js?v=6.1.0'
import { direct, visible, cancel, reach, safeShot } from './encounter.js?v=6.1.0'
import { generate, attach, BOTTOM, TOP, HALF_X, HALF_Z, resetBody } from './world.js?v=6.1.0'
import { moveBody, ray, clear } from './motion.js?v=6.1.0'
export const TAU = Math.PI * 2
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const zones = ['緋雲の採石郷', '翠玉の空中城郭', '紫晶の星環遺跡', '白磁の群青宮']
export const zone = (d) => (Math.max(1, d | 0) - 1) % zones.length
export const slots = ['刀', '忍装束', '護符']
export const grades = ['並', '上質', '希少', '伝説'],
  hues = ['#dfd6c1', '#72e5da', '#d4a0ff', '#ffc051']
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
export const names = { oni: '赤鬼', bat: '夜叉蝙蝠', mushroom: '毒茸', boss: '獄門将軍' }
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
export function roll(depth, minGrade = 0, slot = Math.floor(Math.random() * 3)) {
  const r = Math.random(),
    grade = Math.max(minGrade, r < 0.055 ? 3 : r < 0.25 ? 2 : r < 0.62 ? 1 : 0)
  const type = pick(
    [
      ['打刀', '小太刀', '野太刀', '忍刀'],
      ['鎖帷子', '黒羽織', '陣羽織', '忍装束'],
      ['数珠', '勾玉', '鏡', '護符'],
    ][slot],
  )
  const mods = shuffle(traits.map((_, i) => i)).slice(0, grade === 3 ? 2 : grade >= 1 ? 1 : 0)
  return {
    slot,
    grade,
    mods,
    depth,
    plus: 0,
    name: (mods.length ? traits[mods[0]][0] + 'の' : '無銘の') + type,
    power: Math.round((5 + depth * 1.42) * (1 + 0.26 * grade + Math.random() * 0.35) * [1, 3.5, 2][slot]),
  }
}
export function stats(p) {
  const mod = traits.map(() => 0),
    a = p.arts
  p.equip.forEach((it) => it?.mods.forEach((i) => mod[i]++))
  const base = 10 + p.level * 2.3 + (p.equip[0] ? value(p.equip[0]) : 0)
  return {
    hp: 96 + p.level * 4 + a[2] * 25 + (p.equip[1] ? value(p.equip[1]) : 0),
    atk: Math.round(base * (1 + mastery(a[0]) * 0.2)),
    spell: Math.round((base * 2.7 + (p.equip[2] ? value(p.equip[2]) : 0)) * (1 + mastery(a[4]) * 0.35)),
    cost: 60 - mod[8] * 10,
    crit: Math.min(0.95, 0.09 + a[5] * 0.08 + 0.12 * mod[4]),
    range: 2.75 + a[6] * 0.35,
    delay: 0.32 / (1 + a[3] * 0.15),
    dash: 2.3 * 0.75 ** mod[2],
    mod,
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
    equip: [{ slot: 0, grade: 0, mods: [], depth: 1, plus: 0, power: 5, name: '旅立ちの刀' }, null, null],
    bag: [],
    choices: [],
  }
  return floor(p, 1, seed)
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

export class Run {
  constructor(world, emit = () => {}) {
    this.w = world
    this.emit = emit
    this.land = attach(world)
    this.attacker = null
    this.tunnelY = null
    this.refresh()
  }
  refresh() {
    this.s = stats(this.w.p)
    this.w.p.hp = Math.min(this.s.hp, this.w.p.hp)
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
  loot(min = 0) {
    const p = this.w.p,
      it = roll(this.w.d, min)
    if (!p.equip[it.slot]) {
      p.equip[it.slot] = it
      this.refresh()
      if (it.slot === 1) this.heal(value(it))
      this.emit('loot', p, '装備　' + it.name, hues[it.grade])
    } else if (p.bag.length < 24 || it.grade === 3) {
      p.bag.unshift(it)
      this.emit('loot', p, '入手　' + it.name, hues[it.grade])
    } else {
      p.gold += sell(it)
      this.emit('loot', p, '袋が満杯　換金 +' + sell(it), '#ffcc71')
    }
  }
  hurt(e, dmg, crit = false) {
    if (e.hp <= 0) return
    const { p, d } = this.w
    dmg = Math.max(1, Math.round(dmg * (crit ? 2 : 1)))
    e.hp -= dmg
    e.flash = 0.12
    this.emit('hit', e, dmg, crit)
    if (e.hp > 0) return
    const boss = e.kind === 'boss'
    p.kills++
    p.gold += boss ? 60 : e.elite ? 18 : 3 + Math.floor(Math.random() * 4)
    this.heal(this.s.mod[1] * this.s.hp * 0.06 + p.arts[7] * 4)
    this.emit('kill', e)
    this.level(boss ? 60 : e.elite ? 27 : 15)
    if (boss || e.elite || Math.random() < 0.33 || p.kills === 1)
      this.loot(boss ? 3 : e.elite || p.kills === 1 ? 2 : 0)
    if (boss) this.open()
  }
  damage(power) {
    const { p, d } = this.w
    if (p.inv > 0 || p.hp <= 0) return
    const n = Math.round(
      power * (1 + (d - 1) * 0.105 + Math.max(0, d - 3) * 0.14) * (1 - this.s.mod[7] * 0.12),
    )
    p.hp = Math.max(0, p.hp - n)
    p.inv = 0.68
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
  breakRock(a, b, r, strength = 1, floor = (this.land.bottom ?? BOTTOM) - 5, special = false) {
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
      const mark = land.cut(u, v, size, j ? 3 : strength, j ? (land.bottom ?? BOTTOM) - 5 : floor)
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
      p.gold += n
      this.emit('coin', p, n)
    }
    if (wave.length > 1) this.emit('text', a, '火脈連鎖 ×' + (wave.length - 1), '#ffac59')
    if (w.d % 3 !== 0 && volume > 1 && this.depth() > 1 && Math.random() < 0.04) this.loot(1)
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
      base = (this.land.bottom ?? BOTTOM) - 5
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
    return !this.ascent && this.w.p.hp > 0 && !this.w.through && depth >= 0.5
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
    return ascent ? { ...w, p: { ...w.p, ...ascent.to, grounded: true } } : w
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
    Object.assign(this.w, { yaw: aimYaw, pitch: 0.22, through: false, diving: false })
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
    if (e.kind === 'boss' || e.flight) return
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
      if (q || enemy) this.hurt(e, this.s.atk * 0.88)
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
    const { p, enemies } = this.w,
      { range, delay, atk, crit, mod } = this.s
    const target = enemies
      .filter((e) => e.hp > 0 && dist(p, e) < range + 0.45 && visible(this, e))
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (target) p.ang = Math.atan2(target.x - p.x, target.z - p.z)
    p.combo = (p.combo % 3) + 1
    p.cd = delay * (p.combo === 3 ? 1.32 : 1)
    p.swing = p.strike = 0.235
    const spin = p.combo === 3,
      sx = Math.sin(p.ang),
      sz = Math.cos(p.ang)
    this.emit('slash', p, spin, range)
    if (p.shards > 0) this.throwStone()
    let hits = 0
    for (const e of enemies) {
      const d = dist(p, e)
      if (
        e.hp <= 0 ||
        d > range + (spin ? 0.8 : 0.12) ||
        (!spin && (e.x - p.x) * sx + (e.z - p.z) * sz < -0.22 * d) ||
        !clear(this.land, p, e)
      )
        continue
      hits++
      this.hurt(e, atk * (spin ? 1.68 : 1), Math.random() < crit)
      if ((spin || e.hp <= 0) && e.kind !== 'boss') {
        e.stun = 0.34
        e.wind = 0
        this.launch(e, p, 19)
      }
      if (mod[0]) {
        const b = enemies.find((a) => a !== e && a.hp > 0 && dist(e, a) < 5.5)
        if (b) {
          this.hurt(b, atk * 0.6 * mod[0])
          this.emit('link', e, b)
        }
      }
    }
    if (spin && mod[6]) for (let j = 0; j < 8; j++) this.shoot(p, (j * TAU) / 8, true, atk * 0.85 * mod[6])
    this.energy(hits * 5)
  }
  shoot(q, a, friendly, power, speed = friendly ? 11 : 5.4) {
    this.w.shots.push({
      x: q.x,
      y: q.y + 0.77,
      vy:
        !friendly && q.kind === 'mushroom'
          ? clamp(((this.w.p.y - q.y) * speed) / Math.max(1, dist(q, this.w.p)), -4, 4)
          : 0,
      z: q.z,
      vx: Math.sin(a) * speed,
      vz: Math.cos(a) * speed,
      friendly,
      origin: friendly ? undefined : { x: q.x, y: q.y, z: q.z, kind: q.kind },
      power,
      life: 2.4,
    })
  }
  // Store follow-up volleys on the enemy, so pause, death and save/resume stay in sync.
  volley(e, pattern, angle, second = false) {
    if (pattern === 2) {
      for (let i = -3; i <= 3; i++) this.shoot(e, angle + (i + (second ? 0.5 : 0)) * 0.24, false, 12, 7)
      return
    }
    const n = [8, 10, 0, 16][pattern]
    for (let i = 0; i < n; i++) {
      const speed = pattern === 3 ? (i % 2 ? 3.6 : 7) : 5.4
      this.shoot(e, angle + ((i + (second ? 0.5 : 0)) * TAU) / n, false, 12, speed)
    }
  }
  bossSmash(e) {
    if (this.w.d === 3) {
      for (let i = 0; i < 10; i++) this.shoot(e, e.ang + (TAU * i) / 10, false, 12)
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
    if (this.w.open) return
    this.w.open = true
    this.emit('gate', this.w.gate)
  }

  foe(e, dt, prepared = false) {
    if (e.flight) {
      this.fly(e, dt)
      return
    }
    const { p, enemies } = this.w,
      d = dist(e, p),
      boss = e.kind === 'boss',
      bat = e.kind === 'bat',
      ranged = e.kind === 'mushroom'
    const advanced = this.w.d > 3,
      elite = e.elite && advanced,
      rage = boss && advanced && e.hp < e.max * 0.5
    e.cd -= dt
    e.stun -= dt
    e.flash = Math.max(0, (e.flash || 0) - dt)
    e.walk = 0
    if (e.hp <= 0) return
    let dx = 0,
      dz = 0,
      jump = false
    if (!prepared) {
      e.front = d < (boss ? 22 : bat ? 12 : 10) && visible(this, e)
      if (!e.front) cancel(e)
    }
    const view = e.front
    e.alert = view ? 1 : 0
    if (e.stun <= 0 && view && e.advance !== false) {
      if (e.echo && (e.echo.delay -= dt) <= 0) {
        this.volley(e, e.echo.pattern, e.echo.angle, true)
        e.echo = null
      }
      if (e.wind > 0) {
        e.wind -= dt
        if (e.wind <= 0) {
          e.wind = 0
          this.w.rest = boss ? 0.46 : ranged ? 0.84 : 0.4
          e.cd = boss ? (rage ? 0.72 : 1.14) : ranged ? 1.78 : elite ? 0.82 : 1
          if (ranged) {
            this.shoot(e, e.ang, false, e.elite ? 16 : 11)
            if (elite) for (const side of [-1, 1]) this.shoot(e, e.ang + side * 0.34, false, 16)
          } else {
            this.emit('smash', e, e.radius)
            if (view && d < e.radius && Math.abs(p.y - e.y) < 1.5)
              this.damage((boss ? 24 : bat ? 8 : 12) * (e.elite ? 1.4 : 1))
            if (boss) {
              this.bossSmash(e)
            }
          }
        }
      } else {
        e.ang = Math.atan2(p.x - e.x, p.z - e.z)
        if (this.attacker === e && d < reach(this.w, e) && e.cd <= 0) {
          e.duration = e.wind = boss ? 0.96 : ranged ? 0.8 : 0.68
          e.queue = 0
          this.emit('warn', e)
          e.radius = boss ? (rage ? 4.45 : 3.95) : ranged ? 0.84 : elite ? 2.45 : 2.08
        } else if (d > (boss ? 2.35 : ranged ? 5.45 : 1.38)) {
          const speed =
            (boss ? 2.6 + pressure(this.w.d) : bat ? 2.9 : ranged ? 1.5 : 2.1) * (e.elite ? 1.18 : 1)
          dx = Math.sin(e.ang) * speed
          dz = Math.cos(e.ang) * speed
          for (const b of enemies)
            if (b !== e && dist(e, b) < 1.13) {
              dx += (e.x - b.x) * 1.25
              dz += (e.z - b.z) * 1.25
            }
          jump = !bat && e.grounded && p.y > e.y + 1.05 && p.y < e.y + 3
          e.walk = 1
        }
      }
    } else e.wind = 0
    // The general can see across the ravine. Probe beyond the front of
    // his stance so he can pursue on stairs without chasing into a shaft.
    // Excavating the ground beneath him still lets gravity take over.
    if (boss && (dx || dz)) {
      const gx = this.w.gate?.x ?? 0,
        gz = this.w.gate?.z ?? -45
      if (Math.hypot(e.x + dx * 0.1 - gx, e.z + dz * 0.1 - gz) > 28) {
        const radial = (e.x - gx) * dx + (e.z - gz) * dz
        if (radial > 0) {
          dx = dz = 0
          e.walk = 0
        }
      }
      const ahead = 0.9 / Math.max(0.1, Math.hypot(dx, dz))
      if (this.land.surface(e.x + dx * ahead, e.z + dz * ahead, e.y + 1) < e.y - 2.6) {
        dx = dz = 0
        jump = false
        e.walk = 0
      }
    }
    // Don't walk off a newly blasted ledge. Removing the ground directly
    // under a foe still sends it tumbling.
    if (!boss && !bat && e.grounded && (dx || dz)) {
      const step = 0.6 / Math.max(0.1, Math.hypot(dx, dz))
      if (this.land.surface(e.x + dx * step, e.z + dz * step, e.y + 1) < e.y - 1.65) {
        dx = dz = e.walk = 0
        jump = false
      }
    }
    if (bat && d < 13 && e.alert > 0 && e.advance)
      e.vy = clamp((p.y + 0.38 + Math.sin(this.w.time * 2) * 0.45 - e.y) * 3, -4, 4) + dt * 30
    moveBody(this.land, e, dt, dx, dz, jump)
    if (e.y < (this.land.bottom ?? BOTTOM) - 1) this.hurt(e, e.hp)
  }
  step(dt, input) {
    const w = this.w,
      { p, enemies, drops, shots } = w,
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
    for (const key of ['cd', 'inv', 'hit', 'dash', 'cool', 'dig', 'swing'])
      p[key] = Math.max(0, p[key] - dt)
    if ((p.chain = (p.chain || 0) - dt) <= 0) p.combo = 0
    const moving = Math.hypot(input.x, input.z) > 0.05
    if (moving && !p.dash) p.ang = Math.atan2(input.x, input.z)
    else if (input.dig && Number.isFinite(input.heading)) p.ang = input.heading
    if (!input.dig || input.tilt || input.down || input.up || input.jump || input.target)
      this.tunnelY = null
    // A rising spiral catches the walls of a freshly drilled shaft. Once
    // the head clears the surface it loses lift, so it can't fly over a level.
    const ascending = input.up || (input.dig && (input.tilt ?? 0) < -1.2)
    const surfH = this.land.macroInfo ? this.land.macroInfo(p.x, p.z).h : 0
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
    if (input.dash && !p.cool) {
      p.dash = 0.19
      p.inv = 0.38
      p.cool = s.dash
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
          this.hurt(e, s.spell, Math.random() < s.crit)
          if (e.kind !== 'boss' || w.d <= 3) {
            e.wind = 0
            e.stun = 0.6
          }
        }

      for (const e of enemies) if (dist(p, e) < 6.8) this.launch(e, p, 18)
    }
    // Gale-Run sprint (疾風走) for thrilling multi-kilometer travel while preserving crisp 6.1 m/s combat!
    const onRoad = this.land.macroInfo?.(p.x, p.z).mat === 7
    const wantSprint = !!(input.sprint && moving && !input.attack && !input.dig && !input.down && !input.up && !p.strike)
    p.sprint = wantSprint ? Math.min(1, (p.sprint || 0) + dt * 2.2) : Math.max(0, (p.sprint || 0) - dt * 5.0)
    const maxSpeed = 6.1 + p.sprint * (onRoad ? 62 : 46)
    let dx = input.x * maxSpeed,
      dz = input.z * maxSpeed
    if (p.dash) {
      dx = Math.sin(p.dir) * 23
      dz = Math.cos(p.dir) * 23
      p.vy = 0
      for (const e of enemies)
        if (!e.tag && dist(e, p) < 1.7) {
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
      if (input.attack && !p.cd) {
        this.slash()
        p.chain = 0.94
      }
    }
    const before = p.vy
    if (moveBody(this.land, p, dt, dx, dz, input.jump, true)) this.emit('jump', p)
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
      for (const e of enemies) if (dist(p, e) < 3.2) this.hurt(e, s.atk * 1.35)
    }
    p.walk = +(moving || p.boreTime > 0)
    const botLimit = (this.land.bottom ?? BOTTOM) - 1.5
    if (p.y < botLimit) {
      this.surface()
    }
    if (w.through) return 'descend'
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
          this.emit('waystone', cp)
        }
      }
    }
    // If the shrine is undermined it settles together with the loot.
    if (!this.land.get(w.gate.x, w.gate.y - 0.09, w.gate.z)) {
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
      if (dist(p, q) > (q.kind === 'jade' ? 2.4 : 1.75) || !clear(this.land, p, q) || (q.kind === 'potion' && p.hp >= this.s.hp))
        continue
      drops.splice(i, 1)
      this.emit('take', q)
      if (q.kind === 'jade') {
        w.jade++
        this.level(18)
        if (w.jade === 3) {
          this.loot(3)
          this.open()
        }
      }
      if (q.kind === 'potion') this.heal(this.s.hp * 0.36)
      if (q.kind === 'chest') {
        p.gold += 15
        this.loot(Math.random() < 0.25 ? 3 : 2)
      }
    }
    bombs(this, dt, input.bomb)
    direct(this, dt)
    for (const e of enemies) {
      if (e.kind !== 'boss' && Math.hypot(e.x - p.x, e.z - p.z) > 150) continue
      this.foe(e, dt, true)
    }
    for (let j = shots.length - 1; j >= 0; j--) {
      const q = shots[j]
      q.life -= dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      if (this.land.get(q.x, q.y, q.z) || q.life <= 0 || !safeShot(this, q)) {
        shots.splice(j, 1)
        continue
      }
      const contact = (e) =>
        Math.hypot(e.x - q.x, e.y + 0.75 - q.y, e.z - q.z) < (e.kind === 'boss' ? 1.15 : 0.81)
      if (q.friendly) {
        const e = enemies.find((e) => e.hp > 0 && contact(e))
        if (e) {
          this.hurt(e, q.power)
          shots.splice(j, 1)
        }
      } else if (contact(p)) {
        this.damage(q.power)
        shots.splice(j, 1)
      }
    }
    w.enemies = enemies.filter((e) => e.hp > 0 || e.flight)
    if (p.hp <= 0) return 'dead'
    if (p.choices.length) return 'choice'
    if (w.open && dist(p, w.gate) < 3.8) return 'descend'
  }
}
