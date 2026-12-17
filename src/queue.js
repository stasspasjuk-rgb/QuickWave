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
