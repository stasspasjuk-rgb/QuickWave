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
