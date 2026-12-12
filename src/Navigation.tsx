import { publicPreview, asset } from './site'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  ChevronDown,
  Heart,
  Layers,
  Check,
  Link2,
  ChevronLeft,
  ChevronRight,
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
          {publicPreview ? (
            <button className="sell-link preview-gift" onClick={() => open('gift')}>
              Gift finder <Gift size={15} />
            </button>
          ) : (
            <a className="sell-link" href="/seller">
              Sell on Kenzi <ArrowUpRight size={15} />
            </a>
          )}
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
  const [copied, setCopied] = useState(false)
  const [group, setGroup] = useState(0)
  const picker = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const url = new URL(location.href)
    if (url.searchParams.get('gallery') !== '11-20') return
    url.searchParams.delete('gallery')
    history.replaceState(history.state, '', url)
    showPicker(2)
  }, [])
  useEffect(() => {
    setCopied(false)
  }, [theme])
  function change(n: number) {
    picker.current?.close()
    choose(n as Theme)
  }
  function showPicker(filter = 0) {
    setGroup(filter)
    picker.current?.showModal()
    requestAnimationFrame(() =>
      picker.current?.querySelector('[aria-pressed="true"].pick-design')?.scrollIntoView({ block: 'nearest' }),
    )
  }
  async function share() {
    const url = new URL(location.href)
    url.searchParams.set('design', String(theme))
    try {
      await navigator.clipboard.writeText(url.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this design link', url.href)
    }
  }
  return (
    <>
      <aside className={'switcher' + (mini ? ' mini' : '')} aria-label="Compare designs">
        <button
          className="switch-label"
          aria-label={mini ? 'Show designs' : `Browse all ${designs.length} designs`}
          onClick={() => (mini ? setMini(false) : showPicker())}
        >
          <Layers size={16} />
          {mini ? (
            designs[theme - 1]
          ) : (
            <>
              <span className="desktop-count">Designs</span>
              <span className="mobile-count">
                {theme}/{designs.length} · {designs[theme - 1]}
              </span>
            </>
          )}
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
                onClick={() => change(i + 1)}
              >
                {i + 1}
                <span>{name}</span>
              </button>
            ))}
            <button
              className="switch-step"
              aria-label="Previous design"
              onClick={() => change(theme === 1 ? designs.length : theme - 1)}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              className="switch-step"
              aria-label="Next design"
              onClick={() => change(theme === designs.length ? 1 : theme + 1)}
            >
              <ChevronRight size={19} />
            </button>
            <button
              className="switch-share"
              aria-label={copied ? 'Link copied' : 'Copy design link'}
              title="Copy design link"
              onClick={share}
            >
              {copied ? <Check size={17} /> : <Link2 size={17} />}{' '}
              {copied && <span role="status">Link copied</span>}
            </button>
            <button aria-label="Minimize designs" onClick={() => setMini(true)}>
              <X size={15} />
            </button>
          </>
        )}
      </aside>
      <dialog
        className="picker"
        ref={picker}
        aria-label="Choose a design"
        onClick={(e) => {
          if (e.target === picker.current) picker.current.close()
        }}
      >
        <div>
          <div className="picker-title">
            <div>
              <h2>Choose a design</h2>
              <div className="picker-groups">
                {['All designs', '01–10', '11–20'].map((label, i) => (
                  <button
                    key={label}
                    aria-pressed={group === i}
                    onClick={() => {
                      setGroup(i)
                      picker.current?.scrollTo({ top: 0 })
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <button aria-label="Close designs" onClick={() => picker.current?.close()}>
              <X />
            </button>
          </div>
          <div className="preview-grid">
            {designs.map(
              (name, i) =>
                (!group || group === Math.floor(i / 10) + 1) && (
                  <button
                    className="pick-design"
                    key={name}
                    aria-pressed={theme === i + 1}
                    onClick={() => change(i + 1)}
                  >
                    <img loading="lazy" src={asset('previews/' + (i + 1) + '.webp')} alt="" />
                    <span>
                      {String(i + 1).padStart(2, '0')} · {name}
                      {theme === i + 1 && <Check size={17} />}
                    </span>
                  </button>
                ),
            )}
          </div>
        </div>
      </dialog>
    </>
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
          {publicPreview ? (
            <>
              <button onClick={() => open('saved')}>Saved items</button>
              <button onClick={() => open('bag')}>Shopping bag</button>
            </>
          ) : (
            <>
              <a href="/seller?signup=1">
                Open a shop <ArrowUpRight size={15} />
              </a>
              <a href="/seller">Seller dashboard</a>
              <a href="/admin">Owner dashboard</a>
            </>
          )}
        </div>
        <small>
          {publicPreview
            ? 'Kenzi · Design preview · Sample listings only'
            : data.demo
              ? 'Local preview · Sample listings and simulated payments'
              : '© ' + new Date().getFullYear() + ' Kenzi'}
          <span>Egypt · EGP</span>
        </small>
      </div>
    </footer>
  )
}
