import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Archive, Check, ExternalLink, ImagePlus, LoaderCircle, Pencil, X } from 'lucide-react'
import type {
  Dashboard as Data,
  ListingStatus,
  ManagedProduct,
  ManagedStore,
  ManagedWorkshop,
  Order,
  StoreStatus,
} from '../../shared/types'
import { cairoInput, message, money, request, when, workshopTime } from './helpers'

type Item = ManagedProduct | ManagedWorkshop
type Save = (work: () => Promise<unknown>, success: string) => void
export type Selection = { kind: 'product' | 'workshop'; id?: string } | { kind: 'order' | 'store'; id: string }

type EditorProps = {
  data: Data
  selection: Selection
  close: () => void
  saved: (success: string) => Promise<void>
}

export function Status({ value }: { value: string }) {
  return <span className={'dk-status dk-' + value}>{value}</span>
}

function Photo({ initial }: { initial?: string }) {
  const [preview, setPreview] = useState('')
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  return (
    <label className="dk-photo">
      {preview || initial ? <img src={preview || initial} alt="Listing preview" /> : <ImagePlus size={30} />}
      <span>
        <strong>{preview || initial ? 'Replace photo' : 'Upload a photo'}</strong>
        <small>JPG, PNG or WebP · 8 MB max</small>
      </span>
      <input
        type="file"
        name="photo"
        required={!initial}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const input = e.currentTarget
          const file = input.files?.[0]
          const tooLarge = file && file.size > 8 * 1024 ** 2
          input.setCustomValidity(tooLarge ? 'Please choose a photo under 8 MB.' : '')
          input.reportValidity()
          setPreview(file && !tooLarge ? URL.createObjectURL(file) : '')
        }}
      />
    </label>
  )
}

