import { publicPreview, sitePath } from './site'
import { useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Gift,
  Heart,
  MapPin,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react'
import type { Product, Workshop } from '../shared/types'
import { price, useMarket, shopPath, detailPath, formatDate, type Item, Flower } from './market'
import { Hero } from './Hero'
import './pages.css'

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  const { go } = useMarket()
  return (
    <div className="empty">
      <Flower size={42} />
      <h2>{title}</h2>
      {children || (
        <button className="primary" onClick={() => go('/')}>
          Back to Kenzi <ArrowRight size={18} />
        </button>
      )}
    </div>
  )
}
function Heading({ title, path, more }: { title: string; path: string; more: string }) {
  const { go } = useMarket()
  return (
    <div className="section-title">
      <h2>{title}</h2>
      <button onClick={() => go(path)}>
        {more} <ArrowRight size={19} />
      </button>
    </div>
  )
}
export function Save({ item }: { item: Item }) {
  const { saved, toggle } = useMarket()
  const active = saved.includes(item.id)
  return (
    <button
      className="save"
      aria-label={(active ? 'Unsave ' : 'Save ') + item.name}
      aria-pressed={active}
      onClick={() => toggle(item.id)}
    >
      <Heart size={20} fill={active ? 'currentColor' : 'none'} />
    </button>
  )
}
function Card({ p }: { p: Product }) {
  const { data, go, bag, change, open } = useMarket()
  const n = bag[p.id] || 0
  return (
    <article className="piece">
      <button className="piece-open" onClick={() => go(detailPath(p))}>
        <span className="piece-photo">
          <img src={p.image} loading="lazy" alt="" />
          {!p.stock && <b>Sold out</b>}
        </span>
        <span className="piece-info">
          <small>{data.stores.find((s) => s.id === p.storeId)?.name}</small>
          <strong>{p.name}</strong>
          <span>{price(p.price)}</span>
        </span>
      </button>
      <Save item={p} />
      {p.stock > 0 && (
        <button
          className="quick"
          aria-label={'Quick add ' + p.name}
          onClick={() => {
            if (n < p.stock && n < 99) change(p.id, n + 1)
            open('bag')
          }}
        >
          <Plus size={20} />
        </button>
      )}
    </article>
  )
}
function Pieces({ products }: { products: Product[] }) {
  return (
    <div className="pieces">
      {products.map((p) => (
        <Card key={p.id} p={p} />
      ))}
    </div>
  )
}
function WorkshopCard({ w }: { w: Workshop }) {
  const { go } = useMarket()
  return (
    <article className="workshop-card">
      <button className="workshop-open" onClick={() => go(detailPath(w))}>
        <span className="workshop-image">
          <img src={w.image} alt="" loading="lazy" />
          <span className="date">
            {formatDate(w.startsAt, { day: 'numeric' })}
            <small>{formatDate(w.startsAt, { month: 'short' })}</small>
          </span>
        </span>
        <span className="ws-info">
          <small>{w.stock ? w.stock + ' seat' + (w.stock === 1 ? '' : 's') + ' left' : 'Fully booked'}</small>
          <strong>
            {w.name}
            <ArrowUpRight size={22} />
          </strong>
          <span>{price(w.price)} per person</span>
        </span>
      </button>
      <Save item={w} />
      <a href={w.mapsUrl} target="_blank" rel="noopener noreferrer">
        <MapPin size={16} />
        {w.location}
        <ArrowUpRight size={14} />
      </a>
    </article>
  )
}
function WorkshopsGrid({ workshops }: { workshops: Workshop[] }) {
  return (
    <div className="workshop-grid">
      {workshops.map((w) => (
        <WorkshopCard w={w} key={w.id} />
      ))}
    </div>
  )
}
function Categories() {
  const { categories, go, theme } = useMarket()
  if (!categories.length) return null
  return (
    <section className="wrap section categories">
      <Heading
        title={
          [
            'Shop by category',
            'Pick a craft',
            'Categories',
            'Explore the collection',
            'The craft index',
            'Shop the mix',
            'Browse by craft',
            'On the market',
            'Find your craft',
            'Explore by category',
            'Collect by craft',
            'Pick a genre',
            'The contact sheet',
            'Pick a category',
            'By craft',
            'Explore by orbit',
            'Threads of craft',
            'Around the island',
            'Browse folders',
            'The material library',
          ][theme - 1]
        }
        more="View all"
        path="/shop"
      />
      <div className="category-list">
        {categories.slice(0, 6).map((p, i) => (
          <button key={p.id} onClick={() => go(shopPath(p.category))}>
            <span>
              <img src={p.image} alt="" />
            </span>
            {theme === 3 && <small>0{i + 1} / </small>}
            {p.category}
            {theme === 5 && <ArrowUpRight size={20} />}
          </button>
        ))}
      </div>
    </section>
  )
}
export function Home() {
  const { data, theme, open } = useMarket()
  const { products, workshops } = data
  const edit =
    products.length >= 8 ? [products[1], products[6], products[3], products[2]] : products.slice(0, 4)
  return (
    <>
      <Hero />
      {theme !== 3 && <Categories />}
      {edit.length > 0 && (
        <section className="wrap section">
          <Heading
            title={theme === 3 ? 'Selected pieces' : 'Handpicked for you'}
            path="/shop"
            more="Shop all"
          />
          <Pieces products={edit} />
        </section>
      )}
      {theme === 3 && <Categories />}
      {!!workshops.length && (
        <section className="wrap section">
          <Heading title="Upcoming workshops" more="View all" path="/workshops" />
          <WorkshopsGrid workshops={workshops.slice(0, 3)} />
        </section>
      )}
      {!!products.length && (
        <section className="wrap finder">
          <Gift size={36} />
          <h2>Looking for a gift?</h2>
          <button className="primary" onClick={() => open('gift')}>
            Find their gift <ArrowRight size={18} />
          </button>
        </section>
      )}
      {!products.length && !workshops.length && (
        <Empty title="Our first collection is coming soon.">
          <a className="primary" href={publicPreview ? sitePath('/workshops', theme) : '/seller?signup=1'}>
            Join as a maker <ArrowUpRight />
          </a>
        </Empty>
      )}
    </>
  )
}
const names = [
  'The shop',
  'The good stuff',
  'Shop all',
  'The collection',
  'The marketplace',
  'The mix',
  'All objects',
  'The bazaar',
  'The gift garden',
  'The coastal edit',
  'Room by room',
  'Heavy rotation',
  'All frames',
  'Lucky finds',
  'The collection',
  'The constellation',
  'The tapestry',
  'Market square',
  'All files',
  'Forms & objects',
]
export function Shop() {
  const { categories, data, go, theme, path, open } = useMarket()
  const cat = new URL(path, location.origin).searchParams.get('category') || ''
  const [sort, setSort] = useState('Recommended')
  const [filters, setFilters] = useState(false)
  const [store, setStore] = useState('')
  const [max, setMax] = useState('')
  const [available, setAvailable] = useState(false)
  const options = ['Recommended', 'Newest', 'Price low to high', 'Price high to low', 'Name A–Z']
  const products = data.products.filter(
    (p) =>
      (!cat || p.category === cat) &&
      (!store || p.storeId === store) &&
      (!max || p.price <= Number(max)) &&
      (!available || p.stock),
  )
  if (sort === options[1]) products.reverse()
  if (sort === options[2]) products.sort((a, b) => a.price - b.price)
  if (sort === options[3]) products.sort((a, b) => b.price - a.price)
  if (sort === options[4]) products.sort((a, b) => a.name.localeCompare(b.name))
  function clear() {
    setStore('')
    setMax('')
    setAvailable(false)
    go('/shop')
  }
  const active = !!(max || store || available)
  const title = cat || names[theme - 1]
  return (
    <div className="wrap shop-page">
      <div className="shop-heading">
        <div>
          {theme === 5 && <span className="eyebrow">The Kenzi edit</span>}
          <h1>
            {title}
            {theme === 2 && <Flower size={60} />}
          </h1>
        </div>
        <button className="textlink" onClick={() => open('gift')}>
          <Gift size={18} /> Gift finder
        </button>
      </div>
      <div className="shop-body">
        <div className="category-filter" aria-label="Filter by category">
          <button aria-pressed={!cat} onClick={() => go('/shop')}>
            All pieces
          </button>
          {categories.map((p) => (
            <button key={p.id} aria-pressed={cat === p.category} onClick={() => go(shopPath(p.category))}>
              {(theme === 2 || theme === 4 || theme === 10 || theme === 18) && <img src={p.image} alt="" />}
              {p.category}
            </button>
          ))}
        </div>
        <div className="results">
          <div className="toolbar">
            <button onClick={() => setFilters(!filters)} aria-expanded={filters}>
              <SlidersHorizontal size={17} />
              Filters{active ? ' •' : ''}
            </button>
            <span>
              {products.length} {products.length === 1 ? 'piece' : 'pieces'}
            </span>
            <label>
              {sort}
              <ChevronDown size={16} />
              <select aria-label="Sort products" value={sort} onChange={(e) => setSort(e.target.value)}>
                {options.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          </div>
          {filters && (
            <div className="filters">
              <select aria-label="Filter by maker" value={store} onChange={(e) => setStore(e.target.value)}>
                <option value="">All makers</option>
                {data.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                placeholder="Max price in EGP"
                aria-label="Maximum price"
                value={max}
                onChange={(e) => setMax(e.target.value)}
              />
              <label>
                <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} />{' '}
                In stock only
              </label>
              <button className="textlink" onClick={clear}>
                Reset all
              </button>
            </div>
          )}
          {products.length ? (
            <Pieces products={products} />
          ) : (
            <Empty title="No pieces found.">
              <button className="textlink" onClick={clear}>
                Clear filters
              </button>
            </Empty>
          )}
        </div>
      </div>
    </div>
  )
}
export function Workshops() {
  const { data } = useMarket()
  const [place, setPlace] = useState('')
  const [date, setDate] = useState('')
  const matches = data.workshops.filter(
    (w) =>
      (!place || w.location === place) &&
      (!date || formatDate(w.startsAt, { month: 'long', year: 'numeric' }) === date),
  )
  const months = [
    ...new Set(data.workshops.map((w) => formatDate(w.startsAt, { month: 'long', year: 'numeric' }))),
  ]
  return (
    <div className="wrap inner-page">
      <div className="page-intro">
        <span className="eyebrow">Learn from a maker</span>
        <h1>Upcoming workshops</h1>
        <p>Try a craft in person. Pick a studio, check the map and book your seat.</p>
      </div>
      <div className="filters">
        <select aria-label="Workshop location" value={place} onChange={(e) => setPlace(e.target.value)}>
          <option value="">All locations</option>
          {[...new Set(data.workshops.map((w) => w.location))].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select aria-label="Workshop month" value={date} onChange={(e) => setDate(e.target.value)}>
          <option value="">All months</option>
          {months.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        {(place || date) && (
          <button
            className="textlink"
            onClick={() => {
              setDate('')
              setPlace('')
            }}
          >
            Clear filters
          </button>
        )}
      </div>
      {matches.length ? (
        <WorkshopsGrid workshops={matches} />
      ) : (
        <Empty title="No upcoming workshops here yet." />
      )}
    </div>
  )
}
export function Makers({ id }: { id?: string }) {
  const { data, go, theme } = useMarket()
  const store = data.stores.find((s) => s.id === id)
  const products = data.products.filter((p) => p.storeId === id)
  const sessions = data.workshops.filter((w) => w.storeId === id)
  if (id && !store) return <Empty title="Shop unavailable." />
  if (store)
    return (
      <div className="wrap inner-page">
        <div className="page-intro">
          <button onClick={() => go('/makers')} className="eyebrow">
            Our makers / {store.city}
          </button>
          <h1>{store.name}</h1>
          <p>{store.description}</p>
        </div>
        {!!products.length && <Pieces products={products} />}
        {!!sessions.length && (
          <section className="section">
            <Heading title="Studio workshops" path="/workshops" more="All workshops" />
            <WorkshopsGrid workshops={sessions} />
          </section>
        )}
        {!products.length && !sessions.length && <Empty title="New work coming soon." />}
      </div>
    )
  return (
    <div className="wrap inner-page">
      <div className="page-intro">
        <span className="eyebrow">Independent studios across Egypt</span>
        <h1>Our makers</h1>
      </div>
      <div className="makers">
        {data.stores.map((s) => {
          const item = [...data.products, ...data.workshops].find((p) => p.storeId === s.id)
          return (
            <button key={s.id} onClick={() => go('/maker/' + s.id)}>
              {item ? <img src={item.image} alt="" /> : <Flower />}
              <span>
                <small>{s.city}</small>
                <strong>{s.name}</strong>
                {s.description}
              </span>
              <ArrowUpRight />
            </button>
          )
        })}
      </div>
      <div className="finder">
        <Flower />
        <h2>{publicPreview ? 'Learn from the makers' : 'Have a craft to share?'}</h2>
        <a href={publicPreview ? sitePath('/workshops', theme) : '/seller?signup=1'} className="primary">
          {publicPreview ? 'Workshops' : 'Open a shop'} <ArrowUpRight size={17} />
        </a>
      </div>
    </div>
  )
}
export function Stepper({ value, max, set }: { value: number; max: number; set: (n: number) => void }) {
  return (
    <div className="stepper">
      <button disabled={value <= 1} aria-label="Decrease quantity" onClick={() => set(value - 1)}>
        <Minus size={16} />
      </button>
      <span>{value}</span>
      <button
        disabled={value >= Math.min(max, 99)}
        aria-label="Increase quantity"
        onClick={() => set(value + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  )
}
export function Details({ item }: { item: Item }) {
  const { go, data, open, bag, change, theme } = useMarket()
  const [n, set] = useState(1)
  const [copied, copy] = useState(false)
  const w = 'startsAt' in item ? item : null
  const maker = data.stores.find((s) => s.id === item.storeId)!
  const existing = bag[item.id] || 0
  const left = Math.min(item.stock, 99) - existing
  const related = data.products.filter((p) => p.id !== item.id && p.storeId === item.storeId)
  const seats = w ? 'seat' : 'piece'
  const calendar =
    w &&
    'https://calendar.google.com/calendar/render?' +
      new URLSearchParams({
        action: 'TEMPLATE',
        text: w.name + ' · ' + maker.name,
        location: w.location,
        details: w.description + '\n' + w.mapsUrl,
        dates:
          new Date(w.startsAt).toISOString().replace(/[-:]/g, '').slice(0, 15) +
          'Z/' +
          new Date(w.startsAt).toISOString().replace(/[-:]/g, '').slice(0, 15) +
          'Z',
      })
  return (
    <div className="wrap detail-page">
      <nav className="crumb">
        <button onClick={() => go('/')}>Home</button> /{' '}
        <button onClick={() => go(w ? '/workshops' : '/shop')}>{w ? 'Workshops' : 'Shop'}</button>
        {'category' in item && (
          <>
            {' '}
            / <button onClick={() => go(shopPath(item.category))}>{item.category}</button>
          </>
        )}
      </nav>
      <div className="detail-body">
        <div className="detail-photo">
          <img src={item.image} alt={item.name} />
          <Save item={item} />
        </div>
        <div className="detail-info">
          <button className="eyebrow" onClick={() => go('/maker/' + maker.id)}>
            {maker.name}
            <ArrowUpRight size={16} />
          </button>
          <h1>{item.name}</h1>
          <strong>
            {price(item.price)}
            {w && ' per person'}
          </strong>
          <p>{item.description}</p>
          {w && (
            <div className="session-meta">
              <span>
                <CalendarDays size={19} />
                {formatDate(w.startsAt, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}{' '}
                · Cairo time
              </span>
              <a href={w.mapsUrl} target="_blank" rel="noopener noreferrer">
                <MapPin size={19} />
                {w.location} · Google Maps <ArrowUpRight size={15} />
              </a>
            </div>
          )}
          <small>
            {item.stock
              ? item.stock + ' ' + seats + (item.stock === 1 ? '' : 's') + ' available'
              : w
                ? 'Fully booked'
                : 'Sold out'}
            {existing ? ' · ' + existing + ' in your bag' : ''}
          </small>
          <div className="buy">
            {left > 0 && <Stepper value={n} max={left} set={set} />}
            <button
              className="primary"
              disabled={!item.stock || (n > left && left > 0)}
              onClick={() => {
                if (left > 0) change(item.id, n + existing)
                set(1)
                open('bag')
              }}
            >
              <ShoppingBag size={19} />
              {!item.stock
                ? 'Unavailable'
                : left <= 0
                  ? 'View bag'
                  : w
                    ? 'Book ' + (n > 1 ? 'seats' : 'a seat')
                    : 'Add to bag'}
            </button>
          </div>
          <div className="links">
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + sitePath(detailPath(item), theme))
                  copy(true)
                  setTimeout(() => copy(false), 2000)
                } catch {
                  window.prompt('Copy this link', location.origin + sitePath(detailPath(item), theme))
                }
              }}
            >
              {copied ? <Check size={17} /> : <Share2 size={17} />}
              {copied ? 'Link copied' : 'Share'}
            </button>
            {calendar && (
              <a href={calendar} target="_blank" rel="noreferrer">
                Add to Google Calendar <ArrowUpRight size={15} />
              </a>
            )}
          </div>
          {data.demo && <small className="sample">Sample listing · Preview only</small>}
        </div>
      </div>
      {!!related.length && (
        <section className="section">
          <Heading title={'More from ' + maker.name} more="View store" path={'/maker/' + maker.id} />
          <Pieces products={related.slice(0, 4)} />
        </section>
      )}
    </div>
  )
}
