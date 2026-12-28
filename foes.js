// Behaviour of every ordinary yokai. Numbers live in bestiary.js; this file
// only knows how to pursue, wind up, strike and give the ninja an opening.
import { visible, cancel, reach } from './encounter.js?v=7.0.0'
import { moveBody, clear } from './motion.js?v=7.0.0'
import { kinds, hatch } from './bestiary.js?v=7.0.0'
import { quake } from './shots.js?v=7.0.0'

const TAU = Math.PI * 2
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const BOTTOM = -80

function settle(run, e, dt, dx = 0, dz = 0, jump = false) {
  moveBody(run.land, e, dt, dx, dz, jump)
  // Off the edge of the world, or into one of the pits of a labyrinth.
  const deep = e.hall === undefined ? (run.land.bottom ?? BOTTOM) - 1 : (run.delve?.hall?.y ?? -999) - 12
  if (e.y < deep) run.hurt(e, e.hp, false, true)
}
function strikeNear(run, e, radius, dmg, tall = 1.5) {
  const { p } = run.w
  run.emit('smash', e, radius)
  if (gap(e, p) < radius && Math.abs(p.y - e.y) < tall) run.damage(dmg * (e.elite ? 1.4 : 1))
}

// Straight, committed rush. The opening after it is the reward for dodging.
function rush(run, e, dt) {
  const { p } = run.w, r = e.rush
  r.t -= dt
  const x = e.x, z = e.z
  e.ang = Math.atan2(r.x, r.z)
  if (kinds[e.kind]?.fly) e.vy = clamp((p.y + 0.5 - e.y) * 5, -7, 7) + dt * 30
  settle(run, e, dt, r.x * r.v, r.z * r.v)
  e.walk = 1
  if (!r.hit && Math.hypot(e.x - p.x, e.z - p.z) < 1.25 && Math.abs(p.y - e.y) < 1.9) {
    r.hit = true
    run.damage(kinds[e.kind].dmg * (e.elite ? 1.4 : 1))
  }
  const moved = Math.hypot(e.x - x, e.z - z)
  if (r.t <= 0 || moved < r.v * dt * 0.25) {
    if (moved < r.v * dt * 0.25 && r.t > 0.05) {
      e.stun = 1.1
      run.emit('smash', e, 1.2)
      run.emit('text', e, '激突', '#ffe490')
    }
    delete e.rush
  }
}

// The mole stays out of reach until it commits; heavy blows flush it out.
function mole(run, e, dt) {
  const { p } = run.w, d = gap(e, p), k = kinds.mole
  if (e.under && e.stun <= 0) {
    e.front = d < k.sight && visible(run, e)
    e.alert = +e.front
    if (!e.front) e.wind = 0
    if (e.wind > 0) {
      if ((e.wind -= dt) <= 0) {
        e.wind = 0
        e.under = false
        e.open = 2.5
        e.vy = 6.5
        e.grounded = false
        run.w.rest = 0.4
        strikeNear(run, e, k.radius, k.dmg, 2.4)
      }
      return settle(run, e, dt)
    }
    let dx = 0, dz = 0
    if (e.front && e.advance !== false) {
      e.ang = Math.atan2(p.x - e.x, p.z - e.z)
      if (d < 1.5 && e.cd <= 0 && run.attacker === e) {
        e.wind = e.duration = k.wind
        e.radius = k.radius
        run.emit('warn', e)
      } else if (d > 0.7) {
        dx = Math.sin(e.ang) * k.speed
        dz = Math.cos(e.ang) * k.speed
      }
    }
    e.walk = +!!(dx || dz)
    return settle(run, e, dt, dx, dz)
  }
  e.front = d < k.sight && visible(run, e)
  if ((e.open = (e.open ?? 0) - dt) <= 0 && e.grounded && e.stun <= 0) {
    e.under = true
    e.cd = k.cd
    run.emit('dive', e)
  }
  settle(run, e, dt)
}

