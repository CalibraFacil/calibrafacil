// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { usePersonalViews } from './use-personal-views'

vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-blocked' } } }),
}))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

/** The hook's views as a list, with buttons to save and remove. */
function Harness() {
  const personal = usePersonalViews({
    listKey: 'jobs',
    keys: ['status', 'due'],
    tabKey: 'status',
  })
  return (
    <>
      <ul aria-label="Visões">
        {personal.views.map((view) => (
          <li key={view.id} data-active={view.id === personal.activeId}>
            {view.name}
            <button type="button" onClick={() => personal.remove(view.id)}>
              Remover {view.name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => personal.save('Revisões atrasadas')}>
        Salvar
      </button>
    </>
  )
}

function mount() {
  return render(
    <NuqsTestingAdapter searchParams="?status=REVIEW&due=overdue" hasMemory>
      <Harness />
    </NuqsTestingAdapter>,
  )
}

const names = () =>
  screen.queryAllByRole('listitem').map((item) => item.firstChild?.textContent)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('usePersonalViews with storage blocked', () => {
  it('keeps a saved view for the session instead of dropping it on the next read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError')
    })

    const first = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(names()).toEqual(['Revisões atrasadas'])
    expect(screen.getByRole('listitem').getAttribute('data-active')).toBe(
      'true',
    )

    // A later read (the list mounted again in the same tab) still finds it.
    first.unmount()
    mount()
    expect(names()).toEqual(['Revisões atrasadas'])
    fireEvent.click(
      screen.getByRole('button', { name: 'Remover Revisões atrasadas' }),
    )
    expect(names()).toEqual([])
  })
})
