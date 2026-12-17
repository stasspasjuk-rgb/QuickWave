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
