// Shared between the Wrapped gallery and the story it opens.

// The gallery card and the full-screen story for the same year carry the same
// view-transition-name. With matching names the browser morphs one into the
// other on navigation: the story shrinks into its card on close and grows back
// out of it on open. Browsers without the View Transitions API just navigate.
export const wrappedTransitionName = (year) => `wrapped-${year}`

// Every edition has its own identity, so years don't blur into one another in
// the gallery or in the story.
//
//   a, b, c  the edition's three signature colours — a is the bright highlight
//            (ranks, live tag, play icon), b and c the main gradient pair.
//            Used by the gallery card and the story's intro and finale.
//   slides   the colour world of each story slide, by slot. Each name is a
//            .wr-theme-* class in Wrapped.css.
const EDITION_THEMES = {
  2026: {
    name: 'Neon',
    a: '#C6F432', b: '#FF4FA3', c: '#2D46FF',
    slides: {
      numbers: 'lime', topArtist: 'pink', topArtists: 'violet', topAlbum: 'orange',
      topAlbums: 'cream', toc: 'blue', aoc: 'green', bna: 'yellow',
    },
  },
  2025: {
    name: 'Sunset',
    a: '#FFD23F', b: '#FF6B2C', c: '#D81E5B',
    slides: {
      numbers: 'coral', topArtist: 'gold', topArtists: 'plum', topAlbum: 'tangerine',
      topAlbums: 'rose', toc: 'crimson', aoc: 'burgundy', bna: 'sand',
    },
  },
  2021: {
    name: 'Ink',
    a: '#FF3B30', b: '#F2F0EA', c: '#6E6A62',
    slides: {
      numbers: 'paper', topArtist: 'scarlet', topArtists: 'ink', topAlbum: 'bone',
      topAlbums: 'newsprint', toc: 'vermilion', aoc: 'slate', bna: 'parchment',
    },
  },
  2022: {
    name: 'Candy',
    a: '#7CF3FF', b: '#FF7AD9', c: '#9B6BFF',
    slides: {
      numbers: 'bubblegum', topArtist: 'aqua', topArtists: 'grape', topAlbum: 'lilac',
      topAlbums: 'cotton', toc: 'berry', aoc: 'deepsea', bna: 'soda',
    },
  },
  2023: {
    name: 'Jade',
    a: '#F9F871', b: '#1FBF8F', c: '#1F4FE0',
    slides: {
      numbers: 'jade', topArtist: 'lemon', topArtists: 'forest', topAlbum: 'cobalt',
      topAlbums: 'pistachio', toc: 'emerald', aoc: 'navy', bna: 'seafoam',
    },
  },
  2024: {
    name: 'Aurora',
    a: '#5EF2D6', b: '#3AB8FF', c: '#8B5CFF',
    slides: {
      numbers: 'mint', topArtist: 'sky', topArtists: 'midnight', topAlbum: 'lavender',
      topAlbums: 'ice', toc: 'indigo', aoc: 'ocean', bna: 'teal',
    },
  },
}

const ROTATION = [EDITION_THEMES[2021], EDITION_THEMES[2022], EDITION_THEMES[2023], EDITION_THEMES[2024], EDITION_THEMES[2025], EDITION_THEMES[2026]]

// A year without a palette of its own borrows one by rotation, so a new
// edition is never unstyled — give it an entry above to make it its own.
export function editionTheme(year) {
  const n = Number(year)
  if (EDITION_THEMES[n]) return EDITION_THEMES[n]
  const i = Number.isInteger(n) ? ((n % ROTATION.length) + ROTATION.length) % ROTATION.length : 0
  return ROTATION[i]
}

// The palette as CSS custom properties, for an element's style prop. The
// stylesheets read --yr-a/b/c wherever the edition's colour should show.
export function editionStyle(year) {
  const { a, b, c } = editionTheme(year)
  return { '--yr-a': a, '--yr-b': b, '--yr-c': c }
}
