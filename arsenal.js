// Eight kinds of weapon, each with its own reach, rhythm and side effect on
// the terrain, and sixteen named arms that bend one rule apiece.
import { ray, clear } from './motion.js?v=7.0.0'
import { visible } from './encounter.js?v=7.0.0'
import { quake, burst } from './shots.js?v=7.0.0'

const TAU = Math.PI * 2
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

export const arms = {
  katana: {
    name: '刀', forms: ['打刀', '太刀', '小烏造り', '忍刀'], might: 1, pace: 1, reach: 0, steps: 3, speed: '普通',
    tip: '隙のない三段斬り。三段目で周囲を薙ぎ払い、敵を吹き飛ばす。',
  },
  twin: {
    name: '双刀', forms: ['双小太刀', '双牙刀', '蝶番刀'], might: 0.62, pace: 0.56, reach: -0.1, steps: 5, crit: 0.1, speed: 'とても速い',
    tip: '息もつかせぬ五連撃。会心が出やすく、忍気がすぐ貯まる。',
  },
  hammer: {
    name: '大槌', forms: ['掛矢', '鉄槌', '石割り槌'], might: 2.35, pace: 1.95, reach: 0.5, steps: 3, speed: 'とても遅い',
    tip: '重い一撃が鎧と岩壁を砕く。当たった敵はすべて吹き飛ぶ。',
  },
  chain: {
    name: '鎖鎌', forms: ['鎖鎌', '分銅鎖', '飛び鎌'], might: 1, pace: 1.2, reach: 4.6, steps: 3, speed: '普通',
    tip: '離れた敵を手元へ引き寄せる。空中で振ると崖に鉤が掛かり、体ごと飛べる。',
  },
  bow: {
    name: '弓', forms: ['半弓', '重籐の弓', '忍弓'], might: 0.95, pace: 1.3, reach: 0, sight: 34, steps: 3, speed: 'やや遅い',
    tip: '34m先の敵を射抜く。三射目は三本の矢を扇に放つ。',
  },
  lance: {
    name: '螺旋槍', forms: ['螺旋槍', '穿ち槍', '管槍'], might: 1.15, pace: 1.12, reach: 1.1, steps: 3, speed: '普通',
    tip: '踏み込んで一直線に貫く。前に岩壁があれば、そのまま掘り抜いて進む。',
  },
  fan: {
    name: '鉄扇', forms: ['鉄扇', '軍配', '舞扇'], might: 0.78, pace: 1.05, reach: 2.6, steps: 3, speed: '普通',
    tip: '突風で敵を押し返し、敵弾も跳ね返す。空中で「跳ぶ」を押し続けると滑空する。',
  },
  cannon: {
    name: '焙烙筒', forms: ['焙烙筒', '抱え大筒', '国崩し'], might: 1.9, pace: 2.9, reach: 0, sight: 30, steps: 1, speed: '最も遅い',
    tip: '着弾すると爆ぜる砲弾。敵も壁もまとめて吹き飛ばす。',
  },
}
export const armIds = Object.keys(arms)

