# Nextcloud TimeTracker – Browser Extension

A Firefox and Chrome extension for the [Nextcloud TimeTracker app](https://github.com/mtierltd/timetracker).

## Features

- **Timer** (toolbar popup): start and stop the timer, set a description, details, project and tags – also while it is running. Continue recent entries with one click. The toolbar badge shows the elapsed time.
- **Goals**: weekly/monthly goals per project with progress for the current period, remaining time and debt/surplus from earlier periods. Create and delete goals on the manage page.
- **Projects, clients, tags** (manage page): create, rename, delete; set project colors and clients; archive/unarchive projects.
- **Secure login** via Nextcloud [Login Flow v2](https://docs.nextcloud.com/server/latest/developer_manual/client_apis/LoginFlow/index.html) – the extension gets its own app password, never your real password. An app password can also be entered manually. Disconnecting revokes it.

## Requirements

- Nextcloud with the TimeTracker app installed (tested against the API of TimeTracker 1.x)
- Firefox 142+ or Chrome/Chromium/Edge 116+

## Installation

Download the zip for your browser from the [latest release](../../releases/latest).

- **Chrome / Edge**: unzip, open `chrome://extensions`, enable *Developer mode*, *Load unpacked*, select the folder.
- **Firefox**: open `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → select the zip (temporary until restart). Permanent installs need an AMO-signed build.

After installation the setup page opens: enter your Nextcloud address and log in. The extension asks for access to that one server only.

## How it works

The extension talks to the TimeTracker app's AJAX endpoints (`/index.php/apps/timetracker/ajax/…`), authenticating with HTTP Basic auth and an app password. The `OCS-APIRequest: true` header and omitted cookies let these requests pass Nextcloud's CSRF protection without a browser session.

```
src/
  api/         API client, Login Flow v2, types
  background/  service worker / event page: toolbar badge
  popup/       toolbar popup (timer, goals)
  manage/      full-page manager (projects, clients, tags, goals, account)
  components/  shared Vue components
  shared/      formatting, storage, styles
scripts/       manifest generation, packaging, versioning
tests/         Vitest unit and component tests
```

## Development

```sh
npm ci
npm test              # unit tests (Vitest)
npm run build         # dist/chrome and dist/firefox
npm run package       # build + zips in releases/
npm run lint:firefox  # web-ext lint
TARGET=firefox npm run dev   # rebuild on change (then run: node scripts/manifest.js firefox)
```

Load `dist/chrome` as an unpacked extension, or run `npx web-ext run -s dist/firefox` for Firefox.

## Versioning and releases

`package.json` is the single source of truth for the version; the manifests are generated from it at build time. Versions follow [SemVer](https://semver.org/).

1. Add your changes under `## [Unreleased]` in `CHANGELOG.md`.
2. Run `npm version patch|minor|major` (or e.g. `npm version 1.2.0-beta.1`). This bumps `package.json`, turns *Unreleased* into the new version in the changelog, commits and creates the tag `vX.Y.Z`.
3. `git push --follow-tags`

The [Release workflow](.github/workflows/release.yml) then runs the tests, builds both browsers and publishes a GitHub release with `nc-timetracker-chrome-X.Y.Z.zip`, `nc-timetracker-firefox-X.Y.Z.zip` and a source zip (needed for AMO review). Tags with a suffix (`-beta.1`) become pre-releases.

## License

Apache-2.0
