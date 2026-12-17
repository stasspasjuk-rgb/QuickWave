(()=>{
"use strict";
// preferences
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

// history
function row(p, t) {
  const r = (p.tracks[t.uri] ??= { plays: 0, skips: 0, ms: 0 })
  Object.assign(r, stamp(t), { cover: t.cover, at: Date.now() })
  if (typeof t.explicit === 'boolean') r.explicit = t.explicit
  if (t.language) r.language = t.language
  if (t.albumId) r.albumId = t.albumId
  if (t.genres?.length) r.genres = t.genres
  return r
}
function finish(p, s, allowSkip) {
  if (!s?.ms || !s.duration) return
  const r = row(p, s.track)
  r.ms = (r.ms || 0) + s.ms
  if (s.ms >= s.duration * 0.75) {
    r.plays = (r.plays || 0) + 1
    observe(p, s.track, 'complete')
  } else if (allowSkip && !s.ignore && !s.partial) {
    const early = s.ms < Math.min(20000, s.duration * 0.25)
    if (early) r.skips = (r.skips || 0) + 1
    observe(p, s.track, early ? 'skip' : 'lateSkip')
  }
}
function weight(r = {}, learn = true) {
  return (
    (r.liked ? 6 : 0) +
    (r.more ? 5 : 0) +
    (r.saved ? 4 : 0) +
    (r.down ? -12 : 0) +
    (learn
      ? Math.min(4, (r.plays || 0) * 1.2 + (r.replays || 0) * 1.5) - Math.min(6, (r.skips || 0) * 0.8)
      : 0)
  )
}

// learning
// Incremental logistic regression. Use only metadata known for this recording.
// Each learned weight loses half its influence over 400 further observations.
function traits(t) {
  const features = []
  const add = (kind, id, scale) => {
    if (id) features.push([kind + ':' + id, scale])
  }
  add('artist', t.artistId, 1)
  add('album', t.albumId, 0.64)
  for (const g of t.genres || []) add('genre', g, 0.52)
  if (t.mood !== 'any') add('mood', t.mood, 0.35)
  add('language', t.language, 0.28)
  add('radio', t.origin, 0.44)
  return features
}
function coefficient(model, key) {
  const entry = model.weights[key]
  return entry ? entry.value * Math.pow(0.5, (model.count - entry.at) / 400) : 0
}
function probability(model, features) {
  const sum = features.reduce((n, [k, x]) => n + x * coefficient(model, k), 0)
  return 1 / (1 + Math.exp(-sum))
}
function prediction(p, t) {
  if (!p.learn || !p.model?.count) return 0
  return 10 * (probability(p.model, traits(t)) - 0.5)
}
const eventStrength = {
  liked: 1.55,
  saved: 1.25,
  more: 1.75,
  down: -2,
  skip: -0.4,
  lateSkip: -0.13,
  complete: 0.58,
  replay: 0.85,
  unlike: -0.7,
  undo: 0.7,
}
function observe(p, t, event) {
  if (!p.learn || !t || !eventStrength[event]) return
  const model = (p.model ??= { count: 0, weights: {} })
  const features = traits(t)
  if (!features.length) return
  const strength = eventStrength[event]
  const gradient = ((strength > 0 ? 1 : 0) - probability(model, features)) * Math.abs(strength)
  model.count++
  for (const [k, x] of features) {
    const value = coefficient(model, k) + gradient * x
    model.weights[k] = { value: Math.max(-3, Math.min(3, value)), at: model.count }
  }
  if (model.count % 100 === 0) {
    model.weights = Object.fromEntries(
      Object.entries(model.weights)
        .sort((a, b) => b[1].at - a[1].at)
        .slice(0, 3500),
    )
  }
}
function savedTrack(p, t, saved) {
  if (!p.learn || !!p.tracks[t.uri]?.saved === saved) return false
  row(p, t).saved = saved
  observe(p, t, saved ? 'saved' : 'unlike')
  return true
}
function syncLikes(p, items) {
  let changed = false
  for (const t of items) if (t?.uri) changed = savedTrack(p, t, true) || changed
  return changed
}

// repeat
const trackUri = /^spotify:track:[A-Za-z0-9]{22}$/
const stamp = ({ uri, isrc, name, artist, artistId }) => ({ uri, isrc, name, artist, artistId })
const norm = (s) =>
  (s || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
function identities(t) {
  const title = norm(
    t.name?.replace(
      /(?:\s*[\[(]|\s+[-–—]\s+)[^\])]*(?:remaster|version|edition|clean|explicit|radio edit|feat\.?|mono|stereo|remix|reissue)[^\])]*[\])]?/gi,
      '',
    ),
  )
  return [
    t.uri,
    t.isrc && 'isrc:' + norm(t.isrc),
    title && t.artist && norm(t.artist) + '/' + title,
    title && t.artistId && t.artistId + '/' + title,
  ].filter(Boolean)
}
function remember(p, t) {
  p.recent = [...p.recent, stamp(t)].slice(-100)
}
function exclusions(p, queue) {
  const ids = new Set([...p.recent, ...queue].filter(Boolean).flatMap(identities))
  return (t) => identities(t).some((k) => ids.has(k))
}