// realm: the labyrinths of that realm hold it. mods index core.js traits.
export const uniques = [
  { arm: 'katana', name: '雷切', mark: '雷', mods: [0, 4], gift: '斬るたびに稲妻が走り、近くの敵3体まで焼く', lore: '落雷を斬ったという一振り。鞘の中でまだ鳴っている。' },
  { arm: 'hammer', name: '山崩し', mark: '崩', mods: [10, 7], gift: '三段目で大地が裂け、岩の牙が12m先まで走る', lore: '大段丘の最初の一段は、この槌が作ったと伝わる。' },
  { arm: 'bow', name: '八咫烏', mark: '烏', mods: [4, 2], gift: '矢が三羽の烏となり、敵を追いかける', lore: '射手は狙わない。烏のほうが獲物を選ぶ。' },
  { arm: 'lance', name: '地龍牙', mark: '龍', mods: [9, 10], gift: '突進が2倍伸びる。岩を貫くたび攻撃+8%（最大+64%）', lore: '地脈を泳ぐ龍が落とした牙。掘るほどに熱を帯びる。' },
  { arm: 'twin', name: '朧双月', mark: '朧', mods: [2, 1], gift: '影走りの跡に分身が残り、一拍おいて回り斬る', lore: '一振りは今夜の月、もう一振りは水に映った月。' },
  { arm: 'fan', name: '天狗の羽団扇', mark: '羽', mods: [2, 6], gift: '扇ぐと竜巻が走る。滑空中は風に乗って上昇する', lore: '大天狗が昼寝の枕にしていた羽団扇。' },
  { arm: 'katana', name: '村雨', mark: '雨', mods: [4, 5], gift: '斬撃が氷の刃となって飛び、敵を凍らせる', lore: '抜けば露が滴り、血を洗い流すという。' },
  { arm: 'chain', name: '黒縄', mark: '縄', mods: [0, 1], gift: '一振りで5体まで引き寄せ、集めた所で爆ぜる', lore: '地獄の獄卒が罪人を縛った縄。端はどこにも見つからない。' },
  { arm: 'bow', name: '流星弓', mark: '星', mods: [6, 4], gift: '三射目に、狙った場所へ星が降りそそぐ', lore: '弦は夜明け前の空から切り取ったもの。' },
  { arm: 'hammer', name: '龍宮の錨', mark: '錨', mods: [7, 5], gift: '振り上げた瞬間、周囲9mの敵を吸い寄せて砕く', lore: '沈んだ宮殿を海の底に繋いでいた錨。' },
  { arm: 'cannon', name: '迦具土', mark: '火', mods: [3, 10], gift: '砲弾が爆ぜたあと、4つの火種に分かれて再び爆ぜる', lore: '火の神の名を持つ筒。撃つたびに少し笑う。' },
  { arm: 'twin', name: '蛍火', mark: '蛍', mods: [4, 8], gift: '当てるたび蛍が集まり（最大8匹）、ひとりでに敵へ飛ぶ', lore: '川辺で斬り合った二人の刀。夏になると光る。' },
  { arm: 'hammer', name: '打ち出の小槌', mark: '福', mods: [1, 7], gift: '叩くたび小判が飛び出す。持ち金が多いほど強い（最大+100%）', lore: '願いは叶う。ただし、すべて金に換算される。' },
  { arm: 'katana', name: '影喰い', mark: '影', mods: [1, 2], gift: '攻撃力2倍、最大体力は半分。倒すと体力を12%吸う', lore: '主の影から先に食べる刀。足元に影のない者は要注意。' },
  { arm: 'lance', name: '北斗', mark: '斗', mods: [6, 4], gift: '七連突き。七度目に七つの星が爆ぜる', lore: '柄に刻まれた七つの点。六つまでは数えてもよい。' },
  { arm: 'fan', name: '胡蝶', mark: '蝶', mods: [5, 8], gift: '風に当たった敵は眠る。眠った敵への一撃は3倍', lore: '蝶になる夢を見たのか、蝶が人の夢を見ているのか。' },
]
export const lairOf = (uid) => Math.floor(uid / 4)

export function relicArm(uid, depth) {
  const u = uniques[uid]
  return {
    slot: 0, grade: 4, uid, arm: u.arm, mods: [...u.mods], depth, plus: 0, name: u.name,
    power: Math.round((5 + depth * 1.42) * 2.3),
  }
}

const nearest = (run, limit) => {
  const { p, enemies } = run.w
  let best = null, bd = Infinity
  for (const e of enemies) {
    if (e.hp <= 0 || e.under || e.hide) continue
    const d = gap(p, e) - (e.girth || 0)
    if (d >= limit || d >= bd || !visible(run, e)) continue
    best = e
    bd = d
  }
  return best
}

// Shared arc for every blade. Returns the foes that were actually touched.
function sweep(run, { might = 1, reach, spin = false, front = -0.22, toss = spin, force = 19, heavy = spin, cap = Infinity }) {
  const { p, enemies } = run.w,
    { atk, mod } = run.s,
    crit = run.s.crit + (arms[run.s.arm].crit || 0)
  const sx = Math.sin(p.ang), sz = Math.cos(p.ang)
  const touched = []
  for (const e of enemies) {
    const d = Math.max(0, gap(p, e) - (e.girth || 0))
    if (
      e.hp <= 0 ||
      d > reach + (spin ? 0.8 : 0.12) ||
      (!spin && (e.x - p.x) * sx + (e.z - p.z) * sz < front * gap(p, e)) ||
      !clear(run.land, p, e)
    )
      continue
    touched.push(e)
    if (touched.length >= cap) break
  }
  for (const e of touched) {
    run.hurt(e, atk * might * (spin ? 1.68 : 1), Math.random() < crit, heavy)
    if ((toss || e.hp <= 0) && e.kind !== 'boss') {
      e.stun = Math.max(e.stun, 0.34)
      e.wind = 0
      run.launch(e, p, force)
    }
    if (mod[0]) {
      const b = enemies.find((a) => a !== e && a.hp > 0 && gap(e, a) < 5.5)
      if (b) {
        run.hurt(b, atk * 0.6 * mod[0])
        run.emit('link', e, b)
      }
    }
    gifts[run.s.uid]?.hit?.(run, e)
  }
  run.crush?.(p, reach + 0.3, spin ? -1 : front)
  run.energy(touched.length * 5)
  return touched
}

