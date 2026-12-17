import fs from 'node:fs'
import { crc32, deflateRawSync } from 'node:zlib'
import { createHash } from 'node:crypto'
const dir = process.argv[2] || 'dist'
fs.mkdirSync(dir, { recursive: true })
const ver = JSON.parse(fs.readFileSync('quickwave/manifest.json')).version
const chunks = [],
  entries = []
let size = 0
for (const file of ['index.js', 'style.css', 'manifest.json', 'quickwave.js']) {
  const name = Buffer.from('quickwave/' + file)
  const raw = Buffer.from(fs.readFileSync(name, 'utf8').replaceAll('\r\n', '\n'))
  const compressed = deflateRawSync(raw, { level: 9 })
  const header = Buffer.alloc(30)
  header.writeUInt32LE(0x04034b50)
  header.writeUInt16LE(20, 4)
  header.writeUInt16LE(8, 8)
  header.writeUInt16LE(33, 12)
  header.writeUInt32LE(crc32(raw), 14)
  header.writeUInt32LE(compressed.length, 18)
  header.writeUInt32LE(raw.length, 22)
  header.writeUInt16LE(name.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50)
  central.writeUInt16LE(20, 4)
  header.copy(central, 6, 4)
  central.writeUInt32LE(size, 42)
  entries.push(central, name)
  chunks.push(header, name, compressed)
  size += header.length + name.length + compressed.length
}
const end = Buffer.alloc(22)
end.writeUInt32LE(0x06054b50)
end.writeUInt16LE(4, 8)
end.writeUInt16LE(4, 10)
end.writeUInt32LE(Buffer.concat(entries).length, 12)
end.writeUInt32LE(size, 16)
const zip = Buffer.concat([...chunks, ...entries, end])
fs.writeFileSync(dir + '/QuickWave-CustomApp.zip', zip)
const manifest =
  JSON.stringify({ tag: 'v' + ver, sha256: createHash('sha256').update(zip).digest('hex') }, null, 2) + '\n'
for (const dest of ['.', dir]) fs.writeFileSync(dest + '/release.json', manifest)
