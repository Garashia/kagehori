// Eight more yokai. Same bench, same proportions, one silhouette each, so a
// crowd can be read at a glance from across a dark hall.
import { part, both, ink, coal, gold, sun, snow, ruby, fire, wine } from './rig.js?v=7.0.0'

const { sin, cos, PI, abs, max, min } = Math
const wave = (a) => sin(PI * a)

function eyes(plate, gem, z, y, w, c = sun, tilt = 0.05) {
  for (const s of both) {
    plate(coal, z, [[s * w * 0.18, y - 0.02], [s * w, y + tilt + 0.03], [s * w * 0.92, y - 0.07], [s * w * 0.35, y - 0.09]])
    plate(c, z + 0.012, [[s * w * 0.32, y - 0.03], [s * w * 0.9, y + tilt], [s * w * 0.8, y - 0.045], [s * w * 0.45, y - 0.065]])
  }
}

export function bone(rig) {
  const ivory = 0xefe4c4, shade = 0xb7a582, plateCol = 0x3b4a73
  const body = part(rig, 'bone-body', [0, 0.36, 0], ({ hull, rod, oval, plate, gem }) => {
    rod(shade, [0, 0, 0], [0, 0.42, -0.02], 0.055, 0.05, 6)
    for (let i = 0; i < 3; i++) hull([[0.1 + i * 0.11, 0.17 + i * 0.03, 0.13 + i * 0.012, ivory], [0.155 + i * 0.11, 0.18 + i * 0.03, 0.14, shade]], 8)
    hull([[-0.08, 0.17, 0.13, plateCol], [0.02, 0.21, 0.16, ink], [0.05, 0.19, 0.15, ink]], 'square')
    for (const s of both) {
      hull([[0.4, 0.001, 0.001, plateCol], [0.401, 0.002, 0.002, plateCol]], 6)
      oval(plateCol, [s * 0.32, 0.42, 0], 0.13, 0.1, 0.14, 'square')
      rod(gold, [s * 0.32, 0.5, 0], [s * 0.36, 0.56, 0], 0.05, 0.01, 5)
      rod(ivory, [s * 0.34, 0.38, 0], [s * 0.42, 0.17, 0.12], 0.045, 0.04, 6)
      rod(shade, [s * 0.09, -0.06, 0], [s * 0.13, -0.32, 0.03], 0.05, 0.04, 6)
      oval(ivory, [s * 0.13, -0.32, 0.08], 0.07, 0.05, 0.12, 6)
    }
  })
  const head = part(body, 'bone-head', [0, 0.72, 0.03], ({ hull, plate, rod, gem }) => {
    hull([[-0.27, 0.17, 0.17, ivory], [-0.16, 0.24, 0.23, ivory], [-0.05, 0.34, 0.31, ivory], [0.14, 0.36, 0.34, ivory], [0.28, 0.24, 0.24, shade]], 'square')
    for (const s of both) {
      plate(coal, 0.335, [[s * 0.05, 0.02], [s * 0.26, 0.09], [s * 0.25, -0.09], [s * 0.08, -0.1]])
      gem(0x66ffd9, s * 0.16, -0.01, 0.35, 0.045, 0.055)
    }
    plate(coal, 0.33, [[-0.03, -0.12], [0.03, -0.12], [0, -0.07]])
    for (let i = -2; i <= 2; i++) plate(snow, 0.26, [[i * 0.06 - 0.022, -0.17], [i * 0.06 + 0.022, -0.17], [i * 0.06 + 0.02, -0.25], [i * 0.06 - 0.02, -0.25]], 0.05)
    hull([[0.12, 0.42, 0.39, ink], [0.17, 0.44, 0.41, gold], [0.2, 0.42, 0.39, plateCol], [0.34, 0.24, 0.23, plateCol], [0.38, 0.1, 0.1, gold]], 8)
    for (const s of both) rod(gold, [s * 0.12, 0.22, 0.38], [s * 0.34, 0.5, 0.36], 0.05, 0.008, 5)
  })
  const blade = part(body, 'bone-sword', [0.44, 0.13, 0.15], ({ hull, plate }) => {
    hull([[-0.16, 0.035, 0.035, wine], [0.08, 0.035, 0.035, gold], [0.1, 0.09, 0.09, gold], [0.13, 0.04, 0.04, ink]], 6)
    plate(0x9fb3c9, 0.018, [[-0.05, 0.12], [0.05, 0.12], [0.07, 0.62], [0.02, 0.95], [-0.045, 0.7]], 0.036, 0x586a86)
  })
  return (t, m, a) => {
    const lift = wave(min(1, a * 1.2)), cut = max(0, a - 0.75) * 4
    body.position.set(0, 0.36 + abs(sin(t * 9)) * 0.05 * m, 0)
    body.rotation.set(0.1 * m - 0.2 * lift + 0.4 * cut, 0.16 * sin(t * 9) * m - 0.4 * lift + 0.6 * cut, 0.05 * sin(t * 9) * m)
    head.rotation.set(-0.35, 0.08 * sin(t * 2.4), 0.06 * sin(t * 5))
    blade.rotation.set(0.5 - 1.7 * lift + 2 * cut, 0, -0.55)
  }
}
export function wisp(rig) {
  const body = part(rig, 'wisp-skull', [0, 0.72, 0], ({ hull, plate, gem }) => {
    hull([[-0.24, 0.15, 0.14, 0x4fd8ff], [-0.12, 0.27, 0.25, 0xc8fbff], [0.1, 0.33, 0.3, 0xe9ffff], [0.24, 0.22, 0.21, 0x9ceeff]], 8)
    for (const s of both) plate(0x0a2150, 0.29, [[s * 0.06, 0], [s * 0.23, 0.08], [s * 0.21, -0.08], [s * 0.1, -0.1]])
    for (const s of both) gem(fire, s * 0.15, -0.01, 0.31, 0.035, 0.045)
    plate(0x0a2150, 0.22, [[-0.09, -0.13], [0.09, -0.13], [0.06, -0.2], [-0.06, -0.2]])
  })
  const flames = [0, 1, 2, 3, 4].map((i) =>
    part(body, 'wisp-flame' + (i % 3), [0, 0, 0], ({ rod }) => {
      const c = [0x25a8ff, 0x59e4ff, 0x7a6bff][i % 3]
      rod(c, [0, -0.16, -0.06], [0, 0.14, -0.13], 0.25, 0.24, 6)
      rod(c, [0, 0.14, -0.13], [0, 0.42, -0.22], 0.24, 0.13, 6)
      rod(c, [0, 0.42, -0.22], [0.05, 0.74, -0.36], 0.13, 0.004, 6)
    }),
  )
  return (t, m, a) => {
    body.position.y = 0.74 + 0.07 * sin(t * 3.1) + 0.12 * wave(a)
    body.scale.setScalar(1 + 0.22 * wave(a))
    body.rotation.x = -0.2 + 0.15 * m
    flames.forEach((f, i) => {
      f.rotation.set(-0.25 - 0.3 * m + 0.1 * sin(t * 9 + i), i * 1.256, 0.16 * sin(t * 11 + i * 2))
      f.scale.set(0.8, 0.85 + 0.25 * sin(t * 13 + i * 1.7) + 0.3 * wave(a), 0.8)
    })
  }
}
export function golem(rig) {
  const stone = 0x7e8596, dark = 0x474d63, moss = 0x4fae7c
  const body = part(rig, 'golem-body', [0, 0.52, 0], ({ hull, oval, plate, gem, place }) => {
    hull([[-0.14, 0.34, 0.28, dark], [0.06, 0.52, 0.4, stone], [0.4, 0.66, 0.5, stone], [0.66, 0.52, 0.42, moss], [0.76, 0.3, 0.26, moss]], 'square')
    for (const [x, y, z, r] of [[-0.34, 0.55, 0.36, 0.13], [0.4, 0.2, 0.36, 0.12], [0.1, 0.72, -0.2, 0.2]]) oval(dark, [x, y, z], r, r * 0.8, r, 6)
    plate(coal, 0.5, [[-0.34, 0.34], [0.34, 0.34], [0.28, 0.18], [-0.28, 0.18]])
    for (const s of both) gem(0xffc74a, s * 0.17, 0.26, 0.52, 0.07, 0.055)
    place([0, 0.02, 0.4], [0, 0, 0], () => gem(gold, 0, 0, 0.05, 0.1, 0.1))
  })
  // Three slabs that visibly fall off as the armour breaks.
  const slabs = [[0, 0.95, 0.06, 0], [-0.6, 0.46, 0.14, 0.4], [0.6, 0.46, 0.14, -0.4]].map(([x, y, z, r], i) => {
    const s = part(body, 'golem-slab' + (i ? 1 : 0), [x, y - 0.2, z], ({ hull, oval }) => {
      hull([[-0.16, 0.24, 0.28, 0x9fb1c9], [-0.05, 0.32, 0.36, 0xc5d3e4], [0.1, 0.3, 0.34, 0x9fb1c9], [0.2, 0.16, 0.2, 0xe6eef6]], 'square')
      oval(gold, [0, 0, 0.35], 0.06, 0.06, 0.03, 6)
    })
    s.rotation.z = r
    return s
  })
  const arms = both.map((s) =>
    part(body, 'golem-arm', [s * 0.62, 0.38, 0.02], ({ rod, oval }) => {
      rod(dark, [0, 0, 0], [0, -0.38, 0.1], 0.15, 0.13, 6)
      oval(stone, [0, -0.52, 0.16], 0.24, 0.2, 0.24, 'square')
    }),
  )
  const legs = both.map((s) => part(rig, 'golem-leg', [s * 0.24, 0.36, 0], ({ rod, oval }) => {
    rod(dark, [0, 0.05, 0], [0, -0.22, 0], 0.17, 0.16, 6)
    oval(stone, [0, -0.27, 0.05], 0.2, 0.09, 0.24, 'square')
  }))
  rig.userData.armor = (n) => slabs.forEach((s, i) => (s.visible = n > i || (n > 0 && i === 0)))
  return (t, m, a) => {
    const up = wave(min(1, a / 0.7) * 0.5), down = max(0, (a - 0.72) / 0.28) ** 2
    const step = sin(t * 6) * m
    body.position.y = 0.52 + 0.04 * abs(step) + 0.1 * (up - down)
    body.rotation.set(0.05 * m - 0.24 * up + 0.5 * down, 0, 0.07 * step)
    for (let i = 0; i < 2; i++) {
      arms[i].rotation.set(-2.5 * (up - down) + 0.4 * step * both[i], 0, 0.16 * both[i])
      legs[i].rotation.x = 0.6 * step * both[i]
    }
  }
}
export function weasel(rig) {
  const fur = 0xf0ead8, back = 0x8fb7a8, tip = 0x3b5f63
  const body = part(rig, 'weasel-body', [0, 0.4, 0], ({ rod, oval, hull }) => {
    rod(back, [0, 0.02, -0.38], [0, 0.1, 0.2], 0.2, 0.19, 7)
    rod(fur, [0, 0.08, 0.18], [0, 0.26, 0.36], 0.18, 0.15, 7)
    oval(fur, [0, -0.03, -0.1], 0.16, 0.13, 0.3, 7)
    for (const s of both) {
      rod(back, [s * 0.12, -0.02, -0.28], [s * 0.15, -0.36, -0.24], 0.07, 0.045, 5)
      rod(back, [s * 0.12, 0.04, 0.14], [s * 0.14, -0.36, 0.16], 0.06, 0.04, 5)
    }
  })
  const head = part(body, 'weasel-head', [0, 0.4, 0.42], ({ hull, oval, rod, plate, gem }) => {
    oval(fur, [0, 0, 0], 0.27, 0.23, 0.25, 'square')
    rod(fur, [0, -0.06, 0.18], [0, -0.09, 0.4], 0.13, 0.05, 6)
    oval(ink, [0, -0.08, 0.41], 0.045, 0.04, 0.04, 5)
    eyes(plate, gem, 0.252, 0.03, 0.19, 0xff5a4a, 0.07)
    for (const s of both) rod(tip, [s * 0.16, 0.16, -0.02], [s * 0.25, 0.4, -0.08], 0.09, 0.01, 5)
    plate(ruby, 0.255, [[-0.04, 0.12], [0.04, 0.12], [0, 0.19]])
  })
  const tail = part(body, 'weasel-tail', [0, 0.06, -0.4], ({ rod }) => {
    rod(back, [0, 0, 0], [0, 0.16, -0.3], 0.13, 0.17, 6)
    rod(back, [0, 0.16, -0.3], [0, 0.46, -0.5], 0.17, 0.13, 6)
    rod(tip, [0, 0.46, -0.5], [0, 0.78, -0.48], 0.13, 0.004, 6)
  })
  const blades = both.map((s) => part(body, 'weasel-sickle' + s, [s * 0.2, 0.08, 0.24], ({ plate, rod }) => {
    rod(tip, [0, 0, 0], [s * 0.12, 0.05, 0.05], 0.05, 0.04, 5)
    plate(0xcfe7f5, 0.02, [[s * 0.1, 0.02], [s * 0.18, 0.16], [s * 0.42, 0.3], [s * 0.74, 0.22], [s * 0.4, 0.2], [s * 0.2, 0.0]].slice(0, 5), 0.03, 0x5f8ca8)
  }))
  return (t, m, a) => {
    const crouch = wave(min(1, a * 0.6)), run = sin(t * 17) * m
    body.position.set(0, 0.4 - 0.15 * crouch + 0.07 * abs(run), 0)
    body.rotation.x = 0.16 * run + 0.18 * crouch
    head.rotation.set(-0.42 - 0.2 * crouch, 0.1 * sin(t * 3), 0)
    tail.rotation.set(0.15 * sin(t * 6) - 0.3 * crouch, 0.35 * sin(t * 4.3), 0)
    for (let i = 0; i < 2; i++) blades[i].rotation.set(-0.3 - 1.1 * crouch, both[i] * (0.2 + 0.5 * crouch), both[i] * 0.3)
  }
}
export function mole(rig) {
  const fur = 0x6b4a5c, belly = 0xc99a83
  const body = part(rig, 'mole-body', [0, 0.42, 0], ({ hull, oval, plate, gem, rod }) => {
    hull([[-0.32, 0.26, 0.24, fur], [-0.12, 0.43, 0.37, fur], [0.16, 0.44, 0.38, fur], [0.4, 0.3, 0.28, fur], [0.5, 0.14, 0.14, 0x8a6274]], 8)
    oval(belly, [0, -0.08, 0.26], 0.26, 0.2, 0.16, 7)
    rod(belly, [0, 0.16, 0.3], [0, 0.11, 0.56], 0.15, 0.07, 7)
    for (let i = 0; i < 6; i++) rod(0xff7d92, [0, 0.11, 0.54], [0.12 * cos(i * 1.05), 0.11 + 0.12 * sin(i * 1.05), 0.58], 0.04, 0.012, 5)
    for (const s of both) {
      plate(coal, 0.385, [[s * 0.1, 0.23], [s * 0.27, 0.25], [s * 0.26, 0.2], [s * 0.12, 0.17]], 0.1)
      gem(sun, s * 0.19, 0.215, 0.395, 0.03, 0.02)
      oval(0x4c3344, [s * 0.17, -0.38, 0.1], 0.13, 0.06, 0.2, 6)
    }
    // A hard hat, naturally.
    hull([[0.36, 0.42, 0.39, 0xd89a1c], [0.41, 0.43, 0.4, 0xffc531], [0.55, 0.28, 0.26, 0xffc531], [0.62, 0.1, 0.1, 0xffdf77]], 8)
    oval(snow, [0, 0.47, 0.36], 0.08, 0.08, 0.05, 6)
  })
  const claws = both.map((s) => part(body, 'mole-claw' + s, [s * 0.4, 0.02, 0.14], ({ oval, rod }) => {
    oval(belly, [0, 0, 0], 0.17, 0.14, 0.17, 6)
    for (let i = -1; i < 2; i++) rod(snow, [i * 0.09, 0, 0.12], [i * 0.12, -0.05, 0.38], 0.045, 0.006, 5)
  }))
  const mound = part(rig, 'mole-mound', [0, 0, 0], ({ hull, oval }) => {
    hull([[-0.05, 0.62, 0.62, 0x6f4a35], [0.14, 0.45, 0.45, 0x8b5e3f], [0.27, 0.2, 0.2, 0xa87650]], 7)
    for (let i = 0; i < 5; i++) oval(0x8b5e3f, [0.62 * cos(i * 1.26), 0.02, 0.62 * sin(i * 1.26)], 0.13, 0.08, 0.13, 5)
  })
  rig.userData.under = (on) => {
    body.visible = !on
    mound.visible = on
  }
  return (t, m, a) => {
    const lift = wave(a)
    body.position.y = 0.42 + 0.05 * abs(sin(t * 8)) * m + 0.2 * lift
    body.rotation.set(-0.34 + 0.2 * m, 0, 0.06 * sin(t * 8) * m)
    for (let i = 0; i < 2; i++) claws[i].rotation.set(-0.5 + 0.6 * sin(t * 8 + i * PI) * m - 1.3 * lift, 0, 0)
    mound.scale.set(1 + 0.1 * sin(t * 21) + a * 0.5, 1 + 0.16 * sin(t * 17) + a * 1.1, 1 + 0.1 * cos(t * 19) + a * 0.5)
    mound.rotation.y = t * 2
  }
}
export function mimic(rig) {
  const wood = 0x9c3217, band = 0xffab26
  const body = part(rig, 'mimic-base', [0, 0.1, 0], ({ hull, rod, oval, plate }) => {
    hull([[-0.06, 0.5, 0.35, wood], [0.38, 0.56, 0.4, wood], [0.4, 0.46, 0.3, 0x5b1026]], 'square')
    for (const y of [0.02, 0.33]) hull([[y - 0.04, 0.55, 0.4, band], [y + 0.04, 0.58, 0.43, band]], 'square')
    for (let i = -3; i <= 3; i++) rod(snow, [i * 0.13, 0.36, 0.36], [i * 0.13, 0.55, 0.39], 0.06, 0.004, 5)
    for (const s of both) rod(0x5b1026, [s * 0.3, -0.04, 0.1], [s * 0.42, -0.1, 0.24], 0.1, 0.08, 6)
  })
  const tongue = part(body, 'mimic-tongue', [0, 0.38, 0.2], ({ rod }) => {
    rod(0xff4d86, [0, 0, 0], [0, 0.05, 0.34], 0.13, 0.13, 6)
    rod(0xff4d86, [0, 0.05, 0.34], [0.04, -0.16, 0.6], 0.13, 0.06, 6)
    rod(0xff86ab, [0.04, -0.16, 0.6], [0.06, -0.1, 0.72], 0.06, 0.01, 6)
  })
  const lid = part(body, 'mimic-lid', [0, 0.4, -0.36], ({ hull, rod, place, plate, gem }) => {
    place([0, 0, 0.38], [0, 0, 0], () => {
      hull([[0, 0.57, 0.42, wood], [0.14, 0.56, 0.4, wood], [0.29, 0.38, 0.27, 0xb8461f]], 'square')
      hull([[0.01, 0.59, 0.44, band], [0.08, 0.59, 0.44, band]], 'square')
      for (let i = -3; i <= 3; i++) rod(snow, [i * 0.13 + 0.05, 0.02, 0.37], [i * 0.13 + 0.05, -0.16, 0.39], 0.055, 0.004, 5)
      for (const s of both) {
        gem(sun, s * 0.22, 0.19, 0.44, 0.11, 0.1)
        gem(coal, s * 0.2, 0.18, 0.46, 0.035, 0.07)
      }
    })
  })
  let shut = false
  rig.userData.hide = (on) => (shut = on)
  return (t, m, a) => {
    const chomp = abs(sin(t * 7)) * m, bite = wave(a)
    lid.rotation.x = shut ? -0.03 - 0.03 * max(0, sin(t * 1.3)) : -0.5 - 0.35 * chomp - 0.6 * bite
    tongue.visible = !shut || sin(t * 0.9) > 0.86
    body.position.y = shut ? 0.1 : 0.1 + 0.2 * abs(sin(t * 7)) * m + 0.16 * bite
    body.rotation.set(shut ? 0 : -0.12 * bite, 0, shut ? 0 : 0.08 * sin(t * 7) * m)
    tongue.rotation.y = 0.4 * sin(t * 5)
  }
}
export function spider(rig) {
  const shell = 0x3a2f63, mark = 0xffc23d
  const body = part(rig, 'spider-body', [0, 0.46, 0], ({ oval, hull, plate, gem, rod }) => {
    oval(shell, [0, 0.1, -0.36], 0.4, 0.33, 0.44, 8)
    for (let i = 0; i < 3; i++) oval(i % 2 ? ruby : mark, [0, 0.34 - i * 0.05, -0.2 - i * 0.2], 0.17 - i * 0.03, 0.05, 0.08, 6)
    oval(0x51427f, [0, 0.02, 0.16], 0.28, 0.23, 0.26, 'square')
    for (const s of both) {
      gem(ruby, s * 0.11, 0.07, 0.43, 0.07, 0.07)
      gem(fire, s * 0.24, 0.12, 0.37, 0.04, 0.045)
      gem(sun, s * 0.07, 0.17, 0.4, 0.03, 0.03)
      rod(snow, [s * 0.09, -0.1, 0.38], [s * 0.05, -0.26, 0.47], 0.055, 0.004, 5)
    }
  })
  const legs = []
  for (const s of both)
    for (let i = 0; i < 4; i++) {
      const l = part(body, 'spider-leg' + s, [s * 0.18, 0.02, 0.24 - i * 0.14], ({ rod }) => {
        rod(shell, [0, 0, 0], [s * 0.42, 0.34, 0], 0.065, 0.05, 5)
        rod(mark, [s * 0.4, 0.32, 0], [s * 0.45, 0.32, 0], 0.075, 0.07, 5)
        rod(0x2b2349, [s * 0.44, 0.33, 0], [s * 0.72, -0.45, 0], 0.05, 0.01, 5)
      })
      l.userData = { s, i, yaw: s * (i - 1.4) * 0.42 }
      legs.push(l)
    }
  return (t, m, a) => {
    const rear = wave(a)
    body.position.y = 0.46 + 0.02 * sin(t * 5) + 0.12 * rear
    body.rotation.x = -0.12 - 0.42 * rear
    for (const l of legs) {
      const { s, i, yaw } = l.userData
      const k = sin(t * 15 + i * 1.9 + (s > 0 ? 0 : 1.6)) * m
      l.rotation.set(0, yaw + 0.25 * k, s * (0.16 * max(0, k) + (i === 0 ? 0.8 * rear : 0)))
    }
  }
}
export function tengu(rig) {
  const robe = 0x2f3b6e, wing = 0x23212f
  const body = part(rig, 'tengu-body', [0, 0.55, 0], ({ hull, rod, oval, plate, gem }) => {
    hull([[-0.22, 0.3, 0.24, snow], [0, 0.26, 0.21, robe], [0.1, 0.31, 0.24, robe], [0.3, 0.34, 0.25, robe], [0.38, 0.22, 0.18, wine]], 'square')
    for (const s of both) {
      rod(gold, [s * 0.05, 0.36, 0.2], [s * 0.18, 0.1, 0.25], 0.04, 0.03, 5)
      rod(wing, [s * 0.1, -0.2, 0], [s * 0.12, -0.46, 0.04], 0.05, 0.035, 5)
      rod(gold, [s * 0.12, -0.46, 0.04], [s * 0.12, -0.5, 0.2], 0.04, 0.01, 5)
      oval(ruby, [s * 0.12, 0.2, 0.26], 0.05, 0.05, 0.04, 6)
    }
  })
  const head = part(body, 'tengu-head', [0, 0.58, 0.02], ({ hull, rod, plate, gem, oval }) => {
    hull([[-0.21, 0.25, 0.23, wing], [-0.05, 0.33, 0.29, wing], [0.16, 0.32, 0.29, 0x35324a], [0.28, 0.18, 0.17, 0x35324a]], 'square')
    rod(0xffb12e, [0, -0.02, 0.26], [0, -0.1, 0.62], 0.11, 0.01, 6)
    eyes(plate, gem, 0.3, 0.07, 0.24, 0xff6a3c, 0.06)
    hull([[0.25, 0.11, 0.11, ink], [0.37, 0.13, 0.13, ink], [0.4, 0.1, 0.1, gold]], 6)
    for (const s of both) oval(snow, [s * 0.17, 0.3, 0.12], 0.06, 0.06, 0.06, 6)
  })
  const wings = both.map((s) => part(body, 'tengu-wing' + s, [s * 0.22, 0.26, -0.16], ({ plate, rod }) => {
    rod(0x4b465f, [0, 0, 0], [s * 0.62, 0.3, -0.06], 0.06, 0.03, 5)
    for (let i = 0; i < 5; i++) {
      const u = 0.1 + i * 0.14
      plate(i % 2 ? 0x2f2b40 : 0x443e5c, 0.012 * i - 0.04, [[s * u, 0.04 + u * 0.44], [s * (u + 0.17), 0.1 + u * 0.44], [s * (u + 0.22), -0.36 + i * 0.05], [s * (u + 0.1), -0.44 + i * 0.05]], 0.022, 0x17151f)
    }
  }))
  const staff = part(body, 'tengu-staff', [0.36, 0.05, 0.16], ({ rod, hull, oval }) => {
    rod(0x7a4a2a, [0, -0.52, 0], [0, 0.72, 0], 0.03, 0.03, 6)
    hull([[0.7, 0.12, 0.03, gold], [0.78, 0.16, 0.035, gold], [0.95, 0.11, 0.03, sun], [1.06, 0.01, 0.01, sun]], 8)
  })
  return (t, m, a) => {
    const draw = wave(min(1, a * 0.62))
    body.position.set(0, 0.6 + 0.07 * sin(t * 5), -0.16 * draw)
    body.rotation.set(0.18 * m - 0.3 * draw, 0, 0)
    head.rotation.x = -0.4 + 0.2 * draw
    for (let i = 0; i < 2; i++) wings[i].rotation.set(0, both[i] * -0.35, both[i] * (0.5 * sin(t * (9 + 5 * m)) + 0.6 * draw))
    staff.rotation.set(0.25 + 1.2 * draw, 0, -0.2)
  }
}

