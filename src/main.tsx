import { loadCatalog, sitePath, publicPreview, pathName } from './site'
import { useState, useEffect, useCallback, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MotionConfig } from 'motion/react'
import '@fontsource-variable/dm-sans'
import '@fontsource/dm-serif-display/latin-400.css'
import '@fontsource-variable/fraunces'
import '@fontsource-variable/fraunces/wght-italic.css'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/caveat/latin-600.css'
import './base.css'
import { Market, Flower, designs, type Panel, type Theme } from './market'
import { Header, Footer, Switcher } from './Navigation'
import { Home, Shop, Workshops, Makers, Details, Empty } from './Pages'
import { Drawer } from './Drawer'
import { Checkout, Receipt } from './Checkout'
import type { Catalog } from '../shared/types'
const Dashboard = import.meta.env.MODE === 'pages' ? () => null : lazy(() => import('./dashboard/Dashboard'))
const params = () => new URLSearchParams(location.search)
const readTheme = () =>
  Math.min(
    designs.length,
    Math.max(1, parseInt(params().get('design') || localStorage.getItem('kenzi-design') || '1') || 1),
  ) as Theme

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function Loading() {
  return (
    <div className="loading">
      <Flower size={60} />
    </div>
  )
}
function transition(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  document.startViewTransition(() => flushSync(update))
}
function App() {
  const [theme, setTheme] = useState(readTheme)
  const [path, setPath] = useState(pathName)
  const [data, setData] = useState<Catalog>()
  const [error, setError] = useState(false)
  const [panel, open] = useState<Panel>(null)
  const [saved, setSaved] = useState(() => read<string[]>('kenzi-saved', []))
  const [bag, setBag] = useState(() => read<Record<string, number>>('kenzi-bag', {}))
  const [page, id] = path.split('?')[0].split('/').slice(1)
  const refresh = useCallback(() => {
    setError(false)
    loadCatalog()
      .then(setData)
      .catch(() => setError(true))
  }, [])
  useEffect(() => {
    refresh()
    function back() {
      setPath(pathName())
      open(null)
      setTheme(readTheme())
    }
    function clear() {
      setBag({})
      refresh()
    }
    window.addEventListener('popstate', back)
    window.addEventListener('kenzi-bag-cleared', clear)
    if (!publicPreview) window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('kenzi-bag-cleared', clear)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  useEffect(() => {
    localStorage.setItem('kenzi-saved', JSON.stringify(saved))
  }, [saved])
  useEffect(() => {
    localStorage.setItem('kenzi-bag', JSON.stringify(bag))
  }, [bag])
  useEffect(() => {
    localStorage.setItem('kenzi-design', String(theme))
  }, [theme])
  useEffect(() => {
    const title = data && [...data.products, ...data.workshops, ...data.stores].find((p) => p.id === id)?.name
    document.title = page
      ? (title || page[0].toUpperCase() + page.slice(1)) + ' — Kenzi'
      : 'Kenzi — Handmade in Egypt'
  }, [page, id, data])
  const go = (next: string) => {
    open(null)
    const navigate = () => {
      if (pathName() !== next) history.pushState({}, '', sitePath(next, theme))
      setPath(next)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
    if (!panel && page !== 'seller' && page !== 'admin' && next.split('?')[0] !== pathName().split('?')[0])
      transition(navigate)
    else navigate()
  }
  const choose = (n: Theme) => {
    const qs = params()
    qs.set('design', String(n))
    history.replaceState({}, '', publicPreview ? sitePath(pathName(), n) : location.pathname + '?' + qs)
    transition(() => {
      setTheme(n)
      setPath(pathName())
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
  }
  if (!publicPreview && (page === 'seller' || page === 'admin'))
    return (
      <Suspense fallback={<Loading />}>
        <Dashboard
          key={page}
          mode={page}
          onExit={() => {
            refresh()
            go('/')
          }}
        />
      </Suspense>
    )
  if (!data)
    return error ? (
      <div className="loading">
        <button onClick={refresh}>Couldn’t load the market. Retry</button>
      </div>
    ) : (
      <Loading />
    )
  const all = [...data.products, ...data.workshops]
  const items = Object.entries(bag).flatMap(([id, quantity]) => {
    const item = all.find((i) => i.id === id)
    return item ? [{ item, quantity }] : []
  })
  const categories = data.products.filter((v, i, arr) => i === arr.findIndex((p) => p.category === v.category))
  function toggle(id: string) {
    setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [id, ...s]))
  }
  function change(id: string, n: number) {
    setBag((b) => {
      const next = { ...b }
      if (n > 0) next[id] = n
      else delete next[id]
      return next
    })
  }
  const item = all.find((p) => p.id === id)
  const purchase = page === 'checkout' || page === 'order'
  return (
    <Market.Provider
      value={{ data, theme, path, categories, go, panel, open, saved, toggle, bag, change, items }}
    >
      <div className={'market t' + theme}>
        <Header />
        {error && (
          <button className="alert" onClick={refresh}>
            Can’t refresh inventory. Retry
          </button>
        )}
        <main key={page + id + theme}>
          {!page ? (
            <Home />
          ) : page === 'shop' ? (
            <Shop />
          ) : page === 'workshops' ? (
            <Workshops />
          ) : page === 'makers' || page === 'maker' ? (
            <Makers id={id} />
          ) : item && (page === 'product' || page === 'workshop') ? (
            <Details item={item} />
          ) : !publicPreview && page === 'checkout' ? (
            <Checkout
              mode={data.mode}
              items={items}
              onBack={() => {
                go('/shop')
                open('bag')
              }}
              refresh={refresh}
            />
          ) : !publicPreview && page === 'order' && id ? (
            <Receipt id={id} onShop={() => location.assign('/shop')} />
          ) : (
            <Empty title="We can’t find this page." />
          )}
        </main>
        <Footer />
        {data.demo && (publicPreview || !purchase) && <Switcher choose={choose} />}
        {panel && <Drawer key={panel} panel={panel} />}
      </div>
    </Market.Provider>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <App />
  </MotionConfig>,
)
