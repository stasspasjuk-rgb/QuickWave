const key = 'quickwave:profile:v3',
  oldKey = 'quickwave:profile:v1'
const filters = () => ({ mood: 'any', genres: [], mode: 'balance', languages: [] })
function defaults() {
  return {
    ...filters(),
    artists: [],
    favorites: [],
    preferred: [],
    novelty: 50,
    explicit: false,
    learn: true,
    auto: true,
    ready: false,
    lang: globalThis.navigator?.language?.startsWith('ru') ? 'ru' : 'en',
    tracks: {},
    blocked: [],
    banned: [],
    recent: [],
    mix: [],
  }
}
function restore(store) {
  const current = JSON.parse(store.get(key) || 'null')
  if (current) return { ...defaults(), ...current }
  const old = JSON.parse(store.get(oldKey) || 'null')
  if (!old?.tracks) return defaults()
  const s = old.settings || {}
  const tracks = Object.fromEntries(
    Object.entries(old.tracks)
      .filter(([uri]) => trackUri.test(uri))
      .map(([uri, r]) => [uri, { ...r, uri }]),
  )
  return {
    ...defaults(),
    tracks,
    learn: s.learn !== false,
    mood: s.mood || 'any',
    genres: s.genres || [],
    mode: { discover: 'discovery', favorites: 'familiar' }[s.taste] || 'balance',
    recent: Object.values(tracks)
      .filter((r) => r.ms > 0)
      .sort((a, b) => a.at - b.at)
      .slice(-100)
      .map(stamp),
  }
}
function persist(store, p) {
  const rows = Object.values(p.tracks)
  if (rows.length > 2000)
    p.tracks = Object.fromEntries(
      rows
        .sort(
          (a, b) =>
            Number(!!(b.liked || b.more || b.down)) - Number(!!(a.liked || a.more || a.down)) || b.at - a.at,
        )
        .slice(0, 2000)
        .map((r) => [r.uri, r]),
    )
  store.set(key, JSON.stringify(p))
  store.remove(oldKey)
}
