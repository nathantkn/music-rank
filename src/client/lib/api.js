// Query definitions live here so two views asking for the same endpoint share a
// cache entry rather than each fetching their own copy — /api/stats is read by
// both the home hero and the cycles archive.

import { DATABASE_UNAVAILABLE } from '../../shared/apiErrors.js'
import { markConnectionDown } from './connection.js'
import { getAdminPassword, lock, requestUnlock } from './admin.js'

// Every failure that leaves this module is one of these, so a caller can ask
// what kind of failure it was instead of pattern-matching a message string.
export class ApiError extends Error {
  constructor(message, { status = 0, code = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

// Turns a non-ok response into an ApiError, reading the server's { error, code }
// body when there is one. A paused Supabase project answers every endpoint the
// same way, so this is the one place that has to recognise it.
async function toApiError(url, res) {
  let body = null
  try {
    body = await res.json()
  } catch {
    // An error page from a proxy, or an empty body. Status is enough.
  }
  return new ApiError(body?.error ?? `${url} failed: HTTP ${res.status}`, {
    status: res.status,
    code: body?.code ?? null,
  })
}

const UNREACHABLE_STATUSES = new Set([502, 503, 504])

// Writes carry the admin password. When one is refused, the unlock dialog
// opens and the write is retried once someone gets in, so views never have to
// know about the password: a refused save asks, retries, and hands back the
// retried response.
const MAX_UNLOCK_ATTEMPTS = 3

function isWrite(options) {
  const method = (options?.method ?? 'GET').toUpperCase()
  return method !== 'GET' && method !== 'HEAD'
}

function withPassword(options, password) {
  const headers = new Headers(options?.headers)
  if (password) headers.set('Authorization', `Bearer ${password}`)
  return { ...options, headers }
}

// Drop-in for fetch that adds the admin password to writes and notices an
// unreachable database on the way past. It still hands back the raw Response,
// so the views that do their own res.ok / status checks keep working as
// written. If the user dismisses the unlock dialog, they get the 401 like any
// other failed request.
export async function apiFetch(url, options) {
  if (!isWrite(options)) return send(url, options)

  for (let attempt = 1; ; attempt++) {
    const password = getAdminPassword()
    const res = await send(url, withPassword(options, password))
    if (res.status !== 401 || attempt > MAX_UNLOCK_ATTEMPTS) return res

    // Saves can run in parallel. If another one unlocked while this request
    // was in flight, retry with the new password instead of asking again.
    if (getAdminPassword() !== password) continue

    const unlocked = await requestUnlock(password ? 'rejected' : 'required')
    if (!unlocked) {
      // A stored password the server refused is stale; drop it so the edit
      // controls hide rather than offering saves that can't succeed.
      if (password && getAdminPassword() === password) lock()
      return res
    }
  }
}

async function send(url, options) {
  let res
  try {
    res = await fetch(url, options)
  } catch (err) {
    // fetch only rejects when the request never got an answer — offline, DNS,
    // or the server itself being down. From the user's side that's the same
    // "can't reach the data" situation as a sleeping database, so it gets the
    // same treatment.
    markConnectionDown()
    throw new ApiError(err.message || 'Network request failed', {
      status: 0,
      code: DATABASE_UNAVAILABLE,
    })
  }

  // 502/503/504 all mean "nothing served this, try later" rather than "your
  // request was wrong" — our own handler's DATABASE_UNAVAILABLE arrives as a
  // 503, and a container that failed to start comes back as a 502 or 504 from
  // the load balancer with an HTML body and no code to read. 500 is left out
  // on purpose: that's a bug in a handler, and one broken endpoint shouldn't
  // black out the whole app.
  if (UNREACHABLE_STATUSES.has(res.status)) markConnectionDown()

  return res
}

// `notFound` names the value a 404 should resolve to for endpoints where "there
// isn't one" is an answer rather than a failure; leave it off and a 404 throws.
async function getJson(url, { notFound } = {}) {
  const res = await apiFetch(url)
  if (res.status === 404 && notFound !== undefined) return notFound
  if (!res.ok) throw await toApiError(url, res)
  return res.json()
}

// True when a failure means "the data is unreachable right now" rather than
// "this particular request was wrong".
export function isConnectionError(error) {
  return error?.code === DATABASE_UNAVAILABLE
}

// A bare reachability check with no caching, used by the error screen's retry.
// Deliberately not routed through apiFetch — a failed probe shouldn't re-arm
// the state the probe exists to clear.
export async function checkHealth() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' })
    return res.ok
  } catch {
    return false
  }
}

export const cyclesQuery = () => ({
  queryKey: ['cycles'],
  queryFn: () => getJson('/api/cycles'),
})

export const statsQuery = () => ({
  queryKey: ['stats'],
  // Nothing computed yet is an empty archive, not a failure.
  queryFn: () => getJson('/api/stats', { notFound: [] }),
})

export const artistsQuery = () => ({
  queryKey: ['artists'],
  queryFn: () => getJson('/api/artists'),
})

// Parked until the route param has been read, same as the per-cycle queries.
//
// An id that isn't an artist comes back as null rather than an error, the same
// way /api/stats treats its 404 as an empty archive. It's a definitive answer,
// not a failure — routing it through the error path would put the "no such
// artist" screen behind a retry that a paused or slow network can hold up.
export const artistQuery = (artistId) => ({
  queryKey: ['artist', artistId],
  queryFn: () => getJson(`/api/artists/${artistId}`, { notFound: null }),
  enabled: artistId != null,
})

// Both walls come from one query: { sweep, completed }.
export const bigThreeQuery = () => ({
  queryKey: ['achievements', 'big-three'],
  queryFn: () => getJson('/api/achievements/big-three'),
})

// One entry per board, keyed by metric. The Records page mounts nine of these
// at once, so they cache and expire independently — and the collapsed preview
// and the expanded table read the same entry rather than fetching twice.
export const leaderboardQuery = (metric) => ({
  queryKey: ['leaderboards', metric],
  queryFn: () => getJson(`/api/leaderboards/${metric}`),
})

// Both of the per-cycle queries stay parked until a cycle id is known, so the
// caller can declare them unconditionally and let the hook handle the gate.
export const nominationsQuery = (cycleId) => ({
  queryKey: ['nominations', cycleId],
  queryFn: () => getJson(`/api/cycles/${cycleId}/nominations`),
  enabled: cycleId != null,
})

export const highlightsQuery = (cycleId) => ({
  queryKey: ['highlights', cycleId],
  queryFn: () => getJson(`/api/cycles/${cycleId}/highlights`),
  enabled: cycleId != null,
})

// A year-end edition. A year with no edition resolves to null rather than an
// error, the same "definitive no" treatment as a missing artist.
export const wrappedQuery = (year) => ({
  queryKey: ['wrapped', year],
  queryFn: () => getJson(`/api/wrapped/${year}`, { notFound: null }),
  // The year is closed history once it's computed; no need to refetch on focus.
  staleTime: 5 * 60 * 1000,
})

// Every edition as a gallery card, newest first.
export const wrappedEditionsQuery = () => ({
  queryKey: ['wrapped'],
  queryFn: () => getJson('/api/wrapped'),
  staleTime: 5 * 60 * 1000,
})
