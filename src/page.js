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
