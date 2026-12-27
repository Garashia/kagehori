import { generate, attach, BOTTOM } from './world.js?v=3'
import { moveBody, ray, clear } from './motion.js?v=3'
export const TAU = Math.PI * 2
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const zones = ['翡翠の空島', '紅葉の空島', '紫電の空島', '氷晶の空島']
export const zone = (d) => Math.floor((d - 1) / 3) % zones.length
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
export class Run {
  constructor(world, emit = () => {}) {
    this.w = world
    this.emit = emit
    this.land = attach(world)
    this.refresh()
  }
  refresh() {
    this.s = stats(this.w.p)
    this.w.p.hp = Math.min(this.s.hp, this.w.p.hp)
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
    p.hit = 0.18
    this.emit('hurt', p, n)
  }

  // Aim from the ninja's chest. Horizontal bores leave a walkable floor.
  aim(mode = 'dig', tilt) {
    const { p, yaw, pitch } = this.w
    // The centre can hang over a cliff while a corner of the foot still rests on it.
    if (mode === 'down' && p.grounded) {
      const y = Math.floor(p.y - 0.01)
      for (const x of [Math.floor(p.x), Math.floor(p.x - 0.3299999), Math.floor(p.x + 0.3299999)])
        for (const z of [Math.floor(p.z), Math.floor(p.z - 0.3299999), Math.floor(p.z + 0.3299999)])
          if (this.land.get(x, y, z)) return { x, y, z, vertical: true }
    }
    const ang = mode === 'dash' ? p.dir : Math.PI - yaw
    let angle =
      mode === 'down' ? Math.PI / 2 : mode === 'up' ? -Math.PI / 2 : mode === 'dash' ? 0 : (tilt ?? pitch)
    if (Math.abs(angle) < 0.205) angle = 0
    // A shallow look into a wall at the standard camera angle should cut a level gallery.
    if (
      mode === 'dig' &&
      angle > 0 &&
      angle <= 0.29 &&
      ray(this.land, p.x, p.y + 0.86, p.z, Math.sin(ang), 0, Math.cos(ang), 3.4)
    )
      angle = 0
    const range = mode === 'dash' ? 1.45 : angle < -0.7 ? 7.65 : 4.45
    const x = Math.sin(ang) * Math.cos(angle),
      z = Math.cos(ang) * Math.cos(angle)
    let q = ray(this.land, p.x, p.y + 0.86, p.z, x, -Math.sin(angle), z, range)
    if (!q && mode === 'dig' && angle >= 0 && angle < 0.6 && p.grounded) {
      q = ray(this.land, p.x, p.y + 0.86, p.z, x, -0.56, z, 3)
    }
    if (!q) return null
    return { ...q, flat: angle === 0 && q.y >= Math.floor(p.y), vertical: Math.abs(angle) > 1.22 }
  }
  carve(q, r = 1.58, ability = true) {
    if (!q) return 0
    const { p, enemies } = this.w,
      land = this.land
    const queue = [{ ...q, r }],
      seen = new Set()
    let count = 0,
      gold = 0,
      blue = 0,
      blast = 0
    for (let c = 0; c < queue.length; c++) {
      const { x, y, z, r, flat } = queue[c],
        n = Math.floor(r)
      for (let i = -n; i <= n; i++)
        for (let j = -n; j <= n; j++)
          for (let k = -n; k <= n; k++) {
            if (i * i + j * j + k * k > r * r || (flat && y + j < Math.floor(p.y))) continue
            const block = land.cut(x + i, y + j, z + k)
            if (!block) continue
            count++
            if (block === 2) gold++
            if (block === 3) blue++
            if (block === 4 && queue.length < 12) {
              queue.push({ x: x + i, y: y + j, z: z + k, r: 2.45 })
              blast++
            }
            if (count < 4 || (count % 13 === 0 && count <= 100))
              this.emit('dig', { x: x + i + 0.5, y: y + j + 0.5, z: z + k + 0.5 }, block)
          }
    }
    if (!count) return 0
    if (
      q.y <= p.y &&
      Math.hypot(q.x + 0.5 - p.x, q.z + 0.5 - p.z) < 2.4 &&
      land.surface(p.x, p.z, p.y - 0.05) < BOTTOM
    )
      p.mineExit = true
    p.dug += count
    if (ability) this.energy(5 + Math.min(5, count) + p.arts[1] * 6 + Math.min(30, blue * 7))
    if (gold) {
      p.gold += 2 * gold
      this.emit('coin', p, 2 * gold)
    }
    if (blue) this.heal(Math.min(8, 2 * blue))
    if (blast || this.s.mod[3]) {
      const sources = blast ? queue.slice(1) : [q]
      for (const a of sources) {
        const centre = { x: a.x + 0.5, y: a.y + 0.5, z: a.z + 0.5 }
        this.emit('blast', centre, 3.6)
        for (const e of enemies)
          if (!seen.has(e) && dist(e, centre) < 4.8) {
            this.hurt(e, this.s.atk * ((blast ? 3 : 0) + this.s.mod[3] * 0.7))
            seen.add(e)
          }
      }
    }
    return count
  }
  drill(mode, tilt, target) {
    const p = this.w.p
    const q = target || this.aim(mode, tilt)
    if (!q) return false
    if (dist(p, q) > 8.5) return false
    const count = this.carve(q, target ? 1.15 : mode === 'down' ? 1.8 : 1.7)
    if (count) {
      p.swing = 0.23
      p.dig = mode === 'down' ? 0.23 : 0.19
      if (mode !== 'down' && mode !== 'up')
        p.ang = target ? Math.atan2(q.x + 0.5 - p.x, q.z + 0.5 - p.z) : Math.PI - this.w.yaw
    }
    return count > 0
  }
  surface() {
    const { p } = this.w
    // Find safe remaining ground even when the original spawn was excavated.
    let best = null
    for (let k = 0; k < 28 && !best; k++)
      for (let i = -k; i <= k; i++)
        for (let j = -k; j <= k; j++) {
          const y = this.land.surface(i, 12 + j)
          if (y < 3 || best) continue
          best = { x: i + 0.5, y, z: 12 + j + 0.5 }
        }
    if (!best) {
      for (let z = -28; z < 28 && !best; z++)
        for (let x = -28; x < 28 && !best; x++) {
          const y = this.land.surface(x, z)
          if (y > BOTTOM) best = { x: x + 0.5, y, z: z + 0.5 }
        }
    }
    if (!best) {
      this.w.through = true
      return
    }
    Object.assign(p, best, {
      vx: 0,
      vy: 0,
      vz: 0,
      inv: 1.75,
      dash: 0,
      ang: Math.PI,
      grounded: true,
      stepLift: 0,
      wallKick: 0,
      mineExit: false,
      climbing: false,
      doubleReady: true,
      jumpBuffer: 0,
      coyote: 0,
    })
    this.w.yaw = 0
    this.w.pitch = 0.27
    this.w.through = false
    this.w.diving = false
    this.emit('return', p)
  }
  slash() {
    const { p, enemies } = this.w,
      { range, delay, atk, crit, mod } = this.s
    const target = enemies
      .filter((e) => e.hp > 0 && dist(p, e) < range + 0.45 && clear(this.land, p, e))
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (target) p.ang = Math.atan2(target.x - p.x, target.z - p.z)
    p.combo = (p.combo % 3) + 1
    p.cd = delay * (p.combo === 3 ? 1.32 : 1)
    p.swing = 0.235
    const spin = p.combo === 3,
      sx = Math.sin(p.ang),
      sz = Math.cos(p.ang)
    this.emit('slash', p, spin, range)
    let hits = 0
    for (const e of enemies) {
      const d = dist(p, e)
      if (
        e.hp <= 0 ||
        !clear(this.land, p, e) ||
        d > range + (spin ? 0.8 : 0.12) ||
        (!spin && (e.x - p.x) * sx + (e.z - p.z) * sz < -0.22 * d)
      )
        continue
      hits++
      this.hurt(e, atk * (spin ? 1.68 : 1), Math.random() < crit)
      if (spin && e.kind !== 'boss') {
        e.stun = 0.34
        e.wind = 0
        e.vy = 4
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

  foe(e, dt) {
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
    const view = d < (boss ? 22 : bat ? 12 : 10) && clear(this.land, e, p)
    if (view) e.alert = 2
    else e.alert = Math.max(0, (e.alert || 0) - dt)
    if (e.stun <= 0 && e.alert > 0) {
      if (e.echo && (e.echo.delay -= dt) <= 0) {
        this.volley(e, e.echo.pattern, e.echo.angle, true)
        e.echo = null
      }
      if (e.wind > 0) {
        e.wind -= dt
        if (e.wind <= 0) {
          e.cd = boss ? (rage ? 0.72 : 1.14) : ranged ? 1.78 : elite ? 0.82 : 1
          if (ranged) {
            this.shoot(e, e.ang, false, e.elite ? 16 : 11)
            if (elite) for (const side of [-1, 1]) this.shoot(e, e.ang + side * 0.34, false, 16)
          } else {
            this.emit('smash', e, e.radius)
            if (view && d < e.radius && Math.abs(p.y - e.y) < 1.5)
              this.damage((boss ? 24 : bat ? 8 : 12) * (e.elite ? 1.4 : 1))
            if (boss) this.bossSmash(e)
          }
        }
      } else {
        e.ang = Math.atan2(p.x - e.x, p.z - e.z)
        if (view && d < (boss ? 3.35 : ranged ? 8 : elite ? 2.05 : 1.66) && e.cd <= 0) {
          e.duration = e.wind = boss ? 0.85 : ranged ? 0.57 : 0.48
          e.radius = boss ? (rage ? 4.45 : 3.95) : ranged ? 0.84 : elite ? 2.45 : 2.08
        } else if (d > (boss ? 1.7 : ranged ? 4 : 1.03)) {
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
      const ahead = 0.86 / Math.hypot(dx, dz)
      if (this.land.surface(e.x + dx * ahead, e.z + dz * ahead, e.y + 1) < e.y - 2.5) {
        dx = dz = 0
        jump = false
        e.walk = 0
      }
    }
    if (bat && d < 13 && e.alert > 0)
      e.vy = clamp((p.y + 0.38 + Math.sin(this.w.time * 2) * 0.45 - e.y) * 3, -4, 4) + dt * 30
    moveBody(this.land, e, dt, dx, dz, jump)
    if (e.y < BOTTOM - 1) this.hurt(e, e.hp)
  }
  step(dt, input) {
    const w = this.w,
      { p, enemies, drops, shots } = w,
      s = this.s
    w.time += dt
    for (const key of ['cd', 'inv', 'hit', 'dash', 'cool', 'dig', 'swing'])
      p[key] = Math.max(0, p[key] - dt)
    if ((p.chain = (p.chain || 0) - dt) <= 0) p.combo = 0
    const moving = Math.hypot(input.x, input.z) > 0.05
    if (moving && !p.dash) p.ang = Math.atan2(input.x, input.z)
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

      const center = { x: Math.floor(p.x), y: Math.floor(p.y + 0.9), z: Math.floor(p.z) }
      this.carve(center, 2.7, false)
    }
    let dx = input.x * 6.1,
      dz = input.z * 6.1
    if (p.dash) {
      dx = Math.sin(p.dir) * 23
      dz = Math.cos(p.dir) * 23
      p.vy = 0
      this.carve(this.aim('dash'), 1.55)
      for (const e of enemies)
        if (!e.tag && dist(e, p) < 1.7) {
          e.tag = true
          this.hurt(e, s.atk * 1.6)
        }
    } else {
      if ((input.dig || input.down || input.up || input.target) && !p.dig) {
        const mode = input.down ? 'down' : input.up ? 'up' : 'dig'
        // Give the player time to see and explore each large cavern on landing.
        if (mode !== 'down' || p.vy >= -11) this.drill(mode, input.tilt, input.target)
      }
      if (input.attack && !p.cd) {
        this.slash()
        p.chain = 0.94
      }
    }
    const before = p.vy
    if (moveBody(this.land, p, dt, dx, dz, input.jump, true)) this.emit('jump', p)
    if (p.grounded) p.mineExit = false
    if (before < -13 && p.grounded) {
      if (input.down) p.dig = Math.max(p.dig, 0.44)
      this.emit('land', p, 2.9)
      for (const e of enemies) if (dist(p, e) < 3.2) this.hurt(e, s.atk * 1.35)
    }
    p.walk = +moving
    if (p.y < BOTTOM - 1) {
      if (Math.hypot(p.x, p.z) < 23 || p.mineExit) {
        w.through = true
        return 'descend'
      }
      this.surface()
    }
    if (w.through) return 'descend'
    for (let i = drops.length - 1; i >= 0; i--) {
      const q = drops[i]
      if (!this.land.get(q.x, q.y - 0.1, q.z) && q.kind !== 'jade') {
        const ground = this.land.surface(q.x, q.z, q.y)
        if (ground > BOTTOM) q.y = Math.max(ground, q.y - dt * 10)
      }
      if (dist(p, q) > 1.52 || !clear(this.land, p, q) || (q.kind === 'potion' && p.hp >= this.s.hp))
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
    for (const e of enemies) this.foe(e, dt)
    for (let j = shots.length - 1; j >= 0; j--) {
      const q = shots[j]
      q.life -= dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      if (this.land.get(q.x, q.y, q.z) || q.life <= 0) {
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
    w.enemies = enemies.filter((e) => e.hp > 0)
    if (p.hp <= 0) return 'dead'
    if (p.choices.length) return 'choice'
    if (w.open && dist(p, w.gate) < 1.55) return 'descend'
  }
}
