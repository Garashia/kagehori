// CPU fallback for browsers without WebGL 2. Uses the same camera, transforms,
// instances and meshes. The depth buffer stores reciprocal camera-space depth.
import * as T from 'three'

const srgb = new Uint8Array(4097)
for (let i = 0; i <= 4096; i++) {
  const a = i / 4096
  srgb[i] = Math.round(255 * (a <= 0.0031308 ? 12.92 * a : 1.055 * a ** (1 / 2.4) - 0.055))
}
const channel = (c) => srgb[Math.min(4096, Math.max(0, c * 4096 + 0.5)) | 0]
const rgba = (r, g, b) => 0xff000000 | r | (g << 8) | (b << 16)
const unit = (x) => Math.min(1, Math.max(0, x))
const black = new T.Color(0)
const unpacked = new WeakMap()
const unmoving = new Set(['Strata', 'Monument', 'Vista', 'Water', 'maple', 'sakura', 'pine', 'grass', 'rocks', 'flag', 'lantern'])

function triples(attr) {
  if (!attr) return null
  if (!attr.normalized && !attr.isInterleavedBufferAttribute && attr.itemSize === 3) return attr.array
  const version = attr.data?.version ?? attr.version
  const saved = unpacked.get(attr)
  if (saved && saved.version === version) return saved.v
  const v = new Float32Array(3 * attr.count)
  for (let i = 0; i < attr.count; i++) {
    v[i * 3] = attr.getX(i)
    v[i * 3 + 1] = attr.getY(i)
    v[i * 3 + 2] = attr.getZ(i)
  }
  unpacked.set(attr, { v, version })
  return v
}

