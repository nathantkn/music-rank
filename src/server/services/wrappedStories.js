// The story chapters for each Wrapped year — the named cycles that meant
// something. Each chapter becomes its own slide, placed after the season it
// fell in, so the year plays back in order.
//
//   cycles   cycle ids the chapter covers (one, or a run like Summer '25)
//   kicker   the small line above the title
//   title    defaults to the cycle's name; set it when a chapter spans cycles
//   body     a sentence or two of story — this is the copy to rewrite
//   artists  optional. One name → a "new music" chapter that shows how much of
//            the cycle that artist took up. Two names → a head-to-head.
//            Names must match the artist exactly as stored.
//
// With no artists, a single cycle is a "moment" (its #1 and top three), and
// several cycles are an "era" (each cycle side by side).
export const WRAPPED_STORIES = {
  2026: [
    {
      cycles: [96],
      kicker: 'A milestone',
      body: 'In celebration of your graduation, these were the songs that played the final notes at UIC.',
    },
    {
      cycles: [97],
      kicker: 'New music',
      artists: ['Drake'],
      body: 'The ICEMAN made his return. With 3 new albums.',
    },
    {
      cycles: [100],
      kicker: 'New music',
      artists: ['Olivia Rodrigo'],
      body: 'Olivia Rodrigo’s new album landed: ’you seem so sad for a girl so in love’.',
    },
    {
      cycles: [101],
      kicker: 'World Cup 2026',
      body: 'The World Cup came around, and the world listened. Here are some songs that highlighted the energetic summer.',
    },
    {
      cycles: [110],
      kicker: 'New music',
      artists: ['Don Toliver'],
      body: 'Don Toliver dropped. Don’t worry, be NITROUS.',
    },
  ],

  2025: [
    {
      cycles: [71],
      kicker: 'New music',
      artists: ['The Weeknd'],
      body: 'The Weeknd dropped his last album, and Hurry Up Tomorrow took over a cycle.',
    },
    {
      cycles: [74],
      kicker: 'New music',
      artists: ['Playboi Carti'],
      body: 'Playboi Carti finally dropped MUSIC, and the cycle was named after it.',
    },
    {
      cycles: [81, 82, 83, 84],
      title: 'The Big Summer',
      kicker: 'Too big for one cycle',
      body: 'Summer ’25 was a big one. So big it took four parts to cover it.',
    },
    {
      cycles: [91],
      kicker: 'End of an era',
      body: 'The third stint in the USA came to a close, and the year closed with it.',
    },
  ],

  2024: [
    {
      cycles: [46],
      kicker: 'New music',
      artists: ['21 Savage'],
      body: '21 Savage opened the year with a new album, and the year opened with it.',
    },
    {
      cycles: [50],
      kicker: 'The feud',
      artists: ['Kendrick Lamar', 'Drake'],
      body: 'Kendrick Lamar vs. Drake. The feud took over the year, and this cycle picked sides.',
    },
    {
      cycles: [51],
      kicker: 'End of an era',
      body: 'The second stint in the USA came to an end, the one that started with Chicago, Season 2.',
    },
    {
      cycles: [53, 54],
      title: 'Heartbreak Summer',
      kicker: 'A summer of ups and downs',
      body: 'This summer carried a heavy heartbreak, and these two cycles accompanied it.',
    },
    {
      cycles: [59],
      kicker: 'New music',
      artists: ['Glass Animals'],
      body: 'Glass Animals released a new album, and ILYSFM got a cycle of its own.',
    },
    {
      cycles: [65],
      kicker: 'New music',
      artists: ['Kendrick Lamar'],
      body: 'Kendrick Lamar dropped GNX, and the cycle went with it.',
    },
    {
      cycles: [66],
      kicker: 'A final goodbye',
      body: 'A cycle to say farewell to a special person, as fall came to an end.',
    },
    {
      cycles: [67],
      kicker: 'New music',
      artists: ['ROSÉ'],
      body: 'ROSÉ released rosie, and closed out the year with a cycle named after it.',
    },
  ],

  2022: [
    {
      cycles: [18],
      kicker: 'New music, and a milestone',
      artists: ['Martin Garrix'],
      body: 'Martin Garrix dropped Sentio, and it soundtracked your high school graduation.',
    },
    {
      cycles: [21, 22],
      title: 'Going Abroad',
      kicker: 'Vietnam → the US',
      body: 'The last cycle in Vietnam, then the first one in the US. This was the move abroad.',
    },
    {
      cycles: [24],
      title: 'BORN PINK',
      kicker: 'New music',
      artists: ['BLACKPINK'],
      body: 'BLACKPINK dropped BORN PINK, and the cycle made room for it.',
    },
    {
      cycles: [25],
      title: 'Midnights',
      kicker: 'New music',
      artists: ['Taylor Swift'],
      body: 'One cycle after BORN PINK, Taylor Swift dropped Midnights, and took over the chart.',
    },
    {
      cycles: [27],
      kicker: 'Together',
      body: 'A memorable vacation with friends and loved ones, and the songs that came along for it.',
    },
  ],

  2023: [
    {
      cycles: [29],
      kicker: 'For a special person',
      body: 'A cycle dedicated to Amelia. The year started with songs from a special person.',
    },
    {
      cycles: [36],
      kicker: 'For a close friend',
      body: 'A cycle dedicated to Chris, another friend with a cycle of their own.',
    },
    {
      cycles: [38],
      kicker: 'New music',
      artists: ['NF'],
      body: 'NF released HOPE, and the cycle was named after it.',
    },
    {
      cycles: [42],
      kicker: 'A new chapter',
      body: 'Chicago, Season 2. The second stint in the USA started here.',
    },
  ],
};
