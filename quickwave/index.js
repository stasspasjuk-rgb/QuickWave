// light
// Polar light field. The slow envelope, rays and inner folds share a continuous phase.
const fieldShader = `
precision highp float;
uniform vec2 size;
uniform float time, energy, shift;
float sq(float x){return x*x;}
float petal(float a,float t) {
  return .11*sin(3.*a+t)+.095*cos(5.*a-.73*t)+.06*sin(2.*a-1.6*t)+.04*cos(8.*a+t*.41);
}
void main() {
  vec2 p=(gl_FragCoord.xy-size*.5)/min(size.y,size.x*.81)*2.;
  p.x*=.86;
  float t=time;
  p+=.045*vec2(sin(t+3.*p.y),cos(t*.8+3.*p.x));
  float r=length(p);
  float a=atan(p.y,p.x);
  float bend=a+.14*sin(4.*r-t)+.1*sin(3.*a+.4*t);
  float core=.47+petal(bend,t)+.04*energy;
  float fan=sin(13.*bend+t)+.72*sin(21.*bend-.6*t)+.43*sin(35.*bend+.8*t);
  float rays=pow(max(0.,.48+.23*fan),5.);
  float reach=core+.14+.12*pow(.5+.5*sin(9.*bend+t*.72),4.)+rays*(.68+.19*energy);
  float light=1.-smoothstep(core-.17,reach+.16,r);
  float halo=exp(-sq(r/(.62+.1*cos(3.*a+t))));
  float edge=exp(-sq((r-core*.85)/.022))*.18+exp(-sq((r-core*.85)/.065))*.22;
  float inner=.23+petal(a+.4*r,-t*.77)*.51+.08*cos(a+t*.8);
  float fold=exp(-sq((r-inner)/.027))*.26+exp(-sq((r-inner)/.08))*.25;
  float band=p.y+.17*sin(a+.7*t)*r+.08*sin(t*.4);
  vec3 c=mix(vec3(.96,.034,.07),vec3(1.,.51,.018),smoothstep(.0,.48,band));
  c=mix(c,vec3(.78,1.,.015),smoothstep(.28,.65,band));
  float f=length(p+vec2(.10*sin(t*.8),.04*cos(t)));
  c=mix(vec3(.92,.03,.77),c,smoothstep(.04,.44,f+.055*sin(a*3.+t)));
  float angle=shift*3.4+.12*sin(t*.71);
  vec3 axis=vec3(.57735027);
  c=max(vec3(0.),c*cos(angle)+cross(axis,c)*sin(angle)+axis*dot(axis,c)*(1.-cos(angle)));
  c+=vec3(.48,.58,.65)*(edge+fold)+.22*vec3(.3,.4,1.)*exp(-sq((r-inner)/.13));
  c*=.81*light+.22*halo+.085*rays*light;
  c*=1.-smoothstep(.68,1.08,abs(p.y));
  c*=1.-smoothstep(.68,1.0,abs(gl_FragCoord.x/size.x*2.-1.));
  gl_FragColor=vec4(vec3(.061)+c*.83,1.);
}`
function createLight(c) {
  const gl = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' })
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, code] of [
    [gl.VERTEX_SHADER, 'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}'],
    [gl.FRAGMENT_SHADER, fieldShader],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const pos = gl.getAttribLocation(program, 'pos')
  gl.enableVertexAttribArray(pos)
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0)
  const loc = (name) => gl.getUniformLocation(program, name)
  const [size, time, energy, shift] = ['size', 'time', 'energy', 'shift'].map(loc)
  return {
    draw(t, level, hue) {
      gl.viewport(0, 0, c.width, c.height)
      gl.uniform2f(size, c.width, c.height)
      gl.uniform1f(time, t)
      gl.uniform1f(energy, level)
      gl.uniform1f(shift, hue)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
    },
  }
}
// Canvas fallback for hardware acceleration disabled in Spotify.
function softLight(c) {
  const ctx = c.getContext('2d')
  return {
    draw(t, level, hue) {
      const w = c.width,
        h = c.height,
        s = Math.min(w * 0.8, h)
      ctx.clearRect(0, 0, w, h)
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.scale(s * 0.61, s * 0.5)
      const g = ctx.createLinearGradient(0, -0.7, 0, 0.7)
      ;['#bde51b', '#ff8810', '#f50a37', '#fa0bc9', '#ff3130', '#bb0709'].forEach((col, i) =>
        g.addColorStop(i / 5, col),
      )
      ctx.fillStyle = g
      for (let j = 0; j < 16; j++) {
        ctx.beginPath()
        for (let i = 0; i < 320; i++) {
          const a = (i * Math.PI) / 160
          const r =
            0.31 +
            0.018 * j +
            0.096 * Math.sin(3 * a + t) +
            0.058 * Math.cos(5 * a - t) +
            0.05 * level +
            0.025 * j * Math.pow(0.5 + 0.5 * Math.sin(14 * a + 0.5 * t), 14)
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        ctx.closePath()
        ctx.globalAlpha = 0.13
        ctx.fill()
      }
      ctx.restore()
      c.style.filter = 'blur(12px) hue-rotate(' + hue * 180 + 'deg)'
    },
    dispose() {},
  }
}

// animation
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

// art
// Original two-tone miniatures in a shared 64-unit grid.
const miniatures = {
  pop: [
    '#a93e7e',
    'M31 2Q35 26 58 30Q35 34 31 60Q27 35 4 30Q27 26 31 2Z',
    'M52 2L55 10L63 13L55 16L52 24L49 16L41 13L49 10Z',
  ],
  rap: [
    '#a04f31',
    'M12 38L29 21L44 36L24 52Q14 58 8 52Q3 46 12 38Z',
    'M27 21A16 16 0 1 1 44 38ZM14 38L24 48L21 51L11 41Z',
  ],
  'hip hop': [
    '#5645ba',
    'M4 20H60V53H4ZM12 10H52V17H47V14H17V17H12Z',
    'M10 37A9 9 0 1 0 28 37A9 9 0 1 0 10 37M36 37A9 9 0 1 0 54 37A9 9 0 1 0 36 37',
  ],
  rock: [
    '#b33641',
    'M21 25Q29 19 39 28Q47 37 39 43C32 45 38 59 19 59C-1 59 0 35 13 34Q22 34 21 25Z',
    'M25 35L46 13L47 8L57 2L63 8L57 18L52 19L30 40ZM13 44L17 40L25 48L21 52Z',
  ],
  electronic: [
    '#255caa',
    'M3 28H9V40H3ZM13 15H19V51H13ZM23 6H29V59H23ZM33 24H39V44H33ZM43 13H49V53H43ZM53 26H59V39H53Z',
    'M3 30H9V40H3ZM13 30H19V51H13ZM23 30H29V59H23ZM33 30H39V44H33ZM43 30H49V53H43ZM53 30H59V39H53Z',
  ],
  phonk: [
    '#713da3',
    'M4 39L14 19Q32 13 50 19L60 39V54H49V49H15V54H4Z',
    'M13 31L19 22H45L51 31ZM9 36L23 38V43L10 41ZM55 36L41 38V43L54 41Z',
  ],
  indie: [
    '#337564',
    'M32 20C14 -9 0 24 20 30C-9 37 15 64 28 44C34 74 61 48 43 37C74 32 51 3 39 23Q36 14 32 20Z',
    'M24 32A8 8 0 1 0 40 32A8 8 0 1 0 24 32',
  ],
  jazz: [
    '#936425',
    'M3 29H30Q46 27 56 12V55Q46 40 30 39H3ZM11 18H16V28H11ZM20 18H25V28H20ZM29 18H34V28H29Z',
    'M51 34Q51 11 57 11Q63 11 63 34Q63 56 57 56Q51 56 51 34Z',
  ],
  metal: ['#525974', 'M3 9L28 28L32 6L36 28L61 9L46 43L42 31L32 60L22 31L18 43Z', 'M32 6L36 28L61 9L32 45Z'],
  classical: [
    '#805297',
    'M6 9H58V55H6Z',
    'M13 9H19V35H16V55H14V35H13ZM23 9H29V35H26V55H24V35H23ZM38 9H44V35H41V55H39V35H38ZM48 9H54V35H51V55H49V35H48ZM31 35H33V55H31Z',
  ],
  alternative: ['#336f8b', 'M32 3L62 56H2ZM32 22L17 47H47Z', 'M32 22L47 47H17Z'],
  soul: [
    '#ac415f',
    'M32 56C19 45 2 34 4 19C6 3 26 4 32 18C38 4 58 3 60 19C62 34 45 45 32 56Z',
    'M32 56V18C38 4 58 3 60 19C62 34 45 45 32 56Z',
  ],
  'r&b': [
    '#534b9b',
    'M46 8A27 27 0 1 0 57 49Q17 46 46 8Z',
    'M48 13L51 24L62 27L51 30L48 41L45 30L34 27L45 24Z',
  ],
  dance: [
    '#8e3b91',
    'M6 32A26 26 0 1 0 58 32A26 26 0 1 0 6 32',
    'M8 30H56V34H8ZM30 6H34V58H30ZM13 16H51V19H13ZM13 45H51V48H13ZM19 10H22V54H19ZM42 10H45V54H42Z',
  ],
  folk: [
    '#657337',
    'M28 52Q1 44 10 15Q37 17 28 52ZM34 38Q28 9 56 5Q64 31 34 38Z',
    'M28 59L31 34L34 59ZM36 54Q40 35 59 37Q58 54 36 54Z',
  ],
  house: [
    '#286b79',
    'M4 29L32 4L60 29V56H4Z',
    'M15 35A17 17 0 1 0 49 35A17 17 0 1 0 15 35M27 35A5 5 0 1 0 37 35A5 5 0 1 0 27 35',
  ],
  familiar: ['#fb3556'],
  balance: [
    '#69daff',
    'M4 32A20 20 0 1 0 44 32A20 20 0 1 0 4 32',
    'M20 32A20 20 0 1 0 60 32A20 20 0 1 0 20 32',
  ],
  discovery: ['#ffc124'],
}
function artwork(v) {
  const [color, shape, accent] = miniatures[v]
  const [, main, facet] = shape ? miniatures[v] : miniatures[v === 'familiar' ? 'soul' : 'pop']
  const id = 'qw-g-' + v.replace(/[^a-z]/g, '')
  return h(
    'svg',
    { key: 'art', className: 'art', viewBox: '0 0 64 64', 'aria-hidden': true },
    h(
      'defs',
      null,
      h(
        'linearGradient',
        { id, x1: '10%', y1: '0%', x2: '85%', y2: '100%' },
        h('stop', { offset: '0%', stopColor: '#fff' }),
        h('stop', { offset: '54%', stopColor: 'var(--ink,' + color + ')' }),
        h('stop', { offset: '100%', stopColor: color }),
      ),
    ),
    h('path', { d: main, fill: 'url(#' + id + ')', fillRule: 'evenodd' }),
    h('path', { d: facet, fill: color, fillRule: 'evenodd', opacity: 0.8 }),
  )
}
const moodColors = {
  any: ['#ffaf55', '#ef4ccb'],
  upbeat: ['#ffb41c', '#e7360d'],
  happy: ['#e1f315', '#24bf38'],
  calm: ['#10dcb8', '#0186d4'],
  sad: ['#248bff', '#571cdb'],
  energy: ['#ff7954', '#e10a38'],
  romance: ['#ffabba', '#e33992'],
  focus: ['#d4afff', '#7356d7'],
}

// components
const h = (...args) => Spicetify.React.createElement(...args)
const icons = {
  reset: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  play: 'M6 4Q6 2 8 3L21 11Q23 12 21 13L8 21Q6 22 6 20Z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  full: 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
  close: 'M5 5l14 14M19 5L5 19',
  liked: 'M12 21 3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z',
  down: 'M12 21 3 12C-2 5 7 0 10 5L8 10l5 2-1 4 5-6-5-2 3-4C22 1 25 9 20 13Z',
  next: 'M5 5l11 7L5 19ZM19 5v14',
  back: 'M19 5 8 12l11 7ZM5 5v14',
  more: 'M12 3v18M3 12h18',
  search: 'M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0',
  wave: 'M1 12h3l3-7 5 15 4-13 3 5h4',
  check: 'M4 13l5 5L20 6',
  stop: 'M5 5h14v14H5Z',
}
function icon(name, size = 20) {
  return h(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: ['play', 'pause', 'stop'].includes(name) ? 'currentColor' : 'none',
      stroke: 'currentColor',
      strokeWidth: 1.9,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': true,
    },
    h('path', { d: icons[name] }),
  )
}
function btn(label, onClick, cls = '', props = {}) {
  return h('button', { type: 'button', onClick, className: cls, ...props }, label)
}
function ib(id, title, fn, cls = '') {
  return btn(icon(id), fn, 'round ' + cls, { title, 'aria-label': title })
}
const toggle = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])
function choices(map, value, set, cls = '') {
  return h(
    'div',
    { className: 'chips ' + cls },
    ...Object.entries(map).map(([v, label], i) => {
      const multi = Array.isArray(value),
        on = multi ? value.includes(v) : value === v
      return btn(
        [
          cls === 'cards' || cls === 'modes' || cls === 'tiles'
            ? artwork(v)
            : cls === 'moods'
              ? h('i', {
                  key: 'm',
                  style: { background: 'linear-gradient(' + moodColors[v].join(',') + ')' },
                })
              : null,
          h('span', { key: 'name' }, label),
          on && h('span', { key: 'check', className: 'tick' }, icon('check', 14)),
        ],
        () => set(multi ? toggle(value, v) : v),
        on ? 'on' : '',
        { key: v, 'aria-pressed': on, style: { '--tone': miniatures[v]?.[0] } },
      )
    }),
  )
}
function genres(T) {
  return {
    pop: T('Поп', 'Pop'),
    rap: T('Рэп', 'Rap'),
    'hip hop': T('Хип-хоп', 'Hip-hop'),
    rock: T('Рок', 'Rock'),
    electronic: T('Электроника', 'Electronic'),
    phonk: T('Фонк', 'Phonk'),
    indie: T('Инди', 'Indie'),
    jazz: T('Джаз', 'Jazz'),
    metal: T('Метал', 'Metal'),
    classical: T('Классика', 'Classical'),
    alternative: T('Альтернатива', 'Alternative'),
    soul: T('Соул', 'Soul'),
    'r&b': 'R&B',
    dance: T('Танцевальная', 'Dance'),
    folk: T('Фолк', 'Folk'),
    house: T('Хаус', 'House'),
  }
}
const languages = {
  ru: 'Русский',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ko: '한국어',
  ja: '日本語',
}
const section = (label, ...children) => h('section', null, h('h3', null, label), ...children)
function flag(label, checked, change) {
  return h(
    'label',
    null,
    h('input', { type: 'checkbox', checked: !!checked, onChange: (e) => change(e.target.checked) }),
    h('span', { className: 'box' }, icon('check', 16)),
    label,
  )
}
function preferences(T, p, set) {
  return h(
    'div',
    null,
    section(
      T('Знакомое', 'Familiar') +
        ' ' +
        (100 - p.novelty) +
        '%   /   ' +
        T('Новое', 'New') +
        ' ' +
        p.novelty +
        '%',
      h('input', {
        type: 'range',
        min: 0,
        max: 100,
        value: p.novelty,
        onChange: (e) => set({ novelty: +e.target.value, mode: 'balance' }),
      }),
    ),
    section(
      T('Предпочитаемые языки', 'Preferred languages'),
      choices(languages, p.preferred, (preferred) => set({ preferred })),
    ),
    flag(T('Разрешать музыку с ненормативной лексикой', 'Allow explicit music'), p.explicit, (explicit) =>
      set({ explicit }),
    ),
    flag(
      T(
        'Использовать историю Spotify и учиться на прослушиваниях',
        'Use Spotify history and learn from playback',
      ),
      p.learn,
      (learn) => set({ learn }),
    ),
  )
}
function Results({ api, T, selected, change, launch }) {
  const { useState, useEffect } = Spicetify.React
  const [q, input] = useState(''),
    [list, show] = useState([]),
    [loading, wait] = useState(true),
    [failed, fail] = useState(false),
    [n, retry] = useState(0)
  const seed = selected?.at(-1)
  useEffect(() => {
    const c = new AbortController()
    wait(true)
    fail(false)
    const timer = setTimeout(async () => {
      try {
        const items = selected
          ? await api.artists(q.trim(), seed, c.signal)
          : q.trim()
            ? await api.songs(q.trim(), c.signal)
            : []
        if (!c.signal.aborted)
          show((old) =>
            selected && !q && seed
              ? [...new Map([...items, ...old].map((a) => [a.id, a])).values()].slice(0, 20)
              : items,
          )
      } catch {
        if (!c.signal.aborted) fail(true)
      } finally {
        if (!c.signal.aborted) wait(false)
      }
    }, 330)
    return () => {
      clearTimeout(timer)
      c.abort()
    }
  }, [q, seed?.id, n])
  const card = (a) => {
    const on = selected.some((x) => x.id === a.id)
    return btn(
      [
        a.photo ? h('img', { key: 'image', src: a.photo, alt: '' }) : h('b', { key: 'initial' }, a.name[0]),
        a.name,
      ],
      () => change(on ? selected.filter((x) => x.id !== a.id) : [...selected, a]),
      on ? 'on' : '',
      { key: a.id, 'aria-pressed': on },
    )
  }
  return h(
    'div',
    null,
    h('input', {
      type: 'search',
      placeholder: selected ? T('Найти исполнителя', 'Search artists') : T('Найти песню', 'Search tracks'),
      value: q,
      onChange: (e) => input(e.target.value),
    }),
    selected?.length > 0 &&
      h(
        'div',
        { className: 'chips' },
        ...selected.map((a) =>
          btn(a.name + ' ×', () => change(selected.filter((x) => x.id !== a.id)), 'on', { key: a.id }),
        ),
      ),
    selected &&
      !q &&
      h('h3', null, seed ? T('Ещё для вас', 'More for you') : T('Популярные исполнители', 'Popular artists')),
    loading && (!selected || !list.length || q)
      ? h('div', { className: 'skeleton' })
      : failed
        ? btn(T('Ошибка Spotify · Повторить', 'Spotify error · Retry'), () => retry(n + 1))
        : !list.length
          ? selected || q
            ? T('Ничего не найдено', 'No results')
            : null
          : selected
            ? h('div', { className: 'artists' }, ...list.map(card))
            : h(
                'div',
                { className: 'songs' },
                ...list.map((t) => btn(t.name + ' · ' + t.artist, () => launch(t.uri), '', { key: t.uri })),
              ),
  )
}