function shot(run, angle, look, speed, power, more = {}, rise = 0) {
  const { p } = run.w
  run.w.shots.push({
    x: p.x + Math.sin(angle) * 0.5, y: p.y + 0.86, z: p.z + Math.cos(angle) * 0.5,
    vx: Math.sin(angle) * speed, vy: rise, vz: Math.cos(angle) * speed,
    friendly: true, power, life: 1, look, ...more,
  })
}
// Vertical speed that carries a level shot to its target's chest.
const loft = (p, e, speed) =>
  e ? ((e.y + (e.girth ? 1.2 : 0.7) - p.y - 0.86) * speed) / Math.max(1, Math.hypot(e.x - p.x, e.z - p.z)) : 0

const moves = {
  katana(run, { last, reach }) {
    sweep(run, { reach, spin: last })
  },
  twin(run, { last, reach }) {
    sweep(run, { reach, spin: last, might: arms.twin.might, force: 14 })
    if (last) sweep(run, { reach, spin: true, might: arms.twin.might * 0.6, toss: false })
  },
  // The head of a hammer lands a beat after the swing starts.
  hammer(run, { last }) {
    const { p } = run.w
    p.blow = 0.15
    p.slam = last
    gifts[run.s.uid]?.lift?.(run)
  },
  chain(run, { target, reach, last }) {
    const { p } = run.w
    if (!target && !p.grounded && grapple(run)) return
    const cap = run.s.uid === 7 ? 5 : last ? 3 : 2
    const caught = sweep(run, { reach, front: 0.74, might: arms.chain.might * (last ? 1.4 : 1), toss: false, heavy: last, cap })
    for (const e of caught) {
      const d = gap(p, e)
      if (e.hp > 0 && d > 2) run.launch(e, p, -(d - 1.4) / 0.42)
    }
    if (caught[0]) run.emit('hook', p, caught[0])
    if (run.s.uid === 7 && caught.length)
      quake(run, { x: p.x + Math.sin(p.ang) * 1.4, y: p.y, z: p.z + Math.cos(p.ang) * 1.4 }, { r: 3, delay: 0.46, power: run.s.atk * 1.3, look: 'fire' })
  },
  bow(run, { target, last }) {
    const { p } = run.w, { atk, uid } = run.s
    const rise = loft(p, target, 34)
    const might = atk * arms.bow.might
    if (uid === 2) {
      for (const s of [-1, 0, 1]) shot(run, p.ang + s * 0.3, 'crow', 17, might * 0.52, { homing: 9, life: 1.7 }, rise * 0.4 + 1.6)
    } else for (const s of last ? [-1, 0, 1] : [0]) shot(run, p.ang + s * 0.13, 'arrow', 34, might * (last ? 0.8 : 1), { pierce: last, life: 1.1 }, rise)
    if (uid === 8 && last) {
      const at = target || { x: p.x + Math.sin(p.ang) * 9, y: p.y, z: p.z + Math.cos(p.ang) * 9 }
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4, r = i ? 0.9 + i * 0.42 : 0
        quake(run, { x: at.x + r * Math.cos(a), y: at.y, z: at.z + r * Math.sin(a) }, { r: 1.7, delay: 0.3 + i * 0.09, power: atk * 0.9, look: 'star' })
      }
    }
  },
  lance(run, { last, reach }) {
    const { p } = run.w, { uid, atk } = run.s
    const far = uid === 3 ? 2 : 1
    p.lunge = { t: 0.13 * far * (last ? 1.35 : 1), a: p.ang }
    sweep(run, { reach: reach + (far - 1) * 2 + (last ? 0.8 : 0), front: 0.8, might: arms.lance.might * (last ? 1.5 : 1), toss: last, heavy: last })
    bore(run, 1.24, uid === 3 ? 3.7 : 2.7)
    if (uid === 14 && last) {
      const cx = p.x + Math.sin(p.ang) * 3, cz = p.z + Math.cos(p.ang) * 3
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7
        quake(run, { x: cx + 1.9 * Math.cos(a), y: p.y, z: cz + 1.9 * Math.sin(a) }, { r: 1.8, delay: 0.08 + i * 0.05, power: atk * 0.85, look: 'star' })
      }
    }
  },
  fan(run, { last, reach }) {
    const { p, shots } = run.w, { atk, uid } = run.s
    const hits = sweep(run, { reach: reach + (last ? 1 : 0), front: 0.58, might: arms.fan.might * (last ? 1.4 : 1), toss: uid !== 15 || last, force: last ? 21 : 13, heavy: last })
    if (uid === 15) for (const e of hits) if (!e.flight) run.sleep(e, 3)
    for (const q of shots) {
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz)
      if (q.friendly || d > reach + 1.8 || dx * Math.sin(p.ang) + dz * Math.cos(p.ang) < 0.35 * d) continue
      Object.assign(q, { friendly: true, vx: -q.vx * 2, vy: 0, vz: -q.vz * 2, power: atk * 1.3, life: 1.4, look: 'gale', wild: undefined })
      delete q.origin
      run.emit('text', q, '返し', '#a8ffe6')
    }
    if (uid === 5) shot(run, p.ang, 'gale', 12.5, atk * 0.7, { pierce: true, wide: 1.5, fling: 15, life: last ? 1.5 : 1 })
  },
  cannon(run, { target }) {
    const { p } = run.w, { atk, uid } = run.s
    shot(run, p.ang, 'shell', 25, atk * arms.cannon.might, { boom: 2.6, heavy: true, life: 1.25, split: uid === 10 ? 4 : 0 }, loft(p, target, 25) + (target ? 0 : 0.6))
    p.vx -= Math.sin(p.ang) * 5
    p.vz -= Math.cos(p.ang) * 5
  },
}

