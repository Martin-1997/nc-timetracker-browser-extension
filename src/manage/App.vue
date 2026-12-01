<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import type { TimeTrackerClient } from '../api/client'
import { getClient } from '../shared/storage'
import ProjectsView from './views/ProjectsView.vue'
import ClientsView from './views/ClientsView.vue'
import TagsView from './views/TagsView.vue'
import GoalsView from './views/GoalsView.vue'
import AccountView from './views/AccountView.vue'

type Tab = 'projects' | 'clients' | 'tags' | 'goals' | 'account'
const TABS: { id: Tab; label: string }[] = [
  { id: 'projects', label: 'Projects' },
  { id: 'clients', label: 'Clients' },
  { id: 'tags', label: 'Tags' },
  { id: 'goals', label: 'Goals' },
  { id: 'account', label: 'Account' },
]

const client = shallowRef<TimeTrackerClient | null>(null)
const ready = ref(false)
const tab = ref<Tab>('projects')

function fromHash() {
  const h = location.hash.slice(1) as Tab
  tab.value = TABS.some((t) => t.id === h) ? h : 'projects'
}
function select(t: Tab) {
  location.hash = t
}

async function reloadClient() {
  client.value = await getClient()
  if (!client.value) location.hash = 'account'
}

onMounted(async () => {
  fromHash()
  window.addEventListener('hashchange', fromHash)
  await reloadClient()
  ready.value = true
})
onUnmounted(() => window.removeEventListener('hashchange', fromHash))
</script>

<template>
  <div class="page">
    <header class="row">
      <img src="/icons/icon-48.png" alt="" width="32" height="32" />
      <h1 class="grow">Nextcloud TimeTracker</h1>
      <span v-if="client" class="muted small ellipsis">{{ client.server }}</span>
    </header>
    <nav class="tabs" role="tablist">
      <button
        v-for="t in TABS"
        :key="t.id"
        role="tab"
        :aria-selected="tab === t.id"
        :class="{ active: tab === t.id }"
        :disabled="!client && t.id !== 'account'"
        @click="select(t.id)"
      >
        {{ t.label }}
      </button>
    </nav>
    <main v-if="ready">
      <AccountView v-if="tab === 'account' || !client" :client="client" @changed="reloadClient" />
      <ProjectsView v-else-if="tab === 'projects'" :client="client" />
      <ClientsView v-else-if="tab === 'clients'" :client="client" />
      <TagsView v-else-if="tab === 'tags'" :client="client" />
      <GoalsView v-else-if="tab === 'goals'" :client="client" />
    </main>
  </div>
</template>

<style scoped>
.page { max-width: 860px; margin: 0 auto; padding: 16px; }
h1 { font-size: 20px; margin: 0; }
header { margin-bottom: 12px; }
main { padding-top: 16px; }
</style>
