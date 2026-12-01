// Generates dist/<target>/manifest.json from package.json (single source of truth for the version).
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export const GECKO_ID = 'nc-timetracker@browser-extension'

/** "1.2.3-beta.1" → "1.2.3" (browsers only accept dotted integers) */
export function manifestVersion(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version)
  if (!m) throw new Error(`Invalid version: ${version}`)
  return `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}`
}

export function buildManifest(target, pkg) {
  if (target !== 'chrome' && target !== 'firefox') throw new Error(`Unknown target: ${target}`)
  const icons = { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' }
  const manifest = {
    manifest_version: 3,
    name: 'Nextcloud TimeTracker',
    short_name: 'TimeTracker',
    version: manifestVersion(pkg.version),
    description: pkg.description,
    icons,
    action: {
      default_title: 'Nextcloud TimeTracker',
      default_popup: 'popup/index.html',
      default_icon: { 16: icons[16], 32: icons[32] },
    },
    permissions: ['storage', 'alarms'],
    // The Nextcloud address is only known after setup: access to it is requested at runtime.
    optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'self'",
    },
  }
  if (target === 'chrome') {
    manifest.background = { service_worker: 'background.js', type: 'module' }
    manifest.minimum_chrome_version = '116'
    if (pkg.version !== manifest.version) manifest.version_name = pkg.version
  } else {
    manifest.background = { scripts: ['background.js'], type: 'module' }
    manifest.browser_specific_settings = {
      gecko: {
        id: GECKO_ID,
        strict_min_version: '142.0',
        data_collection_permissions: { required: ['none'] },
      },
    }
  }
  return manifest
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2]
  const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'))
  const manifest = buildManifest(target, pkg)
  writeFileSync(resolve(root, 'dist', target, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`manifest.json for ${target} v${manifest.version} written`)
}
