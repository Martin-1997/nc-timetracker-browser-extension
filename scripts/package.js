// Zips dist/chrome and dist/firefox into releases/, plus a source archive for AMO review.
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { ZipArchive } from 'archiver'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const out = resolve(root, 'releases')
mkdirSync(out, { recursive: true })

function zip(file, fill) {
  return new Promise((ok, fail) => {
    const stream = createWriteStream(resolve(out, file))
    const archive = new ZipArchive({ zlib: { level: 9 } })
    stream.on('close', () => {
      console.log(`${file} (${archive.pointer()} bytes)`)
      ok()
    })
    archive.on('error', fail)
    archive.pipe(stream)
    fill(archive)
    archive.finalize()
  })
}

await zip(`nc-timetracker-chrome-${version}.zip`, (a) => a.directory(resolve(root, 'dist/chrome'), false))
await zip(`nc-timetracker-firefox-${version}.zip`, (a) => a.directory(resolve(root, 'dist/firefox'), false))
await zip(`nc-timetracker-source-${version}.zip`, (a) =>
  a.glob('**/*', { cwd: root, dot: true, ignore: ['node_modules/**', 'dist/**', 'releases/**', '.git/**', 'coverage/**'] }),
)
