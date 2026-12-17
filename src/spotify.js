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
