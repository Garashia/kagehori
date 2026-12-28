// Models for the places in wilds.js. Each kind is baked once, and only the
// handful of sites around the traveller exist in the scene at a time.
import * as T from 'three'
import { makeBuilder } from './monuments.js?v=7.0.0'
import { done, flag, marks } from './wilds.js?v=7.0.0'
import { mouthOf } from './delve.js?v=7.0.0'

const { sin, cos, PI } = Math
const TAU = PI * 2
const matte = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
const lamp = new T.MeshBasicMaterial({ vertexColors: true })
const models = new Map()

const STONE = 0x6c6f86, DARK = 0x2b2a40, PALE = 0xc9c3b2, RED = 0xc9262b, WOOD = 0x6b3a2a, GOLD = 0xffb731, INK = 0x17142a

const designs = {
  // Stairs lead down between two kerbs, under a lintel that carries a pile of
  // boulders. The flight itself is part of the ground, see cryptview.js.
  crypt({ box, prism, push, pop }, glow) {
    for (const [x, z, r, h, t] of [[-4.6, -11.2, 2.7, 5, 0.2], [4.7, -11.4, 2.9, 4.4, 0.9], [0.2, -13.6, 4.4, 6.6, 0.5], [-6.9, -13.4, 2.3, 3, 0], [7.1, -13.2, 2.2, 3.4, 0.4], [-3.9, -9.2, 1.2, 2.3, 0.3], [4.1, -9.1, 1.3, 1.9, 0.8]])
      prism(h > 4.6 ? STONE : 0x575a72, x, -0.7, z, r, r * 0.46, h, 7, t)
    prism(0x8f93a8, 0.2, 5.4, -13.2, 2.4, 1.1, 1.3, 7, 0.5)
    // Kerbs, end stones and the lintel.
    for (const s of [-1, 1]) {
      box(0x7f8399, s * 2.52, 0.22, -4.2, 0.66, 0.9, 9.2)
      box(PALE, s * 2.52, 0.72, -4.2, 0.78, 0.14, 9.4)
      box(DARK, s * 2.6, 0.5, 0.35, 0.95, 1.5, 0.95)
      box(DARK, s * 2.7, 0.6, -8.9, 1.2, 3.4, 1.3)
    }
    box(DARK, 0, 0.55, -8.95, 6.8, 1.9, 1.2)
    box(0x3d394c, 0, 1.62, -8.95, 7.4, 0.36, 1.5)
    glow.box(0xb58cff, 0, 0.6, -8.32, 1.5, 0.95, 0.06)
    glow.box(0x2a1650, 0, 0.6, -8.28, 1.2, 0.66, 0.06)
    for (const s of [-1, 1]) {
      box(RED, s * 2.9, 2.5, 0.9, 0.42, 5.4, 0.42)
      box(INK, s * 2.9, 0.3, 0.9, 0.66, 0.7, 0.66)
      box(GOLD, s * 2.9, 0.75, 0.9, 0.56, 0.16, 0.56)
      glow.box(0xb58cff, s * 4.2, 1.5, 2.2, 0.5, 0.72, 0.5)
      box(INK, s * 4.2, 0.55, 2.2, 0.26, 1.2, 0.26)
      box(INK, s * 4.2, 1.98, 2.2, 0.86, 0.18, 0.86)
    }
    box(RED, 0, 5.2, 0.9, 7.6, 0.42, 0.5)
    box(INK, 0, 5.52, 0.9, 8.2, 0.24, 0.72)
    box(RED, 0, 4.3, 0.9, 6.4, 0.28, 0.3)
    for (let i = -3; i <= 3; i++) {
      box(0xe8d9a8, i * 0.78, 3.95 - 0.1 * cos(i * 0.9), 1.0, 0.8, 0.2, 0.2)
      glow.box(0xfff7dc, i * 0.78, 3.42, 1.06, 0.26, 0.62, 0.04, 0, 0, i % 2 ? 0.16 : -0.16)
    }
  },
  camp({ box, prism, push, pop, quad, tri }, glow) {
    for (let i = 0; i < 9; i++) prism(0x575064, 1.05 * sin((i * TAU) / 9), -0.08, 1.05 * cos((i * TAU) / 9), 0.3, 0.18, 0.36, 5, i)
    for (let i = 0; i < 4; i++) box(WOOD, 0, 0.24, 0, 0.2, 0.2, 1.5, (i * PI) / 4, 0.16)
    glow.prism(0xff7a1f, 0, 0.2, 0, 0.5, 0.02, 1.35, 5, 0.3)
    glow.prism(0xffd34d, 0.1, 0.2, 0.05, 0.3, 0.01, 0.95, 5, 0.9)
    for (const [a, c] of [[0.7, 0x8e2f3b], [2.75, 0x5a3f6e], [4.6, 0x3c5c5b]]) {
      push(sin(a) * 6.6, 0, cos(a) * 6.6, 0, a + PI)
      quad(c, [-1.7, 0, 2], [0, 2.5, 1.7], [0, 2.5, -1.9], [-1.9, 0, -2.1])
      quad(c, [0, 2.5, 1.7], [1.7, 0, 2], [1.9, 0, -2.1], [0, 2.5, -1.9])
      quad(c, [0, 2.5, 1.7], [-1.7, 0, 2], [-1.9, 0, -2.1], [0, 2.5, -1.9])
      quad(c, [1.7, 0, 2], [0, 2.5, 1.7], [0, 2.5, -1.9], [1.9, 0, -2.1])
      tri(INK, [-1.5, 0, 1.9], [1.5, 0, 1.9], [0, 2.3, 1.62])
      box(WOOD, 0, 2.5, 0, 0.14, 0.14, 4.2)
      pop()
    }
    for (let i = 0; i < 3; i++) {
      const a = 1.75 + i * 2.05
      box(WOOD, sin(a) * 7.8, 2, cos(a) * 7.8, 0.17, 4.4, 0.17)
      box(RED, sin(a) * 7.8 + 0.42, 3.2, cos(a) * 7.8, 0.8, 1.9, 0.07)
      box(GOLD, sin(a) * 7.8 + 0.42, 3.3, cos(a) * 7.8 + 0.05, 0.36, 0.36, 0.05, 0, 0, PI / 4)
    }
  },
  merchant({ box, prism, dome, push, pop }, glow) {
    box(WOOD, 0, 0.55, 0.7, 4.2, 1.1, 0.8)
    box(0xe7d6b0, 0, 1.13, 0.7, 4.5, 0.12, 1.1)
    for (const [x, z] of [[-2.1, 1], [2.1, 1], [-2.1, -1.5], [2.1, -1.5]]) box(WOOD, x, 1.6, z, 0.18, 3.3, 0.18)
    for (let i = 0; i < 6; i++) box(i % 2 ? 0xf3e7c6 : 0xd8452f, -2.1 + i * 0.84, 3.24, -0.2, 0.84, 0.12, 3.9, 0, 0.1)
    for (const [x, c] of [[-1.5, 0xff5b6d], [-0.95, 0xff5b6d], [0.9, 0x8dd6ff], [1.45, 0xffd75e]]) prism(c, x, 1.18, 0.75, 0.16, 0.09, 0.34, 6)
    // The tanuki who keeps the books.
    prism(0x8a5a3a, 0, 0.7, -0.35, 0.56, 0.42, 0.85, 8)
    dome(0xe7cfa0, 0, 0.95, -0.02, 0.36, 0.4, 7, 3)
    prism(0x9b6a45, 0, 1.52, -0.3, 0.42, 0.36, 0.46, 8)
    box(INK, -0.17, 1.8, 0.1, 0.22, 0.17, 0.05)
    box(INK, 0.17, 1.8, 0.1, 0.22, 0.17, 0.05)
    glow.box(0xfff6da, -0.16, 1.81, 0.13, 0.07, 0.07, 0.04)
    glow.box(0xfff6da, 0.16, 1.81, 0.13, 0.07, 0.07, 0.04)
    box(INK, 0, 1.66, 0.16, 0.1, 0.08, 0.06)
    prism(0xd9b56a, 0, 1.96, -0.3, 0.72, 0.05, 0.36, 9)
    // The forge beside the stall.
    prism(0x4d4a5e, 3.6, 0, -0.4, 0.95, 0.75, 1, 7)
    glow.prism(0xff7a26, 3.6, 0.98, -0.4, 0.62, 0.3, 0.16, 7)
    prism(WOOD, 3.2, 0, 1.5, 0.42, 0.36, 0.6, 7)
    box(0x59617c, 3.2, 0.78, 1.5, 1.1, 0.3, 0.44)
    box(0x7d86a3, 3.2, 0.96, 1.5, 0.84, 0.12, 0.5)
    for (const s of [-1, 1]) {
      box(INK, s * 2.1, 2.9, 1.25, 0.46, 0.07, 0.46)
      glow.box(0xffc262, s * 2.1, 2.55, 1.25, 0.36, 0.6, 0.36)
    }
  },
  hokora({ box, prism, dome }, glow) {
    box(0x7f8092, 0, 0.12, 0, 2.6, 0.3, 2.3)
    box(0x9899aa, 0, 0.36, -0.25, 1.9, 0.24, 1.5)
    for (const s of [-1, 1]) box(RED, s * 0.78, 1.15, 0.2, 0.15, 1.5, 0.15)
    box(WOOD, 0, 1.15, -0.72, 1.7, 1.5, 0.14)
    box(0x34506a, 0, 2.02, -0.24, 2.5, 0.16, 1.9, 0, 0.12)
    box(0x446784, 0, 2.2, -0.24, 1.7, 0.2, 1.1)
    prism(PALE, 0, 0.48, -0.25, 0.32, 0.25, 0.66, 8)
    dome(PALE, 0, 1.2, -0.25, 0.25, 0.27, 8, 3)
    prism(PALE, 0, 1.06, -0.25, 0.23, 0.25, 0.16, 8)
    box(RED, 0, 0.98, -0.02, 0.5, 0.26, 0.12)
    for (const s of [-1, 1]) glow.box(0xffd98a, s * 0.7, 0.6, 0.55, 0.16, 0.24, 0.16)
  },
  trial({ box, prism }, glow) {
    prism(0x576a86, 0, -0.1, 0, 1.5, 1.2, 0.4, 8)
    box(0xe6eef2, 0, 1.8, 0, 0.22, 3.2, 0.22)
    for (let i = 0; i < 14; i++) {
      const a = (i * TAU) / 14
      glow.box(i % 2 ? 0x8fe8ff : 0xffffff, sin(a) * 1.35, 4.1 + cos(a) * 1.35, 0, 0.66, 0.2, 0.26, 0, 0, -a)
    }
    for (const s of [-1, 1]) box(0x3f8fd0, s * 0.8, 2.6, 0, 1.4, 0.44, 0.05, 0, 0, s * 0.35)
  },
  bounty({ box, prism }, glow) {
    for (const s of [-1, 1]) {
      box(INK, s * 2.6, 2.3, 0, 0.24, 5, 0.24)
      box(0x7d1a2b, s * 2.6 + 0.52, 3.5, 0, 1, 2.3, 0.07)
      box(0xf4e9cf, s * 2.6 + 0.52, 3.7, 0.05, 0.56, 0.56, 0.05)
    }
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9
      prism(0xe8dcc0, sin(a) * 3.4, 0, cos(a) * 3.4, 0.24, 0.17, 0.34, 6, a)
      glow.box(0xff3f4f, sin(a) * 3.4, 0.2, cos(a) * 3.4 + 0.2, 0.2, 0.07, 0.05)
    }
  },
  cursed({ box, prism }, glow) {
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6
      prism(0xe8e0d0, sin(a) * 2.5, 0, cos(a) * 2.5, 0.12, 0.1, 0.62, 6)
      glow.prism(0xd46bff, sin(a) * 2.5, 0.62, cos(a) * 2.5, 0.11, 0.01, 0.36, 5)
      box(INK, sin(a + 0.52) * 3.3, 0.8, cos(a + 0.52) * 3.3, 0.14, 1.8, 0.14, 0, 0, 0.16)
      glow.box(0xfff3d0, sin(a + 0.52) * 3.3, 1.3, cos(a + 0.52) * 3.3 + 0.1, 0.24, 0.62, 0.03)
    }
  },
  meteor({ prism, box }, glow) {
    for (let i = 0; i < 9; i++) {
      const a = (i * TAU) / 9
      prism(0x3e4358, sin(a) * 2.4, -0.25, cos(a) * 2.4, 0.62, 0.3, 0.8 + (i % 3) * 0.3, 5, a)
    }
    glow.prism(0x7de8ff, 0, -0.2, 0, 0.42, 0.04, 1.6, 5, 0.4)
    glow.prism(0xffe27a, 0.42, -0.2, 0.2, 0.26, 0.02, 0.95, 5, 1)
    glow.prism(0x9ff4ff, -0.36, -0.2, -0.16, 0.24, 0.02, 0.8, 5, 0)
  },
}
export function model(kind) {
  if (!models.has(kind)) {
    const a = makeBuilder(), b = makeBuilder()
    designs[kind](a, b)
    models.set(kind, [a.finish('Monument', matte), b.finish('Glow', lamp)])
  }
  const g = new T.Group()
  for (const m of models.get(kind)) if (m) {
    const copy = m.clone()
    if (copy.name === 'Glow') copy.castShadow = copy.receiveShadow = false
    g.add(copy)
  }
  return g
}

