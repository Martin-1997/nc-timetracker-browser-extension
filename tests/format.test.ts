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
  it('computes progress', () => {
    expect(goalStatus({ hours: 10, workedHoursCurrentPeriod: 2.5, debtHours: 3 })).toEqual({ ratio: 0.25, percent: 25, done: false, remaining: 7.5, debt: 3 })
  })
  it('caps the bar at 100% but reports the real percentage', () => {
    const s = goalStatus({ hours: 4, workedHoursCurrentPeriod: 6, debtHours: -2 })
    expect(s.ratio).toBe(1)
    expect(s.percent).toBe(150)
    expect(s.done).toBe(true)
    expect(s.remaining).toBe(0)
    expect(s.debt).toBe(-2)
  })
  it('handles a zero target', () => {
    expect(goalStatus({ hours: 0, workedHoursCurrentPeriod: 1, debtHours: 0 })).toMatchObject({ ratio: 0, percent: 0, done: false })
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
