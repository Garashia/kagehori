// Life inside a labyrinth: rooms that wake up, gates, keys, traps, lanterns
// and the master of the lowest hall. It all happens in the open world, a few
// steps below the grass; walking in and out is nothing but walking.
import { hatch, fauna, lords, affixes } from './bestiary.js?v=7.0.0'
import { resetBody } from './world.js?v=7.0.0'
import { WELL } from './crypt.js?v=7.0.0'
import { lairs, mark } from './wilds.js?v=7.0.0'

export const themes = ['採石の石窟', '水脈の牢', '紫晶の回廊', '火脈の釜']
export const roomNames = {
  start: '入口の間', fight: '列柱の間', arena: '呪縛の間', spikes: '針の間', abyss: '奈落の橋',
  key: '鍵守りの間', treasure: '宝物庫', spring: '湧き水の間', lantern: '灯籠の間', secret: '隠し部屋', goal: '封じの間',
}
const guests = [['mole', 'bone'], ['spider', 'bat'], ['wisp', 'bone'], ['golem', 'weasel']]
const shutters = new Set(['arena', 'key'])
// Room ids restart on every floor; hall tags identify the vault and floor.
const hallTag = (vault, n) => vault.id * 8 + n

const logOf = (w, id) => (w.delves[id] ??= { salt: 0, floors: {} })
const page = (log, n) => (log.floors[n] ??= { seen: [], clear: [], got: [], keys: 0, open: false })

// A repeatable scatter of props, so a second visit finds what was left.
function stock(w, land, sheet, tag, last) {
  let s = (land.seed ^ 0x9e3779b9) >>> 0 || 1
  const random = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  let count = 0
  const put = (q) => {
    q.tag = count++ + ':' + q.kind
    q.hall = tag
    if (!sheet.got.includes(q.tag)) w.drops.push(q)
  }
  const stand = (q) => w.pots.push({ ...q, hall: tag })
  for (const r of land.rooms) {
    const clear = sheet.clear.includes(r.id)
    const { x, y, z, hx, hz } = r
    if (r.kind === 'treasure') put({ x, y, z, kind: 'chest', rich: true })
    if (r.kind === 'key') put({ x, y, z, kind: 'key', sealed: !clear, room: r.id })
    if (r.kind === 'arena') put({ x, y, z, kind: 'chest', sealed: !clear, room: r.id })
    if (r.kind === 'lantern') {
      put({ x, y, z, kind: 'chest', rich: true, sealed: !clear, room: r.id })
      if (!clear) for (const a of [-1, 1]) for (const b of [-1, 1]) stand({ x: x + a * hx * 0.66, y, z: z + b * hz * 0.66, kind: 'lantern', lit: 0, burn: 9, room: r.id })
    }
    if (r.kind === 'abyss') put({ x, y, z, kind: 'chest', small: true })
    if (r.kind === 'secret') {
      put({ x: x - 1.6, y, z, kind: 'chest', rich: true })
      put({ x: x + 1.6, y, z: z + 1.4, kind: 'star' })
      put({ x: x + 1.6, y, z: z - 1.4, kind: 'kodama' })
    }
    if (r.kind === 'spring') put({ x: x + 2.5, y, z: z - 2.5, kind: 'potion' })
    const crowd = { start: 3, fight: 6, arena: 3, treasure: 6, key: 3, spring: 3, goal: last ? 0 : 3 }[r.kind] || 0
    for (let i = 0; i < crowd; i++) {
      const side = random() < 0.5, e = random() < 0.5 ? -1 : 1, f = (random() * 2 - 1) * 0.86
      const q = side ? { x: x + e * (hx - 0.85), z: z + f * hz } : { x: x + f * hx, z: z + e * (hz - 0.85) }
      // Never in front of a doorway.
      if (Math.abs(q.x - x) < 3.2 || Math.abs(q.z - z) < 3.2) continue
      stand({ ...q, y, kind: random() < 0.6 ? 'pot' : 'crate' })
    }
  }
}

