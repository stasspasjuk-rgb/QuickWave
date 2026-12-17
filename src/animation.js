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
    hue.current = uri ? ([...uri].reduce((n, c) => n + c.charCodeAt(0), 0) % 100) - 50 : 0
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
      ctx = c.getContext('2d'),
      motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame,
      last = 0,
      time = 0,
      color = 0
    function draw(now) {
      if (document.hidden) return
      if (!motion.matches) frame = requestAnimationFrame(draw)
      if (last && now - last < (run.current ? 33 : 85) && !motion.matches) return
      time += Math.min(100, now - last) * (run.current ? 0.00085 : 0.00018)
      last = now
      color += (hue.current - color) * 0.035
      const w = c.width,
        H = c.height
      ctx.clearRect(0, 0, w, H)
      const pos = Spicetify.Player.getProgress() / 1000
      const beat = atTime(audio.current?.beats, pos)
      const segment = atTime(audio.current?.segments, pos)
      const power = run.current
        ? waveBeat(pos, beat, segment?.loudness_max, 1) * (0.7 + 0.3 * waveEnergy(pos, segment))
        : 0
      ctx.globalCompositeOperation = 'lighter'
      for (let j = 0; j < 4; j++) {
        const g = ctx.createLinearGradient(0, 0, w, 0)
        ;[207, 248, 298, 342, 22].forEach((a, i) =>
          g.addColorStop(i / 4, 'hsl(' + (a + color + 18 * Math.sin(time + j)) + ' 95% 56%)'),
        )
        ctx.strokeStyle = g
        for (let l = 0; l < 36; l++) {
          const v = l / 35
          ctx.beginPath()
          for (let x = 0; x <= w; x += 8) {
            const u = x / w,
              phase = u * 6.28 + time * 0.7 + j * 1.35
            const y =
              H *
              (0.49 +
                (0.19 + power * 0.035) * Math.sin(phase + v * 1.6) +
                0.09 * Math.cos(phase * 1.7 - time + v) +
                0.09 * Math.sin(u * 11 + time * 1.2 + j) * (v + 0.3))
            ctx.lineTo(x, y)
          }
          ctx.lineWidth = l === 0 ? 48 : 2.6
          ctx.globalAlpha = l === 0 ? 0.033 : 0.025 + 0.24 * Math.pow(1 - v, 6)
          ctx.stroke()
        }
      }
    }
    const resume = () => {
      cancelAnimationFrame(frame)
      last = 0
      draw(performance.now())
    }
    document.addEventListener('visibilitychange', resume)
    motion.addEventListener('change', resume)
    resume()
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', resume)
      motion.removeEventListener('change', resume)
    }
  }, [])
  return h('canvas', { ref: canvas, width: 1120, height: 620 })
}