// engine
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

// spotify
let S
function abortable(promise, signal) {
  if (!signal) return promise
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    Promise.resolve(promise)
      .then(resolve, reject)
      .finally(() => signal.removeEventListener('abort', abort))
  })
}
const sleep = (ms, signal) => abortable(new Promise((resolve) => setTimeout(resolve, ms)), signal)
const cache = new Map()
let next = 0,
  cooldown = 0,
  failures = 0
async function request(key, fn, signal, ttl = 600000) {
  signal?.throwIfAborted()
  const hit = cache.get(key)
  if (hit?.expires > Date.now()) return hit.data
  for (let i = 0; i < 3; i++) {
    const slot = Math.max(next, Date.now())
    next = slot + 160
    await sleep(slot - Date.now(), signal)
    signal?.throwIfAborted()
    if (Date.now() < cooldown) throw Error('429')
    let timer
    try {
      const data = await Promise.race([
        abortable(fn(), signal),
        new Promise((_, no) => (timer = setTimeout(() => no(Error('timeout')), 9000))),
      ])
      signal?.throwIfAborted()
      if (!data || data.error || data.errors?.length)
        throw Error(String(data?.code || data?.error?.status || 'Spotify'))
      if (cache.size >= 180) cache.delete(cache.keys().next().value)
      cache.set(key, { data, expires: Date.now() + ttl })
      return data
    } catch (e) {
      if (e.status === 429 || /429/.test(e.message)) {
        cooldown =
          Date.now() + Math.max(Number(e.retryAfter || 0) * 1000, 15000 * 2 ** Math.min(5, failures++))
        throw e
      }
      if (i === 2 || !/timeout|network|fetch|50\d/i.test(e.message)) throw e
      await sleep(500 * 2 ** i, signal)
    } finally {
      clearTimeout(timer)
    }
  }
}
function web(path, signal, ttl) {
  const url = 'https://api.spotify.com/v1/' + path
  return request(url, () => S.CosmosAsync.get(url), signal, ttl)
}
const hashes = {
  searchArtists: '7bf95d754fdbe32c8b161fbbe54d1ae50974900df4dce4c8f1afcbcad153224d',
  searchTracks: 'b02683192a98dde7966b5e6655a79eeb62713eab703eda9902c932818dd52751',
  searchPlaylists: 'd520014e748f9ea44f7707d8df1819867ac1205e8b7f3e28f22fe5fc858921b1',
}
async function search(type, q, signal, offset = 0) {
  try {
    const d = await web(
      'search?type=' + type + '&limit=10&offset=' + offset + '&q=' + encodeURIComponent(q),
      signal,
    )
    const items = d[type + 's']?.items?.filter(Boolean)
    if (items?.length || q.includes('genre:')) return items || []
  } catch (e) {
    if (q.includes('genre:')) throw e
  }
  const name = 'search' + type[0].toUpperCase() + type.slice(1) + 's'
  const result = await request(
    name + ':' + offset + ':' + q,
    () => {
      const api = S.GraphQL
      let def = api.Definitions?.[name]
      if (!def) {
        const sample = Object.values(api.Definitions || {}).find(
          (d) => d?.constructor && d.constructor !== Object,
        )
        def = sample
          ? new sample.constructor(name, 'query', hashes[name], null)
          : { name, operationName: name, operation: 'query', sha256Hash: hashes[name], value: null }
      }
      return api.Request(def, {
        searchTerm: q,
        limit: 10,
        offset,
        numberOfTopResults: 3,
        includeAudiobooks: false,
        includePreReleases: false,
        includeAlbumPreReleases: false,
        includeAuthors: false,
        includeEpisodeContentRatingsV2: false,
      })
    },
    signal,
  )
  const data = (result.data || result).searchV2
  return (data[type + 'sV2'] || data[type + 's']).items
    .map((t) => t?.itemV2?.data || t?.data || t)
    .filter(Boolean)
}
function artistOf(a) {
  const id = a?.uri || a?.link
  const name = a?.name || a?.profile?.name
  if (!/^spotify:artist:\w{22}$/.test(id) || !name) return null
  return {
    id,
    name,
    photo: a.images?.[0]?.url || a.visuals?.avatarImage?.sources?.[0]?.url,
    genres: a.genres || [],
  }
}
async function radio(uri, signal) {
  const mix = await request(
    'radio:' + uri,
    () =>
      S.CosmosAsync.get(
        'https://spclient.wg.spotify.com/inspiredby-mix/v2/seed_to_playlist/' + uri + '?response-format=json',
      ),
    signal,
  )
  return contents(mix.mediaItems?.[0]?.uri, signal)
}
async function contents(uri, signal) {
  if (!/^spotify:playlist:\w{22}$/.test(uri)) throw Error('playlist')
  const d = await request(uri, () => S.Platform.PlaylistAPI.getContents(uri, { limit: 80 }), signal)
  return d.items.map(itemTrack).filter(Boolean)
}
async function artists(q, seed, signal) {
  if (q) return (await search('artist', q, signal)).map(artistOf).filter(Boolean)
  if (seed) {
    const hits = await radio(seed.id, signal).catch(async () => {
      const lists = await search('playlist', seed.name + ' mix', signal).catch(() => [])
      for (const list of lists.slice(0, 2)) {
        const tracks = await contents(list.uri, signal).catch(() => [])
        if (tracks.some((t) => t.artistId === seed.id)) return tracks
      }
      return []
    })
    const peers = [
      ...new Map(hits.filter((t) => t.artistId !== seed.id).map((t) => [t.artistId, t])).values(),
    ].slice(0, 6)
    const related = await Promise.all(
      peers.map(
        async (t) =>
          artistOf(await web('artists/' + t.artistId.split(':')[2], signal).catch(() => null)) ||
          artistOf({ uri: t.artistId, name: t.artist }),
      ),
    )
    if (related.some(Boolean)) return related.filter(Boolean)
    if (seed.genres?.length)
      return (await search('artist', 'genre:"' + seed.genres[0] + '"', signal)).map(artistOf).filter(Boolean)
  }
  const popular = await Promise.all(
    [
      'Billie Eilish',
      'The Weeknd',
      'Taylor Swift',
      'Bruno Mars',
      'Adele',
      'Drake',
      'Coldplay',
      'SZA',
      'Lady Gaga',
      'Arctic Monkeys',
    ].map(async (name) => artistOf((await search('artist', name, signal).catch(() => []))[0])),
  )
  return popular.filter(Boolean)
}
function itemTrack(item) {
  item = item?.contextTrack || item?.item || item
  const data = item?.itemV2?.data || item?.track?.data || item?.track || item?.data || item
  const uri = data?.uri || item?.uri || data?.link
  if (
    !trackUri.test(uri) ||
    data.is_playable === false ||
    data.isPlayable === false ||
    data.playability?.playable === false
  )
    return null
  const metadata = data.metadata || {}
  const artists = Array.isArray(data.artists) ? data.artists : data.artists?.items
  const first = artists?.[0]
  const artist = first?.name || first?.profile?.name || data.artist?.name || metadata.artist_name || ''
  const artistId =
    first?.uri || first?.link || data.artist?.uri || metadata.artist_uri || artist.toLowerCase()
  const image =
    metadata.image_url ||
    data.albumOfTrack?.coverArt?.sources?.[0]?.url ||
    data.album?.images?.[0]?.url ||
    data.album?.image?.url ||
    data.images?.[0]?.url ||
    data.image?.url
  const cover = /^spotify:image:[a-f0-9]+$/i.test(image)
    ? 'https://i.scdn.co/image/' + image.split(':')[2]
    : /^https:\/\/(?:i\.scdn\.co|image-cdn-[a-z0-9]+\.spotifycdn\.com)\//i.test(image)
      ? image
      : ''
  const labels = [
    data.explicit,
    data.isExplicit,
    metadata.explicit,
    data.contentRating?.label,
    data.contentRating?.type,
  ]
  const explicit = labels.some((x) => [true, 'true', 'EXPLICIT'].includes(x))
    ? true
    : labels.some((x) => [false, 'false', 'NONE', 'CLEAN', 'NOT_EXPLICIT'].includes(x))
      ? false
      : null
  return {
    uri,
    explicit,
    ids: [artistId, ...(artists || []).map((a) => a.uri || a.link).filter(Boolean)],
    language: data.language?.code || (typeof data.language === 'string' ? data.language : null),
    albumId: data.album?.uri || data.albumOfTrack?.uri || metadata.album_uri,
    isrc: data.external_ids?.isrc || data.isrc || metadata.isrc,
    name: data.name || metadata.title || '',
    artist,
    artistId,
    cover,
  }
}

