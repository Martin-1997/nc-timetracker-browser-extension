<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { TimeTrackerClient, findRunning, recentEntries } from '../api/client'
import type { Goal, Project, Tag, WorkInterval } from '../api/types'
import { ApiError } from '../api/errors'
import { elapsedSince, formatDuration } from '../shared/format'
import { getClient, notifyBackground, openManagePage } from '../shared/storage'
import TagPicker from '../components/TagPicker.vue'
import ProjectSelect from '../components/ProjectSelect.vue'
import GoalItem from '../components/GoalItem.vue'

const client = ref<TimeTrackerClient | null>(null)
const connected = ref<boolean | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref('')
const tab = ref<'timer' | 'goals'>('timer')

const projects = ref<Project[]>([])
const tags = ref<Tag[]>([])
const goals = ref<Goal[] | null>(null)
const running = ref<WorkInterval | null>(null)
const recent = ref<WorkInterval[]>([])
const clockOffset = ref(0)
const now = ref(Date.now())

// form for a new timer
const name = ref('')
const details = ref('')
const projectId = ref<number | null>(null)
const tagIds = ref<number[]>([])

// editable copy of the running entry
const runName = ref('')
const runDetails = ref('')

let ticker: ReturnType<typeof setInterval> | undefined

const elapsed = computed(() => (running.value ? formatDuration(elapsedSince(running.value.start, now.value, clockOffset.value)) : '0:00:00'))
const runningTagIds = computed(() => (running.value?.tags ?? []).map((t) => t.id))
const projectColor = (id: number | null | undefined) => projects.value.find((p) => p.id === id)?.color ?? null

function showError(e: unknown) {
  error.value = e instanceof Error ? e.message : String(e)
  if (e instanceof ApiError && e.isAuthError) connected.value = false
}

async function loadTimer() {
  if (!client.value) return
  const data = await client.value.getWorkIntervals()
  clockOffset.value = data.now ? data.now - Math.floor(Date.now() / 1000) : 0
  running.value = findRunning(data)
  recent.value = recentEntries(data, 6)
  runName.value = running.value?.name === 'no description' ? '' : (running.value?.name ?? '')
  runDetails.value = running.value?.details ?? ''
}

async function loadAll() {
  if (!client.value) return
  loading.value = true
  error.value = ''
  try {
    const [p, t] = await Promise.all([client.value.getProjects(), client.value.getTags(), loadTimer()])
    projects.value = p
    tags.value = t
  } catch (e) {
    showError(e)
  } finally {
    loading.value = false
  }
}

async function loadGoals() {
  if (!client.value) return
  try {
    goals.value = await client.value.getGoals()
  } catch (e) {
    showError(e)
  }
}

async function act(fn: () => Promise<void>) {
  if (!client.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await fn()
  } catch (e) {
    showError(e)
  } finally {
    busy.value = false
    notifyBackground()
  }
}

function start(entry?: { name: string; projectId: number | null; tagIds: number[] }) {
  return act(async () => {
    const c = client.value!
    if (running.value) await c.stopTimer()
    const opts = entry ?? { name: name.value, projectId: projectId.value, tagIds: tagIds.value }
    await c.startTimer(opts)
    await loadTimer()
    // the server has no "details" on start: set them right afterwards
    if (!entry && details.value.trim() && running.value) {
      await c.updateWorkInterval(running.value.id, { details: details.value.trim() })
      await loadTimer()
    }
    name.value = ''
    details.value = ''
    tagIds.value = []
    projectId.value = null
  })
}

function stop() {
  return act(async () => {
    await saveRunningText()
    await client.value!.stopTimer()
    await loadTimer()
  })
}

async function saveRunningText() {
  const r = running.value
  if (!r || !client.value) return
  const currentName = r.name === 'no description' ? '' : r.name
  const changes: { name?: string; details?: string } = {}
  if (runName.value.trim() !== currentName) changes.name = runName.value
  if (runDetails.value.trim() !== (r.details ?? '')) changes.details = runDetails.value.trim()
  if (Object.keys(changes).length) {
    await client.value.updateWorkInterval(r.id, changes)
    await loadTimer()
  }
}

function updateRunningText() {
  return act(saveRunningText)
}

function updateRunningProject(id: number | null) {
  return act(async () => {
    await client.value!.updateWorkInterval(running.value!.id, { projectId: id })
    await loadTimer()
  })
}

function updateRunningTags(ids: number[]) {
  return act(async () => {
    await client.value!.updateWorkInterval(running.value!.id, { tags: ids })
    await loadTimer()
  })
}

function resume(wi: WorkInterval) {
  return start({ name: wi.name, projectId: wi.projectId, tagIds: (wi.tags ?? []).map((t) => t.id) })
}

function switchTab(t: 'timer' | 'goals') {
  tab.value = t
  if (t === 'goals' && goals.value === null) void loadGoals()
}

function openWeb() {
  if (client.value) chrome.tabs.create({ url: client.value.webUrl() })
}

