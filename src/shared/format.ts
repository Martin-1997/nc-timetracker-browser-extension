/** Normalizes user input like "cloud.example.com/" or "https://x/index.php/apps/files" to "https://cloud.example.com". */
export function normalizeServerUrl(input: string): string {
  let s = input.trim()
  if (!s) throw new Error('Please enter your Nextcloud address')
  const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(s)
  if (scheme && !/^https?$/i.test(scheme[1])) throw new Error('Only HTTPS addresses are supported')
  if (!scheme) s = 'https://' + s
  let url: URL
  try {
    url = new URL(s)
  } catch {
    throw new Error('This is not a valid address')
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback(url.hostname))) {
    throw new Error('Only HTTPS addresses are supported – your app password must not travel unencrypted (http is only allowed for localhost)')
  }
  let path = url.pathname
  const idx = path.search(/\/(index\.php|apps|login|ocs|remote\.php)(\/|$)/)
  if (idx >= 0) path = path.slice(0, idx)
  path = path.replace(/\/+$/, '')
  return `${url.protocol}//${url.host}${path}`
}

export function isLoopback(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

/**
 * Match pattern for host permissions, e.g. "https://cloud.example.com/*".
 * The port is deliberately left out: a pattern without a port matches all
 * ports in Chrome and Firefox, while ports in patterns are not portable.
 */
export function originPattern(server: string): string {
  const url = new URL(server)
  return `${url.protocol}//${url.hostname}/*`
}

/** 3725 → "1:02:05" */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

/** Short form for the toolbar badge (max 4 chars): "42m", "1:05", "12h", "99h+" */
export function formatBadge(totalSeconds: number): string {
  const minutes = Math.max(0, Math.floor(totalSeconds / 60))
  if (minutes < 60) return `${minutes}m`
  const h = Math.floor(minutes / 60)
  if (h < 10) return `${h}:${String(minutes % 60).padStart(2, '0')}`
  if (h < 100) return `${h}h`
  return '99h+'
}

/** 1.5 → "1h 30m" */
export function formatHours(hours: number): string {
  const negative = hours < 0
  const totalMinutes = Math.round(Math.abs(hours) * 60)
  const h = Math.floor(totalMinutes / 60)
  const m = totalMinutes % 60
  const text = h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`
  return negative ? `-${text}` : text
}

export interface GoalStatus {
  /** hours to work this period: the goal plus past debt (minus past surplus), >= 0 */
  target: number
  /** 0..1 for the progress bar */
  ratio: number
  percent: number
  done: boolean
  /** hours still missing incl. past debt (>= 0) */
  remaining: number
  /** missing hours from previous periods (negative = surplus) */
  debt: number
}

const round2 = (n: number) => Math.round(n * 100) / 100

/** Progress of a goal in the current period, counting debt (or surplus) from previous periods. */
export function goalStatus(goal: { hours: number; workedHoursCurrentPeriod: number; debtHours: number }): GoalStatus {
  const hours = Number(goal.hours) || 0
  const worked = Number(goal.workedHoursCurrentPeriod) || 0
  const debt = Number(goal.debtHours) || 0
  const target = Math.max(0, round2(hours + debt))
  if (target <= 0) {
    // a surplus from earlier periods already covers this period
    return { target: 0, ratio: 1, percent: 100, done: true, remaining: 0, debt }
  }
  return {
    target,
    ratio: Math.min(1, worked / target),
    percent: Math.round((worked / target) * 100),
    done: worked >= target,
    remaining: Math.max(0, round2(target - worked)),
    debt,
  }
}

/** A readable text color (black/white) for a hex background color. */
export function contrastColor(hex: string | null | undefined): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex ?? '')
  if (!m) return '#000'
  let h = m[1]
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.6 ? '#000' : '#fff'
}

/** Seconds elapsed since a unix timestamp, using a server/client clock offset. */
export function elapsedSince(startUnix: number, nowMs: number = Date.now(), clockOffsetSec = 0): number {
  return Math.max(0, Math.floor(nowMs / 1000) + clockOffsetSec - startUnix)
}

/** Backoff after consecutive failures: 1, 2, 4, 8, 16, 30, 30… minutes. */
export function retryDelayMinutes(failures: number): number {
  if (failures <= 0) return 0
  return Math.min(30, 2 ** (failures - 1))
}
