import { describe, expect, it } from 'vitest'
import { TimeTrackerClient, authHeader, base64Utf8, findRunning, recentEntries } from '../src/api/client'
import { ApiError } from '../src/api/errors'
import type { WorkIntervalsResponse } from '../src/api/types'
import { credentials, mockFetch } from './helpers'

const AJAX = 'https://cloud.example.com/index.php/apps/timetracker/ajax'

function make(...responses: Parameters<typeof mockFetch>) {
  const m = mockFetch(...responses)
  return { client: new TimeTrackerClient(credentials, m.fn), calls: m.calls }
}
const bodyOf = (init: RequestInit) => JSON.parse(String(init.body))

describe('auth helpers', () => {
  it('encodes UTF-8 credentials as base64', () => {
    expect(base64Utf8('a:b')).toBe('YTpi')
    expect(atob(base64Utf8('jürgen:pw'))).toBe('jÃ¼rgen:pw') // raw UTF-8 bytes
  })
  it('builds a basic auth header', () => {
    expect(authHeader({ loginName: 'alice', appPassword: 'pw' })).toBe('Basic ' + btoa('alice:pw'))
  })
})

describe('TimeTrackerClient requests', () => {
  it('sends auth, OCS header and omits cookies', async () => {
    const { client, calls } = make({ body: { Tags: [] } })
    await client.getTags()
    const { url, init } = calls[0]
    expect(url).toBe(`${AJAX}/tags`)
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('omit')
    const headers = init.headers as Record<string, string>
    expect(headers.Authorization).toBe(authHeader(credentials))
    expect(headers['OCS-APIRequest']).toBe('true')
    expect(init.body).toBeUndefined()
  })

  it('starts a timer with double-encoded name, project and tags', async () => {
    const { client, calls } = make({ body: { WorkIntervals: {}, running: 1 } })
    await client.startTimer({ name: ' Code review #1/2 ', projectId: 7, tagIds: [1, 3] })
    expect(calls[0].url).toBe(`${AJAX}/start-timer/${encodeURIComponent(encodeURIComponent('Code review #1/2'))}`)
    expect(calls[0].init.method).toBe('POST')
    expect(bodyOf(calls[0].init)).toEqual({ projectId: 7, tags: '1,3' })
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('uses "no description" for an empty timer name and empty project/tags', async () => {
    const { client, calls } = make({ body: {} })
    await client.startTimer({ name: '   ' })
    expect(calls[0].url).toBe(`${AJAX}/start-timer/no%2520description`)
    expect(bodyOf(calls[0].init)).toEqual({ projectId: '', tags: '' })
  })

  it('stops the timer keeping the name', async () => {
    const { client, calls } = make({ body: { WorkIntervals: [] } })
    await client.stopTimer()
    expect(calls[0].url).toBe(`${AJAX}/stop-timer/no%2520description`)
  })

  it('updates only the given fields of a work interval', async () => {
    const { client, calls } = make({ body: {} })
    await client.updateWorkInterval(5, { projectId: null, tags: [2, 'new'] })
    expect(calls[0].url).toBe(`${AJAX}/update-work-interval/5`)
    expect(bodyOf(calls[0].init)).toEqual({ projectId: '', tagId: '2,new' })
    await client.updateWorkInterval(5, { name: 'x', details: 'd' })
    expect(bodyOf(calls[1].init)).toEqual({ name: 'x', details: 'd' })
  })

  it('manages projects', async () => {
    const { client, calls } = make({ body: { Projects: [{ id: 1, name: 'A' }] } })
    expect(await client.getProjects()).toEqual([{ id: 1, name: 'A' }])
    await client.addProject('New project', { clientId: 4, color: '#ff0000' })
    expect(calls[1].url).toBe(`${AJAX}/add-project/New%20project`)
    expect(bodyOf(calls[1].init)).toEqual({ clientId: 4, color: '#ff0000' })
    await client.editProject(1, { name: ' B ', clientId: null, archived: true })
    expect(calls[2].url).toBe(`${AJAX}/edit-project/1`)
    expect(bodyOf(calls[2].init)).toEqual({ name: 'B', clientId: '', archived: 1 })
    await client.deleteProject(1)
    expect(calls[3].url).toBe(`${AJAX}/delete-project/1`)
  })

  it('loads the projects table with the archived flag', async () => {
    const { client, calls } = make({ body: { items: [], total: 0 } })
    await client.getProjectsTable(true)
    expect(calls[0].url).toBe(`${AJAX}/projects-table?archived=1`)
  })

  it('manages clients and tags', async () => {
    const { client, calls } = make({ body: {} })
    await client.addClient('ACME & Co')
    await client.editClient(2, 'ACME')
    await client.deleteClient(2)
    await client.addTag('urgent')
    await client.editTag(3, 'very urgent')
    await client.deleteTag(3)
    expect(calls.map((c) => c.url.replace(AJAX, ''))).toEqual([
      '/add-client/ACME%20%26%20Co',
      '/edit-client/2',
      '/delete-client/2',
      '/add-tag/urgent',
      '/edit-tag/3',
      '/delete-tag/3',
    ])
    expect(bodyOf(calls[1].init)).toEqual({ name: 'ACME' })
    expect(bodyOf(calls[4].init)).toEqual({ name: 'very urgent' })
  })

  it('manages goals', async () => {
    const { client, calls } = make({ body: { Goals: [] } })
    await client.getGoals()
    expect(calls[0].url).toMatch(new RegExp(`^${AJAX}/goals\\?timezone=`))
    await client.addGoal(3, 10, 'Weekly')
    expect(bodyOf(calls[1].init)).toEqual({ projectId: 3, hours: 10, interval: 'Weekly' })
    await client.deleteGoal(9)
    expect(calls[2].url).toBe(`${AJAX}/delete-goal/9`)
  })
})

describe('TimeTrackerClient errors', () => {
  it('turns {"Error": ...} replies (HTTP 200) into ApiError', async () => {
    const { client } = make({ body: { Error: 'This tag name already exists' } })
    await expect(client.addTag('x')).rejects.toThrow('This tag name already exists')
  })
  it('reports authentication failures', async () => {
    const { client } = make({ status: 401, body: { message: 'nope' } })
    const err = await client.getTags().catch((e) => e)
    expect(err).toBeInstanceOf(ApiError)
    expect(err.isAuthError).toBe(true)
  })
  it('uses the server message for error statuses', async () => {
    const { client } = make({ status: 404, body: { Error: 'Not found' } })
    await expect(client.editTag(1, 'x')).rejects.toThrow('Not found')
  })
  it('reports network errors', async () => {
    const { client } = make(new TypeError('Failed to fetch'))
    await expect(client.getTags()).rejects.toThrow('Cannot reach https://cloud.example.com: Failed to fetch')
  })
  it('detects non-JSON (e.g. HTML) responses', async () => {
    const { client } = make({ body: '<html>login</html>' })
    await expect(client.getTags()).rejects.toThrow(/TimeTracker app installed/)
  })
  it('accepts empty bodies', async () => {
    const { client } = make({ body: '' })
    await expect(client.deleteGoal(1)).resolves.toBeUndefined()
  })
})

const sample: WorkIntervalsResponse = {
  now: 2000,
  WorkIntervals: [],
  running: [{ id: 3, name: 'Coding', details: null, projectId: 1, userUid: 'alice', start: 1000, duration: null, running: 1 }],
  days: {
    'Nov 30, 2026': {
      Coding: {
        totalTime: 0,
        children: [
          { id: 3, name: 'Coding', details: null, projectId: 1, userUid: 'alice', start: 1000, duration: 0, running: 1, tags: [{ id: 1, name: 'dev' }], projectName: 'Web' },
          { id: 2, name: 'Coding', details: null, projectId: 1, userUid: 'alice', start: 900, duration: 50, running: 0, tags: [] },
        ],
      },
      Meeting: {
        totalTime: 30,
        children: [{ id: 1, name: 'Meeting', details: null, projectId: null, userUid: 'alice', start: 500, duration: 30, running: 0, tags: [] }],
      },
    },
    'Nov 29, 2026': {
      Coding: {
        totalTime: 10,
        children: [{ id: 0, name: 'Coding', details: null, projectId: 1, userUid: 'alice', start: 100, duration: 10, running: 0, tags: [] }],
      },
    },
  },
}

describe('work interval helpers', () => {
  it('finds the running entry with tags and project name', () => {
    const r = findRunning(sample)
    expect(r?.id).toBe(3)
    expect(r?.tags).toEqual([{ id: 1, name: 'dev' }])
    expect(r?.projectName).toBe('Web')
  })
  it('returns null when nothing runs', () => {
    expect(findRunning({ ...sample, running: [] })).toBeNull()
  })
  it('falls back to the bare running entry', () => {
    expect(findRunning({ ...sample, days: {} })?.tags).toEqual([])
  })
  it('lists distinct recent entries, newest first, without the running one', () => {
    expect(recentEntries(sample).map((w) => w.id)).toEqual([2, 1])
    expect(recentEntries(sample, 1).map((w) => w.id)).toEqual([2])
  })
})
