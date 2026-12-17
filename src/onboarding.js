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
