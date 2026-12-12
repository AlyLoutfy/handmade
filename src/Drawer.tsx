import { publicPreview } from './site'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ArrowUpRight, Gift, Search, Trash2, X } from 'lucide-react'
import { detailPath, formatDate, price, useMarket, type Item, type Panel } from './market'
import { Empty, Save, Stepper } from './Pages'

function Mini({ item, quantity }: { item: Item; quantity?: number }) {
  const { go, change } = useMarket()
  return (
    <div className="mini-item">
      <button onClick={() => go(detailPath(item))}>
        <img src={item.image} alt="" />
      </button>
      <div>
        <button onClick={() => go(detailPath(item))}>
          <strong>{item.name}</strong>
        </button>
        <small>{'category' in item ? item.category : 'Workshop · ' + formatDate(item.startsAt)}</small>
        <span>{price(item.price * (quantity || 1))}</span>
        {quantity && (
          <>
            <Stepper value={quantity} max={item.stock} set={(n) => change(item.id, n)} />
            {quantity > item.stock && <small>Only {item.stock} left</small>}
          </>
        )}
      </div>
      {quantity ? (
        <button aria-label={'Remove ' + item.name} onClick={() => change(item.id, 0)}>
          <Trash2 size={18} />
        </button>
      ) : (
        <Save item={item} />
      )}
    </div>
  )
}
function Bag() {
  const { go, items, bag, change } = useMarket()
  const missing = Object.keys(bag).filter((id) => !items.some((l) => l.item.id === id))
  return (
    <>
      {!!missing.length && (
        <p>
          Some items are no longer available.{' '}
          <button className="textlink" onClick={() => missing.forEach((id) => change(id, 0))}>
            Remove unavailable items
          </button>
        </p>
      )}
      {items.length ? (
        <>
          <div className="bag-lines">
            {items.map(({ item, quantity }) => (
              <Mini key={item.id} item={item} quantity={quantity} />
            ))}
          </div>
          <div className="subtotal">
            <span>Total</span>
            <strong>{price(items.reduce((sum, l) => sum + l.quantity * l.item.price, 0))}</strong>
          </div>
          {publicPreview ? (
            <>
              <small>Design preview · These sample pieces and workshops aren’t for sale.</small>
              <button className="primary" onClick={() => go('/shop')}>
                Continue exploring <ArrowRight size={18} />
              </button>
            </>
          ) : (
            <button
              className="primary"
              disabled={items.some((l) => l.quantity > l.item.stock) || !!missing.length}
              onClick={() => go('/checkout')}
            >
              Checkout <ArrowRight size={18} />
            </button>
          )}
        </>
      ) : (
        <Empty title="Your bag is empty">
          <button onClick={() => go('/shop')} className="primary">
            Explore shop <ArrowRight size={17} />
          </button>
        </Empty>
      )}
    </>
  )
}
function Explore({ wishlist }: { wishlist: boolean }) {
  const { data, saved, go } = useMarket()
  const [q, setQ] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
  }, [])
  const term = q.toLowerCase().trim()
  const all = [...data.products, ...data.workshops]
  const makers = data.stores.filter((s) => [s.name, s.city].some((v) => v.toLowerCase().includes(term)))
  const matches = wishlist
    ? all.filter((p) => saved.includes(p.id))
    : all.filter(
        (p) =>
          [p.name, p.description, 'category' in p ? p.category : p.location].some((v) =>
            v.toLowerCase().includes(term),
          ) || makers.some((m) => m.id === p.storeId),
      )
  return (
    <>
      {!wishlist && (
        <>
          <label className="lookup">
            <Search size={20} />
            <input
              ref={input}
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search pieces, workshops, makers…"
            />
          </label>
          {term &&
            makers.map((m) => (
              <button className="found-maker" key={m.id} onClick={() => go('/maker/' + m.id)}>
                {m.name}
                <ArrowUpRight size={17} />
              </button>
            ))}
          <h3>{term ? 'Search results' : 'Explore Kenzi'}</h3>
        </>
      )}
      {matches.map((p) => (
        <Mini item={p} key={p.id} />
      ))}
      {!matches.length && (
        <Empty title={wishlist ? 'Save pieces you love with the heart icon.' : 'No matches found.'}>
          <button className="primary" onClick={() => go('/shop')}>
            Browse the shop
          </button>
        </Empty>
      )}
    </>
  )
}
function GiftFinder() {
  const { data } = useMarket()
  const [taste, setTaste] = useState('')
  const [budget, setBudget] = useState('')
  const options = ['Making things', 'A cozy home', 'Personal style', 'Surprise me']
  const accessories = ['Jewelry', 'Leather']
  const matches = [...data.products, ...data.workshops]
    .filter((p) => {
      if (!p.stock || (budget !== 'Any budget' && p.price > Number(budget))) return false
      if (taste === options[3]) return true
      if ('startsAt' in p) return taste === options[0]
      return taste === options[1]
        ? !accessories.includes(p.category)
        : taste === options[2] && accessories.includes(p.category)
    })
    .sort((a, b) => b.price - a.price)
    .slice(0, 5)
  return !taste || !budget ? (
    <div className="gift-options">
      <span className="eyebrow">Step {taste ? 2 : 1} of 2</span>
      <h2>{taste ? 'What’s your budget?' : 'What do they love?'}</h2>
      {(taste ? ['500', '1000', '2000', 'Any budget'] : options).map((o) => (
        <button key={o} onClick={() => (taste ? setBudget(o) : setTaste(o))}>
          {taste && Number(o) ? 'Up to ' + price(Number(o)) : o}
          <ArrowRight size={18} />
        </button>
      ))}
      {taste && <button onClick={() => setTaste('')}>Back</button>}
    </div>
  ) : (
    <>
      <p>
        {taste} · {Number(budget) ? 'Up to ' + price(Number(budget)) : budget}
      </p>
      {!matches.length && (
        <p>We couldn’t find a match within this budget. Try a different interest or budget.</p>
      )}
      {matches.map((p) => (
        <Mini key={p.id} item={p} />
      ))}
      <button
        className="textlink"
        onClick={() => {
          setTaste('')
          setBudget('')
        }}
      >
        Start again
      </button>
    </>
  )
}
const titles = {
  menu: 'Kenzi',
  bag: 'Shopping bag',
  search: 'Search',
  saved: 'Saved items',
  gift: 'Gift finder',
}
export function Drawer({ panel }: { panel: NonNullable<Panel> }) {
  const { open, go } = useMarket()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = ''
    }
  }, [])
  return (
    <dialog
      className="drawer"
      ref={dialog}
      aria-label={titles[panel]}
      onCancel={() => open(null)}
      onClick={(e) => {
        if (e.target === dialog.current) open(null)
      }}
    >
      <div className="drawer-content">
        <div className="drawer-title">
          <h2>{titles[panel]}</h2>
          <button aria-label="Close" onClick={() => open(null)}>
            <X />
          </button>
        </div>
        {panel === 'bag' ? (
          <Bag />
        ) : panel === 'gift' ? (
          <GiftFinder />
        ) : panel === 'menu' ? (
          <nav className="drawer-nav">
            <button onClick={() => go('/shop')}>Shop</button>
            <button onClick={() => go('/workshops')}>Workshops</button>
            <button onClick={() => go('/makers')}>Our makers</button>
            <button onClick={() => open('saved')}>Saved items</button>
            <button onClick={() => open('gift')}>
              Gift finder <Gift size={20} />
            </button>
            {!publicPreview && (
              <a href="/seller">
                Sell on Kenzi <ArrowUpRight size={20} />
              </a>
            )}
          </nav>
        ) : (
          <Explore wishlist={panel === 'saved'} />
        )}
      </div>
    </dialog>
  )
}