function ListingForm({
  item,
  isWorkshop,
  data,
  save,
}: {
  item?: Item
  isWorkshop: boolean
  data: Data
  save: Save
}) {
  const admin = data.user.role === 'admin'
  const workshop = item && 'startsAt' in item ? item : undefined
  const hasBookings =
    workshop && data.orders.some((o) => o.status === 'paid' && o.items.some((i) => i.id === workshop.id))
  const noun = isWorkshop ? 'workshop' : 'product'
  const categories = [
    ...new Set([
      'Ceramics',
      'Leather',
      'Furniture',
      'Jewelry',
      'Textiles',
      'Basketry',
      'Lighting',
      ...data.products.map((p) => p.category),
    ]),
  ].sort()
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const get = (key: string) => String(form.get(key) ?? '').trim()
    save(
      async () => {
        const details = isWorkshop
          ? { startsAt: workshopTime(get('startsAt')), location: get('location'), mapsUrl: get('mapsUrl') }
          : { category: get('category') }
        if ('startsAt' in details && details.startsAt && Date.parse(details.startsAt) <= Date.now()) {
          throw new Error('Choose a future workshop date.')
        }
        const file = form.get('photo')
        const image =
          file instanceof File && file.size
            ? (await request<{ image: string }>('images', 'POST', file)).image
            : item?.image
        const payload = {
          kind: noun,
          name: get('name'),
          description: get('description'),
          image,
          revision: item?.revision,
          price: Number(get('price')),
          stock: Number(get('stock')),
          ...(admin && !item && { storeId: get('storeId') }),
          ...details,
        }
        await request(item ? 'listings/' + item.id : 'listings', item ? 'PUT' : 'POST', payload)
      },
      admin ? 'Listing saved.' : 'Listing submitted for review.',
    )
  }
  return (
    <form className="dk-form" onSubmit={submit}>
      {admin && !item && (
        <label>
          Shop
          <select name="storeId" required defaultValue="">
            <option value="" disabled>
              Select a shop
            </option>
            {data.stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <Photo initial={item?.image} />
      <label>
        {isWorkshop ? 'Workshop title' : 'Product name'}
        <input name="name" required defaultValue={item?.name} minLength={2} maxLength={120} />
      </label>
      {!isWorkshop && (
        <label>
          Category
          <input
            name="category"
            required
            list="dk-categories"
            minLength={2}
            maxLength={60}
            placeholder="Choose or type a category"
            defaultValue={item && 'category' in item ? item.category : ''}
          />
          <datalist id="dk-categories">
            {categories.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </datalist>
        </label>
      )}
      <label>
        Description
        <textarea
          required
          name="description"
          rows={4}
          minLength={5}
          maxLength={2500}
          defaultValue={item?.description}
          placeholder={
            isWorkshop
              ? 'What will participants learn? Include duration and materials.'
              : 'Materials, size, technique and care instructions'
          }
        />
      </label>
      <div className="dk-split">
        <label>
          {isWorkshop ? 'Per person' : 'Price'} (EGP)
          <input
            name="price"
            type="number"
            required
            min={1}
            max={1000000}
            step={1}
            defaultValue={item?.price}
          />
        </label>
        <label>
          {isWorkshop ? 'Seats available' : 'Stock available'}
          <input name="stock" type="number" required min={0} max={10000} step={1} defaultValue={item?.stock} />
        </label>
      </div>
      {isWorkshop && (
        <>
          {hasBookings && (
            <p className="dk-hint">
              This workshop has paid bookings. Original times and addresses stay on existing receipts. Contact
              participants before changing the details.
            </p>
          )}
          <label>
            Start date and time in Cairo
            <input
              name="startsAt"
              type="datetime-local"
              required
              defaultValue={workshop && cairoInput(workshop.startsAt)}
              min={cairoInput(new Date().toISOString())}
            />
          </label>
          <label>
            Venue and address
            <input name="location" required minLength={2} maxLength={250} defaultValue={workshop?.location} />
          </label>
          <label>
            Google Maps link
            <input
              name="mapsUrl"
              required
              type="url"
              placeholder="https://maps.app.goo.gl/…"
              defaultValue={workshop?.mapsUrl}
            />
          </label>
        </>
      )}
      {!admin && (
        <p className="dk-hint">
          {item?.status === 'approved'
            ? 'Saving will hide this listing until we review your changes.'
            : 'We’ll review your listing before it goes live.'}
        </p>
      )}
      <button className="dk-btn">{admin ? 'Save ' + noun : 'Submit for review'}</button>
    </form>
  )
}

function ListingDetails({ item, data, edit, save }: { item: Item; data: Data; edit: () => void; save: Save }) {
  const shop = data.stores.find((s) => s.id === item.storeId)
  const admin = data.user.role === 'admin'
  const isWorkshop = 'startsAt' in item
  const sales = data.orders
    .filter((o) => o.status === 'paid')
    .flatMap((order) => order.items.filter((line) => line.id === item.id).map((line) => ({ order, line })))
  const sold = sales.reduce((sum, { line }) => sum + line.quantity, 0)
  const update = (status: ListingStatus) =>
    save(
      () => request('listings/' + item.id, 'PATCH', { status, revision: item.revision }),
      status === 'pending' ? 'Listing submitted for review.' : 'Listing ' + status + '.',
    )
  return (
    <div className="dk-detail">
      <img className="dk-hero" src={item.image} alt={item.name} />
      <div className="dk-pair">
        <span>{shop?.name}</span>
        <Status value={item.status} />
      </div>
      <h3>{item.name}</h3>
      <p className="dk-desc">{item.description}</p>
      <dl>
        <div>
          <dt>Price</dt>
          <dd>{money(item.price)}</dd>
        </div>
        <div>
          <dt>{isWorkshop ? 'Seats left' : 'In stock'}</dt>
          <dd>{item.stock}</dd>
        </div>
        <div>
          <dt>{isWorkshop ? 'Booked' : 'Sold'}</dt>
          <dd>{sold}</dd>
        </div>
        {isWorkshop ? (
          <>
            <div>
              <dt>Starts in Cairo</dt>
              <dd>{when(item.startsAt)}</dd>
            </div>
            <div>
              <dt>Venue</dt>
              <dd>
                <a href={item.mapsUrl} rel="noreferrer" target="_blank">
                  {item.location} <ExternalLink size={13} />
                </a>
              </dd>
            </div>
          </>
        ) : (
          <div>
            <dt>Category</dt>
            <dd>{item.category}</dd>
          </div>
        )}
      </dl>
      {isWorkshop && sold > 0 && (
        <details className="dk-bookings">
          <summary>Paid bookings ({sales.length})</summary>
          {sales.map(({ order, line }) => (
            <div key={order.id} className="dk-address">
              <div className="dk-pair">
                <strong>{order.customer.name}</strong>
                <span>
                  {line.quantity} {line.quantity === 1 ? 'seat' : 'seats'}
                </span>
              </div>
              <a href={'mailto:' + order.customer.email}>{order.customer.email}</a>
              <a href={'tel:' + order.customer.phone}>{order.customer.phone}</a>
              {line.startsAt && (
                <small>
                  {when(line.startsAt)} · {line.location}
                </small>
              )}
            </div>
          ))}
        </details>
      )}
      {shop && shop.status !== 'approved' && (
        <p className="dk-hint">This listing stays hidden until the shop is approved.</p>
      )}
      <div className="dk-actions">
        {admin && item.status !== 'approved' && (
          <button className="dk-btn" onClick={() => update('approved')}>
            <Check size={16} />
            Approve
          </button>
        )}
        {admin && ['pending', 'approved'].includes(item.status) && (
          <button className="dk-btn dk-danger" onClick={() => update('rejected')}>
            Reject
          </button>
        )}
        {!admin && ['rejected', 'archived'].includes(item.status) && (
          <button className="dk-btn" onClick={() => update('pending')}>
            Submit for review
          </button>
        )}
        <button className="dk-btn dk-outline" onClick={edit}>
          <Pencil size={15} />
          Edit
        </button>
        {item.status !== 'archived' && (
          <button className="dk-btn dk-outline" onClick={() => update('archived')}>
            <Archive size={15} />
            Archive
          </button>
        )}
      </div>
    </div>
  )
}

function StoreDetails({
  store,
  admin,
  save,
  editing,
  edit,
}: {
  store: ManagedStore
  admin: boolean
  save: Save
  editing: boolean
  edit: () => void
}) {
  const update = (status: StoreStatus) =>
    save(
      () => request('stores/' + store.id, 'PATCH', { status, revision: store.revision }),
      'Shop ' + status + '.',
    )
  if (editing)
    return (
      <form
        className="dk-form"
        onSubmit={(event) => {
          event.preventDefault()
          const payload = Object.fromEntries(new FormData(event.currentTarget))
          save(
            () => request('stores/' + store.id, 'PUT', { ...payload, revision: store.revision }),
            'Shop submitted for review.',
          )
        }}
      >
        <label>
          Shop name
          <input name="name" required defaultValue={store.name} minLength={2} maxLength={120} />
        </label>
        <label>
          City
          <input name="city" required defaultValue={store.city} minLength={2} maxLength={100} />
        </label>
        <label>
          About your craft
          <textarea
            name="description"
            rows={5}
            required
            defaultValue={store.description}
            minLength={5}
            maxLength={2500}
          />
        </label>
        <p className="dk-hint">Saving will hide your shop and listings until we review your changes.</p>
        <button className="dk-btn">Submit changes</button>
      </form>
    )
  return (
    <div className="dk-detail">
      <div className="dk-pair">
        <span>{store.city}</span>
        <Status value={store.status} />
      </div>
      <h3>{store.name}</h3>
      <p className="dk-desc">{store.description}</p>
      <a href={'mailto:' + store.email}>{store.email}</a>
      {admin ? (
        <>
          {store.status === 'approved' && (
            <p className="dk-hint">Suspending a shop hides it and all its listings.</p>
          )}
          <div className="dk-actions">
            {store.status !== 'approved' && (
              <button className="dk-btn" onClick={() => update('approved')}>
                Approve shop
              </button>
            )}
            {store.status !== 'suspended' && (
              <button className="dk-btn dk-danger" onClick={() => update('suspended')}>
                Suspend shop
              </button>
            )}
          </div>
        </>
      ) : (
        store.status !== 'suspended' && (
          <button className="dk-btn" onClick={edit}>
            Edit shop
          </button>
        )
      )}
    </div>
  )
}

function OrderDetails({ order, data, save }: { order: Order; data: Data; save: Save }) {
  const { customer } = order
  const canShip = order.items.some((item) => item.kind === 'product')
  return (
    <div className="dk-detail">
      <div className="dk-pair">
        <span>{when(order.createdAt)}</span>
        <Status value={order.status} />
      </div>
      <p className="dk-desc">
        #{order.id} · {order.mode === 'demo' ? 'Demo' : 'Paymob'}
      </p>
      {data.user.role === 'admin' && order.mode === 'paymob' && (
        <>
          {order.status === 'review' && (
            <p className="dk-hint">Check the payment in Paymob before fulfilling this order.</p>
          )}
          <dl>
            {order.paymobOrderId && (
              <div>
                <dt>Paymob order</dt>
                <dd>{order.paymobOrderId}</dd>
              </div>
            )}
            {order.transactionId && (
              <div>
                <dt>Transaction</dt>
                <dd>{order.transactionId}</dd>
              </div>
            )}
          </dl>
        </>
      )}
      <h3>{customer.name}</h3>
      <div className="dk-address">
        <a href={'mailto:' + customer.email}>{customer.email}</a>
        <a href={'tel:' + customer.phone}>{customer.phone}</a>
        {canShip && (
          <p>
            {customer.address}, {customer.city}
          </p>
        )}
      </div>
      {order.items.map((item) => {
        const shop = data.stores.find((s) => s.id === item.storeId)
        const startsAt = item.startsAt ?? data.workshops.find((w) => w.id === item.id)?.startsAt
        const ship = item.kind === 'product' && item.fulfillment === 'processing'
        const target = ship ? 'shipped' : 'completed'
        return (
          <section key={item.id} className="dk-order-line">
            <div className="dk-object">
              <img src={item.image} alt="" />
              <div>
                <strong>{item.name}</strong>
                <small>
                  {item.quantity} × {money(item.price)} · {shop?.name}
                </small>
                {startsAt && (
                  <small>
                    {when(startsAt)} · {item.location}
                  </small>
                )}
              </div>
            </div>
            {order.status === 'paid' && (
              <div className="dk-pair">
                <Status value={item.fulfillment} />
                {item.fulfillment !== 'completed' && (
                  <button
                    className="dk-btn dk-outline"
                    onClick={() =>
                      save(
                        () =>
                          request('orders/' + order.id + '/items/' + item.id, 'PATCH', { fulfillment: target }),
                        'Order item updated.',
                      )
                    }
                  >
                    Mark {ship ? 'shipped' : 'completed'}
                  </button>
                )}
              </div>
            )}
          </section>
        )
      })}
      <div className="dk-pair">
        <strong>Total</strong>
        <strong>{money(order.total)}</strong>
      </div>
    </div>
  )
}

export default function Editor({ data, selection, close, saved }: EditorProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const [editing, setEditing] = useState(!selection.id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { kind, id } = selection
  const store = data.stores.find((s) => s.id === id)
  const order = data.orders.find((o) => o.id === id)
  const item = (kind === 'product' ? data.products : data.workshops).find((l) => l.id === id)
  const noun = kind === 'store' ? 'shop' : kind
  const edit = () => {
    setEditing(true)
    setError('')
    ref.current?.scrollTo(0, 0)
  }
  const save: Save = async (work, success) => {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      await work()
      await saved(success)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby="dk-title"
      className="dk-dialog"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy && !editing) close()
      }}
    >
      <div className="dk-dialog-inner">
        <div className="dk-pair dk-dialog-heading">
          <h2 id="dk-title">{editing ? (id ? 'Edit ' : 'New ') + noun : noun + ' details'}</h2>
          <button className="dk-icon" disabled={busy} aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        <fieldset disabled={busy}>
          {kind === 'order' && order && <OrderDetails order={order} data={data} save={save} />}
          {kind === 'store' && store && (
            <StoreDetails
              store={store}
              admin={data.user.role === 'admin'}
              save={save}
              editing={editing}
              edit={edit}
            />
          )}
          {(kind === 'product' || kind === 'workshop') &&
            (editing ? (
              <ListingForm item={item} isWorkshop={kind === 'workshop'} data={data} save={save} />
            ) : (
              item && <ListingDetails item={item} data={data} edit={edit} save={save} />
            ))}
        </fieldset>
        {busy && (
          <p role="status" className="dk-notice">
            <LoaderCircle className="dk-spin" size={16} /> Saving…
          </p>
        )}
        {error && (
          <p role="alert" className="dk-notice dk-error">
            {error}
          </p>
        )}
      </div>
    </dialog>
  )
}
