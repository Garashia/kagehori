// 影掘り • 4 completely distinct painted sky panoramas.
// No shared Fuji/pagoda template — every realm has its own sky geometry, celestial motif & horizon silhouettes.
const horizons = [
  0xffcb9c, // 0: 緋雲の採石郷 (Apricot-gold cloud sea)
  0x9be0cf, // 1: 翠玉の空中城郭 (Emerald-mist twilight)
  0x5f3e94, // 2: 紫晶の星環遺跡 (Cosmic magenta-indigo nebula)
  0xf2e9dc, // 3: 白磁の群青宮 (Sunlit alabaster-turquoise haze)
]

export function horizon(biome) {
  return horizons[biome] ?? horizons[0]
}

export function sky(biome) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 576
  const g = canvas.getContext('2d')
  let seed = 27113 + biome * 8191
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

  function grad(y0, y1, stops) {
    const gr = g.createLinearGradient(0, y0, 0, y1)
    for (const [p, c] of stops) gr.addColorStop(p, c)
    return gr
  }
  function fill(y0, y1, col) {
    g.fillStyle = col
    g.fillRect(0, y0, 1024, y1 - y0)
  }
  function oval(x, y, rx, ry, col, a = 1) {
    g.save()
    g.globalAlpha = a
    g.fillStyle = col
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  function poly(pts, col, a = 1) {
    g.save()
    g.globalAlpha = a
    g.fillStyle = col
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.fill()
    g.restore()
  }

  if (biome === 0) {
    // 0: 緋雲の採石郷 — Coral-peach sky, graphic vermilion sun with concentric ukiyo-e rings,
    // sweeping stepped mesa plateaus and layered teal-indigo valleys.
    fill(0, 576, grad(0, 390, [
      [0, '#2c3d6e'], [0.32, '#c75450'], [0.68, '#f59c6b'], [1, '#ffcb9c'],
    ]))
    const sx = 540, sy = 175
    // Concentric crisp sun halo bands
    for (const [r, c, a] of [
      [215, '#ffe0a8', 0.14], [152, '#ffae6e', 0.24], [108, '#ff7847', 0.42], [74, '#ffecad', 0.96],
    ]) oval(sx, sy, r, r, c, a)
    g.save()
    g.strokeStyle = '#fff1c9'
    g.globalAlpha = 0.35
    g.lineWidth = 2.2
    g.beginPath(); g.arc(sx, sy, 134, 0, Math.PI * 2); g.stroke()
    g.beginPath(); g.arc(sx, sy, 185, 0, Math.PI * 2); g.stroke()
    g.restore()
    // Long flat graphic cloud ribbons
    for (let i = 0; i < 16; i++) {
      const y = 105 + rnd() * 190
      oval(rnd() * 1024, y, 75 + rnd() * 180, 4 + rnd() * 9, i % 2 ? '#ffe9d1' : '#f29a78', 0.32 + rnd() * 0.25)
    }
    // Layered stepped quarry mesas (NOT Fuji!)
    const drawMesa = (baseY, col, alpha) => {
      const pts = [[-10, 576], [-10, baseY]]
      let x = -10
      while (x < 1035) {
        const y = baseY - (25 + rnd() * 68) * (0.4 + 0.6 * Math.abs(Math.sin(x * 0.008 + baseY)))
        const stepW = 28 + rnd() * 88
        pts.push([x, y], [x + stepW, y])
        x += stepW + (rnd() * 18)
        pts.push([x, baseY + (rnd() * 18 - 6)])
      }
      pts.push([1040, 576])
      poly(pts, col, alpha)
    }
    drawMesa(310, '#8c4c63', 0.52)
    drawMesa(345, '#465878', 0.72)
    drawMesa(380, '#244759', 0.85)
    fill(320, 576, grad(320, 435, [[0, '#ffcb9c00'], [0.7, '#ffcb9ccc'], [1, '#ffcb9c']]))
  } else if (biome === 1) {
    // 1: 翠玉の空中城郭 — Deep twilight cobalt sky, sweeping emerald-gold aurora waves,
    // pale jade crescent moon & jagged floating karst peaks crowned with tiny keeps.
    fill(0, 576, grad(0, 395, [
      [0, '#0a1f36'], [0.35, '#195463'], [0.72, '#4ba89b'], [1, '#9be0cf'],
    ]))
    // Crisp star scatter near zenith
    for (let i = 0; i < 220; i++) {
      oval(rnd() * 1024, rnd() * 195, 0.5 + rnd() * 1.1, 0.5 + rnd() * 1.1, '#e8fff7', 0.25 + rnd() * 0.65)
    }
    // Sweeping emerald & champagne aurora ribbons
    for (let b = 0; b < 3; b++) {
      g.save()
      g.globalAlpha = 0.22 - b * 0.04
      g.strokeStyle = b === 1 ? '#ffe18f' : '#6bffd1'
      g.lineWidth = 34 - b * 8
      g.lineCap = 'round'
      g.beginPath()
      for (let x = -20; x <= 1050; x += 28) {
        const y = 110 + b * 36 + Math.sin(x * 0.0085 + b * 1.8) * 34 + Math.cos(x * 0.02 + b) * 14
        if (x === -20) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
      g.restore()
    }
    // Pale jade crescent moon
    oval(330, 128, 48, 48, '#e3fff4', 0.96)
    oval(346, 118, 42, 42, '#133e52', 1)
    // Jagged soaring karst spires
    const drawKarsts = (yBase, col, alpha, keeps) => {
      for (let i = 0; i < 13; i++) {
        const cx = i * 86 + (rnd() * 44 - 22)
        const h = 65 + rnd() * 125
        const w = 26 + rnd() * 42
        poly([[cx - w, 576], [cx - w * 0.35, yBase - h * 0.72], [cx, yBase - h], [cx + w * 0.32, yBase - h * 0.68], [cx + w, 576]], col, alpha)
        if (keeps && i % 3 === 0) {
          const topY = yBase - h
          poly([[cx - 9, topY + 2], [cx + 9, topY + 2], [cx + 7, topY - 12], [cx - 7, topY - 12]], '#94213e', alpha)
          poly([[cx - 14, topY - 11], [cx, topY - 22], [cx + 14, topY - 11]], '#112a30', alpha)
        }
      }
    }
    drawKarsts(330, '#2a696d', 0.55, true)
    drawKarsts(370, '#16424a', 0.78, false)
    fill(325, 576, grad(325, 430, [[0, '#9be0cf00'], [0.75, '#9be0cfcc'], [1, '#9be0cf']]))
  } else if (biome === 2) {
    // 2: 紫晶の星環遺跡 — Midnight indigo cosmos, diagonal magenta-cyan nebula ribbon,
    // gigantic eclipsed ringed planet/sun dominating the horizon & floating crystal silhouettes!
    fill(0, 576, grad(0, 410, [
      [0, '#07061f'], [0.38, '#281354'], [0.72, '#5c2a85'], [1, '#5f3e94'],
    ]))
    // Starfield
    for (let i = 0; i < 520; i++) {
      const r = 0.25 + rnd() ** 3 * 1.9
      const x = rnd() * 1024, y = rnd() * 340
      oval(x, y, r, r, i % 9 === 0 ? '#6ef7ff' : '#fff0ff', 0.3 + rnd() * 0.7)
    }
    // Diagonal luminous nebula band
    g.save()
    g.translate(512, 165)
    g.rotate(-0.24)
    for (let i = 0; i < 8; i++) {
      oval((i - 3.5) * 140, (rnd() - 0.5) * 32, 160 + rnd() * 70, 32 + rnd() * 24, i % 2 ? '#e35fd6' : '#3eeeff', 0.12)
    }
    g.restore()
    // Colossal eclipsed planet with gleaming golden orbital ring
    const px = 520, py = 180
    g.save()
    g.translate(px, py)
    g.rotate(-0.22)
    g.strokeStyle = '#ffdf8c'
    g.lineWidth = 7
    g.globalAlpha = 0.8
    g.beginPath(); g.ellipse(0, 0, 178, 34, 0, 0, Math.PI * 2); g.stroke()
    g.strokeStyle = '#5cf6ff'
    g.lineWidth = 2.4
    g.globalAlpha = 0.6
    g.beginPath(); g.ellipse(0, 0, 214, 46, 0, 0, Math.PI * 2); g.stroke()
    g.restore()
    oval(px, py, 94, 94, '#f79bff', 0.32)
    oval(px, py, 74, 74, '#ffebff', 0.92)
    oval(px + 8, py - 4, 68, 68, '#190b38', 1)
    // Floating geometric crystal monolith silhouettes
    for (let i = 0; i < 16; i++) {
      const cx = rnd() * 1024, cy = 225 + rnd() * 135, sz = 10 + rnd() * 26
      poly([[cx, cy - sz * 1.9], [cx + sz * 0.55, cy], [cx, cy + sz * 1.4], [cx - sz * 0.55, cy]], '#26144f', 0.68)
      poly([[cx, cy - sz * 1.9], [cx + sz * 0.55, cy], [cx, cy]], '#5bf3ff', 0.18)
    }
    fill(335, 576, grad(335, 435, [[0, '#5f3e9400'], [0.7, '#5f3e94cc'], [1, '#5f3e94']]))
  } else {
    // 3: 白磁の群青宮 — Crisp Mediterranean cerulean dome, twin solar discs with brass astrolabe arcs,
    // luminous alabaster cumulus towers & distant porcelain ziggurat silhouettes!
    fill(0, 576, grad(0, 395, [
      [0, '#0f3994'], [0.38, '#2882d6'], [0.75, '#8cd6f0'], [1, '#f2e9dc'],
    ]))
    // Twin radiant suns + delicate orbital arc
    oval(460, 148, 92, 92, '#fff5cf', 0.2)
    oval(460, 148, 46, 46, '#fffdf0', 0.98)
    oval(592, 188, 22, 22, '#ffcf6b', 0.95)
    g.save()
    g.strokeStyle = '#ffdf9c'
    g.globalAlpha = 0.45
    g.lineWidth = 2
    g.beginPath(); g.ellipse(520, 165, 220, 74, -0.14, 0, Math.PI * 2); g.stroke()
    g.restore()
    // Bright crisp cumulus clouds
    for (let i = 0; i < 18; i++) {
      const x = rnd() * 1024, y = 210 + rnd() * 110
      oval(x, y, 42 + rnd() * 68, 16 + rnd() * 26, '#fffaf2', 0.72)
      oval(x, y + 8, 52 + rnd() * 60, 10 + rnd() * 14, '#a6d8f2', 0.25)
    }
    // Distant white-and-cobalt stepped ziggurat domes along horizon
    for (let i = 0; i < 12; i++) {
      const cx = i * 92 + rnd() * 30
      const h = 38 + rnd() * 82
      const w = 36 + rnd() * 44
      poly([[cx - w * 0.5, 420], [cx - w * 0.5, 390 - h * 0.5], [cx + w * 0.5, 390 - h * 0.5], [cx + w * 0.5, 420]], '#dceaf7', 0.72)
      poly([[cx - w * 0.35, 390 - h * 0.5], [cx - w * 0.35, 390 - h * 0.85], [cx + w * 0.35, 390 - h * 0.85], [cx + w * 0.35, 390 - h * 0.5]], '#285fc9', 0.55)
      if (i % 2 === 0) oval(cx, 390 - h * 0.85, w * 0.24, w * 0.24, '#f5ebdc', 0.78)
    }
    fill(350, 576, grad(350, 430, [[0, '#f2e9dc00'], [0.7, '#f2e9dccc'], [1, '#f2e9dc']]))
  }
  return canvas
}