// Release the attack that was telegraphed.
function strike(run, e, k) {
  const { p } = run.w
  const boss = e.kind === 'boss', rage = boss && run.w.d > 3 && e.hp < e.max * 0.5
  const elite = e.elite && run.w.d > 3
  run.w.rest = boss ? 0.46 : (k.rest ?? 0.4)
  e.cd = boss ? (rage ? 0.72 : 1.14) : elite && e.kind === 'oni' ? 0.82 : k.cd
  if (e.affix === 'swift') e.cd *= 0.6
  if (k?.lunge) {
    const a = Math.atan2(p.x - e.x, p.z - e.z)
    e.rush = { x: Math.sin(a), z: Math.cos(a), t: 0.42, v: k.lunge }
    run.emit('dash', e)
    return
  }
  if (k?.ranged) {
    if (e.kind === 'spider') run.shoot(e, e.ang, false, 7, 11, { look: 'web' })
    else if (e.kind === 'wisp') run.shoot(e, e.ang, false, e.elite ? 13 : 9, 6.4, { look: 'fire', homing: 1.5 })
    else run.shoot(e, e.ang, false, e.elite ? 16 : 11)
    if (elite) for (const side of [-1, 1]) run.shoot(e, e.ang + side * 0.34, false, 16)
    return
  }
  run.emit('smash', e, e.radius)
  if (e.front && gap(e, p) < e.radius && Math.abs(p.y - e.y) < (boss ? 2.2 : 1.5))
    run.damage((boss ? 24 : k.dmg) * (e.elite ? 1.4 : 1))
  if (boss) run.bossSmash(e)
}

