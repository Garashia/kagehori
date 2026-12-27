// 影掘り • a painted panorama for each season. The last wash meets the
// island's distance fog, including when the player looks down over an edge.
const seasons = [
  [
    '#168dcb',
    '#62d8ef',
    '#ffe6b2',
    '#ffedcf',
    '#fffedc',
    '#fffbed',
    '#9ad7e8',
    '#4782a5',
    '#75c2d5',
    '#fffbe0',
    '#b1e4f0',
    '#759cbc',
    '#305e88',
    '#213f67',
  ],
  [
    '#635792',
    '#fa8560',
    '#ffd168',
    '#ffdb97',
    '#fff9b0',
    '#ffe09b',
    '#d66a60',
    '#88495c',
    '#f8926b',
    '#fff1c4',
    '#ec9287',
    '#b6646b',
    '#73395d',
    '#542443',
  ],
  [
    '#332b7c',
    '#a371d5',
    '#ff9f9e',
    '#ffc5b7',
    '#ffecad',
    '#ffd2bc',
    '#9568b6',
    '#664282',
    '#b773b4',
    '#ffe3d3',
    '#d29edc',
    '#986aa9',
    '#492e77',
    '#281a56',
  ],
  [
    '#4682c8',
    '#99def1',
    '#fbf6d5',
    '#e4faff',
    '#fffef2',
    '#ffffff',
    '#b0dbf1',
    '#5988b4',
    '#98cee8',
    '#fffef0',
    '#c1e4f9',
    '#85aad0',
    '#436b9d',
    '#2e4c7e',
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

  fill(0, 576, gradient(0, 384, [0, zenith], [0.38, blue], [0.79, dawn], [1, mist]))
  // Low sun, broad halo and two rings echoing a circular shrine crest.
  const sx = 299,
    sy = [111, 143, 152, 108][biome],
    radius = biome === 0 ? 38 : 42
  const halo = g.createRadialGradient(sx, sy, 10, sx, sy, 279)
  halo.addColorStop(0, sun)
  halo.addColorStop(0.17, sun + 'b0')
  halo.addColorStop(0.5, dawn + '60')
  halo.addColorStop(1, dawn + '00')
  fill(0, 398, halo)
  for (const [r, a] of [
    [2, 0.055],
    [1.48, 0.09],
    [1.13, 0.15],
    [1, 1],
  ])
    oval(sx, sy, radius * r, radius * r, sun, a)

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
  wisp(364, 113, 273, 45)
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
  bank(0, 166, 1.06, 1.28, false, 0.96)
  bank(1024, 141, 0.94, 1.22, true, 0.91)
  bank(1024, 213, 1.62, 0.85, true, 0.77)
  bank(0, 217, 1.76, 0.63, false, 0.74)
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
  range(306, 52, 2.7, rock, 0.64)
  range(344, 79, 0.1, navy, 0.79, true)
  fill(238, 432, gradient(238, 427, [0, mist + '00'], [0.37, mist + '47'], [0.66, mist + 'd6'], [1, mist]))
  fill(427, 576, mist)
  // Distant swifts drawn in two fine, tapered brushstrokes.
  g.lineCap = 'round'
  for (const [x, y, s, r] of [
    [397, 127, 0.88, -0.21],
    [451, 136, 0.55, 0.07],
    [428, 117, 0.46, 0.12],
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
