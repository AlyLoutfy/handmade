import { useState } from 'react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ArrowLeft, Plus, MapPin, Pause, Play } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useMarket, detailPath, Flower, price } from './market'
import { asset } from './site'
import './new-heroes.css'

function Orbit() {
  return (
    <svg className="mix-star" viewBox="0 0 110 110" aria-hidden="true" fill="currentColor">
      {Array.from({ length: 12 }, (_, i) => (
        <rect x="49" y="1" width="12" height="108" rx="6" transform={'rotate(' + i * 15 + ' 55 55)'} key={i} />
      ))}
      <g fill="none" stroke="#271544" strokeWidth="3" strokeLinecap="round">
        <path d="M46 46v9m17-9v9M39 62q14 22 32 0" />
      </g>
    </svg>
  )
}
export function Mosaic() {
  const { data, go } = useMarket()
  const reduce = useReducedMotion()
  const [pause, stop] = useState(!!reduce)
  const groups = [
    [4, 6, 1, 11],
    [10, 5, 7, 2],
    [9, 3, 0, 8],
  ]
  return (
    <section className={'mosaic' + (pause ? ' hold' : '')}>
      <div className="mix-copy">
        <div className="eyebrow">
          <Flower size={19} /> The handmade market
        </div>
        <h1>
          Made with
          <br />a little{' '}
          <em>
            magic.
            <svg viewBox="0 0 228 22" fill="none" aria-hidden="true">
              <path
                d="M5 16Q109 -1 223 11L191 19"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="5"
              />
            </svg>
          </em>
        </h1>
        <p>Bright ceramics, woven wonders and so much more. Shop directly from Egypt’s independent makers.</p>
        <div className="hero-actions">
          <button className="primary" onClick={() => go('/shop')}>
            Shop the mix
            <ArrowUpRight size={21} />
          </button>
          <button className="textlink" onClick={() => go('/workshops')}>
            Try a workshop
          </button>
        </div>
      </div>
      <div className="mix-window">
        <div className="mix-wall">
          {groups.map((group, i) => (
            <div className="mix-column" key={i}>
              {[0, 1].map((rep) => (
                <div className="mix-repeat" key={rep} aria-hidden={!!rep}>
                  {group.map((index, k) => {
                    const p = data.products[index] || data.products[(index + i) % data.products.length]
                    return p ? (
                      <button
                        className="mix-tile"
                        key={k}
                        tabIndex={rep ? -1 : 0}
                        onClick={() => go(detailPath(p))}
                      >
                        <img src={p.image} alt={p.name} />
                        <span>
                          {p.name} <ArrowUpRight size={18} />
                        </span>
                      </button>
                    ) : (
                      <img src={asset('images/p' + (index + 1) + '.webp')} alt="" key={k} />
                    )
                  })}
                </div>
              ))}
            </div>
          ))}
        </div>
        <button
          className="mix-stop"
          aria-label={pause ? 'Play gallery' : 'Pause gallery'}
          onClick={() => stop(!pause)}
        >
          {pause ? <Play size={18} /> : <Pause size={18} />}
        </button>
      </div>
      <Orbit />
    </section>
  )
}

