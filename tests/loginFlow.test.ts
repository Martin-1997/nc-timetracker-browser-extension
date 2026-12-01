import { describe, expect, it } from 'vitest'
import { initLoginFlow, pollLoginFlow, pollLoginFlowOnce } from '../src/api/loginFlow'
import { mockFetch } from './helpers'

const flow = { loginUrl: 'https://c.example/login/v2/flow/abc', pollEndpoint: 'https://c.example/login/v2/poll', token: 'tok' }
const granted = { server: 'https://c.example/', loginName: 'alice', appPassword: 'app-pw' }
const noSleep = async () => {}

describe('login flow v2', () => {
  it('starts the flow', async () => {
    const { fn, calls } = mockFetch({ body: { poll: { token: 'tok', endpoint: flow.pollEndpoint }, login: flow.loginUrl } })
    await expect(initLoginFlow('https://c.example', fn)).resolves.toEqual(flow)
    expect(calls[0].url).toBe('https://c.example/index.php/login/v2')
    expect(calls[0].init.method).toBe('POST')
  })
  it('fails for non-Nextcloud servers', async () => {
    const { fn } = mockFetch({ status: 404, body: 'not found' })
    await expect(initLoginFlow('https://c.example', fn)).rejects.toThrow(/Nextcloud server/)
  })
  it('polls with the token as form data', async () => {
    const { fn, calls } = mockFetch({ status: 404 })
    await expect(pollLoginFlowOnce(flow, fn)).resolves.toBeNull()
    expect(calls[0].init.body).toBe('token=tok')
  })
  it('returns credentials with a normalized server', async () => {
    const { fn } = mockFetch({ body: granted })
    await expect(pollLoginFlowOnce(flow, fn)).resolves.toEqual({ server: 'https://c.example', loginName: 'alice', appPassword: 'app-pw' })
  })
  it('keeps polling until access is granted, ignoring network errors', async () => {
    const { fn, calls } = mockFetch({ status: 404 }, new TypeError('offline'), { status: 404 }, { body: granted })
    const result = await pollLoginFlow(flow, { fetchFn: fn, sleep: noSleep })
    expect(result.appPassword).toBe('app-pw')
    expect(calls).toHaveLength(4)
  })
  it('stops on server errors', async () => {
    const { fn } = mockFetch({ status: 500 })
    await expect(pollLoginFlow(flow, { fetchFn: fn, sleep: noSleep })).rejects.toThrow('HTTP 500')
  })
  it('can be cancelled', async () => {
    const { fn } = mockFetch({ status: 404 })
    const ctrl = new AbortController()
    ctrl.abort()
    await expect(pollLoginFlow(flow, { fetchFn: fn, sleep: noSleep, signal: ctrl.signal })).rejects.toThrow('cancelled')
  })
  it('times out', async () => {
    const { fn } = mockFetch({ status: 404 })
    await expect(pollLoginFlow(flow, { fetchFn: fn, sleep: noSleep, timeoutMs: 0 })).rejects.toThrow('timed out')
  })
})