export function foe(run, e, dt, prepared = false) {
  if (e.flight) return run.fly(e, dt)
  const { p, enemies } = run.w,
    d = gap(e, p),
    boss = e.kind === 'boss',
    k = kinds[e.kind],
    fly = !!k?.fly,
    advanced = run.w.d > 3,
    elite = e.elite && advanced,
    rage = boss && advanced && e.hp < e.max * 0.5
  e.cd -= dt
  e.stun -= dt
  e.flash = Math.max(0, (e.flash || 0) - dt)
  e.walk = 0
  if (e.hp <= 0) return
  if (e.frost > 0) e.frost -= dt
  if (e.doze > 0) e.doze -= dt
  // A heap of bones pulls itself together unless somebody kicks it.
  if (e.down > 0) {
    e.wind = 0
    if ((e.down -= dt) <= 0) {
      e.hp = Math.ceil(e.max * 0.45)
      e.stun = 0.4
      run.emit('rise', e)
    }
    return settle(run, e, dt)
  }
  if (e.hide) {
    if (d < 2.7 && clear(run.land, p, e)) wake(run, e)
    return
  }
  if (e.rush) return rush(run, e, dt)
  if (e.kind === 'mole') return mole(run, e, dt)
  let dx = 0, dz = 0, jump = false
  if (!prepared) {
    e.front = d < (boss ? 26 : k.sight) && (boss ? clear(run.land, p, e) : visible(run, e))
    if (!e.front) cancel(e)
  }
  const view = e.front
  e.alert = view ? 1 : 0
  const quick = (e.elite ? 1.18 : 1) * (e.affix === 'swift' ? 1.35 : 1) * (e.frost > 0 ? 0.3 : 1)
  if (e.stun <= 0 && view && e.advance !== false) {
    if (e.echo && (e.echo.delay -= dt) <= 0) {
      run.volley(e, e.echo.pattern, e.echo.angle, true)
      e.echo = null
    }
    if (e.wind > 0) {
      e.wind -= dt
      if (e.wind <= 0) {
        e.wind = 0
        strike(run, e, k)
      }
    } else {
      e.ang = Math.atan2(p.x - e.x, p.z - e.z)
      if (run.attacker === e || run.second === e ? d < reach(run.w, e) && e.cd <= 0 : false) {
        e.duration = e.wind = boss ? (rage ? 0.8 : 0.96) : k.wind * (e.affix === 'swift' ? 0.82 : 1)
        e.queue = 0
        run.emit('warn', e)
        e.radius = boss ? (rage ? 4.45 : 3.95) : elite && e.kind === 'oni' ? 2.45 : k.radius
      } else if (d > (boss ? 2.35 : (k.keep ?? 1.38))) {
        const speed = (boss ? 3.1 + Math.max(0, run.w.d - 3) / (run.w.d + 6) : k.speed) * quick
        dx = Math.sin(e.ang) * speed
        dz = Math.cos(e.ang) * speed
        for (const b of enemies)
          if (b !== e && gap(e, b) < 1.13) {
            dx += (e.x - b.x) * 1.25
            dz += (e.z - b.z) * 1.25
          }
        jump = !fly && e.grounded && p.y > e.y + 1.05 && p.y < e.y + 3
        e.walk = 1
      }
    }
  } else {
    e.wind = 0
    // Waiting its turn: circle instead of standing in a queue.
    if (e.stun <= 0 && view && d > 2.4) {
      const turn = (e.orbit ??= (e.x * 7 + e.z * 3) % 2 > 0 ? 1 : -1)
      const a = Math.atan2(p.x - e.x, p.z - e.z)
      const pull = clamp((d - 6) * 0.4, -0.8, 0.8)
      e.ang = a
      const speed = Math.min(2.2, k?.speed ?? 2) * 0.62 * quick
      dx = (Math.sin(a) * pull + Math.cos(a) * turn) * speed
      dz = (Math.cos(a) * pull - Math.sin(a) * turn) * speed
      e.walk = 0.7
    } else if (!view && e.home && e.stun <= 0 && d < 70) {
      // Off duty: amble around the campfire.
      e.idle = (e.idle ?? (e.x * 3 + e.z) % 3) - dt
      if (e.idle < -2.6) e.idle = 1.4 + ((e.x * 13 + e.z * 7 + run.w.time) % 2.2)
      if (e.idle < 0) {
        const away = Math.hypot(e.x - e.home.x, e.z - e.home.z) > 6
        if (away) e.ang = Math.atan2(e.home.x - e.x, e.home.z - e.z)
        else if (e.idle > -dt * 1.5) e.ang += 1.7
        dx = Math.sin(e.ang) * 0.9
        dz = Math.cos(e.ang) * 0.9
        e.walk = 0.5
      }
    }
  }
  // Probe beyond the front of the stance so nobody chases into a shaft.
  // Excavating the ground beneath a foe still lets gravity take over.
  if (!fly && (boss || e.grounded) && (dx || dz)) {
    const step = (boss ? 0.9 : 0.6) / Math.max(0.1, Math.hypot(dx, dz))
    if (run.land.surface(e.x + dx * step, e.z + dz * step, e.y + 1) < e.y - (boss ? 2.6 : 1.65)) {
      dx = dz = e.walk = 0
      jump = false
    }
  }
  if (fly && d < 22 && (e.alert || e.home)) {
    const lift = e.alert ? p.y + (k.keep && d > 3 ? 1.5 : 0.38) : e.y
    e.vy = clamp((lift + Math.sin(run.w.time * 2 + e.x) * 0.45 - e.y) * 3, -4, 4) + dt * 30
  }
  settle(run, e, dt, dx, dz, jump)
}

export function wake(run, e) {
  e.hide = false
  e.wind = e.duration = 0.5
  e.radius = kinds.mimic.radius
  e.cd = 0
  e.front = true
  run.emit('warn', e)
  run.emit('text', e, '化け葛籠！', '#ff9b7a')
}

