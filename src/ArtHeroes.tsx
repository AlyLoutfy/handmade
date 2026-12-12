import { useState, type CSSProperties } from 'react'
import { ArrowUpRight, Orbit, Shuffle } from 'lucide-react'
import { type MotionValue, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useMarket, detailPath, price } from './market'
import './art-heroes.css'

function useExhibit(order: number[], count: number) {
  const { data } = useMarket()
  const [offset, setOffset] = useState(0)
  const all = data.products.length ? data.products : data.workshops
  const pool = order.filter((i) => i < all.length).map((i) => all[i])
  const picks = Array.from({ length: Math.min(count, pool.length) }, (_, i) => pool[(i + offset) % pool.length])
  return { picks, offset, shuffle: () => setOffset((prev) => prev + (pool.length > count ? count - 1 : 1)) }
}

function CompassRose() {
  return (
    <svg aria-hidden="true" className="cosmos-rose" viewBox="-40 -40 80 80" fill="currentColor">
      <circle fill="none" stroke="currentColor" r="25" strokeWidth=".7" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <g key={angle} transform={'rotate(' + angle + ')'}>
          <path d={angle % 90 === 0 ? 'M0 -40L4 -4L0 0L-4 -4Z' : 'M0 -22L3 -4L0 0L-3 -4Z'} />
          <circle r="1.7" cx="7" cy="-16" />
        </g>
      ))}
    </svg>
  )
}

// Place the lights deterministically so the star chart stays still while products rotate.
const dust = Array.from({ length: 285 }, (_, i) => ({
  x: (((i + 3) * 71.921) % 1) * 100,
  y: ((((Math.sin(i * 198.127) * 883.3) % 1) + 1) % 1) * 100,
}))

function Sky({ x, y }: { x: MotionValue<number>; y: MotionValue<number> }) {
  return (
    <motion.div className="cosmos-sky" aria-hidden="true" style={{ x, y }}>
      <svg viewBox="0 0 1000 500" preserveAspectRatio="none" fill="none">
        {dust.map(({ x, y }, i) => (
          <circle
            key={i}
            cx={x + '%'}
            cy={y + '%'}
            r={i % 5 === 0 ? 1 : 0.58}
            opacity={0.22 + (i % 7) * 0.09}
            fill="currentColor"
          />
        ))}
        <g stroke="currentColor" strokeWidth=".45">
          <ellipse cx="500" cy="250" rx="389" ry="201" />
          <ellipse cx="500" cy="250" rx="461" ry="221" strokeDasharray="1 4" />
          <ellipse cx="500" cy="250" rx="605" ry="168" transform="rotate(-17 500 250)" opacity=".6" />
          <ellipse cx="500" cy="250" rx="605" ry="168" transform="rotate(17 500 250)" opacity=".6" />
        </g>
      </svg>
      {[
        [9, 18],
        [52, 10],
        [83, 28],
        [90, 80],
        [14, 77],
        [27, 46],
        [71, 55],
        [44, 87],
        [7, 65],
        [76, 7],
      ].map(([left, top], i) => (
        <svg
          key={i}
          className="cosmos-star"
          viewBox="0 0 40 40"
          style={{ left: left + '%', top: top + '%', animationDelay: -i * 0.635 + 's' }}
          fill="currentColor"
        >
          <path d="M20 0 Q21 19 40 20 Q21 21 20 40 Q19 21 0 20 Q19 19 20 0Z" />
        </svg>
      ))}
    </motion.div>
  )
}
export function Cosmos() {
  const { go } = useMarket()
  const { picks, offset, shuffle } = useExhibit([3, 0, 9, 10, 5, 1, 6, 2, 4, 7, 8, 11], 6)
  const reduced = useReducedMotion()
  const dx = useMotionValue(0)
  const dy = useMotionValue(0)
  const x = useSpring(dx, { stiffness: 45, damping: 15 })
  const y = useSpring(dy, { stiffness: 45, damping: 15 })
  return (
    <section className="cosmos" aria-label="A constellation of handmade pieces">
      <div
        className="cosmos-map"
        onPointerMove={(e) => {
          if (reduced || e.pointerType !== 'mouse') return
          const rect = e.currentTarget.getBoundingClientRect()
          dx.set(((e.clientX - rect.left) / rect.width - 0.5) * -30)
          dy.set(((e.clientY - rect.top) / rect.height - 0.5) * -20)
        }}
        onPointerLeave={() => {
          dx.set(0)
          dy.set(0)
        }}
      >
        <Sky x={x} y={y} />
        <div className="cosmos-intro">
          <CompassRose />
          <div className="eyebrow">Handmade in Egypt</div>
          <h1>
            A universe <em>of wonders.</em>
          </h1>
          <button className="primary" onClick={() => go('/shop')}>
            Explore the shop <ArrowUpRight size={19} />
          </button>
        </div>
        <div key={offset} className="cosmos-worlds">
          {picks.map((p, i) => (
            <button
              key={p.id}
              className="cosmos-orb"
              style={{ '--i': i } as CSSProperties}
              aria-label={'View ' + p.name + ', ' + price(p.price)}
              onClick={() => go(detailPath(p))}
            >
              <span>
                <img src={p.image} alt="" />
              </span>
              <small>
                {p.name} <b>{price(p.price)}</b>
              </small>
            </button>
          ))}
        </div>
        {picks.length > 1 && (
          <button className="cosmos-shuffle" onClick={shuffle}>
            <Orbit size={17} /> Shift the stars
          </button>
        )}
      </div>
    </section>
  )
}

