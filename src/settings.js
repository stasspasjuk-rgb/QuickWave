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
