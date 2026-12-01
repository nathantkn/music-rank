// Editor access: whether this browser holds the admin password, and the unlock
// dialog that asks for it.
//
// Same shape as connection.js — a tiny store that components read through
// useSyncExternalStore. Anyone can read the site; the password only unlocks the
// controls that change it. Hiding those controls is cosmetic, the server is
// what actually refuses a write without the password.

const PASSWORD_KEY = 'music-rank:admin-password'

const listeners = new Set()

function readStored() {
  try {
    return localStorage.getItem(PASSWORD_KEY)
  } catch {
    return null
  }
}

let password = readStored()

// What the unlock dialog is showing, or null when it's closed. `reason` picks
// the explanation; `settle` answers whoever opened it.
let dialog = null

function notify() {
  listeners.forEach(listener => listener())
}

export function subscribeToAdmin(onChange) {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
}

// Plain values only: useSyncExternalStore compares snapshots by identity.
export function isAdmin() {
  return password != null
}

export function getAdminPassword() {
  return password
}

export function getUnlockDialog() {
  return dialog
}

function store(next) {
  password = next
  try {
    if (next) localStorage.setItem(PASSWORD_KEY, next)
    else localStorage.removeItem(PASSWORD_KEY)
  } catch {
    // Private mode or storage disabled: it lasts until the tab closes.
  }
  notify()
}

export function lock() {
  store(null)
}

// Asks the server whether a password is right. Resolves to 'ok', 'wrong' or
// 'unreachable' so the dialog can tell a typo from a server that's down.
// Deliberately plain fetch rather than apiFetch: a failed check shouldn't flip
// the whole app onto the connection-error screen.
async function checkPassword(candidate) {
  try {
    const res = await fetch('/api/auth/check', {
      method: 'POST',
      headers: { Authorization: `Bearer ${candidate}` },
    })
    if (res.ok) return 'ok'
    if (res.status === 401) return 'wrong'
    return 'unreachable'
  } catch {
    return 'unreachable'
  }
}

// Called by the dialog. Only a password the server accepted gets stored.
export async function submitPassword(candidate) {
  const result = await checkPassword(candidate)
  if (result === 'ok') {
    store(candidate)
    closeDialog(true)
  }
  return result
}

function closeDialog(unlocked) {
  const settle = dialog?.settle
  dialog = null
  notify()
  settle?.(unlocked)
}

export function cancelUnlock() {
  closeDialog(false)
}

// Opens the unlock dialog and resolves to whether the user got in. Saves that
// run in parallel and are all refused share the one dialog rather than
// stacking a prompt each.
//
// reason: 'manual'   — they asked to unlock (header button, locked page)
//         'required' — a save was refused and no password was held
//         'rejected' — a save was refused with the stored password, which
//                      means it's been changed on the server
let pending = null
let nextDialogId = 0
export function requestUnlock(reason = 'manual') {
  if (pending) return pending
  pending = new Promise(resolve => {
    dialog = {
      id: nextDialogId++,
      reason,
      settle: (unlocked) => {
        pending = null
        resolve(unlocked)
      },
    }
    notify()
  })
  return pending
}

// A password that has since been changed on the server would otherwise keep
// the edit controls showing until the first save bounced. Checked once at
// startup; only a definite "wrong" locks, so a server that's still waking up
// doesn't sign anyone out.
export async function revalidateStoredPassword() {
  if (!password) return
  const checked = password
  if (await checkPassword(checked) === 'wrong' && password === checked) lock()
}
