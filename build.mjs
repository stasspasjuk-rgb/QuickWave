import fs from 'node:fs'
const read = (f) => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n')
for (const [output, modules] of Object.entries({
  quickwave: [
    'preferences',
    'history',
    'learning',
    'repeat',
    'engine',
    'spotify',
    'sources',
    'queue',
    'updates',
    'controller',
  ],
  index: ['light', 'animation', 'art', 'components', 'onboarding', 'settings', 'page'],
})) {
  let code = modules.map((m) => '// ' + m + '\n' + read('src/' + m + '.js')).join('\n')
  if (output === 'quickwave') code = '(()=>{\n"use strict";\n' + code + '\n})();\n'
  new Function(code)
  fs.writeFileSync('quickwave/' + output + '.js', code)
}
fs.writeFileSync('quickwave/style.css', read('src/font.css') + '\n' + read('src/ui.css'))
