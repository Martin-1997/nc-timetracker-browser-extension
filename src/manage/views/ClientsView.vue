<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { TimeTrackerClient } from '../../api/client'
import type { Client } from '../../api/types'
import { useAsync } from '../../shared/useAsync'

const props = defineProps<{ client: TimeTrackerClient }>()
const { busy, error, run } = useAsync()
const items = ref<Client[]>([])
const newName = ref('')
const editingId = ref<number | null>(null)
const editName = ref('')

const load = () => run(async () => {
  items.value = (await props.client.getClients()).sort((a, b) => a.name.localeCompare(b.name))
})
const add = () => run(async () => {
  if (!newName.value.trim()) return
  await props.client.addClient(newName.value)
  newName.value = ''
  await load()
})
function edit(c: Client) {
  editingId.value = c.id
  editName.value = c.name
}
const save = (c: Client) => run(async () => {
  if (editName.value.trim() && editName.value.trim() !== c.name) await props.client.editClient(c.id, editName.value)
  editingId.value = null
  await load()
})
const remove = (c: Client) => run(async () => {
  if (!confirm(`Remove client “${c.name}” from your list?`)) return
  await props.client.deleteClient(c.id)
  await load()
})
onMounted(load)
</script>

<template>
  <section>
    <form class="row add" @submit.prevent="add">
      <input v-model="newName" class="grow" type="text" placeholder="New client name" aria-label="New client name" />
      <button class="btn primary" type="submit" :disabled="busy || !newName.trim()">Add client</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!items.length && !busy" class="muted">No clients yet.</p>
    <ul class="list">
      <li v-for="c in items" :key="c.id">
        <template v-if="editingId === c.id">
          <input v-model="editName" class="grow" type="text" aria-label="Client name" @keyup.enter="save(c)" @keyup.esc="editingId = null" />
          <button class="btn small primary" :disabled="busy" @click="save(c)">Save</button>
          <button class="btn small" @click="editingId = null">Cancel</button>
        </template>
        <template v-else>
          <span class="grow">{{ c.name }}</span>
          <button class="btn small" @click="edit(c)">Rename</button>
          <button class="btn small danger" :disabled="busy" @click="remove(c)">Remove</button>
        </template>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.add { margin-bottom: 12px; }
</style>