// ---- The masters of the labyrinths ----
// Unlike the rank and file they never wait for the camera. Every move is
// drawn on the floor first, and each one leaves an opening.
const hurtful = (run, e) => 1 + (e.tier || 0) * 0.1
function shotFan(run, e, n, spread, speed, look, power = 13) {
  const { p } = run.w, a = Math.atan2(p.x - e.x, p.z - e.z)
  for (let i = 0; i < n; i++)
    run.shoot({ x: e.x + Math.sin(a) * e.girth, y: e.y + 0.4, z: e.z + Math.cos(a) * e.girth }, a + (i - (n - 1) / 2) * spread, false, power * hurtful(run, e), speed, { look, wild: true, life: 3 })
}
function shotRing(run, e, n, speed, look, turn = 0) {
  for (let i = 0; i < n; i++) run.shoot({ x: e.x, y: e.y + 0.2, z: e.z }, turn + (i * TAU) / n, false, 12 * hurtful(run, e), speed, { look, wild: true, life: 3.4 })
}
const looks = { mole: 'rock', bone: 'bone', spider: 'web', golem: 'rock', tengu: 'gale' }
const acts = {
  slam: {
    wind: 0.95, radius: 5,
    go(run, e, rage) {
      strikeNear(run, e, 5, 24 * hurtful(run, e), 2.2)
      if (rage) shotRing(run, e, 12, 6.2, looks[e.form])
      return 1
    },
  },
  leap: {
    wind: 0.5, radius: 1.6,
    go(run, e, rage) {
      const { p } = run.w
      e.jump = { x0: e.x, y0: e.y, z0: e.z, x: p.x, z: p.z, y: p.y, t: 0, d: 0.92, again: rage ? 1 : 0 }
      quake(run, p, { r: 4.1, delay: 0.92, power: 24 * hurtful(run, e), look: 'shade', hostile: true })
      return 1.1
    },
  },
  charge: {
    wind: 0.85, radius: 2.2, lane: 17,
    go(run, e, rage) {
      e.dash = { x: Math.sin(e.ang), z: Math.cos(e.ang), t: rage ? 0.95 : 1.05, v: rage ? 21 : 17, hit: false }
      run.emit('dash', e)
      return 1
    },
  },
  volley: {
    wind: 0.65, radius: 1.6,
    go(run, e, rage) {
      e.salvo = { n: rage ? 5 : 3, t: 0, fan: rage ? 7 : 5 }
      return 1.2
    },
  },
  ring: {
    wind: 0.8, radius: 3,
    go(run, e, rage) {
      shotRing(run, e, 16, 6.4, looks[e.form])
      e.salvo = { n: rage ? 2 : 1, t: 0.5, ring: true }
      return 1.1
    },
  },
  rain: {
    wind: 0.7, radius: 1.6,
    go(run, e, rage) {
      const { p } = run.w
      const n = rage ? 11 : 7
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, r = i ? 1.5 + Math.random() * 7 : 0
        const x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
        const y = run.land.surface(x, z, p.y + 1.5)
        if (Math.abs(y - p.y) < 3) quake(run, { x, y, z }, { r: 2.1, delay: 0.85 + i * 0.13, power: 15 * hurtful(run, e), look: looks[e.form], hostile: true })
      }
      return 1.4
    },
  },
  burrow: {
    wind: 0.6, radius: 2.4,
    go(run, e, rage) {
      e.under = true
      e.dig = { n: rage ? 4 : 3, t: 0.35 }
      run.emit('dive', e)
      return 1.6
    },
  },
  summon: {
    wind: 0.9, radius: 3,
    go(run, e) {
      const kids = run.w.enemies.filter((a) => a.minion && a.hp > 0).length
      for (let i = kids; i < Math.min(5, kids + 3); i++) {
        const a = (i * TAU) / 3 + e.ang, r = e.girth + 2
        const x = e.x + Math.cos(a) * r, z = e.z + Math.sin(a) * r
        const y = run.land.surface(x, z, e.y + 1.5)
        if (Math.abs(y - e.y) > 1.5 || run.land.get(x, y + 0.8, z)) continue
        const m = hatch(run.lordKit(e).minion, { x, y, z }, run.w.d, { minion: true })
        m.hp = m.max = Math.ceil(m.max * 0.55)
        if (m.armor) m.armor = 1
        run.w.enemies.push(m)
        run.emit('rise', m)
      }
      return 1.4
    },
  },
}

