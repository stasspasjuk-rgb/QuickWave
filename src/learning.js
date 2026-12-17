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