// Open the rock in front of a thrust. The floor plane is never touched.
function bore(run, r, reach) {
  const { p } = run.w
  const hit = ray(run.land, p.x, p.y + 0.84, p.z, Math.sin(p.ang), 0, Math.cos(p.ang), reach)
  if (!hit) return false
  const far = Math.min(hit.dist + 1.3, reach + 0.9)
  const a = { x: p.x, y: p.y + 0.84, z: p.z }
  const b = { x: a.x + Math.sin(p.ang) * far, y: a.y, z: a.z + Math.cos(p.ang) * far }
  if (!run.breakRock(a, b, r + (run.s.digR || 0), 3, p.y)) return false
  if (run.s.uid === 3) {
    p.fury = Math.min(8, (p.fury || 0) + 1)
    p.furyT = 9
  }
  return true
}

// Fan of upward rays: take the steepest one that finds a ledge, so a mobile
// player only has to face a cliff to climb it.
export function grapple(run) {
  const { p } = run.w
  const a = Math.PI - run.w.yaw
  for (const tilt of [0.95, 0.78, 0.6, 0.44, 0.28, 0.12]) {
    const c = Math.cos(tilt)
    const hit = ray(run.land, p.x, p.y + 1, p.z, Math.sin(a) * c, Math.sin(tilt), Math.cos(a) * c, 32)
    if (!hit || hit.dist < 3.2) continue
    p.hook = { x: hit.x, y: hit.y, z: hit.z, t: 1.3 }
    p.ang = a
    run.emit('hook', p, hit)
    return true
  }
  return false
}
// Reel in along the line, then pop up over the lip.
export function reel(run, dt) {
  const { p } = run.w, h = p.hook
  const dx = h.x - p.x, dy = h.y - p.y, dz = h.z - p.z
  const d = Math.hypot(dx, dy, dz)
  h.t -= dt
  const stuck = h.last !== undefined && h.last - d < 2 * dt
  h.last = d
  h.stall = stuck ? (h.stall || 0) + dt : 0
  if (d < 1.7 || h.t <= 0 || h.stall > 0.12) {
    p.hook = null
    p.vy = 11.5
    p.doubleReady = true
    return null
  }
  p.vy = (dy / d) * 27 + 0.6
  return { x: (dx / d) * 27, z: (dz / d) * 27 }
}