const column = new T.CylinderGeometry(1, 1.8, 1, 9, 1, true)
function beam(color, r, h, opacity) {
  const m = new T.Mesh(column, new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending }))
  m.scale.set(r, h, r)
  return m
}

export function buildProps(world, land) {
  const group = new T.Group()
  const live = new Map()
  const pillars = new Map()
  let clock = 0
  // Pillars of light are the long-distance signposts of the open world.
  function light(key, color, r, h, at, on, opacity = 0.24) {
    let m = pillars.get(key)
    if (!on) {
      if (m) m.visible = false
      return
    }
    if (!m) {
      m = beam(color, r, h, opacity)
      pillars.set(key, m)
      group.add(m)
    }
    m.visible = true
    m.position.set(at.x, at.y + h / 2 - 1, at.z)
  }
  function update(time, w) {
    const { p } = w
    if (time < clock || time - clock > 0.25) {
      clock = time
      for (const s of land.sites) {
        if (!designs[s.kind]) continue
        const d = Math.hypot(s.x - p.x, s.z - p.z)
        let g = live.get(s.id)
        if (!g && d < 230) {
          g = model(s.kind)
          g.position.set(s.x, s.y - 0.04, s.z)
          g.rotation.y = s.kind === 'crypt' ? mouthOf(land, s) : s.kind === 'merchant' ? Math.atan2(land.spawn.x - s.x || 1, land.spawn.z - s.z) : s.id * 2.4
          group.add(g)
          live.set(s.id, g)
        } else if (g && d > 270) {
          g.removeFromParent()
          live.delete(s.id)
          g = null
        }
        if (g) for (const m of g.children) if (m.name === 'Glow') m.visible = !(done(w, s.id) && s.kind !== 'crypt' && s.kind !== 'merchant')
        // Digging the ground away takes the prop with it.
        if (g) g.visible = !(s.kind === 'meteor' && done(w, s.id)) && (s.kind === 'crypt' || land.get(s.x, s.y - 0.5, s.z))
        if (s.kind === 'crypt') light('c' + s.id, done(w, s.id) ? 0x6f7fb8 : 0xa25bff, 3.4, 210, s, d > 26 && !(done(w, s.id) && d > 700), 0.26)
      }
      for (const s of land.sites) if (s.kind === 'treasure') light('t' + s.id, 0xffdc55, 0.7, 90, s, w.pins.includes(s.id), 0.42)
      if (w.waypoint) light('way', 0xff5d7a, 1.3, 170, { ...w.waypoint, y: land.macroInfo(w.waypoint.x, w.waypoint.z).h }, true, 0.34)
      else light('way', 0, 0, 0, w.gate, false)
    }
    for (const [key, m] of pillars) if (m.visible && key[0] === 't') m.material.opacity = 0.36 + 0.14 * sin(time * 3)
  }
  function dispose() {
    for (const m of pillars.values()) m.material.dispose()
    group.clear()
  }
  return { group, update, dispose }
}

