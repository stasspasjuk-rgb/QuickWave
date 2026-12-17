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

// components
const h = (...args) => Spicetify.React.createElement(...args)
const icons = {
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
        [label, on && h('span', { key: 'check' }, icon('check', 16))],
        () => set(multi ? toggle(value, v) : v),
        on ? 'on' : '',
        { key: v, 'aria-pressed': on, style: { '--h': (250 + i * 41) % 360 } },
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
    btn(T('Сбросить настройки', 'Reset settings'), () => set({ ...api.filters(), novelty: 50 }), 'on'),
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
      ),
    ),
    section(
      T('Жанры', 'Genres'),
      choices(genres(T), p.genres, (genres) => set({ genres })),
    ),
    section(
      T('Язык песен', 'Song language'),
      choices(languages, p.languages, (languages) => set({ languages })),
    ),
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
      'QuickWave 3.0.0',
      flag(T('Проверять обновления', 'Check automatically'), p.auto, (auto) => set({ auto })),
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
          h(
            'div',
            { className: 'chips' },
            btn([icon('tune'), T('Настроить', 'Tune wave')], tune, 'glass'),
            active && ib('stop', T('Завершить волну', 'End wave'), api.stop),
          ),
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
              panel.label || (panel === 'search' ? T('Волна по песне', 'Track wave') : title),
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
