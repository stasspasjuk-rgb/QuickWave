function target(p) {
  return p.mode === 'discovery' ? 0.12 : p.mode === 'familiar' ? 0.88 : 1 - p.novelty / 100
}
function rank(p, pool, queue = [], reject = () => {}) {
  const duplicate = exclusions(p, queue),
    blocked = new Set(p.blocked)
  const affinity = new Map(),
    favorites = new Set(p.artists.map((a) => a.id))
  for (const r of Object.values(p.tracks)) {
    affinity.set(r.artistId, (affinity.get(r.artistId) || 0) + weight(r, p.learn))
  }
  const window = p.mix.slice(-31)
  const ratio = target(p),
    debt = ratio * (window.length + 1) - window.filter(Boolean).length
  const wantKnown = debt >= 0.5
  const last = queue.at(-1) || p.recent.at(-1)
  const ranked = []
  for (const t of pool) {
    const r = p.tracks[t.uri] || {},
      ids = t.ids || [t.artistId]
    const languages = p.languages.length ? p.languages : p.preferred
    const genres = p.genres.length ? p.genres : p.favorites
    const match = genres.some((g) => t.genres?.includes(g))
    const familiar = favorites.has(t.artistId)
    const known = !!((p.learn && r.plays) || r.saved || r.liked || t.saved || t.history || familiar)
    const reason =
      !trackUri.test(t.uri) || !t.name || !t.artist
        ? 'metadata'
        : !p.explicit && t.explicit !== false
          ? 'explicit / unknown'
          : identities(t).some((k) => blocked.has(k)) || ids.some((i) => p.banned.includes(i)) || r.down
            ? 'blocked'
            : duplicate(t)
              ? 'repeat'
              : last && (last.artistId === t.artistId || norm(last.artist) === norm(t.artist))
                ? 'artist cooldown'
                : p.genres.length && !match
                  ? 'genre'
                  : languages.length && t.language && !languages.includes(t.language)
                    ? 'language'
                    : null
    if (reason) {
      reject(t, reason)
      continue
    }
    const signals = {
      learned: prediction(p, t),
      genre: match ? 7 : 0,
      mood: p.mood !== 'any' && t.mood === p.mood ? 6 : 0,
      language: languages.includes(t.language) ? 5 : languages.includes(t.languageContext) ? 2 : 0,
      artist: familiar ? 4 : 0,
      affinity: Math.max(-6, Math.min(6, (affinity.get(t.artistId) || 0) * 0.45)),
      track: weight(r, p.learn) + (t.saved ? 4 : 0),
      similar: t.link || 0,
      diversity: -p.recent.slice(-12).filter((s) => s.artistId === t.artistId).length * 2,
    }
    const score = Object.values(signals).reduce((a, b) => a + b, 0)
    ranked.push({ ...t, score, known, signals })
  }
  return ranked.sort(
    (a, b) => Number(b.known === wantKnown) - Number(a.known === wantKnown) || b.score - a.score,
  )
}
