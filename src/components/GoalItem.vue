<script setup lang="ts">
import { computed } from 'vue'
import type { Goal } from '../api/types'
import { formatHours, goalStatus } from '../shared/format'

const props = defineProps<{ goal: Goal; color?: string | null }>()
const status = computed(() => goalStatus(props.goal))
const period = computed(() => (props.goal.interval === 'Monthly' ? 'this month' : 'this week'))
</script>

<template>
  <div class="goal" data-test="goal">
    <div class="row head">
      <span class="dot" :style="{ background: color || 'transparent' }" />
      <strong class="grow ellipsis">{{ goal.projectName || 'Unknown project' }}</strong>
      <span class="muted small">{{ goal.hours }}h {{ goal.interval === 'Monthly' ? 'monthly' : 'weekly' }}</span>
    </div>
    <template v-if="goal.invalid">
      <div class="muted small">This goal has invalid settings and cannot be computed.</div>
    </template>
    <template v-else>
      <div
        class="progress"
        :class="{ done: status.done }"
        role="progressbar"
        :aria-valuenow="status.percent"
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <div :style="{ width: `${status.ratio * 100}%` }" />
      </div>
      <div class="row small details">
        <span class="grow">{{ formatHours(goal.workedHoursCurrentPeriod) }} of {{ formatHours(status.target) }} {{ period }} · <b>{{ status.percent }}%</b></span>
        <span v-if="status.done" class="ok">✓ reached</span>
        <span v-else class="muted">{{ formatHours(status.remaining) }} left</span>
      </div>
      <div v-if="status.debt > 0" class="small debt">Includes {{ formatHours(status.debt) }} past debt ({{ goal.hours }}h goal + {{ formatHours(status.debt) }})</div>
      <div v-else-if="status.debt < 0" class="small ahead">Reduced by {{ formatHours(-status.debt) }} surplus from previous periods ({{ goal.hours }}h goal)</div>
    </template>
  </div>
</template>

<style scoped>
.goal { padding: 8px 0; border-bottom: 1px solid var(--border); }
.goal:last-child { border-bottom: none; }
.head { margin-bottom: 6px; }
.details { margin-top: 4px; }
.ok { color: var(--success); font-weight: 600; }
.debt { color: var(--warning); }
.ahead { color: var(--success); }
</style>
