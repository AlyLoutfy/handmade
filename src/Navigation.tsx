import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ChevronDown,
  Heart,
  Layers,
  Search,
  ShoppingBag,
  Menu,
  X,
  Gift,
} from 'lucide-react'
import { useMarket, designs, shopPath, Logo, type Theme } from './market'

export function Header() {
  const { data, path, theme, go, open, saved, items, categories } = useMarket()
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const count = items.reduce((n, line) => n + line.quantity, 0)
  useEffect(() => setMenu(false), [path, theme])
  useEffect(() => {
    function hide(e: Event) {
      if (!ref.current?.contains(e.target as Node)) setMenu(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenu(false)
    }
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <header className="topbar" ref={ref} onMouseLeave={() => setMenu(false)}>
      <div className="wrap">
        <button className="mobile-trigger icon" aria-label="Open menu" onClick={() => open('menu')}>
          <Menu />
        </button>
        <Logo />
        <nav className="navlinks" aria-label="Main">
          <div className="shoplink">
            <button className={path.startsWith('/shop') ? 'current' : ''} onClick={() => go('/shop')}>
              Shop
            </button>
            <button aria-label="Shop categories" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <ChevronDown size={15} />
            </button>
          </div>
          <button className={path.startsWith('/workshop') ? 'current' : ''} onClick={() => go('/workshops')}>
            Workshops
          </button>
          <button className={path.startsWith('/maker') ? 'current' : ''} onClick={() => go('/makers')}>
            Our makers
          </button>
          <a className="sell-link" href="/seller">
            Sell on Kenzi <ArrowUpRight size={15} />
          </a>
        </nav>
        <div className="tools" onClick={() => setMenu(false)}>
          <button className="icon" aria-label="Search" onClick={() => open('search')}>
            <Search />
          </button>
          <button className="icon heart" aria-label="Saved items" onClick={() => open('saved')}>
            <Heart />
            {!!saved.length && <i />}
          </button>
          <button
            className="icon bag"
            aria-label={'Shopping bag, ' + count + ' items'}
            onClick={() => open('bag')}
          >
            <ShoppingBag />
            <b>{count}</b>
          </button>
        </div>
      </div>
      {menu && (
        <div className="shopmenu">
          <div className="wrap">
            <button
              className="textlink"
              onClick={() => {
                go('/shop')
                setMenu(false)
              }}
            >
              Shop all <ArrowRight size={16} />
            </button>
            {categories.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  go(shopPath(p.category))
                  setMenu(false)
                }}
              >
                {p.category}
              </button>
            ))}
            {!!data.products.length && (
              <button
                className="gift"
                onClick={() => {
                  open('gift')
                  setMenu(false)
                }}
              >
                <Gift size={17} /> Gift finder
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
export function Switcher({ choose }: { choose: (t: Theme) => void }) {
  const { theme } = useMarket()
  const [mini, setMini] = useState(false)
  useEffect(() => {
    let past = window.scrollY > 130
    const scroll = () => {
      const down = window.scrollY > 130
      if (down !== past && window.matchMedia('(max-width:720px)').matches) setMini(down)
      past = down
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => window.removeEventListener('scroll', scroll)
  }, [])
  return (
    <aside className={'switcher' + (mini ? ' mini' : '')} aria-label="Compare designs">
      <button
        className="switch-label"
        aria-label={mini ? 'Show designs' : 'Collapse designs'}
        onClick={() => setMini(!mini)}
      >
        <Layers size={16} />
        {mini ? designs[theme - 1] : 'Design'}
      </button>
      {!mini && (
        <>
          {designs.map((name, i) => (
            <button
              key={name}
              className="option"
              aria-label={'Design ' + (i + 1) + ' ' + name}
              title={name}
              aria-pressed={theme === i + 1}
              onClick={() => choose((i + 1) as Theme)}
            >
              {i + 1}
              <span>{name}</span>
            </button>
          ))}
          <button aria-label="Minimize designs" onClick={() => setMini(true)}>
            <X size={15} />
          </button>
        </>
      )}
    </aside>
  )
}
export function Footer() {
  const { go, open, data } = useMarket()
  return (
    <footer className="sitefooter">
      <div className="wrap">
        <Logo />
        <div>
          <button onClick={() => go('/shop')}>Shop</button>
          <button onClick={() => go('/workshops')}>Workshops</button>
          <button onClick={() => go('/makers')}>Our makers</button>
          <button onClick={() => open('gift')}>Gift finder</button>
        </div>
        <div>
          <a href="/seller?signup=1">
            Open a shop <ArrowUpRight size={15} />
          </a>
          <a href="/seller">Seller dashboard</a>
          <a href="/admin">Owner dashboard</a>
        </div>
        <small>
          {data.demo
            ? 'Local preview · Sample listings and simulated payments'
            : '© ' + new Date().getFullYear() + ' Kenzi'}
          <span>Egypt · EGP</span>
        </small>
      </div>
    </footer>
  )
}