export class SoftwareView {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
    if (!this.ctx) throw new Error('No canvas renderer available')
    this.dpr = 1
    this.pv = new T.Matrix4()
    this.projected = new T.Matrix4()
    this.instance = new T.Matrix4()
    this.obj = new T.Matrix4()
    this.tint = new T.Color()
    this.point = new T.Vector3()
    this.frustum = new T.Frustum()
    this.sphere = new T.Sphere()
    this.xyz = new Float32Array(16384)
    this.codes = new Uint8Array(16384)
    this.clip = new Float64Array(12)
    this.lights = []
    this.land = []
    this.dynamic = []
    this.alpha = []
    this.halos = []
  }

  setPixelRatio(d) {
    this.dpr = d
  }

  setSize(w, h) {
    const ratio = Math.min(this.dpr, Math.sqrt(485000 / (w * h)))
    this.width = this.canvas.width = Math.max(2, Math.round(w * ratio))
    this.height = this.canvas.height = Math.max(2, Math.round(h * ratio))
    this.frame = this.ctx.createImageData(this.width, this.height)
    this.pixels = new Uint32Array(this.frame.data.buffer)
    this.depth = new Float32Array(this.pixels.length)
    this.sky = null
    this.stillKey = null
    this.landPixels = this.landDepth = null
  }

  background(scene) {
    const sky = scene.userData.skyCanvas
    if (!sky) {
      const bg = scene.background?.isColor ? scene.background : black
      this.pixels.fill(rgba(channel(bg.r), channel(bg.g), channel(bg.b)))
      return
    }
    if (sky !== this.sky || this.skyVersion !== scene.userData.skyVersion) {
      this.ctx.drawImage(sky, 0, 0, this.width, this.height)
      this.skyPixels = new Uint32Array(this.ctx.getImageData(0, 0, this.width, this.height).data.buffer)
      this.sky = sky
      this.skyVersion = scene.userData.skyVersion
    }
    this.pixels.set(this.skyPixels)
  }

  // In a stationary view the only moving parts are actors and effects. Save the
  // island and its depth separately so intervening rocks still hide moving actors.
  // The world replaces touched chunk meshes on every edit, changing their IDs.
  backdrop(scene) {
    const fog = scene.fog
    const key = [
      scene.id,
      this.cutDepth,
      ...this.pv.elements.map((n) => Math.round(n * 1e6)),
      scene.userData.skyCanvas ? scene.userData.skyVersion : scene.background?.getHex?.(),
      fog?.color.getHex(),
      fog?.near,
      fog?.far,
    ]
    for (const l of this.lights) {
      const m = l.matrixWorld.elements
      key.push(m[12], m[13], m[14], l.color.getHex(), Math.round(l.intensity))
    }
    for (const n of this.land) key.push(n.id, n.geometry.index?.version, n.geometry.attributes.position.version)
    const stamp = key.join(',')
    const still =
      this.stillKey === stamp && this.cachedSky === scene.userData.skyCanvas && this.land.length > 0
    if (still && this.ready) {
      this.pixels.set(this.landPixels)
      this.depth.set(this.landDepth)
      return
    }
    this.background(scene)
    this.depth.fill(0)
    for (const n of this.land) this.renderMesh(n)
    if (still) {
      this.landPixels ??= new Uint32Array(this.pixels.length)
      this.landDepth ??= new Float32Array(this.depth.length)
      this.landPixels.set(this.pixels)
      this.landDepth.set(this.depth)
    }
    this.ready = still
    this.stillKey = stamp
    this.cachedSky = scene.userData.skyCanvas
  }

  render(scene, camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.pv)
    this.near = camera.near
    this.far = camera.far
    this.cm = camera.matrixWorld.elements
    this.focal = camera.projectionMatrix.elements[5] * this.height * 0.5
    this.focalX = camera.projectionMatrix.elements[0] * this.width * 0.5
    this.fog = scene.fog
    this.cutDepth = scene.userData.cutDepth || 0
    this.alpha.length = this.lights.length = this.halos.length = this.land.length = this.dynamic.length = 0
    scene.traverseVisible((n) => {
      if (n.isPointLight) this.lights.push(n)
      else if (n.isSprite) this.halos.push(n)
      else if (n.isMesh && n.material.visible && n.material.opacity > 0) {
        if (n.material.transparent) this.alpha.push(n)
        else if (n.receiveShadow && unmoving.has(n.name)) this.land.push(n)
        else this.dynamic.push(n)
      }
    })
    this.backdrop(scene)
    for (const n of this.dynamic) this.renderMesh(n)
    for (const o of this.alpha) this.renderMesh(o)
    this.ctx.putImageData(this.frame, 0, 0)
    this.ctx.globalCompositeOperation = 'lighter'
    for (const s of this.halos) {
      const p = this.point.setFromMatrixPosition(s.matrixWorld)
      const cm = this.cm
      const d = cm[8] * (cm[12] - p.x) + cm[9] * (cm[13] - p.y) + cm[10] * (cm[14] - p.z)
      if (d < camera.near || d > camera.far) continue
      p.applyMatrix4(this.pv)
      const x = (p.x + 1) * this.width * 0.5,
        y = (1 - p.y) * this.height * 0.5
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) continue
      if (this.depth[(y | 0) * this.width + (x | 0)] > 1 / Math.max(camera.near, d - 0.44)) continue
      const r = Math.min(this.height, (s.scale.x * this.focal * 0.55) / d)
      if (r < 0.25) continue
      const grad = this.ctx.createRadialGradient(x, y, 0, x, y, r)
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
    this.clipped = n.name === 'Strata' ? this.cutDepth : 0
    if (n.isInstancedMesh) {
      for (let i = 0; i < n.count; i++) {
        n.getMatrixAt(i, this.instance)
        this.obj.multiplyMatrices(n.matrixWorld, this.instance)
        if (n.instanceColor) {
          n.getColorAt(i, this.tint)
          this.tint.multiply(n.material.color)
        } else this.tint.copy(n.material.color)
        this.drawGeometry(n.geometry, n.material, this.obj, this.tint)
      }
    } else this.drawGeometry(n.geometry, n.material, n.matrixWorld, n.material.color)
  }

  drawGeometry(g, mat, model, color) {
    if (!g.boundingSphere) g.computeBoundingSphere()
    this.sphere.copy(g.boundingSphere).applyMatrix4(model)
    if (!this.frustum.intersectsSphere(this.sphere)) return
    if (mat.map && g.type === 'PlaneGeometry') {
      this.shadow(model.elements, mat.opacity)
      return
    }
    const w = this.width,
      h = this.height
    const p = this.projected.multiplyMatrices(this.pv, model).elements
    const v = (this.v = triples(g.attributes.position)),
      idx = g.index?.array
    this.colors = mat.vertexColors ? triples(g.attributes.color) : null
    this.decal = color
    this.mat = mat
    this.m = model.elements
    const count = idx ? idx.length : v.length / 3
    if (this.xyz.length < v.length) {
      this.xyz = new Float32Array(v.length * 2)
      this.codes = new Uint8Array(v.length * 2)
    }
    const proj = this.xyz,
      codes = this.codes,
      near = this.near,
      far = this.far
    const limit = g.userData.usedFloats ?? v.length
    for (let i = 0; i < limit; i += 3) {
      const x = v[i],
        y = v[i + 1],
        z = v[i + 2]
      const d = p[3] * x + p[7] * y + p[11] * z + p[15]
      const u = p[0] * x + p[4] * y + p[8] * z + p[12],
        l = p[1] * x + p[5] * y + p[9] * z + p[13]
      // Keep points behind the near plane homogeneous until polygon clipping.
      const scale = d < near ? 0.5 : 0.5 / d
      proj[i] = (d + u) * scale * w
      proj[i + 1] = (d - l) * scale * h
      proj[i + 2] = d
      codes[i] =
        (d < near ? 1 : 0) |
        (d > far ? 2 : 0) |
        (u < -d ? 4 : 0) |
        (u > d ? 8 : 0) |
        (l < -d ? 16 : 0) |
        (l > d ? 32 : 0)
    }
    const end = Math.min(count, g.drawRange.start + g.drawRange.count)
    for (let j = g.drawRange.start; j + 2 < end; j += 3) {
      const a = (idx ? idx[j] : j) * 3,
        b = (idx ? idx[j + 1] : j + 1) * 3,
        c = (idx ? idx[j + 2] : j + 2) * 3
      if (codes[a] & codes[b] & codes[c]) continue
      if (this.clipped) {
        const z = (proj[a + 2] + proj[b + 2] + proj[c + 2]) / 3
        if (z < this.clipped) {
          const u = ((proj[a] + proj[b] + proj[c]) / 3 - w * 0.5) / this.focal
          const v = ((proj[a + 1] + proj[b + 1] + proj[c + 1]) / 3 - h * 0.5) / this.focal - 0.1
          if (z < 0.48 || u * u + v * v < 0.18 + (this.clipped - z) * 0.137) continue
        }
      }
      if ((codes[a] | codes[b] | codes[c]) & 1) this.clipNear(a, b, c)
      else this.raster(a, b, c, proj, a, b, c)
    }
  }

  // Clip one triangle to the near plane. The result has at most four vertices.
  clipNear(a, b, c) {
    const p = this.xyz,
      out = this.clip,
      n = this.near
    let i = c,
      k = 0
    for (let j = 0; j < 3; j++) {
      const next = j === 0 ? a : j === 1 ? b : c
      const z = p[i + 2],
        end = p[next + 2]
      const inside = z >= n,
        nextInside = end >= n
      if (inside !== nextInside) {
        const t = (n - z) / (end - z)
        const u = ((inside ? z : 1) * (1 - t)) / n,
          v = ((nextInside ? end : 1) * t) / n
        out[k++] = p[i] * u + p[next] * v
        out[k++] = p[i + 1] * u + p[next + 1] * v
        out[k++] = n
      }
      if (nextInside) {
        out[k++] = p[next]
        out[k++] = p[next + 1]
        out[k++] = end
      }
      i = next
    }
    if (k >= 9) this.raster(a, b, c, out, 0, 3, 6)
    if (k === 12) this.raster(a, b, c, out, 0, 6, 9)
  }

  // Light at the actual triangle centre, not the shared origin of its chunk.
  shade(a, b, c, back) {
    const v = this.v,
      m = this.m,
      colors = this.colors,
      color = this.decal,
      mat = this.mat
    let red = color.r,
      green = color.g,
      blue = color.b
    if (colors) {
      red *= (colors[a] + colors[b] + colors[c]) / 3
      green *= (colors[a + 1] + colors[b + 1] + colors[c + 1]) / 3
      blue *= (colors[a + 2] + colors[b + 2] + colors[c + 2]) / 3
    }
    if (!mat.isMeshBasicMaterial) {
      const ix = v[b] - v[a],
        iy = v[b + 1] - v[a + 1],
        iz = v[b + 2] - v[a + 2]
      const jx = v[c] - v[a],
        jy = v[c + 1] - v[a + 1],
        jz = v[c + 2] - v[a + 2]
      const ax = m[0] * ix + m[4] * iy + m[8] * iz,
        ay = m[1] * ix + m[5] * iy + m[9] * iz,
        az = m[2] * ix + m[6] * iy + m[10] * iz
      const bx = m[0] * jx + m[4] * jy + m[8] * jz,
        by = m[1] * jx + m[5] * jy + m[9] * jz,
        bz = m[2] * jx + m[6] * jy + m[10] * jz
      const nx = ay * bz - az * by,
        ny = az * bx - ax * bz,
        nz = ax * by - ay * bx
      const inv = (back ? -1 : 1) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1)
      const sun = Math.max(0, (-nx * 0.52 + ny * 0.78 + nz * 0.35) * inv)
      const sky = Math.max(0, (nx * 0.38 + ny * 0.51 - nz * 0.77) * inv)
      let r = 0.37 + 0.64 * sun + 0.094 * sky,
        g = 0.36 + 0.46 * sun + 0.49 * sky,
        bl = 0.44 + 0.23 * sun + 0.72 * sky
      if (this.lights.length) {
        const x = v[a],
          y = v[a + 1],
          z = v[a + 2]
        const wx = m[0] * x + m[4] * y + m[8] * z + m[12] + (ax + bx) / 3
        const wy = m[1] * x + m[5] * y + m[9] * z + m[13] + (ay + by) / 3
        const wz = m[2] * x + m[6] * y + m[10] * z + m[14] + (az + bz) / 3
        for (const lamp of this.lights) {
          const l = lamp.matrixWorld.elements
          const dx = l[12] - wx,
            dy = l[13] - wy,
            dz = l[14] - wz
          const d = dx * dx + dy * dy + dz * dz,
            range = lamp.distance * lamp.distance || Infinity
          if (d >= range) continue
          const cos = Math.max(0, ((nx * dx + ny * dy + nz * dz) * inv) / Math.sqrt(d + 0.01))
          const k = (lamp.intensity * (0.06 + 0.36 * cos) * (1 - d / range)) / (1 + d)
          r += k * lamp.color.r
          g += k * lamp.color.g
          bl += k * lamp.color.b
        }
      }
      red *= r
      green *= g
      blue *= bl
      if (mat.emissive) {
        red += mat.emissive.r * mat.emissiveIntensity
        green += mat.emissive.g * mat.emissiveIntensity
        blue += mat.emissive.b * mat.emissiveIntensity
      }
    }
    const fg = this.fog
    if (fg && mat.fog) {
      const p = this.xyz,
        z = (p[a + 2] + p[b + 2] + p[c + 2]) / 3
      const q = unit((z - fg.near) / (fg.far - fg.near))
      const fog = fg.isFogExp2 ? 1 - Math.exp(-fg.density * fg.density * z * z) : q * q * (3 - 2 * q)
      red += (fg.color.r - red) * fog
      green += (fg.color.g - green) * fog
      blue += (fg.color.b - blue) * fog
    }
    return rgba(channel(red), channel(green), channel(blue))
  }

  // Scan only pixels covered by the triangle, even for large near-plane slivers.
  raster(a, b, c, p, i, j, k) {
    let x = p[i],
      y = p[i + 1],
      bx = p[j],
      by = p[j + 1],
      cx = p[k],
      cy = p[k + 1]
    const dx = bx - x,
      dy = by - y,
      ex = cx - x,
      ey = cy - y,
      area = dx * ey - ex * dy
    const mat = this.mat
    if (
      Math.abs(area) < 0.018 ||
      (area >= 0 && mat.side === T.FrontSide) ||
      (area <= 0 && mat.side === T.BackSide)
    )
      return
    const w = this.width,
      h = this.height
    if (Math.max(x, bx, cx) < 0 || Math.min(x, bx, cx) > w - 1) return
    const y0 = Math.max(0, Math.ceil(Math.min(y, by, cy))),
      y1 = Math.min(h - 1, Math.floor(Math.max(y, by, cy)))
    if (y0 > y1) return
    const rgb = this.shade(a, b, c, area > 0),
      alpha = mat.opacity
    const za = 1 / p[i + 2],
      zb = 1 / p[j + 2] - za,
      zc = 1 / p[k + 2] - za
    const zx = (zb * ey - zc * dy) / area,
      zy = (zc * dx - zb * ex) / area
    const base = za - zx * x - zy * y
    let swap
    if (y > by) {
      swap = x
      x = bx
      bx = swap
      swap = y
      y = by
      by = swap
    }
    if (by > cy) {
      swap = bx
      bx = cx
      cx = swap
      swap = by
      by = cy
      cy = swap
    }
    if (y > by) {
      swap = x
      x = bx
      bx = swap
      swap = y
      y = by
      by = swap
    }
    const long = (cx - x) / (cy - y),
      top = (bx - x) / (by - y || 1),
      bottom = (cx - bx) / (cy - by || 1)
    const pixels = this.pixels,
      depth = this.depth,
      far = 1 / this.far
    for (let row = y0; row <= y1; row++) {
      const u = x + (row - y) * long
      const v = row < by || by === cy ? x + (row - y) * top : bx + (row - by) * bottom
      const start = Math.max(0, Math.ceil(Math.min(u, v) - 0.0001))
      const end = Math.min(w - 1, Math.floor(Math.max(u, v) + 0.0001))
      let d = base + row * zy + start * zx
      for (let t = row * w + start, last = row * w + end; t <= last; t++, d += zx) {
        if (d < far || d < depth[t]) continue
        if (alpha >= 0.99) {
          pixels[t] = rgb
          depth[t] = d
        } else {
          const old = pixels[t],
            f = 1 - alpha
          pixels[t] = rgba(
            (old & 255) * f + (rgb & 255) * alpha,
            ((old >> 8) & 255) * f + ((rgb >> 8) & 255) * alpha,
            ((old >> 16) & 255) * f + ((rgb >> 16) & 255) * alpha,
          )
        }
      }
    }
  }

  // Reconstruct the ground hits from the opaque depth buffer. Match only the
  // surface supporting this shadow, including when looking across a cliff.
  shadow(m, opacity) {
    const w = this.width,
      h = this.height,
      cm = this.cm,
      p = this.pv.elements
    const x = m[12],
      y = m[13],
      z = m[14],
      r = 0.5 * Math.hypot(m[0], m[1], m[2])
    if (r < 0.001 || cm[13] < y) return
    const d = p[3] * x + p[7] * y + p[11] * z + p[15]
    const u = p[0] * x + p[4] * y + p[8] * z + p[12],
      v = p[1] * x + p[5] * y + p[9] * z + p[13]
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0
    for (let i = 0; i < 4; i++) {
      const dx = i & 1 ? r : -r,
        dz = i & 2 ? r : -r
      const depth = d + p[3] * dx + p[11] * dz
      if (depth < this.near) {
        x0 = y0 = 0
        x1 = w - 1
        y1 = h - 1
        break
      }
      const sx = (1 + (u + p[0] * dx + p[8] * dz) / depth) * w * 0.5
      const sy = (1 - (v + p[1] * dx + p[9] * dz) / depth) * h * 0.5
      x0 = Math.min(x0, sx)
      x1 = Math.max(x1, sx)
      y0 = Math.min(y0, sy)
      y1 = Math.max(y1, sy)
    }
    x0 = Math.max(0, Math.ceil(x0))
    x1 = Math.min(w - 1, Math.floor(x1))
    y0 = Math.max(0, Math.ceil(y0))
    y1 = Math.min(h - 1, Math.floor(y1))
    for (let row = y0; row <= y1; row++) {
      const sy = (h * 0.5 - row) / this.focal
      for (let col = x0; col <= x1; col++) {
        const i = row * w + col
        if (!this.depth[i]) continue
        const sx = (col - w * 0.5) / this.focalX,
          d = 1 / this.depth[i]
        const dy = cm[13] - y + (sx * cm[1] + sy * cm[5] - cm[9]) * d
        if (dy > 0.012 || dy < -0.12) continue
        const dx = cm[12] - x + (sx * cm[0] + sy * cm[4] - cm[8]) * d
        const dz = cm[14] - z + (sx * cm[2] + sy * cm[6] - cm[10]) * d
        const q = (dx * dx + dz * dz) / (r * r)
        if (q > 1) continue
        const c = this.pixels[i],
          f = 1 - 0.75 * opacity * (1 - q) ** 2
        this.pixels[i] = rgba((c & 255) * f, ((c >> 8) & 255) * f, ((c >> 16) & 255) * f)
      }
    }
  }
}
