// 影掘り • a painted panorama for each season. The last wash meets the
// island's distance fog, including when the player looks down over an edge.
const seasons = [
  // Zenith, middle sky, sunrise, fog, disc, cloud light and shadow,
  // mountain, sunlit slopes, snow, glacial blue, distance, woods and ink.
  [
    '#4955a3',
    '#f59b9a',
    '#ffde9f',
    '#ffdccb',
    '#fff9c6',
    '#ffede0',
    '#ae72a9',
    '#755897',
    '#d889a1',
    '#fff5cc',
    '#ffbdd0',
    '#b37fa8',
    '#553e7b',
    '#322a61',
  ],
  [
    '#473871',
    '#e05752',
    '#ffbd58',
    '#ffbf84',
    '#fffcad',
    '#ffe486',
    '#a62c54',
    '#753868',
    '#c4505a',
    '#ffe2a3',
    '#ff9081',
    '#c6566b',
    '#58254c',
    '#401a39',
  ],
  [
    '#0c113d',
    '#2a3389',
    '#8f80c9',
    '#a895d6',
    '#ecfbff',
    '#a8bbff',
    '#3f3f9e',
    '#403271',
    '#7167ac',
    '#e1f6ff',
    '#94a5f9',
    '#66539c',
    '#302553',
    '#151537',
  ],
  [
    '#2857ad',
    '#68cbea',
    '#f5dfeb',
    '#e1f4ff',
    '#fffef0',
    '#fffdff',
    '#92b9e0',
    '#4e7eb4',
    '#8ebce1',
    '#fffaf8',
    '#d7ebff',
    '#86afe5',
    '#376193',
    '#173b6c',
  ],
]
export function horizon(biome) {
  return parseInt(seasons[biome][3].slice(1), 16)
}

