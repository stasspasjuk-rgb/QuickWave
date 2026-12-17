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
