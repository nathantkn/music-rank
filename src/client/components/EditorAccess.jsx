import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  subscribeToAdmin,
  isAdmin,
  getUnlockDialog,
  submitPassword,
  cancelUnlock,
  requestUnlock,
} from '../lib/admin'
import '../styles/EditorAccess.css'

/** True when this browser holds the editor password. Drives which controls show. */
export function useIsAdmin() {
  return useSyncExternalStore(subscribeToAdmin, isAdmin, () => false)
}

const COPY = {
  manual: {
    title: 'Editor login',
    body: 'Enter the editor password to create cycles, nominate tracks and edit rankings on this device.',
  },
  required: {
    title: 'Password needed',
    body: 'Saving changes needs the editor password. Enter it and your change will go through.',
  },
  rejected: {
    title: 'Password changed',
    body: 'The saved password is no longer accepted. Enter the current one and your change will go through.',
  },
}

const ERRORS = {
  wrong: 'That password isn’t right.',
  unreachable: 'Couldn’t reach the server. Try again in a moment.',
}

function UnlockForm({ reason }) {
  const dialogRef = useRef(null)
  const [value, setValue] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState(null)
  const copy = COPY[reason] ?? COPY.manual

  // showModal gives focus trapping, Escape and the top layer for free.
  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    return () => dialog.close()
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    if (!value || checking) return
    setChecking(true)
    setError(null)
    const result = await submitPassword(value)
    // On success the store closes the dialog and this component unmounts.
    if (result !== 'ok') {
      setChecking(false)
      setError(ERRORS[result])
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="unlock-dialog"
      aria-labelledby="unlock-title"
      // Escape fires `cancel`; let the store close it so whoever is waiting
      // on the dialog hears about it.
      onCancel={(e) => {
        e.preventDefault()
        cancelUnlock()
      }}
      // A click on the backdrop lands on the <dialog> itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) cancelUnlock()
      }}
    >
      <form className="unlock-card" onSubmit={submit}>
        <div className="unlock-icon" aria-hidden="true">
          <LockIcon />
        </div>
        <h2 id="unlock-title" className="unlock-title">{copy.title}</h2>
        <p className="unlock-body">{copy.body}</p>

        <label className="unlock-label" htmlFor="unlock-password">Password</label>
        <input
          id="unlock-password"
          className={`unlock-input ${error ? 'has-error' : ''}`}
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => {
            setValue(e.target.value)
            setError(null)
          }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'unlock-error' : undefined}
          autoFocus
        />
        <p id="unlock-error" className="unlock-error" role="alert">{error ?? ''}</p>

        <div className="unlock-actions">
          <button type="button" className="btn-ghost" onClick={cancelUnlock}>
            Cancel
          </button>
          <button type="submit" className="btn-accent" disabled={!value || checking}>
            {checking ? 'Checking…' : 'Unlock'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

/** Mounted once at the root; renders whenever something asks to unlock. */
export function UnlockDialog() {
  const dialog = useSyncExternalStore(subscribeToAdmin, getUnlockDialog, () => null)
  if (!dialog) return null
  // Keyed per request so a second opening starts with a clean form.
  return <UnlockForm key={dialog.id} reason={dialog.reason} />
}

/** Wraps a page that only makes sense for editors (Nominate, Edit rankings). */
export function EditorOnly({ children }) {
  const admin = useIsAdmin()
  if (admin) return children

  return (
    <section className="editor-gate">
      <div className="unlock-icon" aria-hidden="true">
        <LockIcon />
      </div>
      <h1 className="editor-gate-title">Editors only</h1>
      <p className="editor-gate-body">
        This page changes the charts, so it needs the editor password.
      </p>
      <button className="btn-accent" onClick={() => requestUnlock('manual')}>
        Unlock editing
      </button>
    </section>
  )
}

export function LockIcon({ open = false }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d={open ? 'M8 11V7a4 4 0 0 1 7.5-2' : 'M8 11V7a4 4 0 0 1 8 0v4'} />
    </svg>
  )
}
