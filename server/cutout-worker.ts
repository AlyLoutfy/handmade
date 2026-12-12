import { parentPort } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { InferenceSession, Tensor, env } from 'onnxruntime-web'

// WebAssembly stays in this worker, off the HTTP and checkout event loop.
env.wasm.numThreads = 1
const bytes = await readFile(new URL('./models/u2netp.onnx', import.meta.url))
const sha = createHash('sha256').update(bytes).digest('hex')
if (sha !== '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8')
  throw new Error('Unexpected segmentation model')
const model = await InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'] })
const count = 320 * 320
const mean = [0.485, 0.456, 0.406]
const std = [0.229, 0.224, 0.225]

async function segment(rgb: Uint8Array) {
  if (rgb.byteLength !== count * 3) throw new Error('Invalid model input')
  const input = new Float32Array(count * 3)
  let max = 1
  for (const v of rgb) if (v > max) max = v
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) input[c * count + i] = (rgb[i * 3 + c] / max - mean[c]) / std[c]
  }
  const tensor = new Tensor('float32', input, [1, 3, 320, 320])
  const key = model.outputNames[0]
  const output = await model.run({ [model.inputNames[0]]: tensor }, [key])
  const values = output[key].data as Float32Array
  let low = Infinity,
    high = -Infinity
  for (const value of values) {
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  // Avoid amplifying nearly flat confidence maps into arbitrary cutouts.
  if (!(high - low > 0.18) || high < 0.45) return null
  const mask = new Uint8Array(count)
  let foreground = 0
  for (let i = 0; i < count; i++) {
    const x = Math.min(1, Math.max(0, ((values[i] - low) / (high - low) - 0.06) / 0.88))
    mask[i] = Math.round(255 * x)
    if (x > 0.5) foreground++
  }
  if (foreground < count * 0.01 || foreground > count * 0.98) return null
  return mask
}
parentPort!.on('message', async (rgb: Uint8Array) => {
  try {
    parentPort!.postMessage({ mask: await segment(rgb) })
  } catch {
    parentPort!.postMessage({ failed: true })
  }
})
