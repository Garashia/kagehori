// World coordinates are in metres. Tiles are 2 m wide, with (0,0) in the centre.
export const N = 21,
  R = 10,
  yaw = 0.47,
  TAU = Math.PI * 2
export const idx = (x, z) => Math.round(x / 2) + R + (Math.round(z / 2) + R) * N
export const loc = (i) => ({ x: ((i % N) - R) * 2, z: (Math.floor(i / N) - R) * 2 })
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const zones = ['翡翠の洞窟', '紅蓮の坑道', '紫電の霊廟', '氷晶の深淵']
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
function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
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
  const rand = random(seed),
    tiles = [],
    boss = d % 3 === 0
  // Make the geology and chambers first. Goals are selected from the resulting clearings.
  for (let i = 0; i < N * N; i++) {
    const { x, z } = loc(i),
      r = rand(),
      rim = Math.abs(x) == 20 || Math.abs(z) == 20
    tiles.push(rim ? 5 : r < 0.1 ? 2 : r < 0.21 ? 3 : r < 0.26 ? 4 : 1)
  }
  const carve = (x, z) => {
    if (Math.abs(x) < 20 && Math.abs(z) < 20) tiles[idx(x, z)] = 0
  }
  const room = (x, z, n) => {
    for (let u = -n; u <= n; u++)
      for (let v = -n; v <= n; v++) if (u * u + v * v <= n * n + 1) carve(x + u * 2, z + v * 2)
  }
  for (let k = 0; k < 12; k++) {
    let x = Math.floor(rand() * 15 - 7) * 2,
      z = Math.floor(rand() * 15 - 7) * 2
    room(x, z, (k % 2) + 1)
    for (let j = 0; j < 9; j++) {
      if (rand() < 0.5) x += rand() < 0.5 ? 2 : -2
      else z += rand() < 0.5 ? 2 : -2
      carve(x, z)
    }
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      room(x * (10 + Math.floor(rand() * 3) * 2), z * (10 + Math.floor(rand() * 3) * 2), 1)
  room(0, 0, boss ? 4 : 2)
  const gate = { x: 0, z: boss ? -8 : -4 }
  if (d === 1) {
    for (let z = -4; z <= 4; z++)
      for (let x = -4; x <= 4; x++) {
        const m = [
          '110031201',
          '032000012',
          '110000003',
          '001000110',
          '000000000',
          '310000001',
          '012100310',
          '100001001',
          '320110130',
        ]
        tiles[idx(x * 2, z * 2)] = +m[z + 4][x + 4]
      }
  }
  const taken = [{ x: 0, z: 0 }, gate],
    free = shuffle(
      tiles.flatMap((v, i) => (v ? [] : [loc(i)])),
      rand,
    )
  function take(q) {
    taken.push(q)
    tiles[idx(q.x, q.z)] = 0
    return q
  }
  const choose = (min, pred = () => true) =>
    free.find((q) => pred(q) && taken.every((v) => dist(q, v) >= min))
  const drops = [],
    enemies = []
  function put(kind, q) {
    if (q) drops.push({ ...take(q), kind })
  }
  if (!boss) {
    for (const [a, b] of [
      [1, -1],
      [-1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const f = (q) => q.x * a >= 8 && q.z * b >= 8
      put(
        'jade',
        d === 1 && a === 1 && b === -1 ? { x: 6, z: -4 } : choose(4, f) || { x: 12 * a, z: 12 * b },
      )
    }
  }
  for (let k = 0; k < 4; k++)
    put('chest', k === 0 && d === 1 ? { x: -6, z: 0 } : choose(5, (q) => Math.hypot(q.x, q.z) > 7))
  for (let i = 0; i < 4; i++)
    put(
      'potion',
      choose(4, (q) => Math.hypot(q.x, q.z) > 9),
    )
  function spawn(kind, q, elite = false) {
    if (!q) return
    const scale = 1 + pressure(d) * (kind === 'boss' ? 4 : 1.15)
    const hp = Math.round(
      { bat: 23, mushroom: 38, oni: 45, boss: 310 }[kind] *
        (1 + (d - 1) * 0.28) *
        (elite ? 1.85 : 1) *
        scale,
    )
    enemies.push({
      ...take(q),
      kind,
      elite,
      hp,
      max: hp,
      cd: rand() * 0.7 + 0.3,
      wind: 0,
      ang: yaw + rand() - 0.5,
      stun: 0,
    })
  }
  if (boss) spawn('boss', { x: 0, z: -5.6 })
  if (d === 1) {
    spawn('oni', { x: 4, z: 0 })
    spawn('bat', { x: -4, z: 4 })
    spawn('mushroom', { x: 6, z: 4 })
  }
  for (let i = 0; i < Math.min(32, d + 18); i++) {
    const q = choose(3.5, (v) => Math.hypot(v.x, v.z) > 9)
    spawn(
      ['oni', 'bat', 'mushroom', 'oni'][Math.floor(rand() * 4)],
      q,
      d > 1 && rand() < 0.15 + 0.15 * pressure(d),
    )
  }
  Object.assign(p, {
    x: 0,
    z: 0,
    ang: yaw + 0.45,
    dash: 0,
    inv: 1,
    cool: 0,
    cd: 0,
    hit: 0,
    combo: 0,
    swing: 0,
    dig: 0,
  })
  return {
    version: 1,
    p,
    d,
    seed,
    tiles,
    gate,
    drops,
    enemies,
    jade: 0,
    boss,
    open: false,
    shots: [],
    time: 0,
  }
}
export class Run {
  constructor(world, emit) {
    this.w = world
    this.emit = emit
    this.refresh()
    this.pathTimer = 0
    this.flow = new Int16Array(N * N)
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
  dig(i) {
    const { p, tiles, enemies } = this.w,
      k = tiles[i]
    if (!k || k === 5) return
    const q = loc(i)
    tiles[i] = 0
    p.dug++
    this.pathTimer = 0
    this.emit('dig', q, k, i)
    this.energy(10 + p.arts[1] * 6 + (k === 3 ? 30 : 0))
    if (k === 2) {
      p.gold += 10
      this.emit('coin', q, 10)
    }
    if (k === 3) this.heal(5)
    if (k === 4 || this.s.mod[3]) {
      this.emit('blast', q)
      for (const e of enemies)
        if (dist(q, e) < 4.8) this.hurt(e, this.s.atk * ((k === 4 ? 3 : 0) + this.s.mod[3] * 0.7))
      if (k === 4) for (const j of [i - 1, i + 1, i - N, i + N]) this.dig(j)
    }
  }
  move(q, dx, dz, canDig = false) {
    const { tiles, p } = this.w
    // Slide along a wall when one component of a diagonal is blocked.
    for (const [axis, v] of Math.abs(dx) > Math.abs(dz)
      ? [
          ['x', dx],
          ['z', dz],
        ]
      : [
          ['z', dz],
          ['x', dx],
        ]) {
      if (Math.abs(v) < 0.00001) continue
      const edge = q[axis] + v + Math.sign(v) * 0.36,
        i = axis === 'x' ? idx(edge, q.z) : idx(q.x, edge)
      if (tiles[i] && canDig && (p.dig <= 0 || p.dash > 0) && tiles[i] !== 5) {
        this.dig(i)
        p.dig = 0.17
        p.swing = Math.max(p.swing, 0.14)
      }
      if (!tiles[i] || (q.kind === 'bat' && tiles[i] !== 5)) q[axis] += v
    }
  }
  slash() {
    const { p, enemies, tiles } = this.w,
      { range, delay, atk, crit, mod } = this.s
    const target = enemies
      .filter((e) => e.hp > 0 && dist(p, e) < range + 0.45)
      .sort((a, b) => dist(p, a) - dist(p, b))[0]
    if (target) p.ang = Math.atan2(target.x - p.x, target.z - p.z)
    p.combo = (p.combo % 3) + 1
    p.cd = delay * (p.combo === 3 ? 1.32 : 1)
    p.swing = 0.235
    const spin = p.combo === 3,
      sx = Math.sin(p.ang),
      sz = Math.cos(p.ang)
    this.emit('slash', p, spin, range)
    for (let j = 0; j < 4; j++) {
      const a = p.ang + (j * Math.PI) / 2,
        i = idx(p.x + Math.sin(a) * 1.48, p.z + Math.cos(a) * 1.48)
      if (tiles[i]) this.dig(i)
      if (!spin) break
    }
    let hits = 0
    for (const e of enemies) {
      const d = dist(p, e)
      if (
        e.hp <= 0 ||
        d > range + (spin ? 0.8 : 0.12) ||
        (!spin && (e.x - p.x) * sx + (e.z - p.z) * sz < -0.22 * d)
      )
        continue
      hits++
      this.hurt(e, atk * (spin ? 1.68 : 1), Math.random() < crit)
      if (spin && e.kind !== 'boss') {
        e.stun = 0.34
        e.wind = 0
        this.move(e, (e.x - p.x) * 0.23, (e.z - p.z) * 0.23)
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
  updateFlow() {
    const { p, tiles } = this.w,
      queue = [idx(p.x, p.z)],
      flow = this.flow
    flow.fill(999)
    flow[queue[0]] = 0
    for (let j = 0; j < queue.length; j++) {
      const i = queue[j]
      for (const n of [i - 1, i + 1, i - N, i + N])
        if (!tiles[n] && flow[n] === 999) {
          flow[n] = flow[i] + 1
          queue.push(n)
        }
    }
    this.pathTimer = 0.19
  }
  foe(e, dt) {
    const { p, enemies } = this.w,
      d = dist(p, e),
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
    if (e.hp <= 0 || e.stun > 0 || (d > 16 && !boss)) return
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
          if (d < e.radius) this.damage((boss ? 24 : bat ? 8 : 12) * (e.elite ? 1.4 : 1))
          if (boss) this.bossSmash(e)
        }
      }
      return
    }
    let target = p
    if (!bat) {
      const i = idx(e.x, e.z),
        flow = this.flow
      if (!boss && flow[i] > 7) return
      if (flow[i] > 1 && flow[i] < 999) {
        const n = [i - 1, i + 1, i - N, i + N].find((j) => flow[j] < flow[i])
        if (n != null) target = loc(n)
      }
      if (boss && flow[i] === 999 && e.cd <= 0) {
        this.dig(idx(e.x + ((p.x - e.x) * 1.6) / d, e.z + ((p.z - e.z) * 1.6) / d))
        e.cd = 0.36
      }
    } else if (d > 10) return
    e.ang = Math.atan2(target.x - e.x, target.z - e.z)
    if (d < (boss ? (advanced ? 3.7 : 3.1) : ranged ? 7 : elite ? 1.95 : 1.62) && e.cd <= 0) {
      e.ang = Math.atan2(p.x - e.x, p.z - e.z)
      e.duration = e.wind = boss ? 0.85 : ranged ? 0.57 : 0.48
      e.radius = boss ? (rage ? 4.45 : 3.95) : ranged ? 0.84 : elite ? 2.4 : 2.04
      return
    }
    if (d > (boss ? 1.9 : ranged ? 4.4 : 1.05)) {
      const s =
        (boss ? 2.55 + pressure(this.w.d) : bat ? 2.42 : ranged ? 1.32 : 1.9) * (e.elite ? 1.2 : 1) * dt
      let dx = Math.sin(e.ang),
        dz = Math.cos(e.ang)
      for (const b of enemies)
        if (b !== e && dist(e, b) < 1.16) {
          dx += (e.x - b.x) * 0.82
          dz += (e.z - b.z) * 0.82
        }
      this.move(e, dx * s, dz * s)
      e.walk = 1
    }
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
      p.dir = p.ang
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
      for (let i = 0; i < w.tiles.length; i++) if (w.tiles[i] && dist(p, loc(i)) < 3.25) this.dig(i)
    }
    if (p.dash) {
      this.move(p, Math.sin(p.dir) * dt * 26, Math.cos(p.dir) * dt * 26, true)
      for (const e of enemies)
        if (!e.tag && dist(e, p) < 1.6) {
          e.tag = true
          this.hurt(e, s.atk * 1.6)
        }
    } else {
      if (moving) this.move(p, input.x * dt * 5.55, input.z * dt * 5.55, true)
      if (input.attack && !p.cd) {
        this.slash()
        p.chain = 0.94
      }
    }
    p.walk = +moving
    for (let i = drops.length - 1; i >= 0; i--) {
      const q = drops[i]
      if (dist(p, q) > 1.4 || (q.kind === 'potion' && p.hp >= this.s.hp)) continue
      drops.splice(i, 1)
      this.emit('take', q)
      if (q.kind === 'jade') {
        w.jade++
        this.level(18)
        if (w.jade === 3) this.open()
      }
      if (q.kind === 'potion') this.heal(this.s.hp * 0.36)
      if (q.kind === 'chest') {
        p.gold += 15
        this.loot(Math.random() < 0.25 ? 3 : 2)
      }
    }
    this.pathTimer -= dt
    if (this.pathTimer <= 0) this.updateFlow()
    for (const e of enemies) this.foe(e, dt)
    for (let j = shots.length - 1; j >= 0; j--) {
      const q = shots[j]
      q.life -= dt
      q.x += q.vx * dt
      q.z += q.vz * dt
      if (w.tiles[idx(q.x, q.z)] || q.life <= 0) {
        shots.splice(j, 1)
        continue
      }
      if (q.friendly) {
        const e = enemies.find((e) => e.hp > 0 && dist(e, q) < 0.78)
        if (e) {
          this.hurt(e, q.power)
          shots.splice(j, 1)
        }
      } else if (dist(p, q) < 0.62) {
        this.damage(q.power)
        shots.splice(j, 1)
      }
    }
    w.enemies = enemies.filter((e) => e.hp > 0)
    if (p.hp <= 0) return 'dead'
    if (p.choices.length) return 'choice'
    if (w.open && dist(p, w.gate) < 1.3) return 'descend'
  }
}