function privateSession() {
  const state = S.Player.data
  return (
    state?.isPrivateSession === true ||
    state?.options?.isPrivateSession === true ||
    state?.options?.privateSession === true ||
    state?.options?.private_session === true ||
    S.Platform?.Session?.isPrivateSession === true
  )
}

// sources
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

// queue
function queueUri(entry) {
  return entry?.contextTrack?.uri || entry?.uri
}
function queueId(entry) {
  return entry?.uid || entry?.contextTrack?.uid
}
async function inspectQueue() {
  let timer
  try {
    const api = S.Platform.PlayerAPI
    const q = await Promise.race([
      Promise.resolve().then(() => api.getQueue?.()),
      new Promise((_, no) => (timer = setTimeout(() => no(Error('queue')), 4500))),
    ]).catch(() => null)
    const lists = [q?.queued, q?.nextTracks, S.Queue?.nextTracks].filter(Array.isArray)
    if (!lists.length) throw Error('queue')
    return { all: lists.flat(), manual: q?.queued || S.Queue?.nextTracks || [] }
  } finally {
    clearTimeout(timer)
  }
}
async function readQueue() {
  const { all } = await inspectQueue()
  return all.map((x) => itemTrack(x) || { uri: queueUri(x) }).filter((t) => t.uri)
}
// Only remove an entry whose Spotify queue UID we observed after insertion.
async function enqueue(t) {
  await S.addToQueue([{ uri: t.uri }])
  for (const ms of [0, 200, 600]) {
    if (ms) await sleep(ms)
    if (S.Player.data?.item?.uri === t.uri) return
    const q = await inspectQueue().catch(() => null)
    const entries = q?.manual.filter((x) => queueUri(x) === t.uri)
    if (entries?.length === 1 && queueId(entries[0])) {
      t.queueUid = queueId(entries[0])
      return
    }
  }
}
async function withdraw(t) {
  if (!t || t.direct || S.Player.data?.item?.uri === t.uri) return
  const { manual } = await inspectQueue()
  const entry = manual.find((x) => queueUri(x) === t.uri && queueId(x) === t.queueUid)
  if (!entry) return
  if (!t.queueUid || !S.removeFromQueue) throw Error('queue')
  await S.removeFromQueue([{ uri: t.uri, uid: t.queueUid }])
}

