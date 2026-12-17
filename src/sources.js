const moods = {
  any: '',
  upbeat: 'upbeat',
  happy: 'happy',
  calm: 'chill',
  sad: 'sad',
  energy: 'workout',
  romance: 'romantic',
  focus: 'focus',
}
const hasGenre = (tags, g) => tags?.some((tag) => (' ' + norm(tag) + ' ').includes(' ' + norm(g) + ' '))
async function collect(p, round, signal, seed) {
  const pool = new Map()
  const genres = p.genres.length ? p.genres : p.favorites
  const genre = genres[round % genres.length]
  const mood = moods[p.mood]
  const languages = p.languages.length ? p.languages : p.preferred
  const language = languages[round % languages.length]
  const hint = {
    ru: 'Russian',
    en: 'English',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
    ko: 'Korean',
    ja: 'Japanese',
  }[language]
  const learned = Object.values(p.tracks)
    .filter((t) => (p.learn || t.liked || t.more || t.saved) && weight(t, p.learn) > 1 && !t.down)
    .sort((a, b) => weight(b, p.learn) + prediction(p, b) - weight(a, p.learn) - prediction(p, a))
  const anchors = [
    ...p.artists,
    ...learned.slice(0, 8).map((t) => ({ name: t.artist, id: t.artistId })),
  ].filter((a) => !p.banned.includes(a.id))
  const anchor = anchors[round % anchors.length]
  const add = (t, source, tags = {}) => {
    if (!t || t.uri === seed || !t.artist) return
    const old = pool.get(t.uri)
    const merged = { ...old, ...t, ...tags, source: old ? old.source + ' + ' + source : source }
    if (old) {
      merged.isrc ||= old.isrc
      merged.language ||= old.language
      merged.ids ||= old.ids
      merged.explicit = old.explicit === true ? true : (t.explicit ?? old.explicit)
      merged.genres = [...new Set([...(old.genres || []), ...(tags.genres || [])])]
      merged.link = Math.max(tags.link || 0, old.link || 0)
    }
    pool.set(t.uri, merged)
  }
  const jobs = []
  const related =
    seed || (round % 2 && learned.length ? learned[Math.floor(round / 2) % learned.length].uri : anchor?.id)
  if (related)
    jobs.push(
      radio(related, signal)
        .catch(async (error) => {
          if (!seed) throw error
          const base = itemTrack(await web('tracks/' + seed.split(':')[2], signal))
          const lists = await search('playlist', base.artist + ' ' + base.name, signal, round * 10)
          const groups = await Promise.all(
            lists.slice(0, 3).map((l) => contents(l.uri, signal).catch(() => [])),
          )
          return groups.filter((group) => group.some((t) => t.uri === seed)).flat()
        })
        .then((rows) =>
          rows.forEach((t) =>
            add(t, 'Spotify Radio / co-occurrence', { link: seed ? 15 : 5, origin: related }),
          ),
        ),
    )
  if (!seed) {
    if (anchor)
      jobs.push(
        search(
          'track',
          'artist:"' + anchor.name + '"',
          signal,
          (Math.floor(round / anchors.length) * 10) % 50,
        ).then((rows) =>
          rows
            .map(itemTrack)
            .filter((t) => t?.artistId === anchor.id)
            .forEach((t) => add(t, 'Artist', { link: 4 })),
        ),
      )
    if (genre)
      jobs.push(
        web(
          'search?type=track&limit=10&offset=' +
            ((round * 10) % 500) +
            '&q=' +
            encodeURIComponent('genre:"' + genre + '"'),
          signal,
        ).then((d) =>
          d.tracks.items.map(itemTrack).forEach((t) => add(t, 'Spotify genre', { genres: [genre] })),
        ),
      )
    if (mood || anchor || hint) {
      const context = [hint, genre, mood].filter(Boolean)
      const query = mood || hint ? context.join(' ') : anchor.name + ' mix'
      jobs.push(
        search('playlist', query, signal, (round % 5) * 10).then(async (lists) => {
          const list = lists.find((l) =>
            (mood || hint ? [hint, mood].filter(Boolean) : [anchor.name]).every((term) =>
              norm(l.name).includes(norm(term)),
            ),
          )
          if (!list) return
          const rows = await contents(list.uri, signal)
          const linked = rows.filter((t) => anchors.some((a) => a.id === t.artistId)).length
          if (!mood && !hint && !linked) return
          for (const t of rows)
            add(t, list.name, {
              mood: mood ? p.mood : undefined,
              languageContext: hint ? language : undefined,
              link: Math.min(4, linked),
            })
        }),
      )
    }
    jobs.push(
      request(
        'library',
        () => S.Platform.LibraryAPI.getTracks({ limit: 100, offset: 0 }),
        signal,
        60000,
      ).then((d) => (d.items || d.tracks).map(itemTrack).forEach((t) => add(t, 'Library', { saved: true }))),
    )
    if (p.learn && !privateSession())
      jobs.push(
        web('me/player/recently-played?limit=50', signal, 120000).then((d) =>
          d.items.map(itemTrack).forEach((t) => add(t, 'Spotify history', { history: true })),
        ),
      )
    for (const t of learned.slice(0, 60)) add(t, 'QuickWave history', { history: true })
  }
  const results = await Promise.allSettled(jobs)
  signal.throwIfAborted()
  if (!pool.size && results.every((r) => r.status === 'rejected')) throw Error('network')
  const rows = [...pool.values()].sort((a, b) => (b.link || 0) - (a.link || 0))
  const tags = new Map(p.artists.filter((a) => a.genres?.length).map((a) => [a.id, a.genres]))
  if (genres.length) {
    const missing = [...new Set(rows.map((t) => t.artistId))].filter(
      (id) => id.startsWith('spotify:artist:') && !tags.has(id),
    )
    await Promise.all(
      missing.slice((round % 4) * 6, (round % 4) * 6 + 8).map(async (id) => {
        const artist = await web('artists/' + id.split(':')[2], signal).catch(() => null)
        if (artist) tags.set(id, artist.genres)
      }),
    )
    for (const t of rows) {
      const labels = tags.get(t.artistId)
      if (labels?.length) t.genres = genres.filter((g) => hasGenre(labels, g))
    }
  }
  // A playlist title alone is weak evidence. Only use its context for tracks with a taste link.
  for (const t of rows) {
    if (
      (t.mood || t.languageContext) &&
      !t.link &&
      !t.saved &&
      !t.history &&
      !t.genres?.length &&
      !anchors.some((a) => a.id === t.artistId)
    )
      pool.delete(t.uri)
  }
  const eligible = rows.filter(
    (t) => pool.has(t.uri) && (!p.genres.length || t.genres?.some((g) => p.genres.includes(g))),
  )
  const unknown = eligible.filter((t) => t.explicit == null).slice(0, 5)
  if (!p.explicit)
    await Promise.all(
      unknown.map(async (t) => {
        const d = await web('tracks/' + t.uri.split(':')[2], signal).catch(() => null)
        if (d?.uri === t.uri) {
          t.explicit = d.explicit
          t.isrc = d.external_ids?.isrc
        }
      }),
    )
  const dirty = !p.explicit && eligible.find((t) => t.explicit === true)
  if (dirty) {
    const versions = await search('track', dirty.name + ' ' + dirty.artist + ' clean', signal).catch(() => [])
    for (const v of versions.map(itemTrack))
      if (
        v?.explicit === false &&
        v.artistId === dirty.artistId &&
        identities(v).some((k) => identities(dirty).includes(k))
      )
        add(v, 'Clean', { genres: dirty.genres, link: dirty.link })
  }
  signal.throwIfAborted()
  return [...pool.values()]
}
