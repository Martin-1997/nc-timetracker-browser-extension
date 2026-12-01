import { TimeTrackerClient } from '../api/client'
import { formatBadge, elapsedSince, retryDelayMinutes } from '../shared/format'
import { loadCredentials } from '../shared/storage'

/**
 * Keeps the toolbar badge in sync with the running timer.
 * Polls the server once a minute (alarms survive service worker shutdown).
 */
const ALARM = 'refresh-badge'
const RUNNING_KEY = 'runningCache'
const BACKOFF_KEY = 'pollBackoff'

interface Backoff {
  failures: number
  nextAttempt: number
}

interface RunningCache {
  start: number
  name: string
  clockOffset: number
}

async function render(cache: RunningCache | null, error = false): Promise<void> {
  if (error) {
    await chrome.action.setBadgeText({ text: '!' })
    await chrome.action.setBadgeBackgroundColor({ color: '#e9322d' })
    await chrome.action.setTitle({ title: 'Nextcloud TimeTracker – not connected' })
    return
  }
  if (!cache) {
    await chrome.action.setBadgeText({ text: '' })
    await chrome.action.setTitle({ title: 'Nextcloud TimeTracker – no timer running' })
    return
  }
  const elapsed = elapsedSince(cache.start, Date.now(), cache.clockOffset)
  await chrome.action.setBadgeText({ text: formatBadge(elapsed) })
  await chrome.action.setBadgeBackgroundColor({ color: '#0082c9' })
  chrome.action.setBadgeTextColor?.({ color: '#ffffff' })
  await chrome.action.setTitle({ title: `Running: ${cache.name || 'no description'}` })
}

/** Polls unless backing off after failures; user actions (force) always poll. */
async function refresh(force = false): Promise<void> {
  if (!force) {
    const backoff = (await chrome.storage.local.get(BACKOFF_KEY))[BACKOFF_KEY] as Backoff | undefined
    if (backoff && Date.now() < backoff.nextAttempt) {
      const stored = (await chrome.storage.local.get(RUNNING_KEY))[RUNNING_KEY] as RunningCache | null | undefined
      await render(stored ?? null, !stored)
      return
    }
  }
  await poll()
}

async function poll(): Promise<void> {
  const credentials = await loadCredentials()
  if (!credentials) {
    await chrome.storage.local.remove(RUNNING_KEY)
    await render(null)
    return
  }
  try {
    const client = new TimeTrackerClient(credentials)
    const data = await client.getWorkIntervals()
    const running = data.running?.[0]
    const cache: RunningCache | null = running
      ? { start: running.start, name: running.name, clockOffset: data.now ? data.now - Math.floor(Date.now() / 1000) : 0 }
      : null
    await chrome.storage.local.set({ [RUNNING_KEY]: cache })
    await chrome.storage.local.remove(BACKOFF_KEY)
    await render(cache)
  } catch (e) {
    console.warn('TimeTracker refresh failed', e)
    const prev = (await chrome.storage.local.get(BACKOFF_KEY))[BACKOFF_KEY] as Backoff | undefined
    const failures = (prev?.failures ?? 0) + 1
    await chrome.storage.local.set({ [BACKOFF_KEY]: { failures, nextAttempt: Date.now() + retryDelayMinutes(failures) * 60_000 } })
    const stored = (await chrome.storage.local.get(RUNNING_KEY))[RUNNING_KEY] as RunningCache | null | undefined
    await render(stored ?? null, !stored)
  }
}

function ensureAlarm(): void {
  chrome.alarms.get(ALARM).then((a) => {
    if (!a) chrome.alarms.create(ALARM, { periodInMinutes: 1 })
  })
}

chrome.runtime.onInstalled.addListener((details) => {
  ensureAlarm()
  void refresh()
  if (details.reason === 'install') {
    chrome.tabs.create({ url: chrome.runtime.getURL('manage/index.html#account') })
  }
})
chrome.runtime.onStartup.addListener(() => {
  ensureAlarm()
  void refresh()
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) void refresh()
})
chrome.runtime.onMessage.addListener((msg: { type?: string }) => {
  if (msg?.type === 'refresh') void refresh(true)
})
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'credentials' in changes) void refresh(true)
})

ensureAlarm()