const gifts = {
  0: {
    hit(run, e) {
      const near = run.w.enemies
        .filter((a) => a !== e && a.hp > 0 && gap(a, e) < 7)
        .sort((a, b) => gap(a, e) - gap(b, e))
        .slice(0, 3)
      for (const b of near) {
        run.emit('link', e, b)
        run.hurt(b, run.s.atk * 0.55)
      }
      run.emit('bolt', e)
    },
  },
  1: {
    slam(run, last) {
      if (!last) return
      const { p } = run.w
      for (let i = 1; i <= 7; i++) {
        const d = 1 + i * 1.65
        const x = p.x + Math.sin(p.ang) * d, z = p.z + Math.cos(p.ang) * d
        quake(run, { x, y: run.land.surface(x, z, p.y + 1.6), z }, { r: 1.75, delay: i * 0.055, power: run.s.atk * 1.7, look: 'rock', fling: 12 })
      }
    },
  },
  9: {
    lift(run) {
      const { p, enemies } = run.w
      p.blow = 0.36
      for (const e of enemies) {
        const d = gap(p, e)
        if (e.hp > 0 && d < 9 && d > 1.8 && clear(run.land, p, e)) run.launch(e, p, -(d - 1.3) / 0.42)
      }
      run.emit('gather', p, 9)
    },
  },
  11: {
    hit(run) {
      run.w.p.motes = Math.min(8, (run.w.p.motes || 0) + 1)
    },
  },
  12: {
    hit(run) {
      const n = 1 + Math.floor(Math.random() * 3)
      run.earn(n)
      run.emit('coin', run.w.p, n)
    },
  },
}

function slam(run) {
  const { p } = run.w, last = p.slam
  const reach = run.s.range + arms.hammer.reach
  sweep(run, { reach: last ? reach + 0.8 : reach, spin: last, might: arms.hammer.might * (last ? 0.85 : 1), front: 0.1, toss: true, force: last ? 23 : 17, heavy: true })
  gifts[run.s.uid]?.slam?.(run, last)
  run.emit('slam', { x: p.x + Math.sin(p.ang) * 1.3, y: p.y, z: p.z + Math.cos(p.ang) * 1.3 }, last ? 4.2 : 2.4)
  bore(run, 1.3, 2.3)
}

export function wield(run) {
  const { p } = run.w, { range, delay } = run.s
  const kit = arms[run.s.arm]
  const steps = run.s.uid === 14 ? 7 : kit.steps
  const reach = range + kit.reach
  const target = nearest(run, kit.sight ?? reach + 0.45)
  if (target) p.ang = Math.atan2(target.x - p.x, target.z - p.z)
  else if (kit.sight) p.ang = Math.PI - run.w.yaw
  p.combo = (p.combo % steps) + 1
  const last = p.combo === steps && steps > 1
  p.cd = delay * kit.pace * (last ? 1.32 : 1) * (run.s.uid === 14 ? 0.62 : 1)
  p.swing = p.strike = 0.235
  run.emit('slash', p, last && !kit.sight && run.s.arm !== 'lance', reach, run.s.arm)
  if (p.shards > 0) run.throwStone()
  moves[run.s.arm](run, { target, last, reach })
  if (run.s.uid === 6) shot(run, p.ang, 'ice', 17, run.s.atk * 0.55, { pierce: true, wide: 1.1, frost: 1.5, life: 0.72 }, loft(p, target, 17))
  if (last && run.s.mod[6]) for (let j = 0; j < 8; j++) run.shoot(p, (j * TAU) / 8, true, run.s.atk * 0.85 * run.s.mod[6])
}

// Timers that outlive a single swing: hammer blows, fury and fireflies.
export function tend(run, dt) {
  const { p, enemies } = run.w
  if (p.blow > 0 && (p.blow -= dt) <= 0) {
    p.blow = 0
    slam(run)
  }
  if (p.fury && (p.furyT -= dt) <= 0) p.fury = 0
  if (p.motes) {
    p.moteT = (p.moteT || 0) + dt
    if (p.moteT > 0.34) {
      const e = enemies.find((e) => e.hp > 0 && !e.hide && !e.under && gap(e, p) < 11 && clear(run.land, p, e))
      if (e) {
        p.moteT = 0
        p.motes--
        const a = Math.random() * TAU
        run.w.shots.push({
          x: p.x + Math.cos(a), y: p.y + 1.4, z: p.z + Math.sin(a), vx: Math.cos(a) * 9, vy: 3, vz: Math.sin(a) * 9,
          friendly: true, power: run.s.atk * 0.6, life: 1.6, look: 'mote', homing: 13,
        })
      }
    }
  }
}

// The echo left where a dash began.
export function afterimage(run) {
  const { p } = run.w
  if (run.s.uid === 4) quake(run, { x: p.x, y: p.y, z: p.z }, { r: 3, delay: 0.42, power: run.s.atk * 1.5, look: 'shade', fling: 12 })
}
export { burst }