onMounted(async () => {
  client.value = await getClient()
  connected.value = !!client.value
  if (client.value) await loadAll()
  loading.value = false
  ticker = setInterval(() => (now.value = Date.now()), 1000)
})
onUnmounted(() => clearInterval(ticker))
</script>

<template>
  <div class="popup">
    <header class="row">
      <img src="/icons/icon-32.png" alt="" width="20" height="20" />
      <strong class="grow">TimeTracker</strong>
      <button v-if="client" class="btn icon" title="Open TimeTracker in Nextcloud" aria-label="Open TimeTracker in Nextcloud" @click="openWeb">↗</button>
      <button class="btn icon" title="Manage projects, clients, tags, goals and account" aria-label="Manage" @click="openManagePage()">⚙</button>
    </header>

    <div v-if="connected === false" class="connect">
      <p>Connect the extension to your Nextcloud to start tracking time.</p>
      <button class="btn primary" @click="openManagePage('account')">Connect to Nextcloud</button>
      <p v-if="error" class="error">{{ error }}</p>
    </div>

    <template v-else-if="connected">
      <nav class="tabs">
        <button :class="{ active: tab === 'timer' }" @click="switchTab('timer')">Timer</button>
        <button :class="{ active: tab === 'goals' }" @click="switchTab('goals')">Goals</button>
      </nav>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <main v-if="tab === 'timer'">
        <div v-if="loading" class="muted pad">Loading…</div>

        <section v-else-if="running" class="running" data-test="running">
          <div class="row">
            <span class="elapsed grow" aria-live="off">{{ elapsed }}</span>
            <button class="btn stop" :disabled="busy" data-test="stop" @click="stop">■ Stop</button>
          </div>
          <label for="run-name">Description</label>
          <input id="run-name" v-model="runName" type="text" maxlength="255" placeholder="What are you working on?" :disabled="busy" @change="updateRunningText" @keyup.enter="updateRunningText" />
          <label for="run-details">Details</label>
          <input id="run-details" v-model="runDetails" type="text" maxlength="1024" placeholder="Optional notes" :disabled="busy" @change="updateRunningText" />
          <label>Project</label>
          <ProjectSelect :projects="projects" :model-value="running.projectId" :disabled="busy" @update:model-value="updateRunningProject" />
          <label>Tags</label>
          <TagPicker :tags="tags" :model-value="runningTagIds" :disabled="busy" @update:model-value="updateRunningTags" />
        </section>

        <form v-else class="new" data-test="start-form" @submit.prevent="start()">
          <label for="name">Description</label>
          <input id="name" v-model="name" type="text" maxlength="255" placeholder="What are you working on?" autofocus />
          <label for="details">Details</label>
          <input id="details" v-model="details" type="text" maxlength="1024" placeholder="Optional notes" />
          <label>Project</label>
          <ProjectSelect v-model="projectId" :projects="projects" />
          <label>Tags</label>
          <TagPicker v-model="tagIds" :tags="tags" />
          <button class="btn primary start" type="submit" :disabled="busy" data-test="start">▶ Start timer</button>
        </form>

        <section v-if="!loading && recent.length" class="recent">
          <h3>Recent</h3>
          <ul class="list">
            <li v-for="wi in recent" :key="wi.id">
              <span class="dot" :style="{ background: projectColor(wi.projectId) || 'transparent' }" />
              <div class="grow ellipsis">
                <div class="ellipsis">{{ wi.name }}</div>
                <div class="muted small ellipsis">
                  {{ wi.projectName || 'No project' }}<template v-if="wi.tags?.length"> · {{ wi.tags.map((t) => t.name).join(', ') }}</template>
                </div>
              </div>
              <button class="btn icon" :disabled="busy" :title="`Continue “${wi.name}”`" :aria-label="`Continue ${wi.name}`" @click="resume(wi)">▶</button>
            </li>
          </ul>
        </section>
      </main>

      <main v-else>
        <div v-if="goals === null" class="muted pad">Loading…</div>
        <div v-else-if="!goals.length" class="pad">
          <p class="muted">No goals yet.</p>
        </div>
        <GoalItem v-for="g in goals ?? []" :key="g.id" :goal="g" :color="projectColor(g.projectId)" />
        <button class="btn small manage-goals" @click="openManagePage('goals')">Manage goals</button>
      </main>
    </template>
  </div>
</template>

<style scoped>
.popup { width: 360px; padding: 10px 12px 12px; }
header { margin-bottom: 6px; }
main { padding-top: 6px; }
.pad { padding: 12px 0; }
.connect { padding: 12px 0; }
.elapsed { font-size: 28px; font-variant-numeric: tabular-nums; font-weight: 600; }
.start { width: 100%; margin-top: 12px; }
.recent h3 { font-size: 12px; text-transform: uppercase; color: var(--text-muted); margin: 14px 0 2px; letter-spacing: .04em; }
.manage-goals { margin-top: 10px; }
</style>
