<script setup lang="ts">
import { computed } from 'vue'
import type { Tag } from '../api/types'

const props = defineProps<{ tags: Tag[]; modelValue: number[]; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()

const selected = computed(() => props.modelValue.map((id) => props.tags.find((t) => t.id === id) ?? { id, name: `#${id}` }))
const available = computed(() => props.tags.filter((t) => !props.modelValue.includes(t.id)).sort((a, b) => a.name.localeCompare(b.name)))

function add(event: Event) {
  const select = event.target as HTMLSelectElement
  const id = Number(select.value)
  select.value = ''
  if (id && !props.modelValue.includes(id)) emit('update:modelValue', [...props.modelValue, id])
}
function remove(id: number) {
  emit('update:modelValue', props.modelValue.filter((t) => t !== id))
}
</script>

<template>
  <div class="tag-picker">
    <div v-if="selected.length" class="chips">
      <span v-for="tag in selected" :key="tag.id" class="chip" data-test="tag-chip">
        {{ tag.name }}
        <button type="button" :disabled="disabled" :aria-label="`Remove tag ${tag.name}`" @click="remove(tag.id)">×</button>
      </span>
    </div>
    <select :disabled="disabled || !available.length" aria-label="Add tag" @change="add">
      <option value="">{{ available.length ? '+ Add tag…' : tags.length ? 'All tags selected' : 'No tags yet' }}</option>
      <option v-for="tag in available" :key="tag.id" :value="tag.id">{{ tag.name }}</option>
    </select>
  </div>
</template>

<style scoped>
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
</style>
