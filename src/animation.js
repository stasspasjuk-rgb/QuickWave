function waveEnergy(position, segment) {
  if (!segment) return 0
  const peak = Math.max(0.015, segment.loudness_max_time || 0.015)
  const elapsed = Math.max(0, position - segment.start)
  const start = segment.loudness_start ?? -60
  const max = segment.loudness_max ?? start
  const end = segment.loudness_end ?? start
  const mix =
    elapsed < peak
      ? elapsed / peak
      : Math.min(1, (elapsed - peak) / Math.max(0.03, segment.duration - peak || 0.2))
  const db = elapsed < peak ? start + (max - start) * mix : max + (end - max) * mix
  return Math.max(0, Math.min(1, (db + 45) / 45))
}

function waveBeat(position, beat, loudness, volume) {
  if (!beat) return 0
  const age = position - beat.start
  const duration = Math.min(0.42, (beat.duration || 0.5) * 0.88)
  if (age < 0 || age >= duration) return 0
  const strength = Number.isFinite(loudness) ? Math.max(0.55, Math.min(1, (loudness + 42) / 42)) : 0.8
  const attack = Math.min(1, age / 0.024)
  return (
    Math.sin((attack * Math.PI) / 2) *
    (1 - age / duration) ** 1.35 *
    strength *
    (0.65 + 0.35 * Math.sqrt(volume))
  )
}
function atTime(events, pos) {
  if (!events?.length) return null
  let lo = 0,
    hi = events.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (events[mid].start <= pos) lo = mid + 1
    else hi = mid
  }
  return events[lo - 1]
}
function Wave({ uri, playing }) {
  const { useEffect, useRef } = Spicetify.React,
    canvas = useRef(),
    audio = useRef(),
    run = useRef(),
    hue = useRef(0)
  run.current = playing
  useEffect(() => {
    let alive = true
    audio.current = null
    hue.current = uri ? ([...uri].reduce((n, c) => n + c.charCodeAt(0), 0) % 72) / 100 : 0
    if (uri && Spicetify.colorExtractor)
      Promise.resolve()
        .then(() => Spicetify.colorExtractor(uri))
        .then((palette) => {
          const hex = palette?.VIBRANT || palette?.PROMINENT || Object.values(palette || {})[0]
          if (!alive || !/^#[0-9a-f]{6}$/i.test(hex)) return
          const [r, g, b] = hex
            .slice(1)
            .match(/../g)
            .map((x) => parseInt(x, 16))
          if (Math.max(r, g, b) - Math.min(r, g, b) > 30)
            hue.current = Math.atan2(Math.sqrt(3) * (g - b), 2 * r - g - b) / 3.4
        })
        .catch(() => {})
    if (uri && Spicetify.getAudioData)
      Promise.resolve()
        .then(() => Spicetify.getAudioData(uri))
        .then((d) => {
          if (alive && d?.beats?.length) audio.current = d
        })
        .catch(() => {})
    return () => {
      alive = false
    }
  }, [uri])
  useEffect(() => {
    const c = canvas.current,
      motion = matchMedia('(prefers-reduced-motion: reduce)')
    let renderer = createLight(c)
    if (!renderer) {
      const fallback = c.nextSibling
      c.hidden = true
      fallback.hidden = false
      renderer = softLight(fallback)
    }
    const surface = c.hidden ? c.nextSibling : c
    let frame,
      last = 0,
      time = 0.45,
      color = 0,
      speed = 0,
      level = 0,
      visible = true
    function draw(now) {
      if (document.hidden || !visible) return
      if (!motion.matches) frame = requestAnimationFrame(draw)
      const dt = last ? Math.min(100, now - last) : 0
      if (last && dt < (run.current || speed > 0.2 ? 15 : 48)) return
      last = now
      speed += ((run.current ? 1 : 0.13) - speed) * (1 - Math.exp(-dt / 430))
      time += dt * 0.00068 * speed
      const angle = (hue.current - color) * 3.4
      color += (Math.atan2(Math.sin(angle), Math.cos(angle)) / 3.4) * (1 - Math.exp(-dt / 1900))
      const pos = Spicetify.Player.getProgress() / 1000
      const beat = atTime(audio.current?.beats, pos),
        segment = atTime(audio.current?.segments, pos)
      const power = run.current
        ? waveBeat(pos, beat, segment?.loudness_max, 1) * (0.7 + 0.3 * waveEnergy(pos, segment))
        : 0
      level += (power - level) * (1 - Math.exp(-dt / 95))
      renderer.draw(time, level, color)
    }
    const resume = () => {
      cancelAnimationFrame(frame)
      last = 0
      draw(performance.now())
    }
    const resize = new ResizeObserver(() => {
      const k = Math.min(0.85, 900 / surface.clientWidth, 620 / surface.clientHeight)
      surface.width = Math.max(2, Math.round(surface.clientWidth * k))
      surface.height = Math.max(2, Math.round(surface.clientHeight * k))
      resume()
    })
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      resume()
    })
    resize.observe(surface)
    observer.observe(surface)
    document.addEventListener('visibilitychange', resume)
    motion.addEventListener('change', resume)
    resume()
    return () => {
      cancelAnimationFrame(frame)
      renderer.dispose()
      observer.disconnect()
      resize.disconnect()
      document.removeEventListener('visibilitychange', resume)
      motion.removeEventListener('change', resume)
    }
  }, [])
  return h(
    'div',
    { className: 'light', 'aria-hidden': true },
    h('canvas', { ref: canvas }),
    h('canvas', { hidden: true }),
  )
}
