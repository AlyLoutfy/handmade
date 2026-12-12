import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Gift } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion, useSpring } from 'motion/react'
import { detailPath, price, useMarket, type Item } from './market'
import './more-heroes.css'

function Rosette({ x, y, size, tilt }: { x: number; y: number; size: number; tilt: number }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${tilt}) scale(${size})`}>
      <g className="bloom-flower">
        {Array.from({ length: 7 }, (_, i) => (
          <g key={i} transform={`rotate(${(i * 360) / 7})`}>
            <path fill="#f9adc6" d="M0 0Q-18 -14 -9 -26Q-4 -33 0 -29Q6 -33 10 -24Q15 -15 0 0Z" />
            <path d="M0 -1L-3 -21M1 -3Q6 -11 5 -17" strokeWidth=".65" />
          </g>
        ))}
        <circle r="8" fill="#ffda83" />
        <circle r="3.8" fill="currentColor" />
      </g>
    </g>
  )
}

function Garland() {
  return (
    <svg
      className="bloom-leaves"
      viewBox="0 0 170 216"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.3"
      aria-hidden="true"
    >
      <g className="bloom-stems" strokeLinecap="round">
        <path
          pathLength="1"
          d="M27 211C58 167 18 119 71 87Q98 69 98 39M50 176C37 144 73 108 103 120Q112 126 107 133Q100 137 101 128M36 176Q15 158 16 126M69 89Q100 94 130 79"
        />
      </g>
      {[
        [36, 185, -28, 0.8],
        [41, 157, 39, 0.72],
        [40, 126, -18, 0.85],
        [54, 104, -28, 0.86],
        [75, 86, 43, 0.82],
        [84, 74, -6, 0.64],
        [103, 89, 35, 0.8],
        [93, 119, 47, 1],
      ].map(([x, y, angle, scale], i) => (
        <g key={i} transform={`translate(${x},${y}) rotate(${angle}) scale(${scale})`}>
          <path d="M0 0C-17 -12 -10 -27 -3 -43C6 -39 16 -17 0 0Z" fill="#a8b882" />
          <path d="M0 0Q3 -20 -3 -42M1 -13L-7 -23M0 -19L6 -28M0 -25L-6 -31" strokeWidth=".8" />
        </g>
      ))}
      <Rosette x={96} y={40} size={1.12} tilt={-24} />
      <Rosette x={35} y={128} size={0.9} tilt={12} />
      <Rosette x={142} y={74} size={0.65} tilt={35} />
      <path d="M25 82Q-3 74 7 59Q23 55 25 82ZM53 58Q26 58 29 29Q45 30 53 58Z" fill="#e57599" />
      <path d="M25 82L11 66M53 58L34 37" />
    </svg>
  )
}

function Spark({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 32 42" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M16 0Q15 20 0 21Q15 22 16 42Q17 22 32 21Q17 20 16 0Z" />
    </svg>
  )
}

function Portrait({ item, side, step }: { item: Item; side: 'left' | 'right'; step?: () => void }) {
  const { go } = useMarket()
  const reduce = useReducedMotion()
  const x = useSpring(0, { stiffness: 130, damping: 20 })
  const y = useSpring(0, { stiffness: 130, damping: 20 })
  const sign = side === 'left' ? -1 : 1
  return (
    <div className={'bloom-portrait bloom-' + side}>
      <button
        className="bloom-picture"
        onClick={() => go(detailPath(item))}
        aria-label={'View ' + item.name + ', ' + price(item.price)}
        onPointerMove={(e) => {
          if (reduce || e.pointerType !== 'mouse') return
          const b = e.currentTarget.getBoundingClientRect()
          x.set((0.5 - (e.clientX - b.left) / b.width) * b.width * 0.065)
          y.set((0.5 - (e.clientY - b.top) / b.height) * b.height * 0.065)
        }}
        onPointerLeave={() => {
          x.set(0)
          y.set(0)
        }}
      >
        <span className="bloom-art">
          <motion.span style={{ x, y }}>
            <AnimatePresence initial={false}>
              <motion.img
                key={item.id}
                alt=""
                src={item.image}
                fetchPriority="high"
                initial={{ rotate: sign * 18, scale: 1.19, clipPath: 'circle(0% at 50% 50%)' }}
                animate={{ rotate: 0, scale: 1, clipPath: 'circle(75% at 50% 50%)' }}
                exit={{ scale: 1.12, rotate: -sign * 8 }}
                transition={{ duration: reduce ? 0 : 0.82, ease: [0.24, 0.74, 0.24, 1] }}
              />
            </AnimatePresence>
          </motion.span>
        </span>
        <span className="bloom-caption" key={item.id}>
          {item.name} <ArrowUpRight size={17} />
        </span>
      </button>
      <Garland />
      <Spark className="bloom-glint" />
      <Spark className="bloom-glint tiny" />
      {step && (
        <button
          className="bloom-step"
          onClick={step}
          aria-label={side === 'left' ? 'Previous gift picks' : 'Next gift picks'}
        >
          {side === 'left' ? <ArrowLeft size={21} /> : <ArrowRight size={21} />}
        </button>
      )}
    </div>
  )
}

export function Bloom() {
  const { data, go, open } = useMarket()
  const [pair, setPair] = useState(0)
  const all = [...data.products, ...data.workshops]
  const picks = all.length >= 12 ? [3, 5, 1, 10, 0, 11, 6, 9].map((i) => all[i]) : all.slice(0, 8)
  if (!picks.length) return null
  const shop = data.products.length > 0
  const left = picks[(pair * 2) % picks.length]
  const right = picks[(pair * 2 + 1) % picks.length]
  const advance = (step: number) => () => setPair((i) => (i + step + picks.length) % picks.length)
  return (
    <section className="bloom" aria-label="Handpicked gifts">
      <div className="bloom-layout">
        <div className="bloom-copy">
          <span className="eyebrow">
            <Spark className="bloom-star" />
            From Egypt, with love
            <Spark className="bloom-star" />
          </span>
          <h1>
            <span>Small joys,</span> <em>made by hand.</em>
          </h1>
          <p>
            {shop
              ? 'Find a thoughtful gift for someone special, made by an independent Egyptian artisan.'
              : 'Spend an afternoon making something special in a local artisan’s studio.'}
          </p>
          <div className="bloom-actions">
            <button className="primary" onClick={() => go(shop ? '/shop' : '/workshops')}>
              {shop ? 'Shop the collection' : 'Explore workshops'} <ArrowRight size={18} />
            </button>
            {shop && (
              <button className="textlink" onClick={() => open('gift')}>
                <Gift size={17} /> Find a gift
              </button>
            )}
          </div>
        </div>
        {left && <Portrait side="left" item={left} step={picks.length > 2 ? advance(-1) : undefined} />}
        {right !== left && (
          <Portrait side="right" item={right} step={picks.length > 2 ? advance(1) : undefined} />
        )}
      </div>
    </section>
  )
}

function Sun() {
  return (
    <svg className="tide-sun" viewBox="0 0 100 100" aria-hidden="true" fill="currentColor">
      <g>
        {Array.from({ length: 14 }, (_, i) => (
          <path key={i} transform={`rotate(${(i * 360) / 14} 50 50)`} d="M44 20Q53 11 49 1Q61 13 56 22Z" />
        ))}
      </g>
      <circle cx="50" cy="50" r="28" />
      <g stroke="var(--ink)" strokeWidth="2.8" strokeLinecap="round" fill="none">
        <path d="M36 46Q40 40 44 46M56 46Q60 40 64 46" />
        <path d="M40 57Q50 69 60 57" />
      </g>
    </svg>
  )
}

function Swell() {
  return (
    <svg className="tide-ripple" viewBox="0 0 1200 36" preserveAspectRatio="none" aria-hidden="true">
      <path fill="currentColor" d={'M0 18' + 'q30 -28 60 0t60 0'.repeat(10) + 'v18H0Z'} />
    </svg>
  )
}

function panelOffset(track: HTMLDivElement, index: number) {
  const panel = track.children[index] as HTMLButtonElement
  return panel.offsetLeft - (track.clientWidth - panel.offsetWidth) / 2
}

export function Tide() {
  const { data, go } = useMarket()
  const all = [...data.products, ...data.workshops]
  const cards = all.length >= 12 ? [5, 10, 6, 0, 11].map((i) => all[i]) : all.slice(0, 5)
  const shop = data.products.length > 0
  const [focus, setFocus] = useState(2)
  const strip = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const active = Math.min(focus, cards.length - 1)
  useLayoutEffect(() => {
    const row = strip.current
    if (row && row.scrollWidth > row.clientWidth) {
      row.scrollLeft = panelOffset(row, Math.min(2, cards.length - 1))
    }
  }, [cards.length])
  if (!cards.length) return null
  function step(delta: number) {
    const row = strip.current
    const mobile = row && row.scrollWidth > row.clientWidth
    // Touch swipes can move the strip independently of the active desktop panel.
    const current = mobile
      ? cards.reduce(
          (best, _, i) =>
            Math.abs(panelOffset(row, i) - row.scrollLeft) < Math.abs(panelOffset(row, best) - row.scrollLeft)
              ? i
              : best,
          0,
        )
      : active
    const next = (current + delta + cards.length) % cards.length
    setFocus(next)
    if (mobile) {
      row.scrollTo({ left: panelOffset(row, next), behavior: reduced ? 'instant' : 'smooth' })
    }
  }

  return (
    <section className="tide" aria-label="Sunny favorites">
      <div className="wrap">
        <div className="tide-heading">
          <h1 aria-label="Made of sunshine.">
            <Sun /> <span>Made of </span>
            <em>
              {Array.from('sunshine.').map((letter, i) => (
                <span key={i} style={{ animationDelay: 0.055 * i + 's' }}>
                  {letter}
                </span>
              ))}
            </em>
          </h1>
          <button className="primary" onClick={() => go(shop ? '/shop' : '/workshops')}>
            {shop ? 'Explore the shop' : 'Explore workshops'} <ArrowUpRight size={21} />
          </button>
        </div>
        <div ref={strip} className="tide-strip">
          {cards.map((p, i) => (
            <button
              className={'tide-panel' + (active === i ? ' expanded' : '')}
              key={p.id}
              style={{ animationDelay: 0.09 * i + 's' }}
              aria-label={'View ' + p.name + ', ' + price(p.price)}
              onFocus={() => setFocus(i)}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') setFocus(i)
              }}
              onClick={() => go(detailPath(p))}
            >
              <img src={p.image} alt="" fetchPriority={i === active ? 'high' : 'auto'} />
              <span className="tide-tag">
                <small>{'category' in p ? p.category : 'Workshop'}</small>
                <strong>{p.name}</strong>
                <span>{price(p.price)}</span>
              </span>
              <span className="tide-plus">
                <ArrowUpRight size={22} />
              </span>
            </button>
          ))}
        </div>
        <div className="tide-caption">
          <p>Handcrafted in Egypt, from clay to thread.</p>
          {cards.length > 1 && (
            <div className="tide-controls">
              <button onClick={() => step(-1)} aria-label="Previous featured piece">
                <ArrowLeft size={21} />
              </button>
              <button onClick={() => step(1)} aria-label="Next featured piece">
                <ArrowRight size={21} />
              </button>
            </div>
          )}
        </div>
      </div>
      <Swell />
    </section>
  )
}