// onboarding
function Onboarding({ api, T, p, close }) {
  const { useState } = Spicetify.React
  const [step, go] = useState(0),
    [d, update] = useState({ ...p })
  const set = (v) => update({ ...d, ...v })
  return h(
    'div',
    { className: 'setup', key: step },
    h('small', null, T('МУЗЫКАЛЬНЫЙ ВКУС', 'MUSIC TASTE') + '   /   0' + (step + 1) + ' — 03'),
    h(
      'h2',
      null,
      [
        T('Кого вы любите?', 'Who do you love?'),
        T('Любимые жанры', 'Favorite genres'),
        T('Настройте волну', 'Tune your wave'),
      ][step],
    ),
    !step
      ? h(
          'div',
          null,
          h(
            'p',
            null,
            T('Выберите минимум трёх исполнителей', 'Pick at least three artists') + ' · ' + d.artists.length,
          ),
          h(Results, { api, T, selected: d.artists, change: (artists) => set({ artists }) }),
        )
      : step === 1
        ? choices(genres(T), d.favorites, (favorites) => set({ favorites }), 'cards')
        : preferences(T, d, set),
    h(
      'footer',
      null,
      (step > 0 || p.ready) && btn(T('Назад', 'Back'), () => (step ? go(step - 1) : close())),
      btn(
        step < 2 ? T('Продолжить', 'Continue') : T('Включить волну', 'Play wave'),
        () => {
          if (step < 2) return go(step + 1)
          const { artists, favorites, preferred, novelty, explicit, learn, mode } = d
          api.settings({ artists, favorites, preferred, novelty, explicit, learn, mode, ready: true })
          close()
          api.launch()
        },
        'primary',
        { disabled: d.artists.length < 3 || (step === 1 && !d.favorites.length) },
      ),
    ),
  )
}

