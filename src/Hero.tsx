import { Radio, Viewfinder } from './MediaHeroes'
import { Arcade, Cabinet } from './ToyHeroes'
import { Cosmos, Loom } from './ArtHeroes'
import { Room, Village } from './SceneHeroes'
import { Bureau } from './Bureau'
import { Sculpt } from './Sculpt'
import { Mosaic, Noir, Postcard } from './NewHeroes'
import { Bloom, Tide } from './MoreHeroes'
import { asset } from './site'
import { useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, Plus, Asterisk, Sparkle } from 'lucide-react'
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { useMarket, Flower, detailPath, price } from './market'
import './heroes.css'

const slides = [
  {
    photo: 'pottery',
    title: 'Handmade',
    em: 'with soul.',
    city: 'Fayoum',
    caption: 'Discover one-of-a-kind pieces and hands-on workshops from independent makers across Egypt.',
  },
  {
    photo: 'leather',
    title: 'Made for',
    em: 'a lifetime.',
    city: 'Old Cairo',
    caption: 'From the first cut to the final stitch, discover the people and the patience behind every piece.',
  },
  {
    photo: 'weave',
    title: 'Woven',
    em: 'with care.',
    city: 'Cairo',
    caption: 'Explore the patterns, fibers and colors bringing Egyptian textile traditions into homes today.',
  },
]
function Arrows({ next }: { next: (step: number) => void }) {
  return (
    <div className="arrows">
      <button aria-label="Previous slide" onClick={() => next(-1)}>
        <ArrowLeft />
      </button>
      <button aria-label="Next slide" onClick={() => next(1)}>
        <ArrowRight />
      </button>
    </div>
  )
}
function Rays() {
  return (
    <svg
      className="rays"
      viewBox="0 0 64 60"
      fill="none"
      stroke="currentColor"
      strokeWidth={4.2}
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M8 28Q13 15 15 4M24 35Q39 18 49 10M32 50Q44 46 59 46" />
    </svg>
  )
}
const ease = [0.22, 0.8, 0.22, 1] as const
function Atelier() {
  const { go } = useMarket()
  const [index, set] = useState(0)
  const start = useRef(0)
  const reduced = useReducedMotion()
  const pan = useMotionValue(0)
  const x = useSpring(pan, { stiffness: 36, damping: 16 })
  const slide = slides[index]
  function next(step: number) {
    set((i) => (i + step + slides.length) % slides.length)
  }
  return (
    <section
      className="atelier"
      aria-label="Featured crafts"
      aria-roledescription="carousel"
      onPointerMove={(e) => {
        if (e.pointerType === 'mouse' && !reduced) pan.set((e.clientX / window.innerWidth - 0.5) * -18)
      }}
      onPointerLeave={() => pan.set(0)}
      onTouchStart={(e) => {
        start.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        const d = start.current - e.changedTouches[0].clientX
        if (Math.abs(d) > 65) next(d > 0 ? 1 : -1)
      }}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={index}
          className="scene"
          style={{ x }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8 }}
        >
          <img src={asset('images/' + slide.photo + '.webp')} alt="" fetchPriority="high" />
        </motion.div>
      </AnimatePresence>
      <div className="wrap">
        <div className="hero-copy" aria-live="polite">
          <div className="eyebrow">
            <span />
            Crafted in Egypt
          </div>
          <div key={index} className="copy-enter">
            <h1>
              <span>{slide.title}</span>
              <em>
                {slide.em}
                <Rays />
              </em>
            </h1>
            <p>{slide.caption}</p>
          </div>
          <div className="hero-actions">
            <button className="primary" onClick={() => go('/shop')}>
              Explore shop <ArrowRight size={19} />
            </button>
            <button className="textlink" onClick={() => go('/workshops')}>
              View workshops <ArrowUpRight size={17} />
            </button>
          </div>
        </div>
        <div className="hero-controls">
          <div className="progress">
            {slides.map((s, i) => (
              <button
                key={s.photo}
                aria-label={'Show ' + s.photo}
                aria-pressed={i === index}
                onClick={() => set(i)}
              >
                <i />
              </button>
            ))}
          </div>
          <span className="place" key={slide.city}>
            <MapPin size={16} />
            {slide.city}, Egypt
          </span>
          <Arrows next={next} />
        </div>
      </div>
    </section>
  )
}
function Souk() {
  const { data, go } = useMarket()
  const [current, set] = useState(0)
  const options = [6, 4, 1, 2, 3, 11, 0, 10].map((i) => data.products[i]).filter(Boolean)
  const items = options.length ? options : data.products
  return (
    <>
      <section className="souk wrap">
        <div className="souk-copy">
          <div className="eyebrow">
            <Asterisk size={24} strokeWidth={3} />
            Made in Egypt
          </div>
          <h1>
            Good things
            <br />
            come{' '}
            <em>
              by hand.
              <svg viewBox="0 0 320 28" fill="none" aria-hidden="true">
                <path
                  d="M3 21Q174 -6 314 15Q187 10 78 26"
                  stroke="currentColor"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </em>
          </h1>
          <p>Find your next favorite piece or get your hands messy in a workshop with a local maker.</p>
          <div className="hero-actions">
            <button className="primary" onClick={() => go('/shop')}>
              Shop the market <ArrowUpRight size={21} />
            </button>
            <button className="textlink" onClick={() => go('/workshops')}>
              Workshops
            </button>
          </div>
        </div>
        {!!items.length && (
          <div className="fan">
            <AnimatePresence>
              {Array.from({ length: Math.min(items.length, 3) }, (_, i) => {
                const n = (current + i) % items.length
                const product = items[n]
                return (
                  <motion.button
                    className="souvenir"
                    key={product.id}
                    initial={{ rotate: -30, y: 70, opacity: 0 }}
                    animate={{
                      rotate: [-5, 12, -15][i],
                      x: ['0%', '29%', '-24%'][i],
                      y: i === 0 ? 0 : 8,
                      opacity: 1,
                      zIndex: 3 - i,
                    }}
                    exit={{ x: '125%', rotate: 45, opacity: 0 }}
                    transition={{ duration: 0.58, ease }}
                    whileHover={{ y: -15 }}
                    onClick={() => go(detailPath(product))}
                  >
                    <img src={product.image} alt="" />
                    <span>
                      {product.name} <ArrowUpRight />
                    </span>
                  </motion.button>
                )
              })}
            </AnimatePresence>
            <button
              className="shuffle"
              aria-label="Shuffle featured products"
              onClick={() => set((i) => i + 1)}
            >
              <Flower size={110} />
              <ArrowRight size={34} />
            </button>
            <Rays />
          </div>
        )}
      </section>
      <div className="ticker" aria-hidden="true">
        <div>
          {[0, 1, 2, 3].map((i) => (
            <span key={i}>
              {['Small batches', 'Big heart', 'Made in Egypt', 'One of a kind'].map((t) => (
                <b key={t}>
                  {t}
                  <Asterisk size={37} strokeWidth={3} />
                </b>
              ))}
            </span>
          ))}
        </div>
      </div>
    </>
  )
}
function Objects() {
  const { data, go } = useMarket()
  const [n, set] = useState(0)
  const items = [2, 9, 3, 8, 0].map((i) => data.products[i]).filter(Boolean)
  const p = items[n % items.length]
  if (!p) return <Atelier />
  return (
    <section className="objects">
      <div className="object-copy">
        <div className="eyebrow">
          <i /> Egyptian design selection
        </div>
        <h1>
          Everyday
          <br />
          objects<span>.</span>
        </h1>
        <p>
          Functional pieces, considered details.
          <br />
          Handcrafted by independent studios in Egypt.
        </p>
        <button className="primary" onClick={() => go('/shop')}>
          Shop collection <ArrowUpRight />
        </button>
        <div className="object-nav">
          <Arrows next={(d) => set((i) => (i + d + items.length) % items.length)} />
          <span>
            0{n + 1} / 0{items.length}
          </span>
        </div>
      </div>
      <button className="object-image" onClick={() => go(detailPath(p))}>
        <AnimatePresence initial={false}>
          <motion.img
            src={p.image}
            key={p.id}
            alt=""
            initial={{ clipPath: 'inset(0 100% 0 0)', scale: 1.1 }}
            animate={{ clipPath: 'inset(0 0% 0 0)', scale: 1 }}
            exit={{ scale: 1.07 }}
            transition={{ duration: 0.85, ease }}
          />
        </AnimatePresence>
        <span key={p.id} className="object-tag">
          <span>
            {p.name}
            <small>{price(p.price)}</small>
          </span>
          <Plus size={26} />
        </span>
      </button>
      <div className="object-tabs">
        {items.map((p, i) => (
          <button key={p.id} aria-pressed={n === i} onClick={() => set(i)}>
            <img src={p.image} alt={p.name} />
          </button>
        ))}
      </div>
    </section>
  )
}
function Seal() {
  return (
    <svg viewBox="0 0 140 140" className="seal" aria-hidden="true">
      <defs>
        <path id="sealPath" d="M 70,70 m -53,0 a 53,53 0 1,1 106,0 a 53,53 0 1,1 -106,0" />
      </defs>
      <text fill="currentColor">
        <textPath href="#sealPath" textLength="331">
          MADE IN EGYPT ✷ MADE IN EGYPT ✷{' '}
        </textPath>
      </text>
      {Array.from({ length: 16 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 22.5 + ' 70 70)'}
          stroke="currentColor"
          strokeWidth={1.6}
          fill="none"
          d="M70 64Q62 47 70 34Q78 47 70 64Z"
        />
      ))}
    </svg>
  )
}
function Oasis() {
  const { go, data } = useMarket()
  const items = [data.products[9], data.products[0], data.products[5]].filter(Boolean)
  const [n, set] = useState(0)
  const p = items[n % items.length]
  return (
    <section className="oasis wrap">
      <div className="oasis-gallery">
        <div className="oasis-arch">
          <AnimatePresence initial={false}>
            <motion.img
              key={n}
              src={p?.image || asset('images/class1.webp')}
              alt={p?.name || 'Workshop'}
              initial={{ opacity: 0, scale: 1.13 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1, ease }}
            />
          </AnimatePresence>
        </div>
        <Seal />
        {p && (
          <button className="oasis-tag" onClick={() => go(detailPath(p))}>
            {p.name} <ArrowUpRight size={16} />
          </button>
        )}
      </div>
      <div className="oasis-copy">
        <div className="eyebrow">
          <Sparkle size={17} fill="currentColor" /> The Kenzi collection{' '}
          <Sparkle size={17} fill="currentColor" />
        </div>
        <h1>
          A slower
          <br />
          kind of <em>living.</em>
        </h1>
        <p>Handcrafted pieces for the spaces you love, from the palms of Siwa to the potteries of Fayoum.</p>
        <button className="primary" onClick={() => go('/shop')}>
          Discover the shop <ArrowRight size={19} />
        </button>
        {items.length > 1 && <Arrows next={(d) => set((i) => (i + d + items.length) % items.length)} />}
      </div>
    </section>
  )
}
function Journal() {
  const { data, go } = useMarket()
  const [i, set] = useState(0)
  const stories = [
    ['Many hands,', 'one table.'],
    ['The art of', 'the stitch.'],
    ['Thread by', 'thread.'],
    ['Small, bright', 'treasures.'],
  ]
  const items = data.workshops.slice(0, 4)
  const w = items[i % items.length]
  if (!w) return <Atelier />
  const title = stories[Number(w.id.replace('w', '')) - 1] || ['Inside the', 'workshop.']
  return (
    <section className="journal wrap">
      <div className="journal-top">
        <span>Stories from the studio</span>
        <Flower size={23} />
        <span>Edition Nº 0{i + 1}</span>
      </div>
      <div className="journal-body">
        <div className="journal-text" key={w.id}>
          <div className="eyebrow">Workshop spotlight</div>
          <h1>
            {title[0]}
            <br />
            <em>{title[1]}</em>
          </h1>
          <p>
            Join {data.stores.find((s) => s.id === w.storeId)?.name} for <strong>{w.name}</strong>. Learn a new
            craft and take a little piece of the studio home.
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={() => go(detailPath(w))}>
              Join the workshop <ArrowUpRight size={18} />
            </button>
            <button className="textlink" onClick={() => go('/shop')}>
              Shop all <ArrowRight size={17} />
            </button>
          </div>
        </div>
        <button className="journal-cover" onClick={() => go(detailPath(w))}>
          <img src={w.image} alt={w.name} key={w.id} />
        </button>
        <div className="journal-side">
          <span>
            0{i + 1} — 0{items.length}
          </span>
          <p>From {w.location} with love</p>
          <Arrows next={(d) => set((n) => (n + d + items.length) % items.length)} />
        </div>
      </div>
    </section>
  )
}
export function Hero() {
  const { theme } = useMarket()
  const Version = [
    Atelier,
    Souk,
    Objects,
    Oasis,
    Journal,
    Mosaic,
    Noir,
    Postcard,
    Bloom,
    Tide,
    Room,
    Radio,
    Viewfinder,
    Arcade,
    Cabinet,
    Cosmos,
    Loom,
    Village,
    Bureau,
    Sculpt,
  ][theme - 1]
  return <Version />
}
