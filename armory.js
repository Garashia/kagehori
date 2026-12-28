// Weapon models. The grip sits at the origin and +Y runs towards the tip.
import { part, ink, coal, gold, sun, snow, silver, ruby, wine } from './rig.js?v=7.0.0'

const steel = { blade: silver, edge: snow, grip: ink, glow: gold }
// Named arms share the shapes but never the colours.
export const finishes = [
  { blade: 0xffd93b, edge: 0xfffbd0, grip: 0x243c9c, glow: 0x7fd0ff },
  { blade: 0xb5603a, edge: 0xffb872, grip: 0x4a2820, glow: 0xff8a3c },
  { blade: 0x33284d, edge: 0xff5a4c, grip: 0x17121f, glow: 0xffc94d },
  { blade: 0x3f9a6a, edge: 0xccffb4, grip: 0x5a3a20, glow: 0xffb84a },
  { blade: 0xaebfff, edge: 0xffffff, grip: 0x3c3f8c, glow: 0xdfe6ff },
  { blade: 0x2f8f7a, edge: 0xecfff4, grip: 0x7a1f26, glow: 0x8dffdf },
  { blade: 0x7fdcff, edge: 0xf4ffff, grip: 0x24509c, glow: 0xaef4ff },
  { blade: 0x3a3150, edge: 0xff5f7a, grip: 0x1b1626, glow: 0xff3f60 },
  { blade: 0x6b5cff, edge: 0xfff3a8, grip: 0x2b2a6a, glow: 0xffe98c },
  { blade: 0x2f7f93, edge: 0x9ff5e8, grip: 0xb98431, glow: 0x5fffe2 },
  { blade: 0xff6a2b, edge: 0xffe07a, grip: 0x5c1f1a, glow: 0xffb03c },
  { blade: 0x9ee85a, edge: 0xf6ffd0, grip: 0x2c5f38, glow: 0xd4ff7a },
  { blade: 0xffc02e, edge: 0xfff2b0, grip: 0xc42a30, glow: 0xffe27a },
  { blade: 0x5b2a86, edge: 0xff4f9a, grip: 0x1c1230, glow: 0xd16bff },
  { blade: 0x4f93f0, edge: 0xffffff, grip: 0x24305c, glow: 0xffd84f },
  { blade: 0xff8ad0, edge: 0xfff0a8, grip: 0x6d3bc0, glow: 0xffb8ec },
]

