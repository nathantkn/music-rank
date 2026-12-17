import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import '../styles/Header.css'
import { useIsAdmin, LockIcon } from './EditorAccess'
import { lock, requestUnlock, revalidateStoredPassword } from '../lib/admin'

const NAV_ITEMS = [
  { to: '/', label: 'Home' },
  { to: '/cycles', label: 'Cycles' },
  { to: '/nominate', label: 'Nominate', editorOnly: true },
  { to: '/artists', label: 'Artists' },
  { to: '/stats', label: 'Records' },
  { to: '/wrapped', label: 'Wrapped', special: true },
]

// Cycles stays highlighted on the two drill-in routes (/cycles/:id and
// /cycles/:id/edit), and Artists on /artists/:id.
function isActive(to, pathname) {
  if (to === '/') return pathname === '/'
  return pathname === to || pathname.startsWith(`${to}/`)
}

export default function Header() {
  const { pathname } = useLocation()
  const admin = useIsAdmin()
  const [menuOpen, setMenuOpen] = useState(false)
  const headerRef = useRef(null)

  // Close the mobile menu whenever the route changes.
  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  // While open, close on Escape or a tap outside the header.
  useEffect(() => {
    if (!menuOpen) return
    const onKey = e => { if (e.key === 'Escape') setMenuOpen(false) }
    const onPointer = e => {
      if (headerRef.current && !headerRef.current.contains(e.target)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [menuOpen])

  // The header is on every page, so it's the one place to catch a stored
  // password that's been changed on the server since it was saved.
  useEffect(() => {
    revalidateStoredPassword()
  }, [])

  return (
    <header className={`site-header ${menuOpen ? 'menu-open' : ''}`} ref={headerRef}>
      <Link to="/" className="site-brand">
        <span className="site-brand-dot" />
        <span className="site-brand-name">CycleBoard</span>
      </Link>
      <div className="site-header-right">
        <nav id="site-nav" className="site-nav">
          {NAV_ITEMS.filter(item => admin || !item.editorOnly).map(({ to, label, special }) => (
            <Link
              key={to}
              to={to}
              className={`site-nav-link ${special ? 'site-nav-link--wrapped' : ''} ${isActive(to, pathname) ? 'active' : ''}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        <button
          className={`editor-toggle ${admin ? 'unlocked' : ''}`}
          onClick={() => (admin ? lock() : requestUnlock('manual'))}
          title={admin ? 'Editing is unlocked on this device. Click to lock.' : 'Log in to edit'}
          aria-label={admin ? 'Lock editing' : 'Editor login'}
        >
          <LockIcon open={admin} />
          <span className="editor-toggle-label">{admin ? 'Lock' : 'Editor login'}</span>
        </button>
        <button
          className="site-menu-toggle"
          onClick={() => setMenuOpen(open => !open)}
          aria-expanded={menuOpen}
          aria-controls="site-nav"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        >
          <span className="site-menu-icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>
      </div>
    </header>
  )
}
