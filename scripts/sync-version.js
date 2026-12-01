// Runs on `npm version <x>`: turns the "Unreleased" section of CHANGELOG.md into the new version.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
const file = resolve(root, 'CHANGELOG.md')
const today = new Date().toISOString().slice(0, 10)
const text = readFileSync(file, 'utf8')
if (text.includes(`## [${version}]`)) {
  console.log(`CHANGELOG already has ${version}`)
} else {
  writeFileSync(file, text.replace('## [Unreleased]', `## [Unreleased]\n\n## [${version}] - ${today}`))
  console.log(`CHANGELOG: Unreleased → ${version}`)
}
