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