const stories = [
  ['weave', 'Woven', 'Textiles', 'Cairo'],
  ['pottery', 'Formed', 'Ceramics', 'Fayoum'],
  ['leather', 'Stitched', 'Leather', 'Old Cairo'],
]
export function Noir() {
  const { data, go } = useMarket()
  const [n, set] = useState(0)
  const [key, verb, cat, city] = stories[n]
  const piece = data.products.find((p) => p.category === cat)
  return (
    <section className="noir">
      <AnimatePresence initial={false}>
        <motion.div
          className="noir-bg"
          key={n}
          initial={{ clipPath: 'inset(0 0 0 100%)' }}
          animate={{ clipPath: 'inset(0 0 0 0%)' }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.85, ease: [0.35, 0, 0.14, 1] }}
        >
          <img src={asset('images/' + key + '.webp')} alt="" />
        </motion.div>
      </AnimatePresence>
      <div className="noir-inner">
        <div className="noir-line">
          <span>
            <i />
            Kenzi originals
          </span>
          <span>Craft series / 0{n + 1}</span>
        </div>
        <div className="noir-center" key={n}>
          <div className="eyebrow">Made in {city}, Egypt</div>
          <h1>
            {verb}
            <br />
            <em>by hand.</em>
          </h1>
          <button className="primary" onClick={() => go('/shop')}>
            Shop all objects <ArrowDownRight size={22} />
          </button>
        </div>
        <div className="noir-bottom">
          <div className="noir-controls">
            <button aria-label="Previous slide" onClick={() => set((n + 2) % 3)}>
              <ArrowLeft />
            </button>
            <span>
              0{n + 1} <i /> 03
            </span>
            <button aria-label="Next slide" onClick={() => set((n + 1) % 3)}>
              <ArrowRight />
            </button>
          </div>
          {piece && (
            <button className="noir-tag" key={n} onClick={() => go(detailPath(piece))}>
              <img src={piece.image} alt="" />
              <span>
                {piece.name}
                <small>{price(piece.price)}</small>
              </span>
              <Plus size={20} />
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
function Postmark() {
  return (
    <svg
      className="postmark"
      viewBox="0 0 210 120"
      aria-hidden="true"
      stroke="currentColor"
      fill="none"
      strokeWidth="1.8"
    >
      <defs>
        <path id="post-type" d="M 146,58 m -40,0 a 40 40 0 1 1 80 0 a 40 40 0 1 1 -80 0" />
      </defs>
      <circle cx="146" cy="58" r="54" />
      <circle cx="146" cy="58" r="35" />
      <text stroke="none" fill="currentColor" fontWeight="600" fontSize="12">
        <textPath href="#post-type" textLength="250">
          KENZI • CAIRO • EGYPT • KENZI • CAIRO •{' '}
        </textPath>
      </text>
      <path d="M116 75l22-32 20 32m-7-11 10-15 16 26m-42-27 5 26m-24 1h61M147 38a5 5 0 1 0 10 0a5 5 0 1 0 -10 0" />
      {[0, 1, 2, 3].map((i) => (
        <path key={i} d="M2 28Q20 16 44 28T91 28" transform={'translate(0 ' + i * 14 + ')'} />
      ))}
    </svg>
  )
}
export function Postcard() {
  const { data, go } = useMarket()
  const [index, set] = useState(0)
  const w = data.workshops[index % data.workshops.length]
  const item = data.products.find((p) => p.storeId === w?.storeId) ?? data.products[0]
  const city = data.stores.find((p) => p.id === w?.storeId)?.city || 'Egypt'
  return (
    <section className="postcard">
      <div className="post-pages">
        <div className="post-collage" key={index}>
          <button className="post-big" onClick={() => go(w ? detailPath(w) : '/workshops')}>
            <img src={w?.image || asset('images/class1.webp')} alt={w?.name || 'The studio'} />
            <span>
              <MapPin size={18} />
              {city}
            </span>
          </button>
          <button className="post-small" onClick={() => go(item ? detailPath(item) : '/shop')}>
            <img src={item?.image || asset('images/p1.webp')} alt={item?.name || 'Shop the collection'} />
          </button>
          <Postmark />
        </div>
        <div className="post-copy">
          <div className="post-note">Greetings from {city}</div>
          <h1>
            A little piece
            <br />
            of <em>Egypt.</em>
          </h1>
          <p>
            Meet the people behind the pieces. Collect a handmade treasure or join a workshop to make your own.
          </p>
          <div className="hero-actions">
            <button className="primary" onClick={() => go('/shop')}>
              Explore the bazaar <ArrowRight size={18} />
            </button>
            <button className="textlink" onClick={() => go('/workshops')}>
              Workshops
              <ArrowUpRight size={16} />
            </button>
          </div>
          {data.workshops.length > 1 && (
            <div className="post-arrows">
              <button
                aria-label="Previous slide"
                onClick={() => set((index + data.workshops.length - 1) % data.workshops.length)}
              >
                <ArrowLeft size={18} />
              </button>
              <span>
                Postcard {index + 1} of {data.workshops.length}
              </span>
              <button aria-label="Next slide" onClick={() => set((index + 1) % data.workshops.length)}>
                <ArrowRight size={18} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
