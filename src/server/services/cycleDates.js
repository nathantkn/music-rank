import db from '../db.js';

// Cycles don't record when they ran, so the Wrapped seasons work from an
// estimate. Three sources, in order of trust:
//
//   1. HINTS — dates read off a cycle's name or a release it was named after.
//      Always kept. This is the list to fine-tune: add or correct an entry
//      and every cycle around it re-spaces itself.
//   2. AWARD DATES — StatsSnapshot.computedAt, but only when it looks like the
//      awards were run live: not part of a batch (no other cycle computed
//      within two days of it) and still in order with everything around it.
//      Bulk backfills and later recomputes fail one test or the other.
//   3. INTERPOLATION — cycles between two known points are spaced evenly
//      between them.
//
// On top of that, every award date is an upper bound: a cycle's awards can't
// be computed before it ran, and nothing ran after a later cycle's awards. So
// no estimate is ever allowed past the earliest computedAt at or after it.

// Dates are approximate by nature — midway through the week the cycle most
// likely ran. Comments say where each one came from.
export const CYCLE_DATE_HINTS = {
  8: '2021-06-20', // Summer '21, Pt. 1
  10: '2021-08-25', // Summer '21, Pt. 3
  14: '2021-12-28', // 2021 Finale
  18: '2022-05-02', // Sentio — Martin Garrix, released Apr 29 2022; also HS graduation
  24: '2022-09-19', // BORN PINK — BLACKPINK, released Sep 16 2022
  25: '2022-10-24', // Midnights — Taylor Swift, released Oct 21 2022
  27: '2022-11-24', // Thanksgiving '22
  28: '2022-12-28', // 2022 Finale
  38: '2023-04-10', // HOPE — NF, released Apr 7 2023
  46: '2024-01-15', // american dream — 21 Savage, released Jan 12 2024
  50: '2024-05-05', // The Big Three Feud — Family Matters dropped May 3 2024
  53: '2024-06-08', // voidness — the summer started here
  54: '2024-06-22', // honestly, nevermind — the second half of it
  59: '2024-07-22', // ILYSFM — Glass Animals, released Jul 19 2024
  65: '2024-11-25', // GNX — Kendrick Lamar, released Nov 22 2024
  67: '2024-12-09', // rosie — ROSÉ, released Dec 6 2024
  68: '2024-12-28', // 2024 Finale
  71: '2025-02-03', // Hurry Up Tomorrow — The Weeknd, released Jan 31 2025
  74: '2025-03-17', // Cycle 74 - MUSIC — Playboi Carti, released Mar 14 2025
  81: '2025-06-22', // Summer '25, Pt. 1
  84: '2025-08-31', // Summer '25, Pt. 4 — awards ran Sep 15, but the name says summer
  92: '2025-12-20', // Winter Break '25
  101: '2026-07-01', // World Cup 2026 — tournament ran Jun 11 – Jul 19
};

const DAY = 24 * 60 * 60 * 1000;
const BATCH_WINDOW = 2 * DAY;
// Spacing used past the first or last known point, about a typical cycle.
const DEFAULT_SPACING = 21 * DAY;

const parseHint = (value) => new Date(`${value}T12:00:00Z`);

/**
 * Pure: turns cycles (ordered by id) and their computedAt into an estimated
 * date per cycle. Kept separate from the query so it can be reasoned about —
 * and tested — without a database.
 *
 * @param {{ id: number, computedAt: Date | null }[]} cycles  ordered by id
 * @param {Record<number, string>} hints
 * @returns {Map<number, { date: Date, source: 'hint' | 'award' | 'estimated' }>}
 */
export function estimateDates(cycles, hints = CYCLE_DATE_HINTS) {
  const n = cycles.length;
  if (!n) return new Map();

  const stamps = cycles.map(c => (c.computedAt ? new Date(c.computedAt).getTime() : null));

  // Upper bound per position: the earliest award date at or after it.
  const bound = new Array(n).fill(Infinity);
  for (let i = n - 1; i >= 0; i--) {
    bound[i] = Math.min(stamps[i] ?? Infinity, i + 1 < n ? bound[i + 1] : Infinity);
  }

  // A stamp is "live" when it isn't later than a following cycle's stamp,
  // and no other in-order stamp sits within the batch window of it. Only
  // in-order stamps count toward a batch: a later recompute of an old cycle
  // is already ruled out by the bound, and shouldn't drag down a genuinely
  // live cycle that happened to be computed the same week.
  const sortedStamps = stamps
    .filter((t, i) => t != null && t === bound[i])
    .sort((a, b) => a - b);
  const isBatched = (t) => {
    const k = sortedStamps.indexOf(t);
    return (k > 0 && t - sortedStamps[k - 1] < BATCH_WINDOW) ||
      (k < sortedStamps.length - 1 && sortedStamps[k + 1] - t < BATCH_WINDOW);
  };

  // Anchors: [position, time, source]. Hints first; award dates join only if
  // they keep the sequence increasing against every anchor already placed.
  const anchors = new Map();
  cycles.forEach((c, i) => {
    if (hints[c.id]) anchors.set(i, { t: parseHint(hints[c.id]).getTime(), source: 'hint' });
  });

  const fitsOrder = (i, t) => {
    for (const [j, a] of anchors) {
      if (j < i && a.t >= t) return false;
      if (j > i && a.t <= t) return false;
    }
    return true;
  };

  stamps.forEach((t, i) => {
    if (t == null || anchors.has(i)) return;
    if (t !== bound[i] || isBatched(t)) return;
    if (fitsOrder(i, t)) anchors.set(i, { t, source: 'award' });
  });

  const known = [...anchors.entries()].sort((a, b) => a[0] - b[0]);
  const result = new Map();

  cycles.forEach((c, i) => {
    const anchor = anchors.get(i);
    if (anchor) {
      result.set(c.id, { date: new Date(anchor.t), source: anchor.source });
      return;
    }

    const before = [...known].reverse().find(([j]) => j < i);
    const after = known.find(([j]) => j > i);
    let t;
    if (before && after) {
      const [j0, a0] = before;
      const [j1, a1] = after;
      t = a0.t + ((a1.t - a0.t) * (i - j0)) / (j1 - j0);
    } else if (before) {
      t = before[1].t + DEFAULT_SPACING * (i - before[0]);
    } else if (after) {
      t = after[1].t - DEFAULT_SPACING * (after[0] - i);
    } else {
      t = stamps[i] ?? Date.now();
    }

    // Never past the point the awards prove it had already run by.
    t = Math.min(t, bound[i]);
    result.set(c.id, { date: new Date(t), source: 'estimated' });
  });

  return result;
}

/** Estimated dates for every cycle, keyed by cycle id. */
export async function estimateCycleDates() {
  const cycles = await db.cycle.findMany({
    orderBy: { id: 'asc' },
    select: { id: true, statsSnapshot: { select: { computedAt: true } } },
  });
  return estimateDates(cycles.map(c => ({ id: c.id, computedAt: c.statsSnapshot?.computedAt ?? null })));
}