// settings
function Settings({ api, state, T, open }) {
  const { p, current, pending, diagnostics, update } = state
  const set = api.settings
  const [message, notify] = Spicetify.React.useState('')
  const confirmAction = (label, action) => btn(label, () => open({ label, action }), 'danger')
  const protocol = (action) => {
    notify(
      T(
        'Если окно не открылось, запустите QuickWave-Setup.exe.',
        'If no window opens, run QuickWave-Setup.exe.',
      ),
    )
    location.href = 'quickwave://' + action
  }
  const report = (t) =>
    t &&
    h(
      'pre',
      null,
      t.name +
        ' · ' +
        t.source +
        ' · ' +
        t.score +
        '\n' +
        (t.known ? T('Знакомое', 'Familiar') : T('Открытие', 'Discovery')) +
        ' · ' +
        Object.entries(t.signals)
          .filter(([, n]) => n)
          .map(([k, n]) => k + ' ' + Number(n.toFixed(2)))
          .join(' / '),
    )
  return h(
    'div',
    null,

    section(
      T('Настроение', 'Mood'),
      choices(
        {
          any: T('Любое', 'Any'),
          upbeat: T('Бодрое', 'Upbeat'),
          happy: T('Весёлое', 'Happy'),
          calm: T('Спокойное', 'Calm'),
          sad: T('Грустное', 'Sad'),
          energy: T('Энергичное', 'Energetic'),
          romance: T('Романтичное', 'Romantic'),
          focus: T('Фокус', 'Focus'),
        },
        p.mood,
        (mood) => set({ mood }),
        'moods',
      ),
    ),
    section(
      T('Характер музыки', 'Character'),
      choices(
        {
          balance: T('Баланс', 'Balance'),
          familiar: T('Знакомое', 'Familiar'),
          discovery: T('Открытия', 'Discovery'),
        },
        p.mode,
        (mode) => set({ mode }),
        'modes',
      ),
    ),
    section(
      T('Жанры', 'Genres'),
      choices(genres(T), p.genres, (genres) => set({ genres }), 'tiles'),
    ),
    section(
      T('Язык песен', 'Song language'),
      choices(languages, p.languages, (languages) => set({ languages })),
    ),
    btn(T('Сбросить настройки', 'Reset settings'), () => set({ ...api.filters(), novelty: 50 }), 'on'),
    section(
      T('Музыкальные предпочтения', 'Music preferences'),
      btn(T('Изменить музыкальные предпочтения', 'Edit music preferences'), () => open('edit')),
      flag(T('Разрешать музыку с ненормативной лексикой', 'Allow explicit music'), p.explicit, (explicit) =>
        set({ explicit }),
      ),
    ),
    current &&
      section(
        current.name,
        h(
          'div',
          { className: 'chips' },
          ...['artist', 'track'].map((k, i) =>
            confirmAction(
              i ? T('Заблокировать трек', 'Block track') : T('Заблокировать исполнителя', 'Block artist'),
              () => api.feedback(k),
            ),
          ),
        ),
      ),
    (p.banned.length > 0 || p.blocked.length > 0) &&
      confirmAction(T('Снять блокировки', 'Clear blocks'), () => set({ banned: [], blocked: [] })),
    section(
      'QuickWave 3.0.2',
      flag(T('Учиться на прослушиваниях Spotify', 'Learn from Spotify playback'), p.learn, (learn) =>
        set({ learn }),
      ),
      p.learn && h('p', null, T('Сигналов для обучения · ', 'Learning signals · ') + (p.model?.count || 0)),
      flag(T('Показывать уведомления об обновлениях', 'Show update notifications'), p.auto, (auto) => set({ auto })),
      btn(T('Проверить сейчас', 'Check now'), async () => {
        try {
          notify((await api.check()) ? '' : T('Обновлений нет', 'Up to date'))
        } catch {
          notify(T('GitHub недоступен', 'GitHub unavailable'))
        }
      }),
      message,
      update && h('pre', null, update.tag + '\n' + update.notes),
      /Win/.test(navigator.platform)
        ? h(
            'div',
            { className: 'chips' },
            update && btn(T('Обновить', 'Update'), () => protocol('update'), 'primary'),
            btn(T('Восстановить QuickWave', 'Repair QuickWave'), () => protocol('repair')),
          )
        : h(
            'a',
            { href: 'https://github.com/stasspasjuk-rgb/QuickWave/releases/latest', target: '_blank' },
            T('Открыть релизы', 'Open releases'),
          ),
      flag(T('Диагностика', 'Diagnostics'), p.debug, (debug) => set({ debug })),
      p.debug &&
        h(
          'div',
          null,
          report(current?.source && current),
          report(pending),
          h('pre', null, diagnostics.map((d) => d.join(' · ')).join('\n')),
        ),
    ),
    h(
      'div',
      { className: 'chips' },
      confirmAction(T('Очистить историю прослушиваний', 'Clear listening history'), () => api.reset(false)),
      confirmAction(T('Полностью сбросить QuickWave', 'Reset all QuickWave data'), () => api.reset(true)),
    ),
  )
}