export class Delve {
  constructor(run) {
    this.run = run
    const { w } = run
    w.delves ??= {}
    this.stocked = new Set()
    this.wave = null
    this.lift = null
    this.safe = null
    // Never enumerable: a save keeps the log, and the halls are built from it.
    Object.defineProperty(w, 'crypt', { configurable: true, writable: true, value: null })
    this.clean()
    // A save made below the ground opens its eyes there, without a fanfare.
    const v = run.land.vaults?.find((q) => this.below(q))
    if (v) this.settle(v, v.levelOf(w.p.y + 0.4), true)
  }
  // In the stairwell the sky is a few steps away.
  stairs() {
    const { p } = this.w
    return !!this.run.land.vaults?.some((v) => v.rim(p.x, p.z) < 0 && v.gape(p.x, p.y + 1, p.z) < 0)
  }
  below(v) {
    const { p } = this.w
    return v.rim(p.x, p.z) < 0 && p.y < v.roof - 0.4
  }
  get w() {
    return this.run.w
  }
  get done() {
    return this.sheet.clear
  }
  emit(...a) {
    this.run.emit(...a)
  }
  // What the halls hold is set out again whenever somebody comes near.
  clean(keep = () => false) {
    const { w } = this
    const stays = (q) => q.hall === undefined || keep(q.hall)
    if (!w.drops.every(stays)) w.drops = w.drops.filter(stays)
    if (w.pots && !w.pots.every(stays)) w.pots = w.pots.filter(stays)
    if (!w.enemies.every(stays)) w.enemies = w.enemies.filter(stays)
    for (const tag of this.stocked) if (!keep(tag)) this.stocked.delete(tag)
  }
  furnish(vault, n) {
    const tag = hallTag(vault, n)
    if (this.stocked.has(tag)) return
    this.stocked.add(tag)
    const hall = vault.hall(n), sheet = page(logOf(this.w, vault.id), n + 1)
    for (const g of hall.gates) {
      if (g.lock && sheet.open) Object.assign(g, { shut: false, lock: false })
      if (g.lid) g.shut = !sheet.clear.includes(g.room)
    }
    for (const q of hall.secrets) if (sheet.seen.includes(q.room)) q.found = true
    stock(this.w, hall, sheet, tag, hall.layout.last)
  }
  // Called every step, wherever the ninja is.
  update(dt) {
    const { w } = this, { p } = w, { vaults } = this.run.land
    if (!vaults) return
    let near = null
    for (const v of vaults) {
      const far = v.rim(p.x, p.z)
      if (far < 45) near = v
      if (this.below(v)) {
        this.settle(v, v.levelOf(p.y + 0.4))
        this.dwell(dt)
        return
      }
    }
    if (w.crypt) this.leave()
    if (near) this.furnish(near, 0)
    else if (this.stocked.size) this.clean((tag) => vaults[tag >> 3].rim(p.x, p.z) < 90)
  }
  // Cross into a floor: from the stairs, down a well or through the roof.
  settle(vault, n, quiet = false) {
    const { w, run } = this
    if (this.vault === vault && this.n === n && w.crypt) return
    const from = w.crypt
    if (this.wave) this.calm()
    Object.assign(this, { vault, n, hall: vault.hall(n) })
    const log = logOf(w, vault.id), sheet = (this.sheet = page(log, n + 1))
    const cave = lairs[run.land.realm][vault.id]
    w.crypt = {
      site: vault.id, floor: n + 1, floors: vault.floors, name: cave.name, theme: cave.theme, form: cave.lord,
      uid: run.land.realm * 4 + vault.id, last: this.hall.layout.last, room: -1,
      get keys() { return sheet.keys || 0 },
      get ready() { return sheet.clear.includes(sheet.goal) },
      get beaten() { return log.done && log.won === log.salt },
    }
    sheet.goal = this.hall.layout.goal
    this.furnish(vault, n)
    // The floor below can be seen through an open well.
    if (n + 1 < vault.floors) this.furnish(vault, n + 1)
    const r = this.hall.rooms[0]
    this.entry = { x: r.x + vault.f.x * 4, y: r.y, z: r.z + vault.f.z * 4 }
    this.safe = { ...this.entry }
    mark(w, vault.id, 1)
    if (!quiet) this.emit('enter', w.p, w.crypt, from)
  }
  leave() {
    if (this.wave) this.calm()
    this.w.crypt = this.vault = null
    this.lift = null
    this.emit('outside', this.w.p)
    // Three seals may have been completed below the ground.
    if (this.w.jade >= 3) this.run.fulfil()
  }
  // Whoever walks out on a fight finds the room asleep again.
  calm() {
    const { w } = this, { wave, hall } = this
    this.shut(wave.room, false)
    for (const g of hall.gates) if (g.boss) g.shut = false
    this.wave = null
    w.enemies = w.enemies.filter((e) => e.hall === undefined)
  }
  enterRoom(r) {
    const { crypt } = this.w
    crypt.room = r.id
    if (!this.sheet.seen.includes(r.id)) {
      this.sheet.seen.push(r.id)
      if (r.kind === 'secret') {
        const s = this.hall.secrets.find((q) => q.room === r.id)
        if (s) s.found = true
        this.run.level(16 + 4 * this.w.d)
        this.emit('secret', r)
      } else this.emit('room', r)
    }
  }
  // Every step while underground.
  dwell(dt) {
    const { w, run, hall: land } = this, { p, crypt } = w
    if (this.lift) return this.soar(dt)
    const r = land.roomAt(p.x, p.z, -0.4)
    const inside = r && Math.abs(p.y - r.y) < r.h + 1
    if (inside) {
      if (r.id !== crypt.room) this.enterRoom(r)
      if (p.grounded && Math.abs(p.y - r.y) < 0.2 && !p.dash && !this.overTrap(p)) this.safe = { x: p.x, y: p.y, z: p.z }
      this.rouse(r)
      if (r.kind === 'abyss' && p.y < r.y - 6.5) return this.plunge()
    }
    this.guard()
    const lid = land.gates.find((g) => g.lid)
    if (lid?.fuse > 0 && (lid.fuse -= dt) <= 0) {
      lid.shut = false
      this.emit('lid', lid)
    }
    for (const t of land.traps) {
      const k = (w.time + t.phase) % t.period
      t.up = k > t.period - 0.95
      if (k > t.period - 0.95 && Math.abs(p.x - t.x) < t.hx + 0.2 && Math.abs(p.z - t.z) < t.hz + 0.2 && p.y - t.y < 0.95 && p.y > t.y - 1) run.damage(13)
    }
    // A key turns by itself; nobody enjoys a menu in front of a door.
    for (const g of land.gates) {
      if (!g.lock || !g.shut || Math.hypot(p.x - g.x, p.z - g.z) > 3.4 || Math.abs(p.y - g.y) > 4) continue
      if (crypt.keys > 0) {
        this.sheet.keys--
        g.lock = g.shut = false
        this.sheet.open = true
        this.emit('unlock', g)
      } else if (w.time - (this.lockMsg ?? -9) > 3) {
        this.lockMsg = w.time
        this.emit('text', { x: g.x, y: g.y + 1, z: g.z }, '鍵がかかっている。鍵守りの間を探そう', '#ffd98a')
      }
    }
    // crypt.room remembers the last room for the map, even in a passage.
    const room = inside ? r : null
    if (!room) return
    if (room.kind === 'lantern' && !this.done.includes(room.id)) {
      const lamps = w.pots.filter((q) => q.kind === 'lantern' && q.hall === hallTag(this.vault, this.n) && q.room === room.id)
      if (lamps.length === 4 && lamps.every((q) => q.lit > 0)) {
        for (const q of lamps) q.lit = 1e9
        this.finish(room)
      }
    }
    if (room.kind === 'spring' && !this.sheet.got.includes('spring') && Math.hypot(p.x - room.x, p.z - room.z) < 2.4 && (p.hp < run.s.hp || p.pills < 2)) {
      this.sheet.got.push('spring')
      run.heal(run.s.hp)
      run.energy(100)
      run.flask(2)
      this.emit('spring', room)
    }
  }
  overTrap(p) {
    return this.hall.traps.some((t) => Math.abs(p.x - t.x) < t.hx + 0.7 && Math.abs(p.z - t.z) < t.hz + 0.7)
  }
  // Fill a room the first time the ninja is properly inside.
  rouse(r) {
    const { w } = this, { p, d, crypt } = w
    if (this.done.includes(r.id) || this.wave?.room === r.id) return
    const deep = Math.hypot(p.x - r.x, p.z - r.z) < Math.min(r.hx, r.hz) + 0.6 && Math.abs(p.x - r.x) < r.hx - 1 && Math.abs(p.z - r.z) < r.hz - 1
    if (!deep) return
    // Whoever tunnelled out of a fight has given it up.
    if (this.wave) this.calm()
    const many = Math.min(3, Math.floor((d - 1) / 2)) + crypt.floor - 1
    if (r.kind === 'fight' || r.kind === 'spikes' || r.kind === 'abyss' || (r.kind === 'goal' && !crypt.last)) this.wave = { room: r.id, left: [r.kind === 'fight' ? 4 + many : 3 + (many > 1)] }
    else if (r.kind === 'arena') this.wave = { room: r.id, left: [4 + many, 4 + many] }
    else if (r.kind === 'key') this.wave = { room: r.id, left: [4 + (many >> 1)], elite: true }
    else if (r.kind === 'goal') return this.challenge(r)
    else return
    if (shutters.has(r.kind)) this.shut(r.id, true)
    this.surge(r)
  }
  shut(room, state) {
    let any = false
    for (const g of this.hall.gates)
      if (g.room === room && !g.lock && !g.lid) {
        g.shut = state
        any = true
      }
    if (any) this.emit('shutter', this.hall.rooms[room], state)
  }
  surge(r) {
    const { w, hall: land } = this, { p, d, crypt } = w
    const { sample } = this.vault, { surface } = this.run.land
    const n = this.wave.left.shift()
    const pool = [...fauna[(d - 1) % 4], ...guests[crypt.theme], ...guests[crypt.theme]]
    // One or two species at a time read better than a zoo.
    const pick = () => pool[Math.floor(Math.random() * pool.length)]
    const cast = r.kind === 'abyss' ? ['bat', 'wisp'] : [pick(), pick(), pick()]
    for (let i = 0; i < n; i++) {
      const kind = i === 0 && this.wave.elite && cast[0] === 'bat' ? 'oni' : cast[i % cast.length]
      let at = null
      for (let k = 0; k < 24 && !at; k++) {
        const x = r.x + (Math.random() * 2 - 1) * (r.hx - 1.6), z = r.z + (Math.random() * 2 - 1) * (r.hz - 1.6)
        if (Math.hypot(x - p.x, z - p.z) < (k < 14 ? 5.5 : 3)) continue
        if (sample(x, r.y + 0.8, z) > -0.7) continue
        if (kind !== 'bat' && kind !== 'wisp' && Math.abs(surface(x, z, r.y + 1) - r.y) > 0.3) continue
        at = { x, y: r.y + (kind === 'bat' || kind === 'wisp' || kind === 'tengu' ? 1.3 : 0), z }
      }
      if (!at) continue
      const elite = i === 0 && (this.wave.elite || Math.random() < 0.12 * d)
      const e = hatch(kind, at, d, { hall: hallTag(this.vault, this.n), elite, affix: elite ? Object.keys(affixes)[Math.floor(Math.random() * 3)] : undefined, room: r.id, home: { x: at.x, z: at.z } })
      e.cd = 0.9 + i * 0.25
      e.stun = 0.35
      w.enemies.push(e)
      this.emit('rise', e)
    }
  }
  guard() {
    const q = this.wave
    if (!q) return
    if (q.lord) return
    const r = this.hall.rooms[q.room], { p } = this.w
    if (Math.hypot(p.x - r.x, p.z - r.z) > Math.max(r.hx, r.hz) + 26) return this.calm()
    if (this.w.enemies.some((e) => e.hall === hallTag(this.vault, this.n) && e.room === q.room && e.hp > 0)) return
    if (q.left.length) return this.surge(r)
    this.wave = null
    this.shut(r.id, false)
    this.finish(r)
  }
  finish(r) {
    const { w } = this
    if (this.done.includes(r.id)) return
    this.done.push(r.id)
    const lid = r.kind === 'goal' && this.hall.gates.find((g) => g.lid)
    if (lid) lid.fuse = 2
    for (const q of w.drops) if (q.sealed && q.hall === hallTag(this.vault, this.n) && q.room === r.id) q.sealed = false
    this.run.level(12 + 5 * w.d)
    this.run.energy(30)
    this.emit('cleared', r)
  }
  // Something from the halls has been picked up.
  took(q) {
    const sheet = page(logOf(this.w, q.hall >> 3), (q.hall & 7) + 1)
    sheet.got.push(q.tag)
    if (q.kind === 'key') sheet.keys = (sheet.keys || 0) + 1
  }
  // ---- The master ----
  challenge(r) {
    const { w } = this, { p, d, crypt } = w
    if (crypt.beaten) return
    const kit = lords[crypt.form]
    const strain = Math.max(0, d - 3) / (d + 6)
    const hp = Math.round(1150 * kit.hp * (1 + strain * 2) * (1 + (d - 1) * 0.5) * (crypt.floors > 2 ? 1.25 : 1))
    for (const g of this.hall.gates) if (g.boss) Object.assign(g, { shut: true, lock: false })
    const e = {
      ...hatch(crypt.form, { x: r.x, y: r.y, z: r.z }, d), hall: hallTag(this.vault, this.n), kind: 'lord', form: crypt.form, girth: kit.girth, scale: kit.scale,
      hp, max: hp, armor: kit.armor || 0, cd: 2.1, under: false, room: r.id, tier: d - 1, ang: Math.atan2(p.x - r.x, p.z - r.z), title: kit.name,
    }
    this.wave = { room: r.id, left: [], lord: true }
    w.enemies = w.enemies.filter((q) => q.hall === undefined)
    w.enemies.push(e)
    this.emit('shutter', r, true)
    this.emit('lord', e)
  }
  triumph(e) {
    const { w, run, hall: land } = this, { p, d, crypt } = w
    const r = land.rooms[land.layout.goal]
    const log = logOf(w, crypt.site)
    this.wave = null
    w.enemies = w.enemies.filter((a) => a === e || !a.minion)
    w.shots = w.shots.filter((q) => q.friendly)
    w.marks = []
    for (const g of land.gates) g.shut = false
    this.done.push(r.id)
    // The spoils stay where they lie, even if nobody picks them up today.
    const put = (kind, x, z, more) => w.drops.push({ x: r.x + x, y: r.y, z: r.z + z, kind, ...more })
    put('arm', 0, 0, { uid: crypt.uid })
    put('chest', -3.2, 1.5, { rich: true })
    put('star', 3.2, 1.5)
    if (!log.done) put('jade', 0, 3.6)
    log.done = true
    log.won = log.salt
    mark(w, crypt.site, 3)
    p.tally.crypts++
    run.tally('crypt')
    run.supply(4, 1)
    run.chart()
    p.hp = run.s.hp
    this.emit('triumph', e)
  }
  // ---- Ways up ----
  // Falling down a well is easy. The draught in it carries the ninja back.
  reach() {
    const { w } = this, { p } = w, r = this.hall.rooms[0]
    if (this.wave || this.lift || !this.n) return null
    if (Math.hypot(p.x - r.x, p.z - r.z) < WELL + 0.6 && Math.abs(p.y - r.y) < 2) return { kind: 'draught', label: '昇り風で上の階へ' }
    return null
  }
  draught() {
    const { w, hall } = this, { p } = w, r = hall.rooms[0]
    const above = this.vault.hall(this.n - 1), goal = above.rooms[above.layout.goal]
    this.lift = { x: r.x, z: r.z, y: goal.y, a: Math.PI - w.yaw, t: 0 }
    Object.assign(p, { grounded: false, dash: 0, hook: null, lunge: null })
    this.emit('draught', p)
  }
  soar(dt) {
    const { p } = this.w, q = this.lift
    q.t += dt
    if (p.y < q.y + 1.6 && q.t < 5) {
      const k = 1 - Math.exp(-dt * 7)
      p.x += (q.x - p.x) * k
      p.z += (q.z - p.z) * k
      Object.assign(p, { vx: 0, vz: 0, vy: Math.min(24, 8 + q.t * 26), grounded: false, doubleReady: true })
      return
    }
    // Over the rim and onto firm ground.
    if (!q.out) Object.assign(q, { out: 0.42 }), (p.vy = 7.5)
    p.vx = Math.sin(q.a) * 9.6
    p.vz = Math.cos(q.a) * 9.6
    p.wallKick = 0.05
    if ((q.out -= dt) <= 0) this.lift = null
  }
  // A fall hurts but never ends the visit.
  plunge() {
    const { p } = this.w
    const safe = this.safe || this.entry
    const inv = p.inv
    resetBody(p, safe, p.ang)
    p.inv = Math.max(inv, 1.2)
    p.hook = p.lunge = null
    p.hp = Math.max(1, p.hp - Math.round(this.run.s.hp * 0.12))
    this.emit('plunge', p)
  }
  // Wake at the foot of the stairs. The current fight starts over.
  regroup() {
    const { w } = this, { p } = w
    if (this.wave) this.calm()
    Object.assign(w, { shots: [], marks: [], bombs: [] })
    const { f } = this.vault
    resetBody(p, this.entry, Math.atan2(f.x, f.z))
    Object.assign(w, { yaw: Math.PI - Math.atan2(f.x, f.z), pitch: 0.24 })
    p.hook = p.lunge = this.lift = null
    this.safe = { ...this.entry }
  }
  // Challenge a finished labyrinth again: new halls, same master.
  renew(id) {
    const { w, run } = this, log = logOf(w, id)
    if (!log.done || log.won !== log.salt || w.crypt) return false
    this.clean((tag) => tag >> 3 !== id)
    Object.assign(log, { salt: log.salt + 1, floors: {} })
    run.land.renew(id, log.salt)
    // Spoils left in the old halls wait at the mouth instead.
    const v = run.land.vaults[id]
    w.drops.forEach((q, i) => v.inside(q.x, q.z) && q.y < v.roof && Object.assign(q, { x: v.mouth.x - v.f.x * 5 - v.f.z * (i % 5), y: v.mouth.y, z: v.mouth.z - v.f.z * 5 + v.f.x * (i % 5) }))
    this.furnish(v, 0)
    this.emit('renew', run.land.sites[id], id)
    return true
  }
}
export const renewable = (w, id) => {
  const log = w.delves?.[id]
  return !!log?.done && log.won === log.salt
}
// The mouth looks away from the hill, down its own stairs.
export const mouthOf = (land, site) => Math.atan2(-land.vaults[site.id].f.x, -land.vaults[site.id].f.z)
