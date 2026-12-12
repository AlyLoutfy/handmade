// A surface of revolution. Each value is the radius of a horizontal cross-section
// from the lip down to the foot. Interpolate the profiles as the pot changes shape.
export const profiles = [
  [0.36, 0.315, 0.33, 0.53, 0.78, 0.93, 1, 0.995, 0.92, 0.78, 0.56, 0.51],
  [0.64, 0.55, 0.75, 0.8, 0.57, 0.54, 0.78, 0.95, 0.96, 0.8, 0.56, 0.52],
  [0.48, 0.39, 0.37, 0.38, 0.48, 0.64, 0.74, 0.73, 0.69, 0.63, 0.52, 0.48],
]
export const glazes = [
  { name: 'Cobalt', rgb: [26, 57, 157] },
  { name: 'Paprika', rgb: [186, 58, 25] },
  { name: 'Jade', rgb: [28, 106, 87] },
  { name: 'Graphite', rgb: [48, 43, 46] },
]
const size = 680,
  top = 42,
  height = 576,
  tilt = 0.133
function radius(shape: number[], t: number) {
  const u = Math.min(shape.length - 1, Math.max(0, t * (shape.length - 1)))
  const i = Math.floor(u),
    x = u - i
  const a = shape[Math.max(0, i - 1)],
    b = shape[i],
    c = shape[i + 1] ?? b,
    d = shape[i + 2] ?? c
  return 276 * (b + 0.5 * x * (c - a + x * (2 * a - 5 * b + 4 * c - d + x * (3 * (b - c) + d - a))))
}
const clamp = (v: number) => Math.max(0, Math.min(1, v))

// Project rings at a shallow downward viewing angle. Cache the azimuth, normal
// lighting, and glaze highlights. Turning the wheel then only changes the paint.
export function wheel(ctx: CanvasRenderingContext2D) {
  const frame = ctx.createImageData(size, size)
  const pixels = frame.data
  const angle = new Float32Array(size * size),
    shade = new Float32Array(size * size),
    gloss = new Float32Array(size * size)
  const spots = new Float32Array(size * size)
  let seed = 125
  for (let i = 0; i < spots.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const n = seed / 4294967296
    spots[i] = (n - 0.5) * 10 - (n < 0.007 ? 65 : 0)
  }
  let neck = 0
  function mold(shape: number[]) {
    neck = radius(shape, 0)
    shade.fill(0)
    pixels.fill(0)
    // Sample across each horizontal ring, filling gaps between projected rows.
    const last = new Int16Array(size)
    let previousRadius = 0
    for (let row = 0; row <= height; row++) {
      const t = row / height
      const r = radius(shape, t)
      const slope = (radius(shape, t + 0.001) - radius(shape, t - 0.001)) / (0.002 * height)
      const length = 1 / Math.sqrt(1 + slope * slope)
      const wave = Math.sin(t * 375 + 0.4 * Math.sin(t * 31)) * 0.008
      const ny = slope * length + wave
      for (let x = Math.ceil(-r); x <= r; x++) {
        const dx = x / r,
          z = Math.sqrt(1 - dx * dx)
        const y = Math.round(top + row + tilt * z * r)
        const nx = dx * length,
          nz = z * length
        const diffuse = Math.max(0, -0.58 * nx + 0.62 * ny + 0.51 * nz)
        const ambient = 0.52 + 0.19 * nz + 0.15 * ny + 0.03 * Math.abs(dx)
        const light = (ambient + 0.44 * diffuse) * (1 - 0.28 * t ** 8)
        const half = Math.max(0, -0.352 * nx + 0.345 * ny + 0.87 * nz)
        const rim = Math.pow(Math.abs(dx), 9)
        const highlight =
          46 * Math.pow(half, 28) + 51 * Math.pow(half, 125) + rim * 49 + 14 * clamp(ny) + wave * 190
        const theta = Math.asin(dx)
        const col = x + size / 2
        const start = Math.abs(x) <= previousRadius && last[col] && last[col] < y ? last[col] + 1 : y
        for (let cy = start; cy <= y; cy++) {
          const i = cy * size + col
          shade[i] = light
          angle[i] =
            theta * 8 +
            0.88 * Math.sin(10 * t + 0.48 * Math.sin(4 * theta)) +
            0.19 * Math.cos(t * 26 + theta * 5) +
            0.04 * Math.sin(row * 0.55)
          gloss[i] = highlight + spots[i]
        }
        last[col] = y
      }
      previousRadius = r
    }
  }
  function paint(pigment: number[], rotation: number) {
    const offset = rotation * 8
    for (let i = 0; i < shade.length; i++) {
      const light = shade[i]
      if (!light) continue
      const wave = Math.sin(angle[i] + offset) + 0.093 * Math.sin(angle[i] * 2.17 + offset * 2.17)
      const mix = clamp(0.52 - wave * 6)
      const ref = gloss[i]
      const j = i * 4
      pixels[j] = (pigment[0] + (249 - pigment[0]) * mix) * light + ref
      pixels[j + 1] = (pigment[1] + (236 - pigment[1]) * mix) * light + ref
      pixels[j + 2] = (pigment[2] + (208 - pigment[2]) * mix) * light + ref
      pixels[j + 3] = 255
    }
    ctx.putImageData(frame, 0, 0)
    // Glazed rim and the less reflective inside wall of the vessel.
    const rim = ctx.createLinearGradient(size / 2 - neck, 0, size / 2 + neck, 0)
    rim.addColorStop(0, '#c19e70')
    rim.addColorStop(0.33, '#fff8df')
    rim.addColorStop(1, '#a6845f')
    const inside = ctx.createLinearGradient(0, top - neck * tilt, 0, top + neck * tilt)
    inside.addColorStop(0, '#a07d59')
    inside.addColorStop(1, '#251b12')
    for (const [r, fill] of [
      [neck + 1, rim],
      [neck - 10, inside],
    ] as const) {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.ellipse(size / 2, top, r, r * tilt, 0, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return { mold, paint }
}
