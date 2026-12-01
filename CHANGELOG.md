# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.1] - 2026-12-01

### Fixed
- Goals now count past debt: the target, progress, percentage and remaining time of the current period include hours missing from previous periods (and are reduced by a surplus).

### Security
- Only HTTPS Nextcloud servers are accepted (http only for localhost/127.0.0.1); the `http://*/*` optional host permission was removed.
- Documented how the app password is stored and recommended disconnecting on shared devices.

### Changed
- Background polling backs off exponentially (up to 30 minutes) after failures.
- CI runs `npm audit`.

## [0.1.0] - 2026-11-30

### Added
- Popup: start/stop the timer with description, details, project and tags; edit the running entry; continue recent entries.
- Popup: goals with progress for the current week/month, remaining time and debt/surplus.
- Manage page: create, rename, recolor, assign clients, archive and remove projects.
- Manage page: create, rename and remove clients and tags; create and delete goals.
- Login with Nextcloud Login Flow v2 (or a manually created app password); disconnect revokes the app password.
- Toolbar badge showing the running timer's elapsed time.
- Builds for Chrome and Firefox (Manifest V3), unit tests, CI and tag-based GitHub releases.
