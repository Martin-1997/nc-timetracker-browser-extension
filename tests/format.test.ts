import { describe, expect, it } from 'vitest'
import { retryDelayMinutes, contrastColor, elapsedSince, formatBadge, formatDuration, formatHours, goalStatus, normalizeServerUrl, originPattern } from '../src/shared/format'

describe('normalizeServerUrl', () => {
  it.each([
    ['cloud.example.com', 'https://cloud.example.com'],
    ['https://cloud.example.com/', 'https://cloud.example.com'],
    ['  https://cloud.example.com:8443  ', 'https://cloud.example.com:8443'],
    ['http://localhost:8080/', 'http://localhost:8080'],
    ['http://127.0.0.1', 'http://127.0.0.1'],
    ['https://example.com/nextcloud/', 'https://example.com/nextcloud'],
    ['https://example.com/nextcloud/index.php/apps/timetracker/', 'https://example.com/nextcloud'],
    ['https://cloud.example.com/apps/files/?dir=/', 'https://cloud.example.com'],
    ['https://cloud.example.com/login?redirect_url=x', 'https://cloud.example.com'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected)
  })
  it('rejects empty and invalid input', () => {
    expect(() => normalizeServerUrl(' ')).toThrow()
    expect(() => normalizeServerUrl('https://exa mple')).toThrow()
  })
  it('rejects plain HTTP except for loopback addresses', () => {
    expect(() => normalizeServerUrl('http://cloud.example.com')).toThrow(/HTTPS/)
    expect(() => normalizeServerUrl('ftp://cloud.example.com')).toThrow(/HTTPS/)
  })
})

describe('originPattern', () => {
  // A pattern without a port matches every port in Chrome and Firefox,
  // so servers on e.g. :8443 are covered.
  it('builds a host permission pattern without port or path', () => {
    expect(originPattern('https://example.com:8443/nextcloud')).toBe('https://example.com/*')
  })
})

describe('durations', () => {
  it('formats seconds as h:mm:ss', () => {
    expect(formatDuration(0)).toBe('0:00:00')
    expect(formatDuration(3725)).toBe('1:02:05')
    expect(formatDuration(-5)).toBe('0:00:00')
    expect(formatDuration(36000)).toBe('10:00:00')
  })
  it('formats short badge texts of at most 4 characters', () => {
    expect(formatBadge(59)).toBe('0m')
    expect(formatBadge(42 * 60)).toBe('42m')
    expect(formatBadge(65 * 60)).toBe('1:05')
    expect(formatBadge(12 * 3600)).toBe('12h')
    expect(formatBadge(200 * 3600)).toBe('99h+')
    for (const s of [0, 600, 3600, 36000, 360000, 3600000]) expect(formatBadge(s).length).toBeLessThanOrEqual(4)
  })
  it('formats hours', () => {
    expect(formatHours(1.5)).toBe('1h 30m')
    expect(formatHours(2)).toBe('2h')
    expect(formatHours(0.25)).toBe('15m')
    expect(formatHours(0)).toBe('0m')
    expect(formatHours(-1.5)).toBe('-1h 30m')
  })
  it('computes elapsed time with a clock offset', () => {
    expect(elapsedSince(1000, 1_060_000)).toBe(60)
    expect(elapsedSince(1000, 1_060_000, 5)).toBe(65)
    expect(elapsedSince(2000, 1_000_000)).toBe(0)
  })
})

describe('goalStatus', () => {
  it('adds past debt to the target', () => {
    expect(goalStatus({ hours: 10, workedHoursCurrentPeriod: 2.5, debtHours: 3 })).toEqual({ target: 13, ratio: 2.5 / 13, percent: 19, done: false, remaining: 10.5, debt: 3 })
  })
  it('is not reached when only the base goal is met but debt remains', () => {
    const s = goalStatus({ hours: 10, workedHoursCurrentPeriod: 10, debtHours: 5 })
    expect(s.done).toBe(false)
    expect(s.remaining).toBe(5)
    expect(s.percent).toBe(67)
  })
  it('subtracts a past surplus from the target', () => {
    const s = goalStatus({ hours: 10, workedHoursCurrentPeriod: 6, debtHours: -4 })
    expect(s.target).toBe(6)
    expect(s.done).toBe(true)
    expect(s.remaining).toBe(0)
    expect(s.percent).toBe(100)
  })
  it('caps the bar at 100% but reports the real percentage', () => {
    const s = goalStatus({ hours: 4, workedHoursCurrentPeriod: 6, debtHours: 0 })
    expect(s.ratio).toBe(1)
    expect(s.percent).toBe(150)
  })
  it('treats a surplus that covers the whole period as reached', () => {
    expect(goalStatus({ hours: 4, workedHoursCurrentPeriod: 0, debtHours: -10 })).toMatchObject({ target: 0, ratio: 1, done: true, remaining: 0 })
  })
  it('matches the server\'s totalRemainingHours', () => {
    const goal = { hours: 8, workedHoursCurrentPeriod: 3.25, debtHours: 6.5 }
    expect(goalStatus(goal).remaining).toBe(8 + 6.5 - 3.25)
  })
})

describe('contrastColor', () => {
  it('picks readable text colors', () => {
    expect(contrastColor('#ffffff')).toBe('#000')
    expect(contrastColor('#000')).toBe('#fff')
    expect(contrastColor('#0082c9')).toBe('#fff')
    expect(contrastColor(null)).toBe('#000')
    expect(contrastColor('red')).toBe('#000')
  })
})

describe('retryDelayMinutes', () => {
  it('backs off exponentially up to 30 minutes', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map(retryDelayMinutes)).toEqual([0, 1, 2, 4, 8, 16, 30, 30])
  })
})
