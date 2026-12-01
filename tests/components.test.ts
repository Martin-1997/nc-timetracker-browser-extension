import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import GoalItem from '../src/components/GoalItem.vue'
import TagPicker from '../src/components/TagPicker.vue'
import ProjectSelect from '../src/components/ProjectSelect.vue'
import type { Goal } from '../src/api/types'

const goal: Goal = {
  id: 1, userUid: 'alice', projectId: 2, projectName: 'Website', hours: 10, interval: 'Weekly', createdAt: 0,
  workedHoursCurrentPeriod: 4, debtHours: 2, remainingHours: 6, totalRemainingHours: 8, invalid: false,
}

describe('GoalItem', () => {
  it('shows progress, remaining time and debt', () => {
    const w = mount(GoalItem, { props: { goal } })
    expect(w.text()).toContain('Website')
    expect(w.text()).toContain('4h of 12h this week')
    expect(w.text()).toContain('33%')
    expect(w.text()).toContain('8h left')
    expect(w.text()).toContain('Includes 2h past debt')
    expect(w.get('[role=progressbar]').attributes('aria-valuenow')).toBe('33')
  })
  it('marks reached goals', () => {
    const w = mount(GoalItem, { props: { goal: { ...goal, interval: 'Monthly', workedHoursCurrentPeriod: 12, debtHours: -3 } } })
    expect(w.text()).toContain('this month')
    expect(w.text()).toContain('reached')
    expect(w.text()).toContain('Reduced by 3h surplus')
    expect(w.find('.progress.done').exists()).toBe(true)
  })
  it('explains invalid goals', () => {
    const w = mount(GoalItem, { props: { goal: { ...goal, invalid: true } } })
    expect(w.text()).toContain('invalid')
    expect(w.find('[role=progressbar]').exists()).toBe(false)
  })
})

describe('TagPicker', () => {
  const tags = [{ id: 1, name: 'dev' }, { id: 2, name: 'admin' }, { id: 3, name: 'call' }]
  it('shows selected tags as chips and others as options', () => {
    const w = mount(TagPicker, { props: { tags, modelValue: [1] } })
    expect(w.findAll('[data-test=tag-chip]').map((c) => c.text().replace('×', '').trim())).toEqual(['dev'])
    expect(w.findAll('option').map((o) => o.text())).toEqual(['+ Add tag…', 'admin', 'call'])
  })
  it('adds and removes tags', async () => {
    const w = mount(TagPicker, { props: { tags, modelValue: [1] } })
    await w.get('select').setValue('3')
    expect(w.emitted('update:modelValue')![0]).toEqual([[1, 3]])
    await w.get('[data-test=tag-chip] button').trigger('click')
    expect(w.emitted('update:modelValue')![1]).toEqual([[]])
  })
})

describe('ProjectSelect', () => {
  const projects = [
    { id: 1, name: 'Zeta', color: null, clientId: 5 },
    { id: 2, name: 'Alpha', color: null, clientId: null },
    { id: 3, name: 'Old', color: null, clientId: null, archived: 1 },
  ]
  it('sorts projects, hides archived ones and shows client names', () => {
    const w = mount(ProjectSelect, { props: { projects, clients: [{ id: 5, name: 'ACME' }], modelValue: null } })
    expect(w.findAll('option').map((o) => o.text())).toEqual(['No project', 'Alpha', 'Zeta (ACME)'])
  })
  it('emits null for "No project"', async () => {
    const w = mount(ProjectSelect, { props: { projects, modelValue: 1 } })
    await w.get('select').setValue('')
    expect(w.emitted('update:modelValue')![0]).toEqual([null])
    await w.get('select').setValue('2')
    expect(w.emitted('update:modelValue')![1]).toEqual([2])
  })
})
