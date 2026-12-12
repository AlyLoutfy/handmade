import { useState, useEffect, useRef, useId } from 'react'
import { ArrowRight, ArrowUpRight, ArrowLeft, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useReducedMotion } from 'motion/react'
import { detailPath, price, shopPath, useMarket } from './market'
import { asset } from './site'
import './media-heroes.css'

function two(i: number) {
  return String(i).padStart(2, '0')
}

function Glint({ className }: { className: string }) {
  return (
    <svg className={className} aria-hidden="true" viewBox="0 0 80 100" fill="currentColor">
      <path d="M40 0 Q40 47 80 50 Q40 53 40 100 Q40 53 0 50 Q40 47 40 0Z" />
    </svg>
  )
}

export function Radio() {
  const { data, go } = useMarket()
  const reduce = useReducedMotion()
  const path = useId()
  const playlist =
    data.products.length >= 12
      ? [9, 4, 1, 6, 2, 10].map((i) => data.products[i])
      : [...data.products, ...data.workshops].slice(0, 6)
  const [track, setTrack] = useState(0)
  const [playing, setPlaying] = useState(!reduce)
  const count = playlist.length
  const item = count ? playlist[track % count] : null
  const [inspecting, setInspecting] = useState(false)
  const maker = data.stores.find((s) => s.id === item?.storeId)
  const step = (n: number) => setTrack((i) => (i + n + count) % count)
  useEffect(() => {
    if (!playing || inspecting || count < 2) return
    const timer = window.setTimeout(() => setTrack((i) => (i + 1) % count), 10000)
    return () => window.clearTimeout(timer)
  }, [track, playing, count, inspecting])
  if (!item) return null
  const visit = () => go(detailPath(item))
  return (
    <section className={'radio-hero' + (playing ? '' : ' radio-still')} aria-label="Kenzi Radio">
      <div className="wrap">
        <div className="radio-copy">
          <div className="radio-brand">
            <span className="radio-bars" aria-hidden="true">
              {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                <i key={i} style={{ animationDelay: -i * 0.41 + 's' }} />
              ))}
            </span>
            Kenzi Radio
          </div>
          <h1>
            Made with
            <br />
            <em>groove.</em>
          </h1>
          <p>Give Egypt’s handmade scene a spin. Discover the pieces and people behind each track.</p>
          <button className="primary" onClick={() => go(data.products.length ? '/shop' : '/workshops')}>
            {data.products.length ? 'Explore the shop' : 'Explore workshops'} <ArrowRight size={21} />
          </button>
        </div>
        <div
          className="radio-turntable"
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') setInspecting(true)
          }}
          onPointerLeave={() => setInspecting(false)}
        >
          <Glint className="radio-star-a" />
          <Glint className="radio-star-b" />
          <button
            className="radio-album"
            aria-label={'View ' + item.name + ', ' + price(item.price)}
            onFocus={() => setInspecting(true)}
            onBlur={() => setInspecting(false)}
            onClick={visit}
          >
            <span className="radio-lp" key={'lp' + track}>
              <span className="radio-sticker">
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <defs>
                    <path id={path} d="M50 50m-36 0a36 36 0 1 1 72 0a36 36 0 1 1 -72 0" />
                  </defs>
                  <text>
                    <textPath href={'#' + path} textLength="225">
                      KENZI RECORDS • KENZI RECORDS •{' '}
                    </textPath>
                  </text>
                </svg>
                <img src={item.image} alt="" />
              </span>
            </span>
            <span className="radio-sleeve" key={'sleeve' + track}>
              <img src={item.image} alt={item.name} fetchPriority="high" />
              <span>
                KENZI RECORDS <b>STEREO</b>
              </span>
              <strong>{maker?.name || 'Kenzi'}</strong>
            </span>
          </button>
          <div className="radio-player">
            <div>
              {count > 1 && (
                <button aria-label="Previous track" onClick={() => step(-1)}>
                  <SkipBack size={18} fill="currentColor" />
                </button>
              )}
              <button
                className="radio-play"
                aria-label={playing ? 'Pause rotation' : 'Play rotation'}
                onClick={() => setPlaying((v) => !v)}
              >
                {playing ? <Pause size={19} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
              </button>
              {count > 1 && (
                <button aria-label="Next track" onClick={() => step(1)}>
                  <SkipForward size={18} fill="currentColor" />
                </button>
              )}
            </div>
            <button
              className="radio-track"
              onClick={visit}
              onFocus={() => setInspecting(true)}
              onBlur={() => setInspecting(false)}
            >
              <span>
                <small>
                  Track {two((track % count) + 1)} &nbsp; / &nbsp; {price(item.price)}
                </small>
                <b>{item.name}</b>
              </span>
              <ArrowUpRight size={22} />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

const rolls = [
  ['weave', 'Textiles', 'The loom', 'Cairo'],
  ['pottery', 'Ceramics', 'The wheel', 'Fayoum'],
  ['leather', 'Leather', 'The workbench', 'Old Cairo'],
]
export function Viewfinder() {
  const { go, categories } = useMarket()
  const [position, set] = useState({ index: 0, delta: 0 })
  const start = useRef([0, 0])
  const current = position.index
  const step = (delta: number) =>
    set(({ index }) => ({ index: (index + delta + rolls.length) % rolls.length, delta }))
  const [photo, category, subject, city] = rolls[current]
  const craft = categories.find((p) => p.category === category)
  return (
    <section className="viewfinder" aria-label="Behind the craft">
      <div
        className="vf-film"
        onTouchStart={(e) => {
          const t = e.touches[0]
          start.current = [t.clientX, t.clientY]
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0]
          const dx = t.clientX - start.current[0]
          if (Math.abs(dx) > Math.max(52, Math.abs(t.clientY - start.current[1]))) step(dx < 0 ? 1 : -1)
        }}
      >
        <div
          className={'vf-strip ' + (position.delta > 0 ? 'vf-advance' : position.delta < 0 ? 'vf-rewind' : '')}
          key={photo}
        >
          {[-2, -1, 0, 1, 2].map((n) => {
            const shot = (current + n + rolls.length) % rolls.length
            return (
              <div className="vf-shot" key={n}>
                <div className="vf-code" aria-hidden="true">
                  <span>KENZI 400</span>
                  <span>{two(shot + 1)} ◀</span>
                  <span>35MM</span>
                  <span>{two(shot + 1)}A</span>
                </div>
                <div className="vf-image">
                  <img
                    alt=""
                    fetchPriority={n === 0 ? 'high' : 'auto'}
                    src={asset('images/' + rolls[shot][0] + '.webp')}
                  />
                  {!n && (
                    <div className="vf-copy">
                      <span className="vf-kicker">
                        <i /> Handmade in Egypt
                      </span>
                      <h1>
                        In the
                        <br />
                        <em>making.</em>
                      </h1>
                      <button className="primary" onClick={() => go('/shop')}>
                        Shop all pieces <ArrowUpRight size={20} />
                      </button>
                    </div>
                  )}
                  {Math.abs(n) === 1 && (
                    <button
                      tabIndex={-1}
                      className="vf-edge"
                      aria-label={'Show ' + rolls[shot][1]}
                      onClick={() => step(n)}
                    />
                  )}
                  {!n && (
                    <div className="vf-reticle" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                      <i />
                    </div>
                  )}
                </div>
                <div className="vf-code" aria-hidden="true">
                  <span>EG 135</span>
                  <span>ISO 400</span>
                  <span>KZ–{two(shot + 1)}</span>
                  <span>► {two(shot + 1)}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="vf-console">
        <div className="vf-counter">
          <b>{two(current + 1)}</b>
          <span>/ {two(rolls.length)}</span>
        </div>
        <button className="vf-destination" onClick={() => go(craft ? shopPath(category) : '/shop')}>
          <small aria-live="polite">
            {subject} · {city}
          </small>
          <span>
            Shop {craft ? category.toLowerCase() : 'the collection'} <ArrowUpRight size={17} />
          </span>
        </button>
        <div className="vf-steps">
          <button aria-label="Previous frame" onClick={() => step(-1)}>
            <ArrowLeft />
          </button>
          <button aria-label="Next frame" onClick={() => step(1)}>
            <ArrowRight />
          </button>
        </div>
      </div>
    </section>
  )
}
