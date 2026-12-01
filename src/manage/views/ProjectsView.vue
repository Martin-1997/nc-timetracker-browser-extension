<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import type { TimeTrackerClient } from '../../api/client'
import type { Client, ProjectRow } from '../../api/types'
import { useAsync } from '../../shared/useAsync'
import { contrastColor } from '../../shared/format'

const props = defineProps<{ client: TimeTrackerClient }>()
const { busy, error, run } = useAsync()
const items = ref<ProjectRow[]>([])
const clients = ref<Client[]>([])
const showArchived = ref(false)

const form = reactive({ name: '', color: '#0082c9', clientId: '' as string })
const editingId = ref<number | null>(null)
const edit = reactive({ name: '', color: '#0082c9', clientId: '' as string })

const load = () => run(async () => {
  const [rows, cl] = await Promise.all([props.client.getProjectsTable(showArchived.value), props.client.getClients()])
  items.value = rows.sort((a, b) => a.name.localeCompare(b.name))
  clients.value = cl.sort((a, b) => a.name.localeCompare(b.name))
})

const add = () => run(async () => {
  if (!form.name.trim()) return
  await props.client.addProject(form.name, { color: form.color, clientId: form.clientId ? Number(form.clientId) : null })
  form.name = ''
  await load()
})

function startEdit(p: ProjectRow) {
  editingId.value = p.id
  edit.name = p.name
  edit.color = p.color && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#ffffff'
  edit.clientId = p.clientId ? String(p.clientId) : ''
}

const save = (p: ProjectRow) => run(async () => {
  await props.client.editProject(p.id, {
    name: edit.name.trim() !== p.name ? edit.name : undefined,
    color: edit.color,
    clientId: edit.clientId ? Number(edit.clientId) : null,
  })
  editingId.value = null
  await load()
})

const toggleArchived = (p: ProjectRow) => run(async () => {
  await props.client.editProject(p.id, { archived: !Number(p.archived) })
  await load()
})

const remove = (p: ProjectRow) => run(async () => {
  if (!confirm(`Remove project “${p.name}” from your list? Time entries are kept.`)) return
  await props.client.deleteProject(p.id)
  await load()
})

onMounted(load)
</script>

<template>
  <section>
    <form class="add" @submit.prevent="add">
      <div class="row wrap">
        <input v-model="form.name" class="grow" type="text" placeholder="New project name" aria-label="New project name" />
        <select v-model="form.clientId" aria-label="Client" class="client">
          <option value="">No client</option>
          <option v-for="c in clients" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
        </select>
        <input v-model="form.color" type="color" aria-label="Color" class="color" />
        <button class="btn primary" type="submit" :disabled="busy || !form.name.trim()">Add project</button>
      </div>
    </form>

    <div class="row toolbar">
      <label class="check"><input v-model="showArchived" type="checkbox" @change="load" /> Show archived projects</label>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!items.length && !busy" class="muted">{{ showArchived ? 'No archived projects.' : 'No projects yet.' }}</p>

    <ul class="list">
      <li v-for="p in items" :key="p.id">
        <template v-if="editingId === p.id">
          <div class="row wrap grow">
            <input v-model="edit.name" class="grow" type="text" aria-label="Project name" @keyup.esc="editingId = null" />
            <select v-model="edit.clientId" aria-label="Client" class="client">
              <option value="">No client</option>
              <option v-for="c in clients" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
            </select>
            <input v-model="edit.color" type="color" aria-label="Color" class="color" />
            <button class="btn small primary" :disabled="busy" @click="save(p)">Save</button>
            <button class="btn small" @click="editingId = null">Cancel</button>
          </div>
        </template>
        <template v-else>
          <span class="badge" :style="{ background: p.color || 'transparent', color: contrastColor(p.color) }">{{ p.name }}</span>
          <span class="muted small grow">{{ p.client || '' }}<template v-if="Number(p.locked)"> · 🔒 locked</template></span>
          <button class="btn small" @click="startEdit(p)">Edit</button>
          <button class="btn small" :disabled="busy" @click="toggleArchived(p)">{{ Number(p.archived) ? 'Unarchive' : 'Archive' }}</button>
          <button class="btn small danger" :disabled="busy" @click="remove(p)">Remove</button>
        </template>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.add { margin-bottom: 8px; }
.wrap { flex-wrap: wrap; }
.client { width: 180px; }
.color { width: 44px; height: 34px; padding: 2px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg); }
.toolbar { margin: 4px 0 8px; }
.check { display: flex; gap: 6px; align-items: center; margin: 0; font-size: 13px; }
.badge { padding: 2px 10px; border-radius: 12px; border: 1px solid var(--border); max-width: 50%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
