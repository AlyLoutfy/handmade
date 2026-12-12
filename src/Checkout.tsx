import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  Copy,
  LoaderCircle,
  LockKeyhole,
  MapPin,
  Printer,
  RefreshCw,
  ShoppingBag,
} from 'lucide-react'
import type {
  CheckoutRequest,
  CheckoutResponse,
  Customer,
  Mode,
  Order,
  OrderItem,
  Product,
  Workshop,
} from '../shared/types'
import { price } from './market'
import './checkout.css'

type BagLine = { item: Product | Workshop; quantity: number }
type CheckoutProps = { mode: Mode; items: BagLine[]; onBack: () => void; refresh: () => void }
type ReceiptProps = { id: string; onShop: () => void }

const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: 'Africa/Cairo',
})
const when = (iso: string) => dateTime.format(new Date(iso))
const sample: Customer = {
  name: 'Nour Samir',
  phone: '01000000000',
  email: 'nour@example.com',
  city: 'Cairo',
  address: '12 Sample Street, Zamalek, Apartment 4',
}
const receiptKey = (id: string) => 'kenzi-receipt-' + id
const bagKey = 'kenzi-bag'
const attemptKey = 'kenzi-checkout-attempt'

// A retry after a dropped connection must find the same order. Persist the fingerprint,
// never a second copy of the shopper's name, email, phone or address.
async function checkoutAttempt(payload: Omit<CheckoutRequest, 'idempotencyKey'>, mode: Mode) {
  const bytes = new TextEncoder().encode(JSON.stringify([mode, payload]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const fingerprint = Array.from(new Uint8Array(digest)).join('.')
  const previous = sessionStorage.getItem(attemptKey)
  if (previous?.startsWith(fingerprint + '/')) return previous.slice(fingerprint.length + 1)
  const key = crypto.randomUUID()
  sessionStorage.setItem(attemptKey, fingerprint + '/' + key)
  return key
}

type SummaryLine = { item: Product | Workshop | OrderItem; quantity: number }
function Summary({ lines, paid, demo }: { lines: SummaryLine[]; paid?: boolean; demo?: boolean }) {
  const total = lines.reduce((sum, { item, quantity }) => sum + item.price * quantity, 0)
  return (
    <aside className="kc-summary" aria-label="Order summary">
      <h2>Order summary</h2>
      <ul>
        {lines.map(({ item, quantity }) => {
          const workshop = 'kind' in item ? item.kind === 'workshop' : 'startsAt' in item
          return (
            <li key={item.id}>
              <img src={item.image} alt="" width="70" height="80" />
              <div className="kc-item">
                <div className="kc-row">
                  <strong>{item.name}</strong>
                  <span>{price(item.price * quantity)}</span>
                </div>
                <small>
                  {quantity} {workshop ? (quantity === 1 ? 'seat' : 'seats') : '×'} {workshop && '· '}
                  {price(item.price)}
                  {workshop && ' each'}
                </small>
                {'startsAt' in item && item.startsAt && (
                  <small>
                    <CalendarDays size={14} />
                    {when(item.startsAt)} Cairo time
                  </small>
                )}
                {'mapsUrl' in item && item.mapsUrl && (
                  <a href={item.mapsUrl} target="_blank" rel="noopener noreferrer">
                    <MapPin size={14} />
                    {item.location || 'View on Google Maps'}
                  </a>
                )}
                {paid && !demo && 'fulfillment' in item && (
                  <small>
                    {workshop && item.fulfillment === 'processing'
                      ? 'Booking confirmed'
                      : { processing: 'Order received', shipped: 'Shipped', completed: 'Completed' }[
                          item.fulfillment
                        ]}
                  </small>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="kc-row kc-total">
        <span>{paid && !demo ? 'Total paid' : 'Total'}</span>
        <strong>{price(total)}</strong>
      </div>
    </aside>
  )
}

export function Checkout({ mode, items, onBack, refresh }: CheckoutProps) {
  const [customer, setCustomer] = useState<Customer>({ name: '', phone: '', email: '', city: '', address: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const shipping = items.some(({ item }) => 'category' in item)
  const unavailable = items.some(
    ({ item, quantity }) =>
      item.stock < quantity || ('startsAt' in item && Date.parse(item.startsAt) <= Date.now()),
  )
  const demo = mode === 'demo'
  const disabled = unavailable || mode === 'disabled' || !items.length

  function field(name: keyof Customer) {
    return {
      name,
      value: customer[name],
      required: true,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        setCustomer({ ...customer, [name]: event.target.value })
        setError('')
      },
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || disabled) return
    setError('')
    if (!/^\+?[\d ()-]+$/.test(customer.phone.trim()) || customer.phone.replace(/\D/g, '').length < 8) {
      setError('Enter a phone number with at least eight digits.')
      return
    }
    setBusy(true)
    const payload = {
      customer: shipping ? customer : { ...customer, city: '', address: '' },
      items: items.map(({ item, quantity }) => ({
        id: item.id,
        quantity,
        expectedPrice: item.price,
        expectedStartsAt: 'startsAt' in item ? item.startsAt : undefined,
      })),
    }
    let idempotencyKey: string
    let bag: string | null
    try {
      bag = localStorage.getItem(bagKey)
      idempotencyKey = await checkoutAttempt(payload, mode)
    } catch {
      setError(
        'A secure browser session is needed. Allow site storage and open checkout on HTTPS or localhost.',
      )
      setBusy(false)
      return
    }
    try {
      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, idempotencyKey }),
        signal: AbortSignal.timeout(25_000),
      })
      const data = await response.json()
      if (!response.ok) {
        const message: string =
          typeof data.error === 'string' ? data.error : 'Please check your details and try again.'
        if (response.status === 409) refresh()
        if (response.status === 502 || message.startsWith('Checkout closed'))
          sessionStorage.removeItem(attemptKey)
        setError(
          message.replace(
            /^customer\.(\w+) — /,
            (_, name: string) => name[0].toUpperCase() + name.slice(1) + ' — ',
          ),
        )
        setBusy(false)
        return
      }
      const { orderId, token, redirectUrl } = data as CheckoutResponse
      if (!orderId || !token) throw new Error('Missing receipt')
      sessionStorage.setItem(receiptKey(orderId), token)
      sessionStorage.setItem('kenzi-pending-bag', JSON.stringify({ orderId, bag }))
      if (redirectUrl && new URL(redirectUrl).origin !== 'https://accept.paymob.com') {
        throw new Error('Unexpected checkout origin')
      }
      // Do not restore a submitted form with customer details via the browser's Back button.
      window.location.replace(redirectUrl || '/order/' + encodeURIComponent(orderId))
    } catch {
      setError(
        'We couldn’t confirm your order. Retry with the same details so we can check for an existing order.',
      )
      setBusy(false)
    }
  }

  return (
    <section className="wrap kc-page">
      <button className="kc-link" onClick={onBack} disabled={busy}>
        <ArrowLeft size={17} /> Back to bag
      </button>
      <h1>Checkout</h1>
      {!items.length ? (
        <p>Your bag is empty.</p>
      ) : (
        <form className="kc-grid" onSubmit={submit} aria-busy={busy}>
          <div className="kc-details">
            {demo && (
              <div className="kc-demo">
                <p>
                  <strong>Demo checkout</strong> Use sample details. No money will be taken.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setCustomer(sample)
                    setError('')
                  }}
                >
                  Fill sample details
                </button>
              </div>
            )}
            <fieldset disabled={busy}>
              <legend>Contact details</legend>
              <label className="kc-wide">
                Full name
                <input {...field('name')} autoComplete="name" minLength={2} maxLength={120} />
              </label>
              <label>
                Email address
                <input {...field('email')} type="email" autoComplete="email" maxLength={254} />
              </label>
              <label>
                Mobile number
                <input {...field('phone')} type="tel" autoComplete="tel" minLength={8} maxLength={20} />
              </label>
            </fieldset>
            {shipping && (
              <fieldset disabled={busy}>
                <legend>Delivery in Egypt</legend>
                <label className="kc-wide">
                  City or governorate
                  <input {...field('city')} autoComplete="address-level2" minLength={2} maxLength={100} />
                </label>
                <label className="kc-wide">
                  Street, building and apartment
                  <input {...field('address')} autoComplete="street-address" minLength={5} maxLength={300} />
                </label>
              </fieldset>
            )}
          </div>
          <Summary lines={items} />
          <div className="kc-payment">
            {unavailable && (
              <p role="alert">
                An item or seat is no longer available in that quantity. Update your bag to continue.
              </p>
            )}
            {mode === 'disabled' && (
              <p role="alert">Online payments aren’t available yet. Your bag is saved on this device.</p>
            )}
            {mode === 'paymob' && (
              <p className="kc-pair">
                <LockKeyhole size={18} />
                Pay on Paymob’s secure checkout page within 20 minutes. We’ll reserve your selection for 30
                minutes.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy || disabled} type="submit">
              {busy ? 'Preparing your order' : demo ? 'Place demo order' : 'Continue to Paymob'}
              {busy ? <LoaderCircle size={19} className="kc-spin" /> : <ArrowRight size={19} />}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

const statuses: Record<Order['status'], [string, string]> = {
  paid: [
    'Order confirmed',
    'Thank you for supporting independent makers. Save your receipt before closing this tab.',
  ],
  pending: [
    'Checking payment',
    'We’re waiting for Paymob to confirm your payment. Keep this tab open and avoid paying again.',
  ],
  review: [
    'Payment under review',
    'Your order needs a manual check. Keep your order number and avoid paying again.',
  ],
  failed: [
    'Payment unsuccessful',
    'Your order wasn’t confirmed. Your bag is still here if you’d like to try again.',
  ],
  expired: [
    'Reservation expired',
    'We released your reservation. If you were charged, keep your order number and contact the marketplace before trying again.',
  ],
  refunded: [
    'Payment refunded',
    'Paymob reported a refund for this order. Keep this receipt for your records.',
  ],
  voided: ['Payment cancelled', 'Your payment was voided. Keep this receipt for your records.'],
}

function settleBag(order: Order) {
  if (order.status === 'pending') return
  const saved = sessionStorage.getItem('kenzi-pending-bag')
  if (!saved) return
  const pending = JSON.parse(saved)
  // Refreshing an old receipt must never remove items from a new shopping trip.
  if (pending.orderId !== order.id) return
  sessionStorage.removeItem(attemptKey)
  sessionStorage.removeItem('kenzi-pending-bag')
  if (order.status === 'paid' && pending.bag === localStorage.getItem(bagKey)) {
    localStorage.removeItem(bagKey)
    window.dispatchEvent(new Event('kenzi-bag-cleared'))
  }
}

export function Receipt({ id, onShop }: ReceiptProps) {
  const [order, setOrder] = useState<Order | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    // Erase provider query parameters. Only the authenticated order API can confirm a sale.
    if (window.location.search) history.replaceState(history.state, '', window.location.pathname)
    let token: string | null = null
    try {
      token = sessionStorage.getItem(receiptKey(id))
    } catch {
      /* Show recovery instructions. */
    }
    if (!token) {
      setError(
        'This receipt is private to your checkout tab. Reopen that tab or keep the order number below for support.',
      )
      return
    }
    const controller = new AbortController()
    let timer: number | undefined
    let delay = 2500
    async function read() {
      try {
        const response = await fetch('/api/orders/' + encodeURIComponent(id), {
          headers: { Authorization: 'Bearer ' + token },
          cache: 'no-store',
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]),
        })
        if (!response.ok) throw new Error('Order unavailable')
        const result = (await response.json()) as Order
        if (controller.signal.aborted) return
        setOrder(result)
        setError('')
        if (result.status === 'pending') {
          timer = window.setTimeout(read, delay)
          delay = Math.min(15_000, delay * 1.5)
        } else {
          try {
            settleBag(result)
          } catch {
            /* A blocked storage write should never hide the receipt. */
          }
        }
      } catch {
        if (!controller.signal.aborted)
          setError(
            'We couldn’t check your payment. Please check your connection and refresh the status before paying again.',
          )
      }
    }
    void read()
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [id, retry])

  const paid = order?.status === 'paid'
  const pending = order?.status === 'pending'
  const [title, text] = order
    ? statuses[order.status]
    : [error ? 'Receipt unavailable' : 'Loading your order', '']
  const Icon = paid ? Check : pending ? Clock3 : order || error ? CircleAlert : LoaderCircle
  return (
    <section className="wrap kc-page kc-receipt">
      <div className="kc-grid">
        <div className="kc-details" aria-live="polite">
          <div className="kc-icon">
            <Icon size={29} className={!order && !error ? 'kc-spin' : undefined} />
          </div>
          <h1>{title}</h1>
          {order?.mode === 'demo' && (
            <div className="kc-demo">
              <strong>Demo only · No charge, delivery or booking</strong>
            </div>
          )}
          {text && <p>{text}</p>}
          {error && <p role="alert">{error}</p>}
          {(order || error) && (
            <div className="kc-reference">
              <div className="kc-row">
                <strong>Order number</strong>
                {navigator.clipboard && (
                  <button
                    className="kc-link"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(id)
                        setCopied(true)
                      } catch {
                        setCopied(false)
                      }
                    }}
                  >
                    {copied ? (
                      <>
                        <Check size={15} /> Copied
                      </>
                    ) : (
                      <>
                        <Copy size={15} /> Copy
                      </>
                    )}
                  </button>
                )}
              </div>
              <span>{id}</span>
              {order && <small>{when(order.createdAt)} Cairo time</small>}
            </div>
          )}
          {order && (
            <div>
              <strong>{order.customer.name}</strong>
              <p>
                {order.customer.email} · {order.customer.phone}
              </p>
              {order.customer.address && (
                <p>
                  {order.customer.address}, {order.customer.city}
                </p>
              )}
            </div>
          )}
        </div>
        {order && (
          <Summary
            lines={order.items.map((item) => ({ item, quantity: item.quantity }))}
            paid={paid}
            demo={order.mode === 'demo'}
          />
        )}
        <div className="kc-actions">
          <button className="primary" onClick={onShop}>
            <ShoppingBag size={17} /> Continue shopping
          </button>
          {order && !pending && (
            <button className="kc-link" onClick={() => window.print()}>
              <Printer size={16} /> Print receipt
            </button>
          )}
          {(pending || error || order?.status === 'review') && (
            <button className="kc-link" onClick={() => setRetry((key) => key + 1)}>
              <RefreshCw size={16} /> Refresh status
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
