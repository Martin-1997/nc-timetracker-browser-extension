import { vi } from 'vitest'
import type { FetchLike } from '../src/api/client'

export interface Call {
  url: string
  init: RequestInit
}

/** A fetch mock that answers with queued responses and records calls. */
export function mockFetch(...responses: Array<{ status?: number; body?: unknown } | Error>) {
  const calls: Call[] = []
  const fn = vi.fn<FetchLike>(async (url, init = {}) => {
    calls.push({ url, init })
    const next = responses.length > 1 ? responses.shift()! : responses[0]
    if (next instanceof Error) throw next
    const status = next?.status ?? 200
    const body = next?.body === undefined ? '' : typeof next.body === 'string' ? next.body : JSON.stringify(next.body)
    return new Response(status === 204 ? null : body, { status })
  })
  return { fn, calls }
}

export const credentials = { server: 'https://cloud.example.com', loginName: 'alice', appPassword: 'secret-pw' }
