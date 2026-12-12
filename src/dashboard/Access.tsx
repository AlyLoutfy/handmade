import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import type { Dashboard as Data } from '../../shared/types'
import { message, request } from './helpers'

export type Entry = { mode: 'admin' | 'seller'; onExit: () => void }

type AccessProps = Entry & {
  demo: boolean
  finish: (workspace: Data) => void
}

export default function Access({ mode, onExit, demo, finish }: AccessProps) {
  const admin = mode === 'admin'
  const [register, setRegister] = useState(
    () => !admin && new URLSearchParams(location.search).get('signup') === '1',
  )
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function authenticate(details: object, signup = false) {
    setBusy(true)
    setError('')
    try {
      await request(signup ? 'signup' : 'login', 'POST', details)
      finish(await request<Data>('dashboard'))
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void authenticate(Object.fromEntries(new FormData(event.currentTarget)), register)
  }

  function toggleForm() {
    setRegister(!register)
    setError('')
    setShowPassword(false)
  }

  return (
    <div className="dk-access">
      <aside className="dk-cover">
        <div className="dk-brand">Kenzi</div>
        <div className="dk-cover-copy">
          <p className="dk-label">{admin ? 'Platform administration' : 'Maker workspace'}</p>
          <h2>{admin ? 'Behind the marketplace.' : 'Your shop, from the studio to the doorstep.'}</h2>
        </div>
      </aside>
      <div className="dk-entry">
        <button className="dk-link" onClick={onExit}>
          <ArrowLeft size={17} />
          Back to marketplace
        </button>
        <div className="dk-login">
          <p className="dk-label">{admin ? 'Kenzi · Administration' : 'Kenzi · Makers'}</p>
          <h1>{register ? 'Open a shop' : admin ? 'Admin sign in' : 'Seller sign in'}</h1>
          <p className="dk-muted">
            {register
              ? 'Tell us a little about your craft. We’ll review your shop before it goes live.'
              : admin
                ? 'Review submissions and manage marketplace orders.'
                : 'Manage your products, orders and workshops.'}
          </p>
          <form className="dk-form" key={String(register)} onSubmit={submit}>
            {register && (
              <label>
                Your full name
                <input required name="name" autoComplete="name" minLength={2} maxLength={120} />
              </label>
            )}
            <label>
              Email
              <input required type="email" name="email" maxLength={254} autoComplete="email" />
            </label>
            <label>
              Password
              <span className="dk-pass">
                <input
                  required
                  name="password"
                  placeholder={register ? 'At least 10 characters' : ''}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={register ? 'new-password' : 'current-password'}
                  minLength={register ? 10 : 1}
                  maxLength={128}
                />
                <button
                  type="button"
                  className="dk-icon"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {register && (
              <>
                <div className="dk-split">
                  <label>
                    Shop name
                    <input
                      required
                      name="storeName"
                      autoComplete="organization"
                      minLength={2}
                      maxLength={120}
                    />
                  </label>
                  <label>
                    City
                    <input required name="city" autoComplete="address-level2" minLength={2} maxLength={100} />
                  </label>
                </div>
                <label>
                  About your craft
                  <textarea
                    required
                    name="description"
                    rows={3}
                    minLength={5}
                    maxLength={2500}
                    placeholder="What do you make and how?"
                  />
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="dk-error">
                {error}
              </p>
            )}
            <button className="dk-btn" disabled={busy}>
              {register ? 'Apply to sell' : 'Sign in'}
              {busy ? <LoaderCircle className="dk-spin" size={17} /> : <ArrowRight size={17} />}
            </button>
          </form>
          {!admin && (
            <p className="dk-switch">
              {register ? 'Already a seller?' : 'New to Kenzi?'}{' '}
              <button className="dk-link" disabled={busy} onClick={toggleForm}>
                {register ? 'Sign in' : 'Open a shop'}
              </button>
            </p>
          )}
          {demo && !register && (
            <div className="dk-demo">
              <button
                type="button"
                className="dk-btn dk-outline"
                disabled={busy}
                onClick={() =>
                  authenticate({
                    email: admin ? 'owner@demo.test' : 'maker@demo.test',
                    password: 'handmade-demo',
                  })
                }
              >
                Explore {admin ? 'admin' : 'seller'} demo <ArrowRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
