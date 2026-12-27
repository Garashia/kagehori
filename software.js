// Rendering backend for browsers that cannot create a WebGL 2 context.
// Uses the same Three.js camera, instances, 3D meshes and skeletal transforms.
// Geometry stays on the CPU. Visibility uses a per-pixel reciprocal depth buffer.
import * as T from 'three'

const srgb = new Uint8Array(4097)
for (let i = 0; i <= 4096; i++) {
  const a = i / 4096
  srgb[i] = Math.round(255 * (a <= 0.0031308 ? 12.92 * a : 1.055 * a ** (1 / 2.4) - 0.055))
}
const channel = (c) => srgb[Math.min(4096, Math.max(0, c * 4096 + 0.5)) | 0]
const rgba = (r, g, b) => 0xff000000 | r | (g << 8) | (b << 16)
const unit = (x) => Math.min(1, Math.max(0, x))

export class SoftwareView {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    if (!this.ctx) throw new Error('No canvas renderer available')
    this.pv = new T.Matrix4()
    this.projected = new T.Matrix4()
    this.instance = new T.Matrix4()
    this.obj = new T.Matrix4()
    this.tint = new T.Color()
    this.point = new T.Vector3()
    this.xyz = new Float32Array(16384)
    this.lights = []
    this.alpha = []
    this.halos = []
  }
  setPixelRatio(d) {
    this.dpr = d
  }
  setSize(w, h) {
    const ratio = Math.min(this.dpr, Math.sqrt(960000 / (w * h)))
    this.width = this.canvas.width = Math.max(2, Math.round(w * ratio))
    this.height = this.canvas.height = Math.max(2, Math.round(h * ratio))
    this.frame = this.ctx.createImageData(this.width, this.height)
    this.pixels = new Uint32Array(this.frame.data.buffer)
    this.depth = new Float32Array(this.pixels.length)
  }
  render(scene, camera) {
    const bg = scene.background
    this.pixels.fill(rgba(channel(bg.r), channel(bg.g), channel(bg.b)))
    this.depth.fill(0)
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.focal = camera.projectionMatrix.elements[5] * this.height * 0.5
    this.fog = scene.fog
    // Reciprocal view depth is linear in the screen row on the ground plane.
    const cm = camera.matrixWorld.elements
    this.floorDepth = cm[9] / (cm[13] - 0.046)
    this.floorStep = cm[5] / (this.focal * (cm[13] - 0.046))
    this.alpha.length = this.lights.length = this.halos.length = 0
    scene.traverseVisible((n) => {
      if (n.isPointLight) this.lights.push(n)
    })
    scene.traverseVisible((n) => {
      if (n.isSprite) this.halos.push(n)
      else if (n.isMesh) {
        if (n.material.transparent) this.alpha.push(n)
        else this.renderMesh(n)
      }
    })
    for (const o of this.alpha) this.renderMesh(o)
    this.ctx.putImageData(this.frame, 0, 0)
    this.ctx.globalCompositeOperation = 'lighter'
    for (const s of this.halos) {
      const p = this.point.setFromMatrixPosition(s.matrixWorld).applyMatrix4(this.pv)
      const x = (p.x + 1) * this.width * 0.5,
        y = (1 - p.y) * this.height * 0.5
      if (p.z > 1 || p.z < 0 || x < 0 || y < 0 || x >= this.width || y >= this.height) continue
      const d = this.point.setFromMatrixPosition(s.matrixWorld).distanceTo(camera.position)
      if (this.depth[(y | 0) * this.width + (x | 0)] > 1 / Math.max(1, d - 1.4)) continue
      const r = (s.scale.x * this.focal * 0.55) / d,
        grad = this.ctx.createRadialGradient(x, y, 0, x, y, r)
      const c = '#' + s.material.color.getHexString()
      grad.addColorStop(0, c + 'af')
      grad.addColorStop(0.38, c + '38')
      grad.addColorStop(1, c + '00')
      this.ctx.globalAlpha = s.material.opacity
      this.ctx.fillStyle = grad
      this.ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    this.ctx.globalAlpha = 1
    this.ctx.globalCompositeOperation = 'source-over'
  }
  renderMesh(n) {
    if (n.isInstancedMesh) {
      for (let i = 0; i < n.count; i++) {
        n.getMatrixAt(i, this.instance)
        this.obj.multiplyMatrices(n.matrixWorld, this.instance)
        n.getColorAt(i, this.tint)
        this.drawGeometry(n.geometry, n.material, this.obj, this.tint)
      }
    } else this.drawGeometry(n.geometry, n.material, n.matrixWorld, n.material.color)
  }
  drawGeometry(g, mat, model, color) {
    const w = this.width,
      h = this.height,
      m = model.elements
    const p = this.projected.multiplyMatrices(this.pv, model).elements
    const z = p[15]
    if (z < 0.15) return
    const sx = (p[12] / z + 1) * w * 0.5,
      sy = (1 - p[13] / z) * h * 0.5
    const pad = Math.max(2, (this.focal * 1.85) / z)
    if (sx < -pad || sy < -pad || sx > w + pad || sy > h + pad) return
    if (mat.map) {
      this.shadow(sx, sy, ((this.focal * Math.abs(m[0] || 1)) / z) * 0.51, z)
      return
    }
    const v = g.attributes.position.array,
      idx = g.index?.array
    const colors = g.attributes.color?.array,
      count = idx ? idx.length : v.length / 3
    if (this.xyz.length < v.length) this.xyz = new Float32Array(v.length * 2)
    const proj = this.xyz
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i],
        y = v[i + 1],
        a = v[i + 2],
        iz = 1 / (p[3] * x + p[7] * y + p[11] * a + p[15])
      proj[i] = (1 + (p[0] * x + p[4] * y + p[8] * a + p[12]) * iz) * w * 0.5
      proj[i + 1] = (1 - (p[1] * x + p[5] * y + p[9] * a + p[13]) * iz) * h * 0.5
      proj[i + 2] = iz
    }
    const fg = this.fog,
      fade = unit((z - fg.near) / (fg.far - fg.near)),
      fog = fade * fade * (3 - 2 * fade)
    const fr = fg.color.r * fog,
      fb = fg.color.b * fog,
      fgreen = fg.color.g * fog
    let red = 0.37,
      green = 0.36,
      blue = 0.44
    for (const lamp of this.lights) {
      const l = lamp.matrixWorld.elements
      const d = (l[12] - m[12]) ** 2 + (l[13] - m[13]) ** 2 + (l[14] - m[14]) ** 2
      if (d >= lamp.distance ** 2) continue
      const k = (lamp.intensity * 0.42 * (1 - d / (lamp.distance * lamp.distance))) / (1 + d)
      red += k * lamp.color.r
      green += k * lamp.color.g
      blue += k * lamp.color.b
    }
    const lit = !mat.isMeshBasicMaterial
    for (let j = 0; j < count; j += 3) {
      const a = (idx ? idx[j] : j) * 3,
        b = (idx ? idx[j + 1] : j + 1) * 3,
        c = (idx ? idx[j + 2] : j + 2) * 3
      const x = proj[a],
        y = proj[a + 1],
        bx = proj[b],
        by = proj[b + 1],
        cx = proj[c],
        cy = proj[c + 1]
      const dx = bx - x,
        dy = by - y,
        ex = cx - x,
        ey = cy - y,
        area = dx * ey - ex * dy
      if ((area >= -0.018 && mat.side !== T.DoubleSide) || Math.abs(area) < 0.018) continue
      const x0 = Math.max(0, Math.ceil(Math.min(x, bx, cx))),
        x1 = Math.min(w - 1, Math.floor(Math.max(x, bx, cx)))
      const y0 = Math.max(0, Math.ceil(Math.min(y, by, cy))),
        y1 = Math.min(h - 1, Math.floor(Math.max(y, by, cy)))
      if (x0 > x1 || y0 > y1) continue
      let r = colors ? colors[a] : color.r,
        gc = colors ? colors[a + 1] : color.g,
        bl = colors ? colors[a + 2] : color.b
      if (lit) {
        const i1 = v[b] - v[a],
          i2 = v[b + 1] - v[a + 1],
          i3 = v[b + 2] - v[a + 2]
        const j1 = v[c] - v[a],
          j2 = v[c + 1] - v[a + 1],
          j3 = v[c + 2] - v[a + 2]
        const ax = m[0] * i1 + m[4] * i2 + m[8] * i3,
          ay = m[1] * i1 + m[5] * i2 + m[9] * i3,
          az = m[2] * i1 + m[6] * i2 + m[10] * i3
        const ux = m[0] * j1 + m[4] * j2 + m[8] * j3,
          uy = m[1] * j1 + m[5] * j2 + m[9] * j3,
          uz = m[2] * j1 + m[6] * j2 + m[10] * j3
        const nx = ay * uz - az * uy,
          ny = az * ux - ax * uz,
          nz = ax * uy - ay * ux
        const length = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
        const sun = Math.max(0, (-nx * 0.52 + ny * 0.78 + nz * 0.35) / length)
        const sky = Math.max(0, (nx * 0.38 + ny * 0.51 - nz * 0.77) / length)
        r *= red + 0.64 * sun + 0.094 * sky
        gc *= green + 0.46 * sun + 0.49 * sky
        bl *= blue + 0.23 * sun + 0.72 * sky
      }
      const rr = channel(r * (1 - fog) + fr),
        gg = channel(gc * (1 - fog) + fgreen),
        bb = channel(bl * (1 - fog) + fb)
      const rgb = rgba(rr, gg, bb),
        k = mat.opacity
      const ia = 1 / area,
        ux = ey * ia,
        uy = -ex * ia,
        vx = -dy * ia,
        vy = dx * ia
      const za = proj[a + 2],
        zb = proj[b + 2] - za,
        zc = proj[c + 2] - za
      const pixels = this.pixels,
        depth = this.depth
      for (let row = y0; row <= y1; row++) {
        let u = (x0 - x) * ux + (row - y) * uy,
          vv = (x0 - x) * vx + (row - y) * vy
        for (let t = row * w + x0, end = row * w + x1; t <= end; t++, u += ux, vv += vx) {
          if (u < -0.00001 || vv < -0.00001 || u + vv > 1.00001) continue
          const depthVal = za + zb * u + zc * vv
          if (depthVal < depth[t]) continue
          if (k >= 0.99) {
            pixels[t] = rgb
            depth[t] = depthVal
          } else {
            const old = pixels[t],
              f = 1 - k
            pixels[t] = rgba(
              (old & 255) * f + rr * k,
              ((old >> 8) & 255) * f + gg * k,
              ((old >> 16) & 255) * f + bb * k,
            )
          }
        }
      }
    }
  }
  shadow(x, y, r, z) {
    const w = this.width,
      h = this.height,
      a = r * 0.75
    for (let yy = Math.max(0, Math.ceil(y - a)); yy <= Math.min(y + a, h - 1); yy++) {
      const py = (yy - y) / a,
        iz = this.floorDepth + (yy - h * 0.5) * this.floorStep
      for (let xx = Math.max(0, Math.ceil(x - r)); xx <= Math.min(x + r, w - 1); xx++) {
        const t = yy * w + xx
        if (this.depth[t] > iz) continue
        const d = (xx - x) ** 2 / (r * r) + py * py
        if (d > 1) continue
        const c = this.pixels[t],
          f = 1 - 0.66 * (1 - d) ** 2
        this.pixels[t] = rgba((c & 255) * f, ((c >> 8) & 255) * f, ((c >> 16) & 255) * f)
      }
    }
  }
}
