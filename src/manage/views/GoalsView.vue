<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { TimeTrackerClient } from '../../api/client'
import type { Goal, GoalInterval, Project } from '../../api/types'
import { useAsync } from '../../shared/useAsync'
import GoalItem from '../../components/GoalItem.vue'

const props = defineProps<{ client: TimeTrackerClient }>()
const { busy, error, run } = useAsync()
const goals = ref<Goal[]>([])
const projects = ref<Project[]>([])
const form = reactive({ projectId: '' as string, hours: 10, interval: 'Weekly' as GoalInterval })

const freeProjects = computed(() =>
  projects.value.filter((p) => !Number(p.archived) && !goals.value.some((g) => g.projectId === p.id)).sort((a, b) => a.name.localeCompare(b.name)),
)
const colorOf = (id: number | null) => projects.value.find((p) => p.id === id)?.color ?? null

const load = () => run(async () => {
  const [g, p] = await Promise.all([props.client.getGoals(), props.client.getProjects()])
  goals.value = g
  projects.value = p
})
const add = () => run(async () => {
  if (!form.projectId) return
  await props.client.addGoal(Number(form.projectId), Math.round(form.hours), form.interval)
  form.projectId = ''
  await load()
})
const remove = (g: Goal) => run(async () => {
  if (!confirm(`Delete the goal for “${g.projectName}”?`)) return
  await props.client.deleteGoal(g.id)
  await load()
})
onMounted(load)
</script>

<template>
  <section>
    <form class="row wrap add" @submit.prevent="add">
      <select v-model="form.projectId" class="grow" aria-label="Project">
        <option value="">Choose a project…</option>
        <option v-for="p in freeProjects" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
      </select>
      <input v-model.number="form.hours" type="number" min="1" step="1" class="hours" aria-label="Hours" />
      <span>hours</span>
      <select v-model="form.interval" class="interval" aria-label="Interval">
        <option value="Weekly">per week</option>
        <option value="Monthly">per month</option>
      </select>
      <button class="btn primary" type="submit" :disabled="busy || !form.projectId || form.hours < 1">Add goal</button>
    </form>
    <p class="muted small">One goal per project. Goals count all time tracked on the project since the goal was created.</p>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!goals.length && !busy" class="muted">No goals yet.</p>
    <div v-for="g in goals" :key="g.id" class="row goal-row">
      <GoalItem class="grow" :goal="g" :color="colorOf(g.projectId)" />
      <button class="btn small danger" :disabled="busy" @click="remove(g)">Delete</button>
    </div>
  </section>
</template>

<style scoped>
.wrap { flex-wrap: wrap; }
.hours { width: 90px; }
.interval { width: 140px; }
.goal-row { border-bottom: 1px solid var(--border); align-items: center; }
.goal-row :deep(.goal) { border-bottom: none; }
</style>
