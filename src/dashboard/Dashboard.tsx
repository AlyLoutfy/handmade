import { useEffect, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import type { Catalog, Dashboard as Data } from '../../shared/types'
import Access, { type Entry } from './Access'
import Workspace from './Workspace'
import { ApiError, message, request } from './helpers'
import './dashboard.css'

export default function Dashboard({ mode, onExit }: Entry) {
  const [loading, setLoading] = useState(true)
  const [demo, setDemo] = useState(false)
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const current = await request<Data>('dashboard')
        if (active) setData(current)
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          const catalog = await request<Catalog>('catalog').catch(() => null)
          if (active) setDemo(Boolean(catalog?.demo))
        } else if (active) setError(message(err))
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  async function signOut() {
    try {
      await request('logout', 'POST', {})
      setError('')
      setDemo(Boolean(data?.demo))
      setData(null)
    } catch (err) {
      setError(message(err))
    }
  }

  return (
    <div className="dash">
      {loading ? (
        <div className="dk-center" role="status">
          <LoaderCircle size={28} className="dk-spin" />
          Opening Kenzi…
        </div>
      ) : error ? (
        <div className="dk-center">
          <p role="alert" className="dk-error">
            {error}
          </p>
          <button className="dk-btn" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button className="dk-link" onClick={onExit}>
            Back to marketplace
          </button>
        </div>
      ) : !data ? (
        <Access mode={mode} onExit={onExit} demo={demo} finish={setData} />
      ) : data.user.role !== mode ? (
        <div className="dk-center">
          <h1>Switch accounts</h1>
          <p>
            You’re signed in as {data.user.email}. Sign out to access the {mode} workspace.
          </p>
          <button className="dk-btn" onClick={signOut}>
            Sign out
          </button>
          <a className="dk-link" href={'/' + data.user.role}>
            Open your {data.user.role} workspace
          </a>
          <button className="dk-link" onClick={onExit}>
            Back to marketplace
          </button>
        </div>
      ) : (
        <Workspace data={data} setData={setData} onExit={onExit} signOut={signOut} />
      )}
    </div>
  )
}
