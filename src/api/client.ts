import { ApiError } from './errors'
import type {
  Client,
  Credentials,
  Goal,
  GoalInterval,
  Project,
  ProjectInput,
  ProjectRow,
  StartTimerOptions,
  Tag,
  UpdateWorkIntervalOptions,
  WorkInterval,
  WorkIntervalsResponse,
} from './types'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** Base64 of a UTF-8 string (btoa alone only handles Latin-1). */
export function base64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary)
}

export function authHeader(credentials: Pick<Credentials, 'loginName' | 'appPassword'>): string {
  return 'Basic ' + base64Utf8(`${credentials.loginName}:${credentials.appPassword}`)
}

/**
 * Client for the TimeTracker app's AJAX API.
 *
 * Authentication uses an app password via HTTP Basic auth. The
 * `OCS-APIRequest: true` header makes Nextcloud skip its CSRF token check
 * for these authenticated (non-cookie) requests, and cookies are omitted so
 * a browser session to the same server never interferes.
 */
export class TimeTrackerClient {
  private readonly fetchFn: FetchLike

  constructor(
    private readonly credentials: Credentials,
    fetchFn?: FetchLike,
  ) {
    this.fetchFn = fetchFn ?? ((input, init) => fetch(input, init))
  }

  get server(): string {
    return this.credentials.server
  }

  /** Absolute URL of a TimeTracker ajax endpoint. */
  url(path: string, query?: Record<string, string | number | undefined>): string {
    const base = `${this.credentials.server}/index.php/apps/timetracker/ajax${path}`
    if (!query) return base
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined) params.set(k, String(v))
    }
    const qs = params.toString()
    return qs ? `${base}?${qs}` : base
  }

  /** URL of the TimeTracker web UI */
  webUrl(page = ''): string {
    return `${this.credentials.server}/index.php/apps/timetracker/${page}`
  }

  private async request<T>(method: 'GET' | 'POST', path: string, opts: { query?: Record<string, string | number | undefined>; body?: Record<string, unknown> } = {}): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: authHeader(this.credentials),
      'OCS-APIRequest': 'true',
      Accept: 'application/json',
    }
    let body: string | undefined
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body ?? {})
    }
    let res: Response
    try {
      res = await this.fetchFn(this.url(path, opts.query), { method, headers, body, credentials: 'omit', cache: 'no-store' })
    } catch (e) {
      throw new ApiError(`Cannot reach ${this.credentials.server}: ${(e as Error).message}`)
    }
    const text = await res.text()
    let data: unknown = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = null
      }
    }
    const serverMessage = extractError(data)
    if (!res.ok) {
      if (res.status === 401) throw new ApiError('Authentication failed – please reconnect your account', 401)
      if (res.status === 412) throw new ApiError('Request rejected by Nextcloud (CSRF check failed)', 412)
      throw new ApiError(serverMessage ?? `Request failed with status ${res.status}`, res.status)
    }
    if (serverMessage) throw new ApiError(serverMessage, res.status)
    if (text && data === null) {
      throw new ApiError('Unexpected response from server – is the TimeTracker app installed?', res.status)
    }
    return data as T
  }

  // ---- work intervals / timer ------------------------------------------------

  async getWorkIntervals(): Promise<WorkIntervalsResponse> {
    return this.request('GET', '/work-intervals', { query: { tzoffset: new Date().getTimezoneOffset() } })
  }

  async getRunning(): Promise<WorkInterval | null> {
    const data = await this.getWorkIntervals()
    return findRunning(data)
  }

  async startTimer({ name, projectId, tagIds }: StartTimerOptions): Promise<void> {
    const trimmed = name.trim() || 'no description'
    // The server url-decodes the name once more after routing (like the web UI does).
    await this.request('POST', `/start-timer/${encodeURIComponent(encodeURIComponent(trimmed))}`, {
      body: { projectId: projectId ?? '', tags: tagIds && tagIds.length ? tagIds.join(',') : '' },
    })
  }

  /** Stops all running timers, keeping their names. */
  async stopTimer(): Promise<void> {
    await this.request('POST', '/stop-timer/no%2520description')
  }

  async updateWorkInterval(id: number, opts: UpdateWorkIntervalOptions): Promise<void> {
    const body: Record<string, unknown> = {}
    if (opts.name !== undefined) body.name = opts.name.trim() || 'no description'
    if (opts.details !== undefined) body.details = opts.details
    if (opts.projectId !== undefined) body.projectId = opts.projectId ?? ''
    if (opts.tags !== undefined) body.tagId = opts.tags.join(',')
    await this.request('POST', `/update-work-interval/${id}`, { body })
  }

  async deleteWorkInterval(id: number): Promise<void> {
    await this.request('POST', `/delete-work-interval/${id}`)
  }

  // ---- projects ------------------------------------------------------------

  async getProjects(): Promise<Project[]> {
    const data = await this.request<{ Projects: Project[] }>('GET', '/projects')
    return data.Projects ?? []
  }

  async getProjectsTable(archived = false): Promise<ProjectRow[]> {
    const data = await this.request<{ items: ProjectRow[] }>('GET', '/projects-table', { query: { archived: archived ? 1 : 0 } })
    return data.items ?? []
  }

  async addProject(name: string, opts: { clientId?: number | null; color?: string } = {}): Promise<void> {
    await this.request('POST', `/add-project/${encodeURIComponent(name.trim())}`, {
      body: { clientId: opts.clientId ?? '', color: opts.color ?? '' },
    })
  }

  async editProject(id: number, input: ProjectInput): Promise<void> {
    const body: Record<string, unknown> = {}
    if (input.name !== undefined) body.name = input.name.trim()
    if (input.color !== undefined) body.color = input.color
    if (input.clientId !== undefined) body.clientId = input.clientId ?? ''
    if (input.archived !== undefined) body.archived = input.archived ? 1 : 0
    await this.request('POST', `/edit-project/${id}`, { body })
  }

  /** Removes the project from the user's list (the project itself stays for other members). */
  async deleteProject(id: number): Promise<void> {
    await this.request('POST', `/delete-project/${id}`)
  }

  // ---- clients -------------------------------------------------------------

  async getClients(): Promise<Client[]> {
    const data = await this.request<{ Clients: Client[] }>('GET', '/clients')
    return data.Clients ?? []
  }

  async addClient(name: string): Promise<void> {
    await this.request('POST', `/add-client/${encodeURIComponent(name.trim())}`)
  }

  async editClient(id: number, name: string): Promise<void> {
    await this.request('POST', `/edit-client/${id}`, { body: { name: name.trim() } })
  }

  async deleteClient(id: number): Promise<void> {
    await this.request('POST', `/delete-client/${id}`)
  }

  // ---- tags ----------------------------------------------------------------

  async getTags(): Promise<Tag[]> {
    const data = await this.request<{ Tags: Tag[] }>('GET', '/tags')
    return data.Tags ?? []
  }

  async addTag(name: string): Promise<void> {
    await this.request('POST', `/add-tag/${encodeURIComponent(name.trim())}`)
  }

  async editTag(id: number, name: string): Promise<void> {
    await this.request('POST', `/edit-tag/${id}`, { body: { name: name.trim() } })
  }

  async deleteTag(id: number): Promise<void> {
    await this.request('POST', `/delete-tag/${id}`)
  }

  // ---- goals ---------------------------------------------------------------

  async getGoals(): Promise<Goal[]> {
    const data = await this.request<{ Goals: Goal[] }>('GET', '/goals', {
      query: { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    })
    return data.Goals ?? []
  }

  async addGoal(projectId: number, hours: number, interval: GoalInterval): Promise<void> {
    await this.request('POST', '/add-goal', { body: { projectId, hours, interval } })
  }

  async deleteGoal(id: number): Promise<void> {
    await this.request('POST', `/delete-goal/${id}`)
  }

  // ---- account -------------------------------------------------------------

  /** Revokes the app password on the server (best effort). */
  async revokeAppPassword(): Promise<void> {
    try {
      await this.fetchFn(`${this.credentials.server}/ocs/v2.php/core/apppassword`, {
        method: 'DELETE',
        headers: { Authorization: authHeader(this.credentials), 'OCS-APIRequest': 'true' },
        credentials: 'omit',
      })
    } catch {
      // ignore – the local credentials are removed anyway
    }
  }
}