// updates
async function checkUpdate() {
  const r = await fetch('https://api.github.com/repos/stasspasjuk-rgb/QuickWave/releases/latest', {
    signal: AbortSignal.timeout(12000),
  })
  if (!r.ok) throw Error('GitHub')
  const d = await r.json()
  if (!/^v\d+\.\d+\.\d+$/.test(d.tag_name) || d.prerelease || d.draft) return null
  const installed = [3, 0, 2],
    v = d.tag_name.slice(1).split('.').map(Number)
  const i = v.findIndex((n, i) => n !== installed[i])
  return i >= 0 && v[i] > installed[i] ? { tag: d.tag_name, notes: d.body?.slice(0, 1600) } : null
}

// controller
function init() {
  S = globalThis.Spicetify
  if (!S?.Player?.addEventListener || !S.LocalStorage || !S.addToQueue || !S.Platform?.PlayerAPI)
    return setTimeout(init, 600)
  if (globalThis.QuickWave) return
  const player = S.Player,
    store = S.LocalStorage,
    listeners = new Set()
  let p,
    storageError = false
  try {
    p = restore(store)
  } catch {
    p = defaults()
    storageError = true
  }
  let active = false,
    busy = false,
    start = false,
    session,
    pending,
    current,
    seed,
    round = 0,
    retry = 0,
    error = '',
    update
  const privateHistory = { recent: [] }
  let controller = new AbortController(),
    pool = [],
    expires = 0,
    diagnostics = [],
    stale = [],
    repeat
  const snapshot = () => ({
    p,
    active,
    start,
    busy,
    current,
    pending,
    error,
    storageError,
    update,
    diagnostics,
    seed,
  })
  const emit = () => listeners.forEach((f) => f(snapshot()))
  function save() {
    try {
      persist(store, p)
      storageError = false
    } catch {
      storageError = true
    }
    emit()
  }
  function invalidate(ignoreSkip = true) {
    controller.abort()
    controller = new AbortController()
    pool = []
    round = retry = expires = 0
    error = ''
    diagnostics = []
    if (pending && !pending.direct) stale.push(pending)
    pending = null
    if (session && ignoreSkip) session.ignore = true
  }
  function sample() {
    const t = itemTrack(player.data?.item),
      now = Date.now()
    const pos = player.getProgress() || 0,
      duration = player.getDuration() || 0,
      playing = player.isPlaying()
    const learn = p.ready && p.learn && !privateSession()
    if (!learn) session = null
    if (!privateSession()) privateHistory.recent = []
    if (!t) return
    if (current?.uri !== t.uri) {
      const pick = pending?.uri === t.uri ? pending : null
      current = pick || t
      if (pick) {
        pending = null
        p.mix = [...p.mix, pick.known].slice(-31)
      }
      if (privateSession() && active) remember(privateHistory, current)
      if (!privateSession() && (active || learn || pick)) {
        if (learn && !pick && p.recent.some((x) => x.uri === t.uri) && p.recent.at(-1)?.uri !== t.uri) {
          const r = row(p, t)
          r.replays = (r.replays || 0) + 1
          observe(p, t, 'replay')
        }
        remember(p, current)
        save()
      } else emit()
      if (error !== 'empty') retry = 0
    }
    if (!learn) return
    const replay =
      session?.track.uri === t.uri &&
      session.duration > 0 &&
      session.ms >= session.duration * 0.75 &&
      session.pos > session.duration - 3500 &&
      pos < 2500
    if (session?.track.uri !== t.uri || replay) {
      if (session) {
        const elapsed = now - session.now
        if (session.playing && elapsed < 3000 && elapsed > 0)
          session.ms += Math.min(elapsed, Math.max(0, session.duration - session.pos))
        finish(p, session, true)
        save()
      }
      session = { track: current, now, pos, duration, ms: 0, partial: pos > 5000, playing }
    } else {
      const elapsed = now - session.now,
        delta = pos - session.pos
      if (session.playing && elapsed < 5000 && delta > 0 && delta <= elapsed + 850)
        session.ms += Math.min(elapsed, delta)
      Object.assign(session, { now, pos, duration, playing })
    }
    const heart = player.getHeart?.()
    if (typeof heart === 'boolean' && (heart || session.heart === true) && savedTrack(p, current, heart)) {
      cache.delete('library')
      expires = 0
      save()
    }
    session.heart = heart
  }
  async function feed() {
    if (busy || Date.now() < retry || (!active && !stale.length)) return
    const signal = controller.signal
    busy = true
    try {
      while (stale.length) {
        await withdraw(stale[0])
        stale.shift()
      }
      signal.throwIfAborted()
      if (!active) return
      if (pending) {
        if (Date.now() - pending.at < 15000) return
        const queue = await readQueue()
        signal.throwIfAborted()
        if (!pending) return
        if (queue.some((t) => t.uri === pending.uri)) {
          pending.at = Date.now()
          return
        }
        pool = pool.filter((t) => t.uri !== pending.uri)
        if (pending.direct) {
          error = 'network'
          retry = Date.now() + 15000
          start = true
          pending = null
          return
        }
        pending = null
      }
      emit()
      if (Date.now() > expires) pool = []
      let ranked = []
      for (let attempt = 0; attempt < 4; attempt++) {
        if (!pool.length || attempt) {
          const batch = await collect(p, round++, signal, seed).catch((e) => {
            if (ranked.length) return []
            throw e
          })
          signal.throwIfAborted()
          pool = [...new Map([...pool, ...batch].map((t) => [t.uri, t])).values()].slice(-800)
          expires = Date.now() + 240000
        }
        const queue = await readQueue()
        signal.throwIfAborted()
        diagnostics = []
        ranked = rank(
          p,
          pool,
          [...privateHistory.recent, ...queue, itemTrack(player.data?.item)].filter(Boolean),
          (t, why) => {
            if (diagnostics.length < 40) diagnostics.push([t.name, t.source, why])
          },
        )
        if (
          ranked.length &&
          ((ranked.some((t) => t.known) && ranked.some((t) => !t.known)) || attempt >= 1 || seed)
        )
          break
      }
      if (!ranked.length) {
        error = Date.now() < cooldown ? 'limit' : 'empty'
        retry = error === 'empty' ? Infinity : cooldown
        return
      }
      const pick = { ...ranked[0], at: Date.now(), direct: start }
      pending = pick
      try {
        if (start) await player.playUri(pick.uri)
        else await enqueue(pick)
      } catch (e) {
        if (pending === pick) pending = null
        throw e
      }
      signal.throwIfAborted()
      start = false
      error = ''
      failures = 0
      sample()
    } catch (e) {
      if (!signal.aborted) {
        error = Date.now() < cooldown ? 'limit' : e.message === 'queue' ? 'queue' : 'network'
        retry = Math.max(cooldown, Date.now() + 15000)
      }
    } finally {
      busy = false
      emit()
      if (signal.aborted) void feed()
    }
  }
  function stop() {
    active = false
    start = false
    seed = null
    invalidate()
    if (repeat != null && player.getRepeat?.() === 0) player.setRepeat?.(repeat)
    repeat = null
    emit()
    void feed()
  }
  function launch(uri) {
    invalidate()
    seed = uri
    active = start = true
    if (player.getRepeat?.() === 2) {
      repeat = 2
      player.setRepeat(0)
    }
    emit()
    void feed()
  }
  function settings(patch) {
    if ('mode' in patch || 'novelty' in patch) p.mix = []
    if ('learn' in patch) {
      session = null
      cache.delete('https://api.spotify.com/v1/me/player/recently-played?limit=50')
    }
    p = { ...p, ...patch }
    if (Object.keys(patch).some((k) => !['auto', 'lang', 'debug'].includes(k))) invalidate()
    save()
    void feed()
  }
  function feedback(kind) {
    if (!current || privateSession()) return
    const r = row(p, current)
    if (kind === 'artist') p.banned.push(current.artistId)
    else if (kind === 'track') p.blocked.push(...identities(current))
    else {
      r[kind] = !r[kind]
      observe(p, current, r[kind] ? kind : kind === 'down' ? 'undo' : 'unlike')
      if (kind === 'liked' && r.liked) r.down = false
      if (kind === 'down' && r.down) r.liked = false
    }
    const skip = kind === 'artist' || kind === 'track' || (kind === 'down' && r.down)
    invalidate(skip)
    save()
    if (skip && active) launch(seed)
    else void feed()
  }
  function reset(all) {
    session = null
    cache.clear()
    if (all) {
      stop()
      for (const k of [key, oldKey, 'quickwave:theme', 'quickwave:background', 'quickwave:wave-color'])
        store.remove(k)
      p = defaults()
      privateHistory.recent = []
      current = null
      update = null
      storageError = false
      emit()
    } else {
      delete p.model
      p.tracks = Object.fromEntries(
        Object.values(p.tracks)
          .filter((r) => r.liked || r.down || r.more)
          .map((r) => [r.uri, { ...stamp(r), liked: r.liked, down: r.down, more: r.more }]),
      )
      invalidate()
      save()
      void feed()
    }
  }
  const check = async () => {
    update = await checkUpdate()
    emit()
    return update
  }
  globalThis.QuickWave = {
    snapshot,
    settings,
    reset,
    feedback,
    launch,
    stop,
    artists,
    filters,
    check,
    songs: async (q, signal) => (await search('track', q, signal)).map(itemTrack).filter(Boolean),
    subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
  const tick = () => {
    sample()
    if (!pending || Date.now() - pending.at > 15000) void feed()
  }
  const online = () => {
    retry = 0
    void feed()
  }
  // Spotify's native save button can change the library without a songchange.
  // Read only the newest page and deduplicate saves against player samples.
  let reading = false
  async function recentLikes() {
    if (reading || !p.ready || !p.learn || privateSession() || !S.Platform.LibraryAPI?.getTracks) return
    const signal = controller.signal
    reading = true
    try {
      const data = await request(
        'library',
        () =>
          S.Platform.LibraryAPI.getTracks({
            limit: 100,
            offset: 0,
            sort: { field: 'ADDED_AT', order: 'DESC' },
          }),
        signal,
        55000,
      )
      if (
        !signal.aborted &&
        p.learn &&
        !privateSession() &&
        syncLikes(p, (data.items || data.tracks).map(itemTrack))
      ) {
        expires = 0
        save()
      }
    } catch {
      /* Next library refresh retries without interrupting playback. */
    } finally {
      reading = false
    }
  }
  const likesTimer = setInterval(recentLikes, 60000)
  const interval = setInterval(tick, 850)
  player.addEventListener('songchange', tick)
  player.addEventListener('onplaypause', sample)
  globalThis.addEventListener('online', online)
  globalThis.addEventListener(
    'pagehide',
    () => {
      clearInterval(interval)
      clearInterval(likesTimer)
      controller.abort()
      player.removeEventListener('songchange', tick)
      player.removeEventListener('onplaypause', sample)
      globalThis.removeEventListener('online', online)
      if (session && p.learn && !privateSession()) {
        finish(p, session, false)
        save()
      }
      listeners.clear()
    },
    { once: true },
  )
  if (globalThis.document) void recentLikes()
  if (p.auto)
    check()
      .then((u) => {
        if (u) S.showNotification?.('QuickWave ' + u.tag)
      })
      .catch(() => {})
  if (S.ContextMenu?.Item && S.Platform.History)
    new S.ContextMenu.Item(
      p.lang === 'ru' ? 'Волна по песне' : 'Track wave',
      ([uri]) => {
        S.Platform.History.push('/quickwave')
        if (p.ready) launch(uri)
      },
      (uris) => uris.length === 1 && trackUri.test(uris[0]),
    ).register()
  sample()
}
init()

})();
