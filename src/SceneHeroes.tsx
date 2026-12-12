import { useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  Plus,
  X,
  Compass,
  ShipWheel,
  MapPin,
  Footprints,
} from 'lucide-react'
import { detailPath, price, useMarket } from './market'
import { asset } from './site'
import './scenes.css'

const furnishings = [
  ['p1', 44, 48],
  ['p3', 69, 60],
  ['p10', 90.5, 33],
  ['p9', 89, 66],
  ['p5', 52, 87],
] as const
export function Room() {
  const { data, go } = useMarket()
  const [evening, changeLight] = useState(false)
  const [selection, select] = useState('')
  const objects = furnishings.flatMap(([id, x, y]) => {
    const p = data.products.find((item) => item.id === id)
    return p ? [{ p, x, y }] : []
  })
  const active = objects.find(({ p }) => p.id === selection)?.p
  return (
    <section className={'room' + (evening ? ' after-hours' : '')} aria-label="Shop the room">
      <div className="room-view">
        <img
          className="room-sun"
          src={asset('images/room.webp')}
          fetchPriority="high"
          alt="A woven chair, terracotta vessels and a linen lamp in a sunlit room"
        />
        <img className="room-night" src={asset('images/room-night.webp')} fetchPriority="low" alt="" />
        {objects.map(({ p, x, y }, i) => (
          <button
            className="room-dot"
            aria-label={'Preview ' + p.name}
            aria-pressed={selection === p.id}
            style={{ left: x + '%', top: y + '%', animationDelay: 0.2 + i * 0.09 + 's' }}
            key={p.id}
            onClick={() => select(selection === p.id ? '' : p.id)}
          >
            <Plus size={19} />
          </button>
        ))}
      </div>
      <div className="room-intro">
        <div className="eyebrow">
          <span /> Handcrafted in Egypt
        </div>
        <h1>
          Life, <em>by</em>
          <br />
          <em>hand.</em>
        </h1>
        <button onClick={() => go('/shop')}>
          Explore the collection <ArrowUpRight size={19} />
        </button>
      </div>
      <div className="room-light">
        <button aria-label="Switch to daylight" aria-pressed={!evening} onClick={() => changeLight(false)}>
          <Sun size={17} /> Day
        </button>
        <button aria-label="Switch to evening" aria-pressed={evening} onClick={() => changeLight(true)}>
          <Moon size={16} /> Night
        </button>
      </div>
      {!!objects.length && !active && (
        <span className="room-hint">
          <Plus size={17} /> Tap a piece to explore
        </span>
      )}
      {active && (
        <div className="room-tag" aria-live="polite" key={active.id}>
          <button onClick={() => go(detailPath(active))}>
            <img alt="" src={active.image} />
            <span>
              <small>{active.category}</small>
              <strong>{active.name}</strong>
              {price(active.price)} <ArrowUpRight size={15} />
            </span>
          </button>
          <button className="room-close" aria-label="Close piece preview" onClick={() => select('')}>
            <X size={18} />
          </button>
        </div>
      )}
    </section>
  )
}

const stops = [
  [72, 69],
  [24, 35],
  [45, 21],
  [72, 23],
  [82, 44],
  [30, 65],
]
export function Village() {
  const { go, data } = useMarket()
  const [index, set] = useState(0)
  const stores = data.stores.slice(0, stops.length)
  const current = stores[index] || stores[0]
  const item = current && [...data.products, ...data.workshops].find((p) => p.storeId === current.id)
  return (
    <section className="village">
      <div className="village-intro">
        <div className="eyebrow">
          <ShipWheel size={22} /> Kenzi island
        </div>
        <h1>
          The craft <em>village</em>
        </h1>
        <p>Hop between workshops and meet Egypt’s makers. Pick a pin to start your trip.</p>
        <button className="primary" onClick={() => go('/shop')}>
          Visit the market <ArrowRight size={19} />
        </button>
        <svg
          className="village-route"
          aria-hidden="true"
          viewBox="0 0 400 135"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M-10 109Q53 67 103 94C211 163 274 10 184 30C111 43 226 200 359 38" strokeDasharray="8 8" />
          <path d="m350 21 24 22m-26-2 26-22" strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
      <div className="village-map">
        <div className="village-paper">
          <img
            src={asset('images/village.webp')}
            alt="Illustrated island of open workshops in the Nile"
            fetchPriority="high"
          />
          {stores.map((s, i) => (
            <button
              key={s.id}
              aria-label={'Discover ' + s.name}
              title={s.name}
              aria-pressed={s.id === current?.id}
              className="village-pin"
              style={{ left: stops[i][0] + '%', top: stops[i][1] + '%', animationDelay: i * 0.1 + 's' }}
              onClick={() => set(i)}
            >
              <b>{i + 1}</b>
            </button>
          ))}
          <Compass className="village-compass" aria-hidden="true" />
        </div>
        {current && (
          <div className="village-stop">
            <button
              aria-label="Previous studio"
              disabled={stores.length < 2}
              onClick={() => set((index - 1 + stores.length) % stores.length)}
            >
              <ChevronLeft />
            </button>
            <button className="village-visit" key={current.id} onClick={() => go('/maker/' + current.id)}>
              {item && <img src={item.image} alt="" />}
              <span aria-live="polite">
                <small>
                  <MapPin size={13} />
                  {current.city}
                </small>
                <strong>{current.name}</strong>
              </span>
              <ArrowUpRight size={21} />
            </button>
            <button
              aria-label="Next studio"
              disabled={stores.length < 2}
              onClick={() => set((index + 1) % stores.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <button className="village-all" onClick={() => go('/makers')}>
        <Footprints size={17} /> Meet all makers
      </button>
    </section>
  )
}