function extractError(data: unknown): string | null {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    const msg = d.Error ?? d.error
    if (typeof msg === 'string' && msg) return d.message && typeof d.message === 'string' ? d.message : msg
    if (msg === true && typeof d.message === 'string') return d.message
  }
  return null
}

/**
 * The running entry, enriched with tags and project name from the day list
 * (the "running" array of the API has neither).
 */
export function findRunning(data: WorkIntervalsResponse): WorkInterval | null {
  const running = data.running?.[0]
  if (!running) return null
  for (const day of Object.values(data.days ?? {})) {
    for (const group of Object.values(day)) {
      const match = group.children.find((c) => c.id === running.id)
      if (match) return { ...running, ...match }
    }
  }
  return { ...running, tags: running.tags ?? [] }
}

/** Most recent distinct entries (by name+project), newest first, excluding running ones. */
export function recentEntries(data: WorkIntervalsResponse, limit = 5): WorkInterval[] {
  const all: WorkInterval[] = []
  for (const day of Object.values(data.days ?? {})) {
    for (const group of Object.values(day)) all.push(...group.children)
  }
  all.sort((a, b) => b.start - a.start)
  const seen = new Set<string>()
  const out: WorkInterval[] = []
  for (const wi of all) {
    if (Number(wi.running)) continue
    const key = `${wi.name}\u0000${wi.projectId ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(wi)
    if (out.length >= limit) break
  }
  return out
}
