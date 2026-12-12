import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import {
  Check,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Upload,
  WandSparkles,
} from 'lucide-react'
import { PHOTO_TYPES } from '../../shared/photos'
import { request, message } from './helpers'
import {
  prepare,
  neutral,
  automatic,
  render,
  removeBackground,
  isEdited,
  exportPhoto,
  type Adjustments,
  type Source,
} from './processPhoto'
import './studio.css'

export type PhotoHandle = { upload: () => Promise<string> }
const backgrounds = [
  ['Ivory', '#f7f4ee'],
  ['White', '#ffffff'],
  ['Blush', '#efd7cb'],
  ['Sage', '#d7dfd3'],
  ['Stone', '#d9d7d1'],
  ['Transparent', 'transparent'],
]
const controls: [keyof Adjustments, string][] = [
  ['light', 'Light'],
  ['contrast', 'Contrast'],
  ['color', 'Saturation'],
  ['warmth', 'Warmth'],
]
export default function PhotoStudio({
  ref,
  initial,
  demo,
}: {
  ref: Ref<PhotoHandle>
  initial?: string
  demo?: boolean
}) {
  const file = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<Source>()
  const [options, setOptions] = useState(neutral)
  const [mask, setMask] = useState<HTMLImageElement | null>(null)
  const [cut, setCut] = useState(false)
  const [color, setColor] = useState('#f7f4ee')
  const [original, compare] = useState(false)
  const [settings, adjust] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  const [preview, show] = useState('')
  const edited = isEdited(options) || cut
  const savedResult = useRef<string | undefined>(undefined)
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    savedResult.current = undefined
    if (!source) return
    const frame = requestAnimationFrame(() =>
      show(render(source, options, cut ? mask : null, color).toDataURL('image/webp', 0.92)),
    )
    return () => cancelAnimationFrame(frame)
  }, [source, options, mask, cut, color])
  function reset() {
    setOptions(neutral)
    setCut(false)
    setColor('#f7f4ee')
    compare(false)
    setError('')
  }
  async function task(label: string, run: (signal: AbortSignal) => Promise<void>) {
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setError('')
    setBusy(label)
    try {
      await run(current.signal)
    } catch (e) {
      if (!current.signal.aborted) setError(message(e))
    } finally {
      if (!current.signal.aborted) setBusy('')
    }
  }
  function start(input: Blob | string, saved?: string) {
    void task('Checking photo…', async (signal) => {
      const s = await prepare(input, signal, saved)
      if (signal.aborted) return
      reset()
      adjust(false)
      show('')
      setMask(null)
      setSource(s)
    })
  }
  function background() {
    compare(false)
    if (cut) {
      setCut(false)
      return
    }
    if (mask) {
      setCut(true)
      return
    }
    void task('Finding the subject…', async (signal) => {
      const result = await removeBackground(source!, signal)
      if (!signal.aborted) {
        setMask(result)
        setCut(true)
      }
    })
  }
  useImperativeHandle(ref, () => ({
    async upload() {
      if (busy) throw new Error('Wait for the photo studio to finish.')
      if (!source) {
        if (initial) return initial
        file.current?.focus()
        throw new Error('Choose a photo that meets the listing requirements.')
      }
      if (!edited && source.saved) return source.saved
      if (savedResult.current) return savedResult.current
      const blob = edited
        ? await exportPhoto(render(source, options, cut ? mask : null, color, true))
        : source.file
      const { image } = await request<{ image: string }>('images', 'POST', blob)
      savedResult.current = image
      return image
    },
  }))
  const load = () => file.current?.click()
  return (
    <section className="studio" aria-label="Photo studio">
      <div className="st-bar">
        <strong>
          <Sparkles size={17} />
          Photo studio
        </strong>
        {(source || initial) && (
          <button type="button" onClick={load} disabled={!!busy}>
            <Upload size={14} />
            Replace
          </button>
        )}
      </div>
      <input
        type="file"
        aria-label="Upload listing photo"
        ref={file}
        hidden
        accept={PHOTO_TYPES.join(',')}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) start(file)
          e.target.value = ''
        }}
      />
      {source || initial ? (
        <div className="st-frame">
          <img
            src={source ? (original || !preview ? source.image.src : preview) : initial}
            alt="Listing preview"
          />
          {edited && (
            <div className="st-compare">
              <button type="button" aria-pressed={original} onClick={() => compare(true)}>
                Before
              </button>
              <button type="button" aria-pressed={!original} onClick={() => compare(false)}>
                After
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          className="st-drop"
          onClick={load}
          disabled={!!busy}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const f = e.dataTransfer.files[0]
            if (f && !busy) start(f)
          }}
        >
          <ImagePlus size={26} />
          <strong>Choose or drop a photo</strong>
          <small>JPG, PNG or WebP · Up to 12 MB</small>
        </button>
      )}
      {busy && (
        <p className="st-wait" role="status">
          <LoaderCircle className="dk-spin" size={16} />
          {busy}
        </p>
      )}
      {error && (
        <p className="st-error" role="alert">
          {error}
        </p>
      )}
      {!source && !busy && (
        <div className="st-entry">
          {initial && !initial.startsWith('/images/') && (
            <button type="button" onClick={() => start(initial, initial)}>
              <SlidersHorizontal size={15} />
              Edit this photo
            </button>
          )}
          {demo && (
            <button type="button" onClick={() => start('/images/studio-vase.webp')}>
              <WandSparkles size={15} />
              Try a sample photo
            </button>
          )}
        </div>
      )}
      {source && (
        <>
          <div className="st-size">
            <span>
              <Check size={15} />
              {source.metadata.width} × {source.metadata.height} px
            </span>
            {edited && (
              <button type="button" onClick={reset} disabled={!!busy}>
                <RotateCcw size={13} />
                Reset edits
              </button>
            )}
          </div>
          <fieldset disabled={!!busy} className="st-tools">
            <div className="st-buttons">
              <button
                type="button"
                onClick={() => {
                  setOptions(automatic(source.metadata))
                  adjust(true)
                  compare(false)
                }}
              >
                <WandSparkles size={16} />
                Auto light
              </button>
              <button type="button" aria-pressed={cut} onClick={background}>
                <Scissors size={16} />
                {cut ? 'Restore background' : 'AI cutout'}
              </button>
              <button type="button" aria-expanded={settings} onClick={() => adjust(!settings)}>
                <SlidersHorizontal size={16} />
                Adjust
              </button>
            </div>
            {cut && (
              <div className="st-palette">
                <small>Background</small>
                <div>
                  {backgrounds.map(([name, value]) => (
                    <button
                      type="button"
                      key={name}
                      title={name}
                      aria-label={name + ' background'}
                      className={value === 'transparent' ? 'st-clear' : ''}
                      aria-pressed={color === value}
                      style={{ backgroundColor: value }}
                      onClick={() => {
                        compare(false)
                        setColor(value)
                      }}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom background"
                    value={color === 'transparent' ? '#ffffff' : color}
                    onChange={(e) => {
                      compare(false)
                      setColor(e.target.value)
                    }}
                  />
                </div>
                <small>Check handles, fine details and edges before submitting.</small>
              </div>
            )}
            {settings && (
              <div className="st-sliders">
                {controls.map(([k, name]) => (
                  <label key={k}>
                    {name}
                    <input
                      type="range"
                      min="-40"
                      max="40"
                      step="1"
                      value={options[k]}
                      onChange={(e) => {
                        compare(false)
                        setOptions({ ...options, [k]: Number(e.target.value) })
                      }}
                    />
                    <span>
                      {options[k] > 0 ? '+' : ''}
                      {options[k]}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
          {!edited &&
            source.metadata.warnings.map((w) => (
              <p className="st-note" key={w}>
                {w}
              </p>
            ))}
          <small>
            {edited ? 'Your edited photo will be submitted. ' : ' '}We compress to WebP up to 1 MB and remove
            camera metadata.
          </small>
        </>
      )}
      <details>
        <summary>Photo standards · 800 px minimum per side</summary>
        <p>
          Use a sharp, evenly lit photo that shows the full item in its real colors. Keep backgrounds
          uncluttered and avoid text, watermarks or heavy filters.
        </p>
        <p>
          Aim for 1,600 × 1,600 px. Both sides must be at least 800 px. The longer side can be up to twice the
          shorter one. Up to 50 megapixels and 12 MB. Still JPG, PNG or WebP only.
        </p>
        <p>Reviewers check every new photo before publication. They can leave feedback on your listing.</p>
      </details>
    </section>
  )
}