export function lord(run, e, dt) {
  const { p } = run.w, kit = run.lordKit(e)
  const d = gap(e, p), rage = e.hp < e.max * 0.5
  e.front = true
  e.alert = 1
  e.stun -= dt
  e.cd -= dt
  e.flash = Math.max(0, (e.flash || 0) - dt)
  e.walk = 0
  if (e.hp <= 0) return
  if (e.sleep) return settle(run, e, dt)
  if (rage && !e.raged) {
    e.raged = true
    e.step = 0
    e.wind = 0
    e.cd = 1.2
    run.emit('roar', e)
    run.emit('text', e, '激昂', '#ff7d5c')
  }
  if (e.jump) {
    const j = e.jump
    j.t = Math.min(1, j.t + dt / j.d)
    e.x = j.x0 + (j.x - j.x0) * j.t
    e.z = j.z0 + (j.z - j.z0) * j.t
    e.y = j.y0 + (j.y - j.y0) * j.t + Math.sin(Math.PI * j.t) * 6
    e.vx = e.vy = e.vz = 0
    if (j.t >= 1) {
      e.jump = null
      e.grounded = true
      e.stun = 0.35
      run.emit('smash', e, 4.1)
      if (j.again) {
        acts.leap.go(run, e, false)
        e.stun = 0
      }
    }
    return
  }
  if (e.dig) {
    const g = e.dig
    e.x += (p.x - e.x) * Math.min(1, dt * 3)
    e.z += (p.z - e.z) * Math.min(1, dt * 3)
    const y = run.land.surface(e.x, e.z, p.y + 1.5)
    if (Math.abs(y - e.y) < 6) e.y = y
    if ((g.t -= dt) <= 0) {
      if (g.n-- > 0) {
        quake(run, p, { r: 2.7, delay: 0.72, power: 17 * hurtful(run, e), look: 'rock', hostile: true })
        g.t = 0.82
      } else {
        e.dig = null
        e.under = false
        e.stun = 1.3
        e.vy = 5
        run.emit('smash', e, 3)
      }
    }
    return
  }
  if (e.dash) {
    const r = e.dash, x = e.x, z = e.z
    r.t -= dt
    settle(run, e, dt, r.x * r.v, r.z * r.v)
    e.walk = 1
    if (!r.hit && Math.hypot(e.x - p.x, e.z - p.z) < e.girth + 1 && Math.abs(p.y - e.y) < 2.4) {
      r.hit = true
      run.damage(22 * hurtful(run, e))
    }
    const wall = Math.hypot(e.x - x, e.z - z) < r.v * dt * 0.3 && r.t < 0.95
    if (wall || r.t <= 0) {
      e.dash = null
      if (wall) {
        e.stun = 2.6
        e.open = 2.6
        run.emit('smash', e, 3.4)
        run.emit('text', e, '目を回した！ 好機', '#ffe490')
      }
    }
    return
  }
  if (e.salvo) {
    const s = e.salvo
    if ((s.t -= dt) <= 0) {
      if (s.ring) shotRing(run, e, 16, 6.4, looks[e.form], 0.2)
      else shotFan(run, e, s.fan, 0.17, 8.4, looks[e.form])
      s.t = s.ring ? 0.5 : 0.42
      if (--s.n <= 0) e.salvo = null
    }
    return settle(run, e, dt)
  }
  if (e.open > 0) e.open -= dt
  if (e.stun > 0) {
    e.wind = 0
    return settle(run, e, dt)
  }
  if (e.wind > 0) {
    e.wind -= dt
    if (e.wind <= 0) {
      e.wind = 0
      const act = acts[e.act]
      e.cd = act.go(run, e, rage) * (rage ? 0.62 : 1)
      e.lane = 0
    }
    return settle(run, e, dt)
  }
  const a = Math.atan2(p.x - e.x, p.z - e.z)
  const turn = Math.atan2(Math.sin(a - e.ang), Math.cos(a - e.ang))
  e.ang += clamp(turn, -dt * 4.5, dt * 4.5)
  if (e.cd <= 0) {
    const list = rage ? kit.fury : kit.cycle
    let act = list[(e.step = (e.step ?? -1) + 1) % list.length]
    if (act === 'slam' && d > 8) act = 'leap'
    if (act === 'slam' || act === 'leap' ? false : act === 'charge' && d < 3.5) act = 'slam'
    e.act = act
    e.wind = e.duration = acts[act].wind * (rage ? 0.84 : 1)
    e.radius = acts[act].radius
    e.lane = acts[act].lane || 0
    if (e.lane) e.ang = a
    run.emit('warn', e)
    return settle(run, e, dt)
  }
  const speed = d > e.girth + 1.6 ? 2.9 + (rage ? 1 : 0) : 0
  e.walk = speed ? 1 : 0
  settle(run, e, dt, Math.sin(e.ang) * speed, Math.cos(e.ang) * speed)
}
