async function checkUpdate() {
  const r = await fetch('https://api.github.com/repos/stasspasjuk-rgb/QuickWave/releases/latest', {
    signal: AbortSignal.timeout(12000),
  })
  if (!r.ok) throw Error('GitHub')
  const d = await r.json()
  if (!/^v\d+\.\d+\.\d+$/.test(d.tag_name) || d.prerelease || d.draft) return null
  const installed = [3, 0, 0],
    v = d.tag_name.slice(1).split('.').map(Number)
  const i = v.findIndex((n, i) => n !== installed[i])
  return i >= 0 && v[i] > installed[i] ? { tag: d.tag_name, notes: d.body?.slice(0, 1600) } : null
}