const colors = ['#d73323', '#ffb611', '#173981', '#ffafa8', '#14634a', '#ffedce']
const patterns = [
  [0, 1, 3, 2, 5],
  [2, 3, 5, 0, 1],
  [4, 1, 5, 0, 3],
  [1, 0, 4, 5, 2],
  [3, 2, 0, 1, 5],
]
function Textile({ motif, scheme }: { motif: number; scheme: number }) {
  const [back, first, second, third, heart] = patterns[scheme % patterns.length].map((i) => colors[i])
  // Each block is drawn in four directions from the same corner stitch.
  return (
    <svg
      className="loom-block"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      fill={first}
    >
      <rect width="100" height="100" fill={back} />
      {[0, 90, 180, 270].map((angle) => (
        <g key={angle} transform={'rotate(' + angle + ' 50 50)'}>
          {motif === 0 ? (
            <>
              <path d="M0 0H50V7H43V14H36V21H29V28H22V35H15V42H8V50H0Z" />
              <path d="M0 0H25V6H19V12H12V19H6V25H0Z" fill={third} />
              <path d="M50 14L62 26V42L50 54L38 42V26Z" fill={second} />
              <path d="M50 21V51" stroke={third} strokeWidth="2" />
            </>
          ) : motif === 1 ? (
            <>
              <path d="M0 0Q50 0 50 50Q0 50 0 0Z" />
              <path d="M11 11Q44 16 46 46Q16 44 11 11Z" fill={third} />
              <path d="M50 0L58 14L50 27L42 14Z" fill={second} />
              <path d="M0 0L50 50" stroke={back} strokeWidth="2" />
            </>
          ) : motif === 2 ? (
            <>
              <path d="M0 0H30L20 10H30L10 30V20L0 30Z" fill={second} />
              <path d="M50 0L70 20H60L80 40H70L80 50H20L30 40H20L40 20H30Z" />
              <path d="M50 14L62 28H54L65 40L50 50L35 40L46 28H38Z" fill={third} />
            </>
          ) : (
            <>
              <path d="M0 0H50A50 50 0 0 0 0 50Z" fill={second} />
              <path d="M50 4L77 31L50 58L23 31Z" />
              <path d="M50 12L69 31L50 50L31 31Z" fill={third} />
              <path d="M50 21L60 31L50 41L40 31Z" fill={heart} />
            </>
          )}
        </g>
      ))}
      <path d="M50 29L71 50L50 71L29 50Z" fill={back} />
      <path d="M50 35L65 50L50 65L35 50Z" fill={heart} />
      <path d="M50 43L57 50L50 57L43 50Z" fill={third} />
    </svg>
  )
}
export function Loom() {
  const { go } = useMarket()
  const { picks, offset, shuffle } = useExhibit([6, 4, 10, 5, 0, 3, 11, 2, 1, 9, 7, 8], 4)
  return (
    <section className="loom" aria-label="Handmade patchwork" data-weave={offset % 4}>
      <div className="loom-left">
        <div key={offset} className="loom-mark" aria-hidden="true">
          {[1, 0, 2].map((i) => (
            <Textile key={i} motif={(i + offset) % 4} scheme={i + offset} />
          ))}
        </div>
        <h1>
          Woven <em>together.</em>
        </h1>
        <p>One market, many hands. Discover the crafts and colors of independent makers across Egypt.</p>
        <div className="loom-actions">
          <button className="primary" onClick={() => go('/shop')}>
            Shop all crafts <ArrowUpRight size={21} />
          </button>
          <button className="textlink" onClick={() => go('/workshops')}>
            Workshops
          </button>
        </div>
      </div>
      <div className="loom-quilt">
        {Array.from({ length: 9 }, (_, i) => {
          const product = i % 2 === 1 ? picks[(i - 1) / 2] : null
          const motif = [0, 1, 1, 0, 2, 3, 3, 2, 0][i]
          return (
            <div key={i} className="loom-tile">
              <div key={offset} className="loom-thread" style={{ '--i': i } as CSSProperties}>
                {product ? (
                  <button
                    aria-label={'View ' + product.name + ', ' + price(product.price)}
                    onClick={() => go(detailPath(product))}
                  >
                    <img src={product.image} alt="" />
                    <span>
                      {product.name} <ArrowUpRight size={17} />
                    </span>
                  </button>
                ) : (
                  <Textile motif={(motif + offset) % 4} scheme={Math.floor(i / 2) + offset} />
                )}
              </div>
              {i === 4 && picks.length > 1 && (
                <button className="loom-shuffle" onClick={shuffle}>
                  <Shuffle size={26} />
                  Remix
                </button>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}