export function sky(biome) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 576
  const g = canvas.getContext('2d')
  const [zenith, blue, dawn, mist, sun, cream, shade, rock, lilac, snow, ice, ridge, navy, ink] =
    seasons[biome]
  let seed = 27113
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function gradient(y, h, ...stops) {
    const grad = g.createLinearGradient(0, y, 0, h)
    for (const [position, color] of stops) grad.addColorStop(position, color)
    return grad
  }
  function fill(y, h, color) {
    g.fillStyle = color
    g.fillRect(0, y, 1024, h - y)
  }
  function paint(path, color, alpha = 1) {
    g.fillStyle = color
    g.globalAlpha = alpha
    g.fill(typeof path === 'string' ? new Path2D(path) : path)
    g.globalAlpha = 1
  }
  function stroke(path, color, width, alpha) {
    g.strokeStyle = color
    g.lineWidth = width
    g.globalAlpha = alpha
    g.stroke(new Path2D(path))
    g.globalAlpha = 1
  }
  function oval(x, y, rx, ry, color, alpha) {
    const path = new Path2D()
    path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    paint(path, color, alpha)
  }

  const night = biome === 2
  fill(0, 576, gradient(0, 368, [0, zenith], [0.414, blue], [0.77, dawn], [1, mist]))
  if (night) {
    for (let i = 0; i < 490; i++) {
      const x = rnd() * 1024,
        y = rnd() * 252,
        r = 0.15 + rnd() ** 4 * 1.36
      oval(x, y, r, r, sun, (0.35 + rnd() * 0.58) * (1 - y / 305))
      if (r > 1.34) {
        oval(x, y, r * 0.24, r * 3.1, sun, 0.7)
        oval(x, y, r * 3.1, r * 0.24, sun, 0.7)
      }
    }
    for (let i = 0; i < 9; i++) {
      const x = rnd() * 940,
        y = 50 + rnd() * 130
      paint('M' + x + ' ' + y + ' l104 -42 q-20 12 -104 42', ice, 0.36)
    }
  }

  // Broad shafts of light and a pale halo, both behind the far mountaintops.
  const sx = 419,
    sy = [151, 167, 141, 146][biome],
    radius = night ? 58 : 68
  const halo = g.createRadialGradient(sx, sy, radius * 0.8, sx, sy, 375)
  halo.addColorStop(0, sun + 'cc')
  halo.addColorStop(0.12, sun + '64')
  halo.addColorStop(0.56, dawn + '33')
  halo.addColorStop(1, dawn + '00')
  fill(0, 396, halo)
  if (!night) {
    const rayLight = g.createRadialGradient(sx, sy, radius, sx, sy, 368)
    rayLight.addColorStop(0, sun + '62')
    rayLight.addColorStop(1, sun + '00')
    for (let i = 0; i < 23; i++) {
      const a = i * 0.13 - 3.08,
        b = a + 0.014 + rnd() * 0.097
      const wedge = new Path2D()
      wedge.moveTo(sx, sy)
      wedge.lineTo(sx + 380 * Math.cos(a), sy + 380 * Math.sin(a))
      wedge.lineTo(sx + 380 * Math.cos(b), sy + 380 * Math.sin(b))
      paint(wedge, rayLight, 0.54)
    }
  }
  for (const [r, a] of [
    [1.83, 0.05],
    [1.37, 0.09],
    [1.11, 0.176],
    [1, 0.997],
  ])
    oval(sx, sy, radius * r, radius * r, sun, a)
  if (night) {
    for (const [x, y, r] of [
      [-27, 11, 14],
      [-6, 29, 8],
      [-29, -21, 4],
      [6, -24, 12],
      [28, -11, 8],
      [20, 20, 15],
    ])
      oval(sx + x, sy + y, r, r, ice, 0.22)
  }

  // High cirrus brushed across the dome. Each wisp ends with broken strokes.
  function wisp(x, y, w, h) {
    g.save()
    g.translate(x, y)
    g.scale(w, h)
    paint(
      'M0 0 Q.32 -.09 .53 -.51 Q.67 -.86 1 -.94 Q.74 -.78 .67 -.47 Q.52 -.18 .64 -.21 Q.41 .03 0 0',
      cream,
      0.33,
    )
    paint(
      'M.32 .12 Q.51 .01 .75 -.31 Q.71 -.08 .5 .085Z M.53 -.57 Q.8 -1.26 1.07 -1.18 Q.78 -1.18 .53 -.57',
      cream,
      0.22,
    )
    g.restore()
  }
  wisp(-100, 91, 347, 63)
  wisp(494, 100, 273, 45)
  wisp(507, 73, 410, 70)
  wisp(740, 126, 361, 59)
  wisp(81, 163, 153, 17)

  // Billows against the edge of the frame, shaded from beneath.
  function bank(x, y, w, h, flip, alpha) {
    g.save()
    g.translate(x, y)
    g.scale(flip ? -w : w, h)
    const shape =
      'M-40 3 L-40 -80 Q-10 -85 10 -67 Q36 -85 55 -61 C61 -65 84 -57 84 -45 C105 -61 129 -47 129 -36 Q157 -42 163 -22 C180 -39 204 -30 207 -17 Q228 -20 233 -9 Q246 -16 265 -4 Q307 -3 346 0Z'
    paint(shape, cream, alpha)
    paint(
      'M-40 -58 Q-7 -76 9 -48 Q27 -67 45 -45 Q66 -43 60 -32 C81 -48 95 -25 95 -19 Q113 -26 120 -17 Q152 -28 162 -8 Q183 -26 201 -8 L278 -1 L-40 1Z',
      shade,
      0.32 * alpha,
    )
    paint(
      'M-40 -22 Q-1 -43 32 -21 Q54 -26 59 -15 Q100 -24 105 -10 Q145 -11 148 -5 L234 -1 L-40 -1Z',
      cream,
      0.65 * alpha,
    )
    paint('M45 3 Q151 1 285 5 Q222 11 45 3Z M161 11 Q185 8 245 11 Q188 14 161 11', cream, 0.72 * alpha)
    g.restore()
  }
  bank(0, 156, 1.01, 1.57, false, 0.92)
  bank(1024, 141, 0.94, 1.22, true, 0.91)
  bank(1024, 213, 1.62, 0.85, true, 0.77)
  bank(0, 207, 1.79, 0.93, false, 0.78)
  oval(359, 171, 89, 1.7, cream, 0.61)
  oval(312, 175, 93, 1.5, cream, 0.52)
  oval(497, 184, 65, 1.2, cream, 0.82)
  for (let i = 0; i < 32; i++) {
    const x = rnd() * 1024,
      y = 130 + rnd() * 129,
      s = 12 + rnd() * 111
    oval(x, y, s, 0.25 + rnd() * 1.17, cream, 0.18 + rnd() * 0.36)
  }

  // Broken silhouettes recede into the warm atmospheric wash.
  function range(y, height, phase, color, opacity, trees = false) {
    const path = new Path2D()
    path.moveTo(-5, 430)
    for (let x = -5; x < 1032;) {
      const slope =
        0.46 * Math.sin(x * 0.019 + phase) +
        0.24 * Math.sin(0.051 * x + phase * 2) +
        0.12 * Math.cos(x * 0.13 + phase)
      const a = y + height * (slope - 0.83 * ((x - 512) / 512) ** 2) + rnd() * 5
      path.lineTo(x, a)
      if (trees && rnd() > 0.3) {
        const h = 3 + rnd() * 10
        path.lineTo(x + 2, a - h)
        path.lineTo(x + 4, a)
      }
      x += 2 + rnd() * 5
    }
    path.lineTo(1032, 430)
    paint(path, color, opacity)
  }
  range(243, 44, 2.2, ridge, 0.47)
  range(266, 55, 5.1, ridge, 0.68)

  // Fuji. The lit flank, radial gullies and the broken snowline are clipped
  // together, keeping the summit silhouette crisp against the open sky.
  const peak = new Path2D(
    'M234 306 Q313 293 398 254 L428 245 L443 236 Q495 217 534 189 L552 179 L575 161 L589 145 L596 145 L601 143 L607 145 L620 144 L626 149 L630 150 L646 167 Q674 191 720 213 L727 219 L748 225 Q835 261 964 294 L968 431 L234 431Z',
  )
  g.save()
  g.translate(-36, -11)
  g.clip(peak)
  fill(126, 431, gradient(145, 322, [0, rock], [0.42, rock], [1, dawn]))
  paint('M245 315 L607 128 L590 167 L578 192 L556 204 L548 218 L486 251 L458 260 L427 281Z', lilac, 0.9)
  paint(
    'M566 185 L545 212 L510 220 L492 231 L456 243 L503 219 L512 211Z M562 194 L494 249 L537 224Z',
    snow,
    0.25,
  )
  paint(
    'M618 144 L688 222 L747 253 L790 280 L766 259 L708 226 L668 197Z M627 156 L733 222 L705 208 L762 246 L713 226Z',
    navy,
    0.44,
  )
  for (let i = 0; i < 40; i++) {
    const x = 357 + rnd() * 545,
      y = 241 + rnd() * 75,
      r = (x - 602) * 0.33,
      w = rnd() * 28
    const s = 597 + rnd() * 22
    const path = new Path2D()
    path.moveTo(s, 150)
    path.quadraticCurveTo(s + r, 210, x, y)
    path.lineTo(x + w, y)
    path.quadraticCurveTo(s + r + w * 0.19, 207, s, 150)
    paint(path, i % 3 === 0 ? navy : lilac, 0.11 + rnd() * 0.29)
  }
  paint(
    'M420 135 H738 L746 215 L692 192 L669 184 L691 207 L647 181 L658 195 L631 173 L634 187 L617 165 L611 197 L606 176 L598 189 L597 168 L582 195 L589 172 L565 196 L573 180 L557 193 L573 172 L539 196 L516 202 L497 218 L472 220 L460 191 Z',
    ice,
  )
  paint(
    'M481 124 L628 119 L626 151 L619 153 L631 169 L612 155 L606 167 L604 156 L598 171 L599 158 L583 178 L592 161 L563 187 L574 174 L537 195 L551 184 L505 208Z',
    snow,
  )
  paint(
    'M646 182 L688 211 L677 200Z M624 184 L633 205 L626 193Z M597 181 L586 215 L594 199Z M570 192 L550 212 L555 204Z M523 207 L501 222 L535 206Z',
    ice,
    0.8,
  )
  fill(191, 431, gradient(191, 319, [0, mist + '00'], [0.56, mist + '3c'], [1, mist + 'ee']))
  g.restore()

  for (let i = 0; i < 13; i++) {
    const x = 181 + rnd() * 731,
      y = 217 + rnd() * 65
    oval(x, y, 46 + rnd() * 118, 0.46 + rnd() * 2.4, cream, 0.15 + rnd() * 0.42)
  }
  // Distant temple in silhouette. The five tiers taper into a gilded spire.
  function pagoda(x, y, k) {
    g.save()
    g.translate(x, y)
    g.scale(k, k)
    for (let i = 0; i < 5; i++) {
      const t = -0.4 - i * 18,
        w = 1 - i * 0.087
      g.save()
      g.translate(0, t)
      g.scale(w, 1)
      paint('M-22 0V-20H22V0Z', ink)
      for (let j = -2; j <= 2; j++) {
        const l = j * 7 - 2
        paint('M' + l + ' -9h4v6h-4Z', i % 2 ? cream : dawn, night ? 0.85 : 0.46)
      }
      paint(
        'M-48 -21 Q-31 -13 -5 -28L0 -34L5 -28 Q31 -13 48 -21 L41 -15L27 -11 Q0 -8 -27 -11L-41 -15Z',
        ink,
      )
      stroke('M-48 -21 Q-31 -13 -5 -28L0 -34L5 -28 Q31 -13 48 -21', dawn, 0.86, 0.84)
      paint('M-27 -10H27V-9H-27Z', rock)
      g.restore()
    }
    paint('M-3 -100L0 -141L3 -100Z', ink)
    for (let j = 0; j < 7; j++) oval(0, -106 - j * 3.1, 5 - j * 0.41, 0.79, ink, 1)
    oval(0, -134, 1.91, 2.6, dawn, 1)
    g.restore()
  }
  function cedar(x, y, s, c) {
    g.save()
    g.translate(x, y)
    g.scale(s, s)
    paint(
      'M0 -35L6 -23L4 -24L10 -17L6 -18L13 -12L8 -14L16 -7L1 -9L1 0H-1L-1 -9L-14 -8L-8 -14L-13 -12L-5 -20L-10 -17L-2 -25L-5 -23Z',
      c,
    )
    g.restore()
  }
  function bluff(x, y, k, sign, temple = false) {
    g.save()
    g.translate(x, y)
    g.scale(sign * k, k)
    const wall =
      'M-164 173L-122 100L-107 94L-97 58L-90 55L-86 12L-71 11L-54 0L-29 -1L-21 -6L34 -8L44 -1L76 -3L94 11L126 10L146 23L165 23L300 98L300 185Z'
    paint(wall, gradient(-4, 164, [0, ink], [0.34, navy], [1, rock]), 0.94)
    paint(
      'M-87 14L-57 0L-68 40L-65 67L-81 129L-133 122L-98 58L-90 55Z M-31 0L-18 -6L-29 109L-37 71Z M20 -6L36 -7L35 35L29 46L30 63L19 105Z',
      ridge,
      0.43,
    )
    for (let i = 0; i < 31; i++) {
      const a = rnd() * 244 - 78
      cedar(a, Math.max(1, Math.abs(a) * 0.28 - 11), 0.15 + rnd() * 0.61, ink)
    }
    if (temple) {
      pagoda(7, -2, 0.963)
      pagoda(99, 12, 0.418)
      cedar(-33, 0, 0.96, ink)
      cedar(59, 3, 1.64, ink)
    }
    // White water spilling over the cliff, breaking into spray and low cloud.
    paint('M-60 2L-43 1L-45 34L-43 61L-48 105L-45 159H-73L-65 76L-66 44Z', ice, 0.81)
    for (let i = 0; i < 23; i++) {
      const a = rnd() * 19 - 61
      const stream = new Path2D()
      stream.moveTo(a, 1)
      stream.bezierCurveTo(a - 6, 27, a + 2, 52, a - 4 - rnd() * 8, 116 + rnd() * 29)
      stream.lineTo(a - 3, 51)
      stream.lineTo(a + 1 + rnd() * 2, 1)
      paint(stream, cream, 0.63)
      oval(a - 5, 64 + rnd() * 66, 0.8, 0.5 + rnd() * 4, sun, 0.64)
    }
    for (let i = 0; i < 44; i++)
      oval(rnd() * 87 - 99, 133 + rnd() * 16, rnd() * 29, 3 + rnd() * 15, cream, 0.21)
    g.restore()
  }
  range(300, 47, 2.7, rock, 0.58)
  bluff(730, 239, 0.96, 1, true)
  bluff(103, 226, 1.31, -1, false)
  range(349, 60, 0.1, navy, 0.82, true)
  fill(219, 433, gradient(219, 429, [0, mist + '00'], [0.37, mist + '44'], [0.68, mist + 'cc'], [1, mist]))
  fill(428, 576, mist)
  for (let i = 0; i < 29; i++) {
    const x = rnd() * 1024,
      y = 270 + rnd() * 129,
      r = 25 + rnd() * 152
    oval(x, y, r, rnd() * 3 + 0.6, cream, 0.24 + rnd() * 0.28)
  }
  bank(0, 389, 2.04, 0.62, false, 0.58)
  bank(1024, 409, 1.69, 0.81, true, 0.67)
  // Distant swifts drawn in two fine, tapered brushstrokes.
  g.lineCap = 'round'
  for (const [x, y, s, r] of [
    [374, 152, 0.83, -0.21],
    [411, 143, 0.55, 0.07],
    [388, 129, 0.46, 0.12],
    [813, 177, 0.67, -0.1],
    [831, 172, 0.42, 0.13],
  ]) {
    g.save()
    g.translate(x, y)
    g.rotate(r)
    g.scale(s, s)
    paint('M-12 -5 Q-5 -6 0 -.8 Q5 -7 13 -5 Q7 -6 0 2 Q-6 -4 -12 -5', ink, 0.87)
    stroke('M-6 -4 Q-1 -2 0 1 L4 -3', ink, 0.82, 0.82)
    g.restore()
  }
  return canvas
}
