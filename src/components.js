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
