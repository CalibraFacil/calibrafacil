/**
 * The jobs page's presentation params: `?view=board` shows the pipeline
 * board (spec §3.2) instead of the list, and `?group=technician` groups the
 * board into one swimlane per technician. The list is the default, so a list
 * URL carries no `view`.
 */
const JOBS_VIEWS = ['list', 'board'] as const
export type JobsView = (typeof JOBS_VIEWS)[number]

const BOARD_GROUPS = ['status', 'technician'] as const
export type BoardGroup = (typeof BOARD_GROUPS)[number]

function pick<T extends string>(
  options: readonly T[],
  value: unknown,
): T | undefined {
  return options.find((option) => option === value)
}

/**
 * Route `validateSearch` step: keeps every other key, keeps `view=board` and
 * (on the board) `group=technician`, and drops the defaults and anything
 * unreadable.
 */
export function validateJobsViewSearch<T extends Record<string, unknown>>(
  search: T,
): T & { view?: 'board'; group?: 'technician' } {
  const view = pick(JOBS_VIEWS, search.view) === 'board' ? 'board' : undefined
  const group =
    view && pick(BOARD_GROUPS, search.group) === 'technician'
      ? 'technician'
      : undefined
  const rest = { ...search }
  delete rest.view
  delete rest.group
  return {
    ...rest,
    ...(view ? { view } : {}),
    ...(group ? { group } : {}),
  }
}
