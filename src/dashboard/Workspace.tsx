import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  ImageIcon,
  LayoutGrid,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store,
  Wallet,
} from 'lucide-react'
import type { Dashboard as Data } from '../../shared/types'
import Editor, { type Selection } from './Editor'
import Records, { needsWork, upcomingWorkshops, type Section, type Show } from './Records'
import { cairo, message, money, request, when } from './helpers'
import { PhotoQueue, hasPhotoFeedback, needsPhotoReview } from './Review'

type Page = 'overview' | 'photos' | Section
type Navigate = (page: Page, filter?: string) => void

const pages = {
  overview: { label: 'Overview', icon: LayoutGrid },
  products: { label: 'Products', icon: Package },
  workshops: { label: 'Workshops', icon: CalendarDays },
  photos: { label: 'Photos', icon: ImageIcon },
  orders: { label: 'Orders', icon: ShoppingBag },
  stores: { label: 'Shops', icon: Store },
} as const

function Overview({ data, go, show }: { data: Data; go: Navigate; show: Show }) {
  const admin = data.user.role === 'admin'
  const paid = data.orders.filter((order) => order.status === 'paid')
  const gross = paid.reduce((total, order) => total + order.total, 0)
  const upcoming = upcomingWorkshops(data)
  const canList = data.stores.some((s) => s.status !== 'suspended')
  const sales = new Map<string, number>()
  for (const order of paid) {
    for (const item of order.items) sales.set(item.id, (sales.get(item.id) ?? 0) + item.quantity)
  }
  const ranked = [...data.products]
    .filter((p) => p.status !== 'archived')
    .sort((a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0))
  const hasSales = ranked.some((p) => sales.has(p.id))
  const featured = (hasSales ? ranked.filter((p) => sales.has(p.id)) : ranked).slice(0, 4)
  const queue = [
    {
      label: admin ? 'Photos to review' : 'Photo feedback',
      count: [...data.products, ...data.workshops].filter(admin ? needsPhotoReview : hasPhotoFeedback).length,
      action: () => go('photos', admin ? 'pending' : 'feedback'),
      icon: ImageIcon,
    },
    {
      label: 'Orders to fulfill',
      count: data.orders.filter(needsWork).length,
      action: () => go('orders', 'to fulfill'),
      icon: ShoppingBag,
    },
    {
      label: 'Low stock · 2 or fewer',
      count: data.products.filter((p) => p.stock <= 2 && p.status === 'approved').length,
      action: () => go('products', 'low stock'),
      icon: Package,
    },
    {
      label: 'Products in review',
      count: data.products.filter((p) => p.status === 'pending').length,
      action: () => go('products', 'pending'),
      icon: ClipboardList,
    },
    {
      label: 'Workshops in review',
      count: data.workshops.filter((w) => w.status === 'pending').length,
      action: () => go('workshops', 'pending'),
      icon: CalendarDays,
    },
  ]
  if (admin) {
    queue.unshift({
      label: 'Shop applications',
      count: data.stores.filter((s) => s.status === 'pending').length,
      action: () => go('stores', 'pending'),
      icon: Store,
    })
    queue.push({
      label: 'Payments to review',
      count: data.orders.filter((o) => o.status === 'review').length,
      action: () => go('orders', 'review'),
      icon: Wallet,
    })
  }
  return (
    <>
      <div className="dk-stats">
        <button onClick={() => go('orders', admin ? 'paid' : '')}>
          <span>
            <Wallet size={18} />
            All-time sales
          </span>
          <strong>{money(gross)}</strong>
        </button>
        <button onClick={() => go('orders', admin ? 'paid' : '')}>
          <span>
            <ShoppingBag size={18} />
            Paid orders
          </span>
          <strong>{paid.length}</strong>
        </button>
        <button onClick={() => go('workshops', 'upcoming')}>
          <span>
            <CalendarDays size={18} />
            Upcoming classes
          </span>
          <strong>{upcoming.length}</strong>
        </button>
      </div>
      <div className="dk-columns">
        <section className="dk-panel dk-card">
          <h2>Work queue</h2>
          {queue.map(({ label, count, action, icon: Icon }) => (
            <button className="dk-queue" key={label} onClick={action}>
              <Icon size={18} />
              <span>{label}</span>
              <b className={count ? 'dk-active-count' : ''}>{count}</b>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
        <section className="dk-panel dk-card">
          <div className="dk-pair">
            <h2>{hasSales ? 'Best sellers' : admin ? 'Collection' : 'Your collection'}</h2>
            <button className="dk-link" onClick={() => go('products')}>
              View all <ArrowUpRight size={15} />
            </button>
          </div>
          {featured.length ? (
            featured.map((p) => (
              <button className="dk-featured" key={p.id} onClick={() => show({ kind: 'product', id: p.id })}>
                <span className="dk-object">
                  <img src={p.image} alt="" />
                  <span>
                    <strong>{p.name}</strong>
                    <small>{money(p.price)}</small>
                  </span>
                </span>
                <small>{hasSales ? sales.get(p.id) + ' sold' : p.stock + ' in stock'}</small>
              </button>
            ))
          ) : (
            <div className="dk-empty">
              <p className="dk-muted">
                {admin ? 'New products will appear here.' : 'Share something you made.'}
              </p>
              {canList && (
                <button className="dk-link" onClick={() => show({ kind: 'product' })}>
                  Add a product <ArrowRight size={14} />
                </button>
              )}
            </div>
          )}
        </section>
      </div>
      <div className="dk-schedule">
        <div className="dk-pair">
          <h2>Next workshops</h2>
          <button className="dk-link" onClick={() => go('workshops')}>
            View all <ArrowUpRight size={15} />
          </button>
        </div>
        <div className="dk-classes">
          {upcoming.slice(0, 3).map((w) => (
            <button key={w.id} onClick={() => show({ kind: 'workshop', id: w.id })}>
              <img src={w.image} alt="" />
              <span>
                <small>{when(w.startsAt)}</small>
                <strong>{w.name}</strong>
                <small>{w.stock} seats left</small>
              </span>
            </button>
          ))}
          {!upcoming.length && canList && (
            <button className="dk-new" onClick={() => show({ kind: 'workshop' })}>
              <Plus size={18} />
              Schedule a workshop
            </button>
          )}
          {!upcoming.length && !canList && <p className="dk-muted">No upcoming workshops.</p>}
        </div>
      </div>
    </>
  )
}

type WorkspaceProps = {
  data: Data
  setData: (data: Data) => void
  onExit: () => void
  signOut: () => void
}

export default function Workspace({ data, setData, onExit, signOut }: WorkspaceProps) {
  const [page, setPage] = useState<Page>('overview')
  const [filter, setFilter] = useState('')
  const [selection, select] = useState<Selection | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const admin = data.user.role === 'admin'
  const shop = !admin && data.stores.find((s) => s.id === data.user.storeId)
  const date = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: cairo,
  })
  const add = page === 'workshops' ? 'workshop' : 'product'
  const canAdd =
    ['products', 'workshops', 'overview'].includes(page) && data.stores.some((s) => s.status !== 'suspended')

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3000)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const go: Navigate = (next, nextFilter = '') => {
    setPage(next)
    setFilter(nextFilter)
    window.scrollTo(0, 0)
  }

  async function refresh(success = 'Workspace refreshed.') {
    setRefreshing(true)
    setError('')
    try {
      setData(await request<Data>('dashboard'))
      setNotice(success)
    } catch (err) {
      setError((success === 'Workspace refreshed.' ? '' : 'Your update was saved. ') + message(err))
    } finally {
      setRefreshing(false)
      select(null)
    }
  }

  return (
    <div className="dk-shell">
      <aside className="dk-side">
        <div className="dk-brand-row">
          <button className="dk-brand" onClick={onExit} aria-label="Kenzi marketplace">
            Kenzi
          </button>
          <span className="dk-label">{admin ? 'Admin' : 'Seller'}</span>
          <button className="dk-icon dk-mobile" aria-label="Sign out" onClick={signOut}>
            <LogOut size={17} />
          </button>
        </div>
        <nav aria-label="Workspace">
          {(Object.keys(pages) as Page[])
            .filter((key) => key !== 'stores' || admin)
            .map((key) => {
              const { label, icon: Icon } = pages[key]
              return (
                <button key={key} aria-current={key === page ? 'page' : undefined} onClick={() => go(key)}>
                  <Icon size={18} />
                  {label}
                </button>
              )
            })}
          {shop && (
            <button onClick={() => select({ kind: 'store', id: shop.id })}>
              <Store size={18} />
              My shop
            </button>
          )}
        </nav>
        <div className="dk-bottom">
          <button onClick={onExit} className="dk-link">
            <ArrowLeft size={16} />
            Marketplace
          </button>
          <div className="dk-profile">
            <span className="dk-avatar">{data.user.name.charAt(0)}</span>
            <span>
              <strong>{data.user.name}</strong>
              <small>{shop ? (shop.name === data.user.name ? shop.city : shop.name) : 'Admin'}</small>
            </span>
            <button className="dk-icon" onClick={signOut} title="Sign out" aria-label="Sign out">
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <main className="dk-main">
        <div className="dk-today">
          <span>{date} · Cairo</span>
          <div>
            {data.demo && <span className="dk-demo-tag">Demo mode</span>}
            {data.mode === 'disabled' && <span className="dk-demo-tag">Checkout paused</span>}
            <button
              className="dk-icon"
              disabled={refreshing}
              onClick={() => refresh()}
              title="Refresh"
              aria-label="Refresh workspace"
            >
              <RefreshCw size={16} className={refreshing ? 'dk-spin' : ''} />
            </button>
          </div>
        </div>
        <div className="dk-heading">
          <h1>{page === 'overview' ? (shop ? shop.name : 'Marketplace overview') : pages[page].label}</h1>
          {canAdd && (
            <button className="dk-btn" onClick={() => select({ kind: add })}>
              <Plus size={16} />
              New {add}
            </button>
          )}
        </div>
        {error && (
          <p className="dk-error" role="alert">
            {error}
          </p>
        )}
        {shop && shop.status !== 'approved' && (
          <p className="dk-hint">
            {shop.status === 'pending'
              ? 'Your shop is in review. Add listings now and they’ll become visible once approved.'
              : 'Your shop is suspended. Contact the marketplace team for help.'}
          </p>
        )}
        <div className="dk-page" key={page + filter}>
          {page === 'overview' ? (
            <Overview data={data} go={go} show={select} />
          ) : page === 'photos' ? (
            <PhotoQueue data={data} show={select} initial={filter} />
          ) : (
            <Records section={page} data={data} initial={filter} show={select} />
          )}
        </div>
        {notice && (
          <div className="dk-toast" role="status">
            <CircleCheck size={17} />
            {notice}
          </div>
        )}
      </main>
      {selection && <Editor data={data} selection={selection} close={() => select(null)} saved={refresh} />}
    </div>
  )
}
