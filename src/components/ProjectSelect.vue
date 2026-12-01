<script setup lang="ts">
import { computed } from 'vue'
import type { Client, Project } from '../api/types'

const props = defineProps<{ projects: Project[]; clients?: Client[]; modelValue: number | null; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: number | null] }>()

const sorted = computed(() =>
  props.projects
    .filter((p) => !Number(p.archived) || p.id === props.modelValue)
    .map((p) => ({ ...p, clientName: props.clients?.find((c) => c.id === p.clientId)?.name }))
    .sort((a, b) => a.name.localeCompare(b.name)),
)

function onChange(e: Event) {
  const v = (e.target as HTMLSelectElement).value
  emit('update:modelValue', v ? Number(v) : null)
}
</script>

<template>
  <select :value="modelValue ?? ''" :disabled="disabled" aria-label="Project" @change="onChange">
    <option value="">No project</option>
    <option v-for="p in sorted" :key="p.id" :value="p.id">{{ p.name }}{{ p.clientName ? ` (${p.clientName})` : '' }}</option>
  </select>
</template>
