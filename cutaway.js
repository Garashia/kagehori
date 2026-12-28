// Reconstruct the inside of the hill on a plane just behind the ninja. The
// section follows the camera, even for near-vertical bores. Intersecting this
// plane with the same density field also keeps the software renderer solid.
import * as T from 'three'

export function section(scene, land, software) {
  const max = software ? 84 : 130
  const positions = new Float32Array(max * max * 12),
    colors = new Float32Array(positions.length)
  const indices = new Uint16Array(max * max * 12)
  const g = new T.BufferGeometry()
  for (const [k, a] of [
    ['position', positions],
    ['color', colors],
  ]) {
    g.setAttribute(k, new T.BufferAttribute(a, 3).setUsage(T.DynamicDrawUsage))
  }
  g.setIndex(new T.BufferAttribute(indices, 1).setUsage(T.DynamicDrawUsage))
  const wall = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }))
  wall.userData.dispose = true
  wall.frustumCulled = false
  wall.name = 'Bedrock'
  scene.add(wall)
  const screen = new Float32Array(max * max)
  const vertices = new Int32Array(max * max)
  const temp = new T.Vector3()
  let stamp = ''
  return function update(camera, depth, dirty, p) {
    wall.visible = depth > 0.5
    if (!wall.visible) {
      stamp = ''
      return
    }
    const tag = camera.matrixWorld.elements.join() + ',' + camera.aspect + ',' + camera.fov + ',' + depth
    if (tag === stamp && !dirty) return
    stamp = tag
    const height = depth * Math.tan((camera.fov * Math.PI) / 360) * 2.04,
      width = height * camera.aspect
    const step = Math.max(width, height) / (max - 2)
    const cols = Math.ceil(width / step) + 1,
      rows = Math.ceil(height / step) + 1
    const samples = cols * rows
    const m = camera.matrixWorld.elements
    let size = 0,
      count = 0
    const ux = m[0] * step,
      uy = m[1] * step,
      uz = m[2] * step,
      vx = m[4] * step,
      vy = m[5] * step,
      vz = m[6] * step
    temp.set(-width / 2, -height / 2, -depth).applyMatrix4(camera.matrixWorld)
    const x0 = temp.x,
      y0 = temp.y,
      z0 = temp.z
    function write(i, j, f) {
      const x = x0 + i * ux + j * vx,
        y = y0 + i * uy + j * vy,
        z = z0 + i * uz + j * vz
      const off = count * 3
      positions[off] = x
      positions[off + 1] = y
      positions[off + 2] = z
      const soil =
        y * 0.93 + 0.12 * x + 0.36 * Math.sin(z * 0.56 + x * 0.48) + 0.04 * Math.sin(x * 4 + z * 3)
      const seam = Math.sin(soil * 5.3) * 0.4 + Math.sin(soil * 10.6) * 0.18 + 0.5
      const glow = Math.max(0, 1 - f * 1.9) ** 2
      const warm = Math.max(0, Math.min(1, (y + 5) * 0.13))
      const ring = Math.sin(f * 18 + soil) * 0.009
      colors[off] = 0.024 + warm * 0.054 + glow * (0.19 + 0.2 * warm) + ring + 0.016 * seam
      colors[off + 1] = 0.019 + glow * 0.082 + ring * 0.64 + 0.008 * seam
      colors[off + 2] = 0.061 + glow * 0.16 + ring + 0.021 * seam
      return count++
    }
    for (let i = 0; i < samples; i++) {
      const a = i % cols,
        b = (i / cols) | 0
      const x = x0 + a * ux + b * vx,
        y = y0 + a * uy + b * vy,
        z = z0 + a * uz + b * vz
      const df = land.sample(x, y, z)
      // Keep the hero readable even when leaning against a very steep bank.
      const dx = a * step - width / 2,
        dy = b * step - height / 2 + depth * 0.1
      const f = (screen[i] = Math.min(df, Math.sqrt(dx * dx + dy * dy) - 0.91))
      if (f > 0) vertices[i] = write(a, b, f)
    }
    function cross(i, k) {
      const u = screen[i] / (screen[i] - screen[k])
      return write(
        (1 - u) * (i % cols) + u * (k % cols),
        (1 - u) * ((i / cols) | 0) + u * ((k / cols) | 0),
        0,
      )
    }
    function one(a, b, c) {
      indices[size++] = vertices[a]
      indices[size++] = cross(a, b)
      indices[size++] = cross(c, a)
    }
    function two(a, b, c) {
      const v = cross(a, c),
        w = cross(b, c)
      indices[size++] = vertices[a]
      indices[size++] = vertices[b]
      indices[size++] = v
      indices[size++] = v
      indices[size++] = vertices[b]
      indices[size++] = w
    }
    function triangle(a, b, c) {
      const type = (screen[a] > 0) | ((screen[b] > 0) << 1) | ((screen[c] > 0) << 2)
      switch (type) {
        case 1:
          one(a, b, c)
          break
        case 2:
          one(b, c, a)
          break
        case 4:
          one(c, a, b)
          break
        case 3:
          two(a, b, c)
          break
        case 5:
          two(c, a, b)
          break
        case 6:
          two(b, c, a)
          break
        case 7:
          indices[size++] = vertices[a]
          indices[size++] = vertices[b]
          indices[size++] = vertices[c]
      }
    }
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = i + j * cols
        triangle(a, a + 1, a + cols)
        triangle(a + cols, a + 1, a + cols + 1)
      }
    g.boundingSphere = new T.Sphere(new T.Vector3(p.x, p.y, p.z), Math.max(width, height) + 2)
    g.userData.usedFloats = count * 3
    g.setDrawRange(0, size)
    if (!software) {
      for (const attr of [g.attributes.position, g.attributes.color, g.index]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, attr === g.index ? size : count * 3)
      }
    }
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.index.needsUpdate = true
    wall.visible = size > 0
  }
}
