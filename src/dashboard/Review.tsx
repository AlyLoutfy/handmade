import { useState } from 'react'
import { Check, ExternalLink, ImageIcon, MessageSquare, Search, TriangleAlert } from 'lucide-react'
import type { Dashboard, ManagedProduct, ManagedWorkshop, PhotoComment, PhotoReview } from '../../shared/types'
import { request, when } from './helpers'
import type { Show } from './Records'
import './review.css'

type Item = ManagedProduct | ManagedWorkshop
type Save = (work: () => Promise<unknown>, success: string) => void

function photoLabel(status: PhotoReview['status']) {
  return status === 'pending' ? 'Awaiting review' : status === 'rejected' ? 'Changes requested' : 'Approved'
}

export function needsPhotoReview(item: Item) {
  return item.photo.status === 'pending' && item.status === 'pending'
}

export function hasPhotoFeedback(item: Item) {
  return (
    item.status !== 'archived' &&
    (item.photo.status === 'rejected' ||
      item.photo.comments.some((note) => note.image === item.image && note.message.trim().length > 0))
  )
}

function Badge({ photo }: { photo: PhotoReview }) {
  return <span className={'dk-status dk-photo-badge dk-' + photo.status}>{photoLabel(photo.status)}</span>
}

export function PhotoPreview({ item }: { item: Item }) {
  const { metadata } = item.photo
  return (
    <section className="dk-proof" aria-label="Listing photo">
      <a className="dk-proof-image" href={item.image} target="_blank" rel="noreferrer">
        <img className="dk-hero" src={item.image} alt={item.name} />
        <span>
          View full size <ExternalLink size={14} />
        </span>
      </a>
      <div className="dk-pair">
        <strong>Photo review</strong>
        <Badge photo={item.photo} />
      </div>
      {!metadata && item.photo.status !== 'approved' && (
        <p className="dk-hint">This photo predates the quality checks. Upload a new version before approval.</p>
      )}
      {metadata && (
        <>
          <small>
            {metadata.width} × {metadata.height} px · {Math.ceil(metadata.bytes / 1024).toLocaleString('en')}{' '}
            KiB · WebP
          </small>
          {metadata.warnings.length > 0 && (
            <div className="dk-hint dk-quality">
              <strong>
                <TriangleAlert size={15} />
                Check this photo
              </strong>
              {metadata.warnings.map((warning) => (
                <p key={warning}>{warning}</p>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function Note({ note, current }: { note: PhotoComment; current: boolean }) {
  const heading =
    note.action === 'approved'
      ? 'Photo approved'
      : note.action === 'rejected'
        ? 'New photo requested'
        : 'Admin comment'
  return (
    <div className="dk-note">
      <a
        href={note.image}
        target="_blank"
        rel="noreferrer"
        aria-label={current ? 'View this photo' : 'View previous photo'}
      >
        <img src={note.image} loading="lazy" alt="" />
      </a>
      <div>
        <strong>{heading}</strong>
        <small>
          {when(note.createdAt)}
          {!current && ' · Previous photo'}
        </small>
        {note.message && <p>{note.message}</p>}
      </div>
    </div>
  )
}

export function PhotoHistory({ item, editing }: { item: Item; editing?: boolean }) {
  const [latest, ...rest] = item.photo.comments
  if (
    !latest ||
    (editing && item.photo.status === 'approved' && latest.action === 'approved' && !latest.message)
  )
    return null
  return (
    <section className="dk-history" aria-label="Photo feedback">
      <Note note={latest} current={latest.image === item.image} />
      {rest.length > 0 && (
        <details>
          <summary>Earlier reviews ({rest.length})</summary>
          {rest.map((note) => (
            <Note key={note.id} note={note} current={note.image === item.image} />
          ))}
        </details>
      )}
    </section>
  )
}

export function ReviewActions({ item, save }: { item: Item; save: Save }) {
  const [text, setText] = useState('')
  const [approved, setApproved] = useState(false)
  const { revision } = item
  const comment = text.trim()
  const path = 'listings/' + item.id
  const needsPhoto = item.photo.status !== 'approved'
  const allowApproval = needsPhoto ? Boolean(item.photo.metadata) : item.status !== 'approved'
  function send(action: 'approve' | 'rejectPhoto' | 'comment' | 'rejectListing') {
    const note = comment || undefined
    if (action === 'comment') {
      return save(
        () => request(path + '/comments', 'POST', { revision, comment }),
        'Comment sent to the seller.',
      )
    }
    const approving = action === 'approve'
    const rejectPhoto = action === 'rejectPhoto'
    save(
      () =>
        request(path, 'PATCH', {
          revision,
          comment: note,
          status: approving ? 'approved' : 'rejected',
          photoApproved: (approving && needsPhoto && approved) || undefined,
          photoRejected: rejectPhoto || undefined,
        }),
      approving ? 'Listing approved.' : rejectPhoto ? 'Photo changes requested.' : 'Listing rejected.',
    )
  }
  return (
    <section className="dk-review-box" aria-label="Review this listing">
      {needsPhoto && allowApproval && (
        <div className="dk-checklist">
          <strong>Photo standards</strong>
          <ul>
            <li>Clear focus and even lighting show the details.</li>
            <li>The background is clean and the subject is easy to see.</li>
            <li>Colours and materials look accurate. No watermarks or added text.</li>
          </ul>
          <label>
            <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.currentTarget.checked)} />
            <span>I approve this photo</span>
          </label>
        </div>
      )}
      <div className="dk-comment">
        <label htmlFor="dk-feedback">Comment on this photo</label>
        <textarea
          id="dk-feedback"
          rows={3}
          maxLength={1500}
          value={text}
          placeholder="Tell the seller what works or what to change."
          onChange={(e) => setText(e.currentTarget.value)}
        />
        <small>Include a comment to request a new photo. The seller can read it in their dashboard.</small>
        <button className="dk-link" disabled={!comment} onClick={() => send('comment')}>
          <MessageSquare size={15} />
          Send comment only
        </button>
      </div>
      <div className="dk-actions">
        {allowApproval && (
          <button className="dk-btn" disabled={needsPhoto && !approved} onClick={() => send('approve')}>
            <Check size={15} />
            Approve listing
          </button>
        )}
        {item.photo.status !== 'rejected' && (
          <button
            className="dk-btn dk-danger"
            disabled={!comment || approved}
            onClick={() => send('rejectPhoto')}
          >
            Request new photo
          </button>
        )}
      </div>
      {['pending', 'approved'].includes(item.status) && (
        <button className="dk-link dk-reject" onClick={() => send('rejectListing')}>
          Reject listing only
        </button>
      )}
    </section>
  )
}

export function PhotoQueue({ data, show, initial }: { data: Dashboard; show: Show; initial: string }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState(initial)
  const shops = new Map(data.stores.map((store) => [store.id, store.name]))
  const records = [...data.products, ...data.workshops]
  const query = search.trim().toLowerCase()
  const rows = records
    .filter((item) => {
      if (!item.name.toLowerCase().includes(query) && !shops.get(item.storeId)?.toLowerCase().includes(query))
        return false
      if (filter === 'archived') return item.status === 'archived'
      if (item.status === 'archived') return false
      if (filter === 'feedback') return hasPhotoFeedback(item)
      if (filter === 'pending') return needsPhotoReview(item)
      return !filter || item.photo.status === filter
    })
    .sort((a, b) => Number(needsPhotoReview(b)) - Number(needsPhotoReview(a)))
  return (
    <section className="dk-photo-queue">
      <div className="dk-tools">
        <label className="dk-search">
          <Search size={16} />
          <input
            type="search"
            aria-label="Search photos"
            placeholder="Search by listing or shop"
            value={search}
            onChange={(e) => setSearch(e.currentTarget.value)}
          />
        </label>
        <select aria-label="Filter photos" value={filter} onChange={(e) => setFilter(e.currentTarget.value)}>
          <option value="">All active photos</option>
          <option value="pending">Awaiting review</option>
          <option value="rejected">Changes requested</option>
          <option value="feedback">With feedback</option>
          <option value="approved">Approved</option>
          <option value="archived">Archived listings</option>
        </select>
      </div>
      <div className="dk-photo-list">
        {rows.map((item) => {
          const { photo } = item
          const product = 'category' in item
          const notes = photo.comments.filter((comment) => comment.message)
          return (
            <button
              key={item.id}
              className="dk-panel dk-tile"
              onClick={() => show({ kind: product ? 'product' : 'workshop', id: item.id })}
            >
              <img src={item.image} alt="" loading="lazy" />
              <span className="dk-tile-body">
                <small>
                  {product ? item.category : 'Workshop'} · {shops.get(item.storeId)}
                </small>
                <strong>{item.name}</strong>
                <span className="dk-pair">
                  <Badge photo={photo} />
                  {!!notes.length && (
                    <span className="dk-tile-notes">
                      <MessageSquare size={15} />
                      {notes.length}
                    </span>
                  )}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {!rows.length && (
        <div className="dk-panel dk-empty">
          <ImageIcon size={26} />
          <h2>{filter || search ? 'No matching photos' : 'No photos yet'}</h2>
          {filter || search ? (
            <button
              className="dk-link"
              onClick={() => {
                setSearch('')
                setFilter('')
              }}
            >
              Show all active photos
            </button>
          ) : (
            <p className="dk-muted">Product and workshop photos will appear here.</p>
          )}
        </div>
      )}
    </section>
  )
}
