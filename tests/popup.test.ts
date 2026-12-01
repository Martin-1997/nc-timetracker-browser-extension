import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import App from '../src/popup/App.vue'
import { credentials } from './helpers'

const AJAX = 'https://cloud.example.com/index.php/apps/timetracker/ajax'

function installChrome(stored: Record<string, unknown>) {
  const tabs = { create: vi.fn() }
  vi.stubGlobal('chrome', {
    storage: { local: { get: vi.fn(async (k: string) => ({ [k]: stored[k] })) } },
    runtime: { sendMessage: vi.fn(async () => undefined), getURL: (p: string) => `ext://id/${p}` },
    tabs,
  })
  return { tabs }
}

let running = false
let requests: { url: string; method: string; body: unknown }[] = []

function installServer() {
  requests = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    const body = init.body ? JSON.parse(String(init.body)) : undefined
    requests.push({ url: url.replace(AJAX, ''), method: init.method ?? 'GET', body })
    const path = url.replace(AJAX, '').split('?')[0]
    let data: unknown = {}
    if (path === '/projects') data = { Projects: [{ id: 1, name: 'Website', color: '#ff0000', clientId: null }] }
    else if (path === '/tags') data = { Tags: [{ id: 7, name: 'dev' }] }
    else if (path.startsWith('/start-timer')) running = true
    else if (path.startsWith('/stop-timer')) running = false
    else if (path === '/work-intervals') {
      const wi = { id: 9, name: 'Coding', details: null, projectId: 1, userUid: 'alice', start: Math.floor(Date.now() / 1000) - 65, duration: 0, running: 1 }
      data = { now: Math.floor(Date.now() / 1000), WorkIntervals: [], running: running ? [wi] : [], days: running ? { Today: { Coding: { totalTime: 0, children: [{ ...wi, tags: [{ id: 7, name: 'dev' }] }] } } } : {} }
    }
    return new Response(JSON.stringify(data), { status: 200 })
  }))
}

describe('popup', () => {
  beforeEach(() => {
    running = false
    installServer()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('asks to connect when no account is configured', async () => {
    const { tabs } = installChrome({})
    const w = mount(App)
    await flushPromises()
    expect(w.text()).toContain('Connect to Nextcloud')
    await w.get('.connect button').trigger('click')
    expect(tabs.create).toHaveBeenCalledWith({ url: 'ext://id/manage/index.html#account' })
  })

  it('starts a timer with description, project and tags, then stops it', async () => {
    installChrome({ credentials })
    const w = mount(App)
    await flushPromises()
    expect(w.find('[data-test=start-form]').exists()).toBe(true)

    await w.get('#name').setValue('Coding')
    const selects = w.findAll('select')
    await selects[0].setValue('1') // project
    await selects[1].setValue('7') // tag
    await w.get('[data-test=start-form]').trigger('submit')
    await flushPromises()

    const start = requests.find((r) => r.url.startsWith('/start-timer'))!
    expect(start.url).toBe('/start-timer/Coding')
    expect(start.body).toEqual({ projectId: 1, tags: '7' })

    expect(w.find('[data-test=running]').exists()).toBe(true)
    expect(w.text()).toMatch(/0:01:0\d/)
    expect(w.text()).toContain('dev')

    await w.get('[data-test=stop]').trigger('click')
    await flushPromises()
    expect(requests.some((r) => r.url.startsWith('/stop-timer'))).toBe(true)
    expect(w.find('[data-test=start-form]').exists()).toBe(true)
  })

  it('updates the project of the running timer', async () => {
    running = true
    installChrome({ credentials })
    const w = mount(App)
    await flushPromises()
    await w.findAll('[data-test=running] select')[0].setValue('')
    await flushPromises()
    const upd = requests.find((r) => r.url === '/update-work-interval/9')!
    expect(upd.body).toEqual({ projectId: '' })
  })
})
