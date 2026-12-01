import type { Credentials } from '../api/types'
import { TimeTrackerClient } from '../api/client'

const KEY = 'credentials'

export async function loadCredentials(): Promise<Credentials | null> {
  const data = await chrome.storage.local.get(KEY)
  const c = data[KEY] as Credentials | undefined
  return c && c.server && c.loginName && c.appPassword ? c : null
}

export async function saveCredentials(credentials: Credentials): Promise<void> {
  await chrome.storage.local.set({ [KEY]: credentials })
}

export async function clearCredentials(): Promise<void> {
  await chrome.storage.local.remove(KEY)
}

export async function getClient(): Promise<TimeTrackerClient | null> {
  const c = await loadCredentials()
  return c ? new TimeTrackerClient(c) : null
}

/** Ask the background script to refresh the toolbar badge right away. */
export function notifyBackground(): void {
  chrome.runtime.sendMessage({ type: 'refresh' }).catch(() => undefined)
}

export function openManagePage(tab?: string): void {
  const url = chrome.runtime.getURL('manage/index.html') + (tab ? `#${tab}` : '')
  chrome.tabs.create({ url })
}
