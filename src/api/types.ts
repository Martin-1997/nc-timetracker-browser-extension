/** Data shapes returned by the Nextcloud TimeTracker app (apps/timetracker/ajax/*). */

export interface Tag {
  id: number
  name: string
  userUid?: string
  createdAt?: number
}

export interface Client {
  id: number
  name: string
  createdAt?: number
}

export interface Project {
  id: number
  name: string
  color: string | null
  clientId: number | null
  locked?: number | boolean
  archived?: number | boolean
  createdByUserUid?: string
}

/** A row of /ajax/projects-table */
export interface ProjectRow {
  id: number
  name: string
  color: string | null
  locked: number | boolean
  archived: number | boolean
  client: string | null
  clientId?: number
  allowedTags?: Tag[]
  allowedUsers?: string[]
}

export interface WorkInterval {
  id: number
  name: string
  details: string | null
  projectId: number | null
  userUid: string
  start: number
  duration: number | null
  running: number | boolean
  cost?: number | null
  tags?: Tag[]
  projectName?: string | null
  projectColor?: string | null
}

export interface DayGroup {
  children: WorkInterval[]
  totalTime: number
}

export interface WorkIntervalsResponse {
  WorkIntervals: WorkInterval[]
  running: WorkInterval[]
  /** day label → entry name → group */
  days: Record<string, Record<string, DayGroup>>
  now: number
}

export type GoalInterval = 'Weekly' | 'Monthly'

export interface Goal {
  id: number
  userUid: string
  projectId: number | null
  projectName: string | null
  hours: number
  interval: GoalInterval | string
  createdAt: number
  workedHoursCurrentPeriod: number
  debtHours: number
  remainingHours: number
  totalRemainingHours: number
  invalid: boolean
}

export interface Credentials {
  server: string
  loginName: string
  appPassword: string
}

export interface StartTimerOptions {
  name: string
  projectId?: number | null
  tagIds?: number[]
}

export interface UpdateWorkIntervalOptions {
  name?: string
  details?: string
  projectId?: number | null
  /** numeric ids of existing tags; strings create new tags */
  tags?: (number | string)[]
}

export interface ProjectInput {
  name?: string
  color?: string
  clientId?: number | null
  archived?: boolean
}