// A crown for the master of a labyrinth, so size is not the only tell.
export function crown(root, form) {
  const high = { mole: 1.12, bone: 1.36, spider: 0.86, golem: 1.2, tengu: 1.42 }[form]
  return part(root, 'crown-' + form, [0, high, 0], ({ hull, rod, gem, place }) => {
    hull([[-0.05, 0.27, 0.25, gold], [0.02, 0.29, 0.27, ruby], [0.06, 0.27, 0.25, gold]], 8)
    for (let i = 0; i < 5; i++) {
      const a = -1.1 + i * 0.55, r = 0.26
      rod(i === 2 ? sun : gold, [r * sin(a), 0.03, r * cos(a)], [r * 1.5 * sin(a), 0.2 + (i === 2 ? 0.16 : 0), r * 1.4 * cos(a)], 0.06, 0.006, 5)
    }
    gem(0x8dfff0, 0, 0.03, 0.29, 0.07, 0.08)
    for (const s of both)
      place([s * 0.2, 0.02, -0.06], [0, 0, -s * 0.5], () => {
        rod(ink, [0, 0, 0], [0, 0.24, 0], 0.07, 0.055, 6)
        rod(sun, [0, 0.24, 0], [s * 0.08, 0.5, 0.04], 0.055, 0.004, 6)
      })
  })
}