// ---- Small things that can be picked up or smashed ----
const small = {
  pot({ prism }, glow) {
    prism(0x8a4b33, 0, 0, 0, 0.2, 0.34, 0.28, 8)
    prism(0xa75d3d, 0, 0.28, 0, 0.34, 0.22, 0.26, 8)
    prism(0x2f6d74, 0, 0.3, 0, 0.35, 0.33, 0.07, 8)
    prism(0x5e3023, 0, 0.54, 0, 0.17, 0.23, 0.1, 8)
  },
  crate({ box }) {
    box(0x9a6a3c, 0, 0.36, 0, 0.68, 0.7, 0.68)
    for (const y of [0.05, 0.67]) box(0x6a4223, 0, y, 0, 0.76, 0.11, 0.76)
    for (const x of [-0.33, 0.33]) for (const z of [-0.33, 0.33]) box(0x6a4223, x, 0.36, z, 0.12, 0.72, 0.12)
    box(0xe8d9a8, 0, 0.38, 0.35, 0.28, 0.3, 0.02)
  },
  lantern({ box, prism }) {
    prism(0x575a72, 0, 0, 0, 0.42, 0.34, 0.2, 6)
    box(0x6c6f86, 0, 0.55, 0, 0.24, 0.8, 0.24)
    prism(0x7f8399, 0, 0.92, 0, 0.36, 0.44, 0.12, 6)
    for (const x of [-0.24, 0.24]) for (const z of [-0.24, 0.24]) box(0x575a72, x, 1.25, z, 0.09, 0.46, 0.09)
    prism(0x575a72, 0, 1.46, 0, 0.62, 0.1, 0.34, 6)
  },
  kodama({ dome, prism, box }, glow) {
    glow.prism(0xf2fff4, 0, 0, 0, 0.13, 0.1, 0.24, 7)
    glow.dome(0xf2fff4, 0, 0.3, 0, 0.24, 0.24, 9, 4)
    glow.prism(0xe2f8e6, 0, 0.2, 0, 0.17, 0.24, 0.11, 9)
    for (const [x, y, r] of [[-0.09, 0.36, 0.05], [0.09, 0.38, 0.06], [0.01, 0.26, 0.035]]) glow.box(0x23423a, x, y, 0.21, r, r * 1.3, 0.05)
    glow.box(0x6fdc7a, 0.06, 0.6, 0, 0.18, 0.05, 0.1, 0.5, 0, 0.5)
    glow.box(0x6fdc7a, -0.05, 0.6, 0, 0.16, 0.05, 0.1, -0.4, 0, -0.5)
  },
  relic({ box, prism }, glow) {
    box(0x4a2c58, 0, 0.22, 0, 0.82, 0.42, 0.62)
    for (const y of [0.05, 0.42]) box(0xffc642, 0, y, 0, 0.88, 0.07, 0.68)
    for (const x of [-0.3, 0.3]) box(0xffc642, x, 0.23, 0, 0.08, 0.44, 0.66)
    glow.prism(0xfff0a0, 0, 0.5, 0, 0.17, 0.02, 0.42, 4)
    glow.box(0xff5d6e, 0, 0.24, 0.33, 0.18, 0.18, 0.03, 0, 0, PI / 4)
  },
  star({ prism }, glow) {
    glow.prism(0x7de8ff, 0, 0, 0, 0.2, 0.3, 0.34, 5)
    glow.prism(0xb8f8ff, 0, 0.34, 0, 0.3, 0.01, 0.5, 5)
    glow.prism(0xffe27a, 0.26, 0, 0.08, 0.12, 0.01, 0.44, 5, 0.5)
  },
  key({ box, prism }, glow) {
    for (let i = 0; i < 8; i++) glow.box(0xffd44d, 0.2 * sin((i * PI) / 4), 0.98 + 0.2 * cos((i * PI) / 4), 0, 0.17, 0.09, 0.09, 0, 0, (-i * PI) / 4)
    glow.box(0xffc531, 0, 0.44, 0, 0.1, 0.72, 0.09)
    glow.box(0xffc531, 0.13, 0.16, 0, 0.2, 0.08, 0.09)
    glow.box(0xffc531, 0.1, 0.32, 0, 0.15, 0.08, 0.09)
  },
  cache({ box }, glow) {
    box(0x7a4a2c, 0, 0.26, 0, 0.8, 0.46, 0.56)
    box(0x8f5a35, 0, 0.54, 0, 0.84, 0.16, 0.6)
    box(0x4b5570, 0, 0.3, 0, 0.12, 0.62, 0.62)
    glow.box(0xffd97a, 0, 0.4, 0.31, 0.15, 0.16, 0.04)
  },
}
Object.assign(designs, small)
export const isProp = (kind) => !!small[kind]
export const markOf = (w, s) => marks[s.kind] && flag(w, s.id) & 1
