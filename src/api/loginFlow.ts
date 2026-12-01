import type { Credentials } from './types'
import type { FetchLike } from './client'
import { ApiError } from './errors'

/** Nextcloud Login Flow v2: https://docs.nextcloud.com/server/latest/developer_manual/client_apis/LoginFlow/index.html */
export interface LoginFlowInit {
  loginUrl: string
  pollEndpoint: string
  token: string
}

export async function initLoginFlow(server: string, fetchFn: FetchLike = fetch): Promise<LoginFlowInit> {
  let res: Response
  try {
    res = await fetchFn(`${server}/index.php/login/v2`, { method: 'POST', credentials: 'omit', headers: { Accept: 'application/json' } })
  } catch (e) {
    throw new ApiError(`Cannot reach ${server}: ${(e as Error).message}`)
  }
  if (!res.ok) throw new ApiError(`Login flow could not be started (HTTP ${res.status}) – is this a Nextcloud server?`, res.status)
  const data = (await res.json()) as { login?: string; poll?: { token?: string; endpoint?: string } }
  if (!data.login || !data.poll?.token || !data.poll.endpoint) throw new ApiError('Unexpected login flow response')
  return { loginUrl: data.login, pollEndpoint: data.poll.endpoint, token: data.poll.token }
}

/** One poll; null while the user has not granted access yet. */
export async function pollLoginFlowOnce(flow: LoginFlowInit, fetchFn: FetchLike = fetch): Promise<Credentials | null> {
  const res = await fetchFn(flow.pollEndpoint, {
    method: 'POST',
    credentials: 'omit',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ token: flow.token }).toString(),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new ApiError(`Login failed (HTTP ${res.status})`, res.status)
  const data = (await res.json()) as { server?: string; loginName?: string; appPassword?: string }
  if (!data.server || !data.loginName || !data.appPassword) throw new ApiError('Unexpected login response')
  return { server: data.server.replace(/\/+$/, ''), loginName: data.loginName, appPassword: data.appPassword }
}

export interface PollOptions {
  intervalMs?: number
  timeoutMs?: number
  signal?: AbortSignal
  fetchFn?: FetchLike
  sleep?: (ms: number) => Promise<void>
}

export async function pollLoginFlow(flow: LoginFlowInit, opts: PollOptions = {}): Promise<Credentials> {
  const interval = opts.intervalMs ?? 2000
  const timeout = opts.timeoutMs ?? 20 * 60 * 1000
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const fetchFn = opts.fetchFn ?? fetch
  const deadline = Date.now() + timeout
  for (;;) {
    if (opts.signal?.aborted) throw new ApiError('Login cancelled')
    let result: Credentials | null = null
    try {
      result = await pollLoginFlowOnce(flow, fetchFn)
    } catch (e) {
      // transient network errors: keep polling
      if (e instanceof ApiError && e.status !== undefined) throw e
    }
    if (result) return result
    if (Date.now() >= deadline) throw new ApiError('Login timed out')
    await sleep(interval)
  }
}
