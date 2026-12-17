import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const code = fs.readFileSync('quickwave/quickwave.js', 'utf8')
function engine() {
  return new Function(
    code.slice(code.indexOf('{') + 1, code.lastIndexOf('init()')) +
      'return {observe,syncLikes,prediction,rank,remember,defaults,restore,persist,finish,itemTrack,identities,request,collect,hasGenre,withdraw,enqueue,readQueue,bind:s=>S=s}',
  )()
}
const { rank, remember, defaults, restore, persist, finish, itemTrack, identities } = engine()
const uri = (n) => 'spotify:track:' + String(n).padStart(22, 0)
const track = (i) => ({
  uri: uri(i),
  artist: 'A' + (i % 31),
  artistId: 'a' + (i % 31),
  isrc: 'US' + i,
  name: 'song ' + i,
  explicit: false,
  genres: ['pop'],
  saved: i % 2 === 0,
})
const catalog = Array.from({ length: 300 }, (_, i) => track(i))
for (const [mode, goal] of Object.entries({ balance: 0.5, familiar: 0.88, discovery: 0.12 })) {
  test('Pop + ' + mode + ' 240 plays, reboot at 120', () => {
    let p = { ...defaults(), genres: ['pop'], mode }
    const log = [],
      store = new Map()
    store.remove = store.delete.bind(store)
    for (let i = 0; i < 240; i++) {
      if (i === 120) {
        persist(store, p)
        p = restore(store)
      }
      const t = rank(p, catalog)[0]
      assert.ok(t)
      assert.notEqual(t.artistId, log.at(-1)?.artistId)
      assert.ok(!log.slice(-100).some((x) => x.uri === t.uri))
      log.push(t)
      remember(p, t)
      p.mix = [...p.mix, t.known].slice(-31)
    }
    const ratio = log.filter((t) => t.known).length / log.length
    console.log(mode, ratio)
    assert.ok(Math.abs(ratio - goal) < 0.025)
  })
}
test('metadata, explicit, unknown, genre and language are hard filters', () => {
  const p = { ...defaults(), genres: ['pop'], languages: ['ru'] }
  for (const patch of [
    { genres: ['rock'] },
    { genres: [] },
    { language: 'en' },
    { explicit: true },
    { explicit: null },
    { explicit: undefined },
  ]) {
    assert.equal(rank(p, [{ ...track(1), ...patch }]).length, 0)
  }
  assert.equal(rank(p, [track(1)]).length, 1)
  assert.equal(
    itemTrack({ uri: uri(1), explicit: false, contentRating: { label: 'EXPLICIT' } }).explicit,
    true,
  )
  assert.equal(itemTrack({ uri: uri(1) }).explicit, null)
  assert.equal(itemTrack({ uri: uri(1), metadata: { explicit: 'false' } }).explicit, false)
})
test('queued, ISRC, remasters, blocked tracks and collaborators', () => {
  const p = defaults(),
    t = track(1)
  for (const other of [
    t,
    { ...track(2), isrc: t.isrc },
    { ...track(32), name: 'Song 1 (Remastered 2020)' },
    { ...track(32), name: 'Song 1 - 2017 Remaster' },
  ]) {
    assert.equal(rank(p, [other], [t, track(8)]).length, 0)
  }
  p.blocked = identities(t)
  p.banned = ['a9']
  assert.equal(rank(p, [t, { ...track(3), ids: ['a3', 'a9'] }]).length, 0)
})
test('skip, seek, settings changes, completion', () => {
  const p = defaults(),
    s = { track: track(2), ms: 4000, duration: 90000 }
  finish(p, s, true)
  finish(p, { ...s, ignore: true }, true)
  finish(p, { ...s, partial: true }, true)
  const r = p.tracks[s.track.uri]
  assert.equal(r.skips, 1)
  assert.equal(r.plays, 0)
  finish(p, { ...s, ms: 72000 }, true)
  assert.equal(r.plays, 1)
})
test('2.5.3 migration preserves likes, genres and repeat memory', () => {
  const p = restore(
    new Map([
      [
        'quickwave:profile:v1',
        JSON.stringify({
          settings: { taste: 'discover', genres: ['pop'] },
          tracks: { [uri(6)]: { ...track(6), liked: true, ms: 20000 } },
        }),
      ],
    ]),
  )
  assert.equal(p.mode, 'discovery')
  assert.equal(p.tracks[uri(6)].liked, true)
  assert.equal(p.recent.length, 1)
})
test('429 cooldown, abort and cached success', async () => {
  const { request } = engine()
  let calls = 0
  const get = () => request('ok', () => ++calls)
  await get()
  await get()
  assert.equal(calls, 1)
  await assert.rejects(
    request('fail', () => ({ code: 429, error: 'slow' })),
    /429/,
  )
  await assert.rejects(
    request('wait', () => ++calls),
    /429/,
  )
  await assert.rejects(
    request('abort', () => ++calls, AbortSignal.abort()),
    /abort/i,
  )
  assert.equal(calls, 1)
})
test('queue serialization, rapid events, stale filters and reset', async () => {
  const events = {},
    store = new Map(),
    adds = [],
    played = []
  store.remove = store.delete.bind(store)
  store.set(
    'quickwave:profile:v3',
    JSON.stringify({ ...defaults(), ready: true, auto: false, artists: [{ id: 'a1', name: 'A1' }] }),
  )
  const player = {
    data: {},
    getDuration: () => 120000,
    getProgress: () => 0,
    isPlaying: () => true,
    addEventListener: (k, f) => (events[k] = f),
    removeEventListener: (k) => delete events[k],
    playUri: async (uri) => {
      played.push(uri)
      player.data.item = raw(catalog.find((t) => t.uri === uri))
      events.songchange()
    },
  }
  const raw = (t) => ({ ...t, artists: [{ uri: t.artistId, name: t.artist }] })
  const env = {
    Spicetify: {
      Player: player,
      LocalStorage: store,
      Queue: { nextTracks: [] },
      addToQueue: async (items) => {
        adds.push({ ...items[0], uid: 'item-' + adds.length })
        events.songchange()
      },
      Platform: {
        PlayerAPI: { getQueue: async () => ({ queued: adds }) },
        LibraryAPI: { getTracks: async () => ({ items: catalog.slice(0, 20).map(raw) }) },
      },
    },
    addEventListener: (k, f) => (events[k] = f),
    removeEventListener: (k) => delete events[k],
  }
  new Function('globalThis', 'setInterval', 'clearInterval', code)(
    env,
    (f) => (events.tick = f),
    () => {},
  )
  const api = env.QuickWave
  const idle = async () => {
    for (let i = 0; i < 1000 && api.snapshot().busy; i++) await new Promise((r) => setTimeout(r, 10))
    assert.ok(!api.snapshot().busy)
  }
  api.launch()
  api.settings({ genres: ['rock'] })
  api.settings({ genres: [] })
  await idle()
  assert.equal(played.length, 1)
  for (let i = 0; i < 20; i++) events.songchange()
  await idle()
  assert.equal(adds.length, 1)
  assert.notEqual(adds[0].uri, played[0])
  player.data.item = raw(catalog.find((t) => t.uri === adds.shift().uri))
  events.songchange()
  await idle()
  assert.equal(adds.length, 1)
  assert.notEqual(adds[0].uri, player.data.item.uri)
  adds.length = 0
  api.stop()
  await idle()
  api.reset(false)
  assert.equal(api.snapshot().p.recent.length, 2)
  api.reset(true)
  assert.equal(api.snapshot().p.ready, false)
  assert.equal(store.size, 0)
  events.pagehide()
  assert.ok(!events.songchange)
})
test('only withdraw the originally observed queue UID', async () => {
  const { bind, enqueue, withdraw, readQueue } = engine()
  const queued = [],
    removed = []
  bind({
    Player: { data: {} },
    Platform: { PlayerAPI: { getQueue: () => ({ queued }) } },
    Queue: { nextTracks: [track(44)] },
    addToQueue: async (items) => queued.push({ ...items[0], uid: 'ours' }),
    removeFromQueue: async (items) => removed.push(...items),
  })
  const t = track(13)
  await enqueue(t)
  assert.equal((await readQueue()).length, 2)
  queued[0].uid = 'manual'
  await withdraw(t)
  assert.equal(removed.length, 0)
  queued[0].uid = 'ours'
  await withdraw(t)
  assert.equal(removed[0].uid, 'ours')
})
test('constrained Spotify sources, contradictory genre, library and clean alternative', async () => {
  const { collect, bind } = engine()
  const a = 'spotify:artist:' + 'A'.repeat(22),
    b = 'spotify:artist:' + 'B'.repeat(22)
  const raw = (i, id, explicit, name) => ({ ...track(i), name, explicit, artists: [{ uri: id, name: id }] })
  const pop = raw(9, a, true, 'Song'),
    rock = raw(8, b, false, 'Metal')
  const calls = []
  bind({
    Player: { data: {} },
    Platform: { LibraryAPI: { getTracks: async () => ({ items: [rock] }) } },
    CosmosAsync: {
      get: async (url) => {
        calls.push(url)
        if (url.includes('artists/')) return { genres: ['metal'] }
        if (url.includes('clean')) return { tracks: { items: [raw(7, a, false, 'Song (Clean)')] } }
        if (url.includes('type=track')) return { tracks: { items: [pop, rock] } }
        return { items: [] }
      },
    },
  })
  const p = {
    ...defaults(),
    genres: ['pop'],
    artists: [{ id: a, name: a, genres: ['dance pop'] }],
    learn: false,
  }
  const batch = await collect(p, 0, new AbortController().signal)
  assert.deepEqual(
    rank(p, batch).map((x) => x.uri),
    [uri(7)],
  )
  assert.ok(!calls.some((s) => s.includes('recently-played')))
})
test('offline sources fail closed and recover after reconnect', async () => {
  const { collect, bind } = engine()
  const p = { ...defaults(), learn: false }
  const signal = new AbortController().signal
  let offline = true
  bind({
    Player: { data: {} },
    Platform: {
      LibraryAPI: {
        getTracks: async () => {
          if (offline) throw Error('offline')
          return { items: [{ ...track(9), artists: [{ name: 'A9', uri: 'a9' }] }] }
        },
      },
    },
  })
  await assert.rejects(collect(p, 0, signal), /network/)
  offline = false
  assert.equal(rank(p, await collect(p, 0, signal))[0].uri, uri(9))
})
test('like, dislike, similar, mood, preferred language and skip weights', () => {
  const p = { ...defaults(), mood: 'happy', preferred: ['ru'] }
  const a = track(1),
    b = track(3)
  p.tracks[a.uri] = { ...a, liked: true }
  assert.equal(rank(p, [b, a])[0].uri, a.uri)
  p.tracks[a.uri] = { ...a, skips: 1 }
  assert.equal(rank(p, [a, b])[0].uri, b.uri)
  assert.equal(rank(p, [b, { ...a, mood: 'happy', language: 'ru' }])[0].uri, a.uri)
  p.tracks[a.uri].more = true
  assert.equal(rank(p, [b, a])[0].uri, a.uri)
  p.tracks[a.uri].down = true
  assert.equal(rank(p, [a]).length, 0)
})
test('online model generalizes across artists and persists without counting the same save twice', () => {
  const { observe, prediction, syncLikes } = engine()
  const p = defaults(),
    first = track(5),
    close = { ...track(7), albumId: 'album' },
    other = { ...track(9), genres: ['rock'] }
  first.albumId = 'album'
  assert.equal(syncLikes(p, [first, first]), true)
  assert.equal(syncLikes(p, [first]), false)
  assert.equal(p.model.count, 1)
  assert.ok(prediction(p, close) > prediction(p, other))
  assert.equal(rank(p, [other, close])[0].uri, close.uri)
  const liked = prediction(p, close)
  finish(p, { track: first, ms: 6000, duration: 190000 }, true)
  assert.ok(prediction(p, close) < liked && prediction(p, close) > 0)
  finish(p, { track: first, ms: 85000, duration: 190000 }, true)
  assert.equal(p.model.count, 3)
  for (let i = 0; i < 8; i++) observe(p, first, 'skip')
  assert.ok(prediction(p, close) < 0)
  const store = new Map()
  store.remove = store.delete.bind(store)
  persist(store, p)
  assert.equal(prediction(restore(store), close), prediction(p, close))
})
test('privacy, setting changes, repeats, completion and manual feedback', () => {
  const { observe, prediction } = engine(),
    p = defaults(),
    t = track(12)
  finish(p, { track: t, ms: 4000, duration: 120000, ignore: true }, true)
  assert.equal(p.model, undefined)
  finish(p, { track: t, ms: 110000, duration: 120000 }, true)
  const completion = prediction(p, t)
  assert.ok(completion > 0)
  observe(p, t, 'replay')
  observe(p, t, 'liked')
  observe(p, t, 'more')
  assert.ok(prediction(p, t) > completion)
  const count = p.model.count
  p.learn = false
  observe(p, t, 'down')
  assert.equal(count, p.model.count)
  assert.equal(prediction(p, t), 0)
})
test('Spotify save and quick skip are independent events, private listening stays local to the session', () => {
  const events = {},
    store = new Map()
  store.remove = store.delete.bind(store)
  store.set('quickwave:profile:v3', JSON.stringify({ ...defaults(), ready: true, auto: false }))
  let liked = false,
    now = 4000
  const raw = (n) => ({ ...track(n), artists: [{ uri: track(n).artistId, name: track(n).artist }] })
  const player = {
    data: { item: raw(1) },
    getDuration: () => 200000,
    getProgress: () => 0,
    isPlaying: () => true,
    getHeart: () => liked,
    addEventListener: (k, fn) => (events[k] = fn),
    removeEventListener: () => {},
  }
  const env = {
    Spicetify: { Player: player, LocalStorage: store, Platform: { PlayerAPI: {} }, addToQueue() {} },
    addEventListener: (k, f) => (events[k] = f),
    removeEventListener() {},
  }
  new Function('globalThis', 'setInterval', 'clearInterval', 'Date', code)(
    env,
    (fn, ms) => (events[ms] = fn),
    () => {},
    { now: () => now },
  )
  liked = true
  events[850]()
  events[850]()
  const api = env.QuickWave
  assert.equal(api.snapshot().p.model.count, 1)
  api.feedback('liked')
  now += 1100
  liked = false
  player.data.item = raw(2)
  events.songchange()
  assert.equal(api.snapshot().p.tracks[uri(1)].skips, 1)
  assert.equal(api.snapshot().p.model.count, 3)
  player.data.isPrivateSession = true
  liked = true
  events[850]()
  assert.equal(api.snapshot().p.model.count, 3)
  api.reset(false)
  assert.equal(api.snapshot().p.model, undefined)
  events.pagehide()
})