const shapes = {
  katana: (c) => ({ hull, plate, gem }) => {
    hull([[-0.225, 0.045, 0.045, c.glow], [-0.171, 0.045, 0.045, c.grip], [0.142, 0.042, 0.042, gold], [0.16, 0.115, 0.115, c.glow], [0.208, 0.115, 0.115, c.grip], [0.264, 0.049, 0.049, c.grip]], 8)
    plate(c.blade, 0.026, [[-0.066, 0.25], [0.07, 0.25], [0.078, 0.92], [0.036, 1.26], [-0.054, 1.1]], 0.052, c.grip)
    plate(c.edge, 0.036, [[-0.062, 0.25], [-0.012, 0.25], [0.034, 1.26], [-0.06, 1.09]], 0.018)
    gem(c.glow, 0, 0.36, 0.045, 0.036, 0.06)
  },
  twin: (c) => ({ hull, plate }) => {
    hull([[-0.17, 0.04, 0.04, c.glow], [-0.13, 0.042, 0.042, c.grip], [0.1, 0.04, 0.04, gold], [0.12, 0.092, 0.092, c.glow], [0.155, 0.092, 0.092, c.grip], [0.2, 0.042, 0.042, c.grip]], 7)
    plate(c.blade, 0.024, [[-0.05, 0.19], [0.08, 0.19], [0.12, 0.52], [0.03, 0.86], [-0.03, 0.6]], 0.048, c.grip)
    plate(c.edge, 0.034, [[0.045, 0.2], [0.08, 0.19], [0.12, 0.52], [0.03, 0.86], [0.07, 0.52]], 0.016)
  },
  hammer: (c) => ({ hull, place, gem }) => {
    hull([[-0.3, 0.05, 0.05, c.glow], [-0.24, 0.045, 0.045, c.grip], [0.86, 0.05, 0.05, gold], [0.9, 0.08, 0.08, gold]], 7)
    place([0, 1.06, 0], [Math.PI / 2, 0, 0], () => {
      hull([[-0.42, 0.2, 0.2, c.edge], [-0.37, 0.26, 0.26, c.blade], [-0.2, 0.23, 0.23, c.glow], [-0.15, 0.21, 0.21, c.blade], [0.15, 0.23, 0.23, c.glow], [0.2, 0.26, 0.26, c.blade], [0.37, 0.24, 0.24, c.edge], [0.42, 0.18, 0.18, c.edge]], 8)
    })
    gem(c.glow, 0, 1.06, 0.24, 0.09, 0.11)
  },
  chain: (c) => ({ hull, plate, oval }) => {
    hull([[-0.24, 0.045, 0.045, gold], [-0.19, 0.045, 0.045, c.grip], [0.46, 0.045, 0.045, c.glow], [0.52, 0.06, 0.06, c.grip], [0.58, 0.045, 0.045, c.grip]], 7)
    plate(c.blade, 0.02, [[-0.03, 0.42], [-0.02, 0.6], [0.24, 0.62], [0.27, 0.52]], 0.045, c.grip)
    plate(c.blade, 0.02, [[0.24, 0.62], [0.27, 0.52], [0.52, 0.3], [0.44, 0.52]], 0.045, c.grip)
    plate(c.edge, 0.03, [[0.02, 0.45], [0.27, 0.52], [0.52, 0.3], [0.25, 0.485]], 0.015)
    for (let i = 0; i < 7; i++) oval(i % 2 ? c.glow : 0x59617c, [-0.03 - i * 0.055, -0.3 - 0.08 * Math.sin(i * 0.55), 0.03 + 0.05 * (i % 2)], 0.034, 0.038, 0.026, 6)
    oval(c.glow, [-0.43, -0.36, 0.05], 0.085, 0.095, 0.085, 6)
  },
  bow: (c) => ({ rod, hull, oval }) => {
    hull([[-0.13, 0.05, 0.05, gold], [-0.1, 0.055, 0.055, c.grip], [0.1, 0.055, 0.055, gold], [0.13, 0.05, 0.05, gold]], 7)
    const path = [[0, 0.12, 0], [0, 0.4, 0.05], [0, 0.66, -0.06], [0, 0.86, -0.25], [0, 0.94, -0.21]]
    for (const s of [1, -1])
      for (let i = 1; i < path.length; i++) {
        const [a, b] = [path[i - 1], path[i]]
        rod(i % 2 ? c.blade : c.grip, [0, a[1] * s, a[2]], [0, b[1] * s, b[2]], 0.055 - i * 0.007, 0.049 - i * 0.007, 6)
      }
    for (const s of [1, -1]) oval(c.glow, [0, 0.94 * s, -0.21], 0.04, 0.05, 0.04, 6)
    rod(c.edge, [0, -0.88, -0.24], [0, 0.88, -0.24], 0.01, 0.01, 4)
  },
  lance: (c) => ({ hull, face }) => {
    hull([[-0.55, 0.05, 0.05, c.glow], [-0.48, 0.042, 0.042, c.grip], [0.62, 0.045, 0.045, gold], [0.66, 0.13, 0.13, c.glow], [0.72, 0.15, 0.15, c.grip], [0.78, 0.13, 0.13, c.blade], [1.42, 0.008, 0.008, c.edge]], 8)
    for (let j = 0; j < 3; j++) {
      let last
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, a = (j * Math.PI * 2) / 3 + t * 5, y = 0.77 + 0.66 * t, r = 0.2 * (1 - t) + 0.004
        const pt = (u, k) => [r * k * Math.sin(u), y, r * k * Math.cos(u)]
        const rim = [pt(a - 0.8, 0.62), pt(a, 1.25), pt(a + 0.9, 0.64)]
        if (last) {
          face(c.edge, last[0], last[1], rim[1], rim[0])
          face(c.blade, last[1], last[2], rim[2], rim[1])
        }
        last = rim
      }
    }
  },
  fan: (c) => ({ hull, plate, gem }) => {
    hull([[-0.2, 0.05, 0.03, c.glow], [-0.16, 0.05, 0.03, c.grip], [0.12, 0.055, 0.034, gold], [0.17, 0.06, 0.04, gold]], 6)
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.27, b = a - 0.15, d = a + 0.15
      const at = (u, r) => [Math.sin(u) * r, 0.08 + Math.cos(u) * r]
      plate(i % 2 ? c.blade : c.grip, 0.012 + 0.006 * (i & 1), [at(b, 0.1), at(d, 0.1), at(d, 0.74), at(a, 0.8), at(b, 0.74)], 0.03, c.glow)
      plate(c.edge, 0.03, [at(b, 0.64), at(d, 0.64), at(d, 0.73), at(a, 0.79), at(b, 0.73)], 0.012)
    }
    gem(c.glow, 0, 0.42, 0.05, 0.1, 0.1)
  },
  cannon: (c) => ({ hull, oval }) => {
    hull([[-0.42, 0.13, 0.13, c.glow], [-0.36, 0.17, 0.17, c.grip], [-0.1, 0.18, 0.18, gold], [-0.05, 0.19, 0.19, c.blade], [0.42, 0.165, 0.165, gold], [0.47, 0.2, 0.2, c.glow], [0.56, 0.225, 0.225, c.edge], [0.62, 0.2, 0.2, coal], [0.6, 0.12, 0.12, coal]], 9)
    oval(c.grip, [0, 0.0, -0.2], 0.06, 0.14, 0.09, 6)
    oval(c.glow, [0, -0.24, 0.2], 0.05, 0.05, 0.05, 6)
  },
}

export function weapon(parent, arm, uid = -1) {
  const c = finishes[uid] || steel
  const m = part(parent, 'arm-' + arm + uid, [0, 0, 0], shapes[arm](c))
  if (uid >= 0) m.scale.setScalar(1.16)
  return m
}
export { ruby, wine, sun }