// page
function render() {
  return h(QuickWavePage)
}
function QuickWavePage() {
  const { useState, useEffect } = Spicetify.React
  const [state, show] = useState(null),
    [panel, open] = useState(null),
    [full, expand] = useState(false),
    [, tick] = useState(0)
  const api = globalThis.QuickWave
  useEffect(() => {
    let off, timer
    function connect() {
      const a = globalThis.QuickWave
      if (!a) return (timer = setTimeout(connect, 400))
      show(a.snapshot())
      off = a.subscribe(show)
    }
    connect()
    const id = setInterval(() => tick((x) => x + 1), 900)
    return () => {
      clearInterval(id)
      clearTimeout(timer)
      off?.()
    }
  }, [])
  useEffect(() => {
    const key = (e) => {
      if (e.key === 'Escape') {
        if (panel) open(null)
        else expand(false)
      }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [panel])
  useEffect(() => {
    if (!state?.p.ready) expand(false)
  }, [state?.p.ready])
  if (!state || !api)
    return h('div', { className: 'qw' }, h('div', { className: 'skeleton' }), 'QuickWave · Spicetify…')
  const { p, current: t, active, error, busy, update } = state
  const T = (ru, en) => (p.lang === 'ru' ? ru : en)
  const player = Spicetify.Player,
    playing = player.isPlaying()
  const setup = !p.ready || panel === 'edit'
  const close = () => open(null)
  const play = () => (state.start ? api.launch(state.seed) : active ? player.togglePlay() : api.launch())
  const tune = () => open('settings')
  const title = T('Моя волна', 'My Wave')
  const note = {
    empty: T('Нет треков с этими фильтрами. Измените настройки.', 'No matches. Adjust filters.'),
    queue: T('Очередь недоступна', 'Queue unavailable'),
    limit: T('Лимит запросов Spotify. Повторим позже.', 'Spotify rate limit. Retrying later.'),
    network: T('Нет ответа Spotify. Повторим позже.', 'Spotify unavailable. Retrying later.'),
  }[error]
  const root = h(
    'div',
    { className: 'qw' + (full ? ' expanded' : '') },
    !setup && h(Wave, { uri: t?.uri, playing: active && !state.start && playing }),
    h(
      'header',
      null,
      h('strong', null, icon('wave', 28), 'QuickWave'),
      btn(p.lang === 'ru' ? 'EN' : 'RU', () => api.settings({ lang: p.lang === 'ru' ? 'en' : 'ru' })),
      !setup && active && ib('stop', T('Завершить волну', 'End wave'), api.stop),
      !setup && ib('search', T('Волна по песне', 'Track wave'), () => open('search')),
      !setup && ib(full ? 'close' : 'full', T('Во весь экран', 'Full screen'), () => expand(!full)),
    ),
    state.storageError && h('p', null, T('Ошибка локального хранилища', 'Storage error')),
    setup
      ? h(Onboarding, { api, T, p, close })
      : h(
          'main',
          null,
          update && btn(T('Доступна версия ', 'Update available ') + update.tag, tune, 'on'),
          btn([icon(active && !state.start && playing ? 'pause' : 'play', 48), title], play, 'hero', {
            disabled: busy && state.start,
          }),
          h('div', { className: 'chips' }, btn([icon('tune'), T('Настроить', 'Tune wave')], tune, 'glass')),
          busy && !state.pending && h('div', { className: 'loader' }),
          note && h('p', { role: 'alert' }, note),
          t &&
            (active || full) &&
            h(
              'div',
              { className: 'now' },
              t.cover && h('img', { src: t.cover, alt: '' }),
              h('strong', null, t.name),
              h('span', null, t.artist),
              full && h('progress', { value: player.getProgress() || 0, max: player.getDuration() || 1 }),
              h(
                'div',
                { className: 'chips' },
                ib(
                  'down',
                  T('Не нравится', 'Dislike'),
                  () => api.feedback('down'),
                  p.tracks[t.uri]?.down ? 'on' : '',
                ),
                full && ib('back', T('Назад', 'Previous'), () => player.back()),
                full &&
                  ib(
                    playing ? 'pause' : 'play',
                    T('Воспроизведение', 'Playback'),
                    () => player.togglePlay(),
                    'primary',
                  ),
                ib('next', T('Далее', 'Next'), () => player.next()),
                ib(
                  'liked',
                  T('Нравится', 'Like'),
                  () => api.feedback('liked'),
                  p.tracks[t.uri]?.liked ? 'on' : '',
                ),
                ib(
                  'more',
                  T('Больше похожих', 'More like this'),
                  () => api.feedback('more'),
                  p.tracks[t.uri]?.more ? 'on' : '',
                ),
              ),
            ),
        ),
    panel &&
      !setup &&
      h(
        'div',
        { className: 'shade', onClick: close },
        h(
          'aside',
          { role: 'dialog', 'aria-modal': true, onClick: (e) => e.stopPropagation() },
          h(
            'header',
            null,
            h(
              'strong',
              null,
              panel.label ||
                (panel === 'search'
                  ? T('Волна по песне', 'Track wave')
                  : T('Настроить Мою волну', 'Tune My Wave')),
            ),
            panel === 'settings' &&
              ib('reset', T('Сбросить настройки', 'Reset settings'), () =>
                api.settings({ ...api.filters(), novelty: 50 }),
              ),
            ib('close', T('Закрыть', 'Close'), close),
          ),
          panel.action
            ? h(
                'div',
                { className: 'chips' },
                btn(T('Отмена', 'Cancel'), close),
                btn(
                  T('Подтвердить', 'Confirm'),
                  () => {
                    panel.action()
                    close()
                  },
                  'danger',
                ),
              )
            : panel === 'search'
              ? h(Results, {
                  api,
                  T,
                  launch: (uri) => {
                    close()
                    api.launch(uri)
                  },
                })
              : h(Settings, { api, state, T, open }),
        ),
      ),
  )
  return full && Spicetify.ReactDOM?.createPortal
    ? Spicetify.ReactDOM.createPortal(root, document.body)
    : root
}
