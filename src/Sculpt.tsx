import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Download, MoveHorizontal, Check } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { useMarket, detailPath } from './market'
import { profiles, glazes, wheel } from './pottery'
import './sculpt.css'
const forms = ['Round', 'Tiered', 'Tall']
const silhouettes = [
  'M10 2h8c-4 10 9 5 9 16C27 24 21 30 20 30H8C6 30 1 24 1 18 1 7 14 12 10 2',
  'M6 2h16c-4 4 8 7 0 12-4 4 5 4 5 9 0 3-2 5-7 7H8c-5-2-7-4-7-7 0-5 9-5 5-9-8-5 4-8 0-12',
  'M8 2h12c-4 12 4 8 4 18 0 4-1 8-4 10H8c-3-2-4-6-4-10C4 10 12 14 8 2',
]
export function Sculpt() {
  const { data, go } = useMarket()
  const [shape, form] = useState(0)
  const [glaze, tint] = useState(0)
  const [degrees, rotate] = useState(0)
  const [dragging, drag] = useState(false)
  const rotation = useRef(0)
  const surface = useRef<HTMLCanvasElement>(null)
  const wheelRef = useRef<ReturnType<typeof wheel> | null>(null)
  const last = useRef<number>(0)
  const origin = useRef(0)
  const current = useRef(profiles[0])
  const color = useRef(glazes[0].rgb)
  const reduced = useReducedMotion()
  const pottery = data.workshops.find((w) => w.id === 'w1')
  useEffect(() => {
    const ctx = surface.current?.getContext('2d')
    if (!ctx) return
    wheelRef.current = wheel(ctx)
    wheelRef.current.mold(profiles[0])
    wheelRef.current.paint(color.current, rotation.current)
    return () => {
      wheelRef.current = null
    }
  }, [])
  useEffect(() => {
    const device = wheelRef.current
    if (!device) return
    const from = current.current,
      to = profiles[shape]
    const start = performance.now()
    let id = 0
    const reveal = (now: number) => {
      const t = reduced ? 1 : Math.min(1, (now - start) / 470)
      const ease = 1 - (1 - t) ** 3
      current.current = from.map((v, i) => v + ease * (to[i] - v))
      device.mold(current.current)
      device.paint(color.current, rotation.current)
      if (t < 1) id = requestAnimationFrame(reveal)
    }
    if (from !== to) id = requestAnimationFrame(reveal)
    return () => cancelAnimationFrame(id)
  }, [shape, reduced])
  useEffect(() => {
    color.current = glazes[glaze].rgb
    rotation.current = (degrees * Math.PI) / 180
    const tick = requestAnimationFrame(() => wheelRef.current?.paint(color.current, rotation.current))
    return () => cancelAnimationFrame(tick)
  }, [degrees, glaze])
  function download() {
    const link = document.createElement('a')
    link.href = surface.current!.toDataURL()
    link.download = 'kenzi-' + forms[shape] + '-' + glazes[glaze].name + '.png'
    link.click()
  }
  return (
    <section className="sculpt" aria-label="Virtual pottery studio">
      <div className="sculpt-stage">
        <h1>
          <span>Take</span> <em>shape.</em>
        </h1>
        <div className="sculpt-left">
          <div className="eyebrow">Kenzi / Clay studio</div>
          <p>
            Try the wheel. Find a piece.
            <br />
            Learn from the hands behind it.
          </p>
          <button className="primary" onClick={() => go('/shop')}>
            Shop all pieces <ArrowUpRight size={19} />
          </button>
        </div>
        <div className="sculpt-turn">
          <canvas
            width="680"
            height="680"
            role="slider"
            aria-label="Rotate vase"
            aria-valuetext={forms[shape] + ' vase in ' + glazes[glaze].name + ', ' + degrees + ' degrees'}
            aria-valuenow={degrees}
            aria-valuemin={0}
            aria-valuemax={359}
            ref={surface}
            tabIndex={0}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              last.current = e.clientX
              origin.current = degrees
              drag(true)
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                rotate(
                  ((Math.round(
                    origin.current + ((e.clientX - last.current) * 270) / e.currentTarget.offsetWidth,
                  ) %
                    360) +
                    360) %
                    360,
                )
            }}
            onLostPointerCapture={() => drag(false)}
            onKeyDown={(e) => {
              const next: Record<string, number> = {
                ArrowRight: degrees + 5,
                ArrowUp: degrees + 5,
                ArrowLeft: degrees - 5,
                ArrowDown: degrees - 5,
                Home: 0,
                End: 359,
              }
              if (e.key in next) {
                e.preventDefault()
                rotate((next[e.key] + 360) % 360)
              }
            }}
          />
          <span>
            <MoveHorizontal size={17} />
            {dragging ? degrees + '°' : 'Drag to turn'}
          </span>
        </div>
        <button className="sculpt-class" onClick={() => go(pottery ? detailPath(pottery) : '/workshops')}>
          {pottery && <img src={pottery.image} alt="" />}
          <span>
            Try it in person <ArrowUpRight size={17} />
          </span>
        </button>
      </div>
      <div className="sculpt-toolbar">
        <div className="sculpt-shapes" role="group" aria-label="Vase shape">
          <b>Form</b>
          {forms.map((v, i) => (
            <button
              aria-label={v + ' vase'}
              aria-pressed={shape === i}
              key={v}
              onClick={() => form(i)}
              title={v}
            >
              <svg viewBox="0 0 28 32">
                <path d={silhouettes[i]} fill="currentColor" />
              </svg>
            </button>
          ))}
        </div>
        <div className="sculpt-colors" role="group" aria-label="Glaze">
          <b>Glaze</b>
          {glazes.map(({ name, rgb }, i) => (
            <button
              aria-label={name + ' glaze'}
              aria-pressed={glaze === i}
              key={name}
              onClick={() => tint(i)}
              title={name}
              style={{ background: 'rgb(' + rgb.join(',') + ')' }}
            >
              {glaze === i && <Check size={16} />}
            </button>
          ))}
        </div>
        <button className="sculpt-save" aria-label="Download vase" onClick={download}>
          <Download size={19} />
          <b>Keep my vase</b>
        </button>
      </div>
    </section>
  )
}
