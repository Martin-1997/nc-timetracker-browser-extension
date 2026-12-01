<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { TimeTrackerClient } from '../../api/client'
import type { Tag } from '../../api/types'
import { useAsync } from '../../shared/useAsync'

const props = defineProps<{ client: TimeTrackerClient }>()
const { busy, error, run } = useAsync()
const items = ref<Tag[]>([])
const newName = ref('')
const editingId = ref<number | null>(null)
const editName = ref('')

const load = () => run(async () => {
  items.value = (await props.client.getTags()).sort((a, b) => a.name.localeCompare(b.name))
})
const add = () => run(async () => {
  if (!newName.value.trim()) return
  await props.client.addTag(newName.value)
  newName.value = ''
  await load()
})
function edit(t: Tag) {
  editingId.value = t.id
  editName.value = t.name
}
const save = (t: Tag) => run(async () => {
  if (editName.value.trim() && editName.value.trim() !== t.name) await props.client.editTag(t.id, editName.value)
  editingId.value = null
  await load()
})
const remove = (t: Tag) => run(async () => {
  if (!confirm(`Delete tag “${t.name}”? It will be removed from all time entries.`)) return
  await props.client.deleteTag(t.id)
  await load()
})
onMounted(load)
</script>

<template>
  <section>
    <form class="row add" @submit.prevent="add">
      <input v-model="newName" class="grow" type="text" placeholder="New tag name" aria-label="New tag name" />
      <button class="btn primary" type="submit" :disabled="busy || !newName.trim()">Add tag</button>
    </form>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!items.length && !busy" class="muted">No tags yet.</p>
    <ul class="list">
      <li v-for="t in items" :key="t.id">
        <template v-if="editingId === t.id">
          <input v-model="editName" class="grow" type="text" aria-label="Tag name" @keyup.enter="save(t)" @keyup.esc="editingId = null" />
          <button class="btn small primary" :disabled="busy" @click="save(t)">Save</button>
          <button class="btn small" @click="editingId = null">Cancel</button>
        </template>
        <template v-else>
          <span class="chip">{{ t.name }}</span>
          <span class="grow" />
          <button class="btn small" @click="edit(t)">Rename</button>
          <button class="btn small danger" :disabled="busy" @click="remove(t)">Delete</button>
        </template>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.add { margin-bottom: 12px; }
</style>
