import { describe, expect, it } from 'vitest'
import { FORMULA_REPORTING_ROLES } from '@calibra-facil/shared'

import {
  columnRoleNamed,
  reportingRoleLabel,
  reportingRoleNamed,
  tableRoleNamed,
} from './reporting-roles'

describe('role labels', () => {
  it('names every reporting role of the vocabulary with a label, never its key', () => {
    for (const role of FORMULA_REPORTING_ROLES) {
      const label = reportingRoleLabel(role)
      expect(label).not.toBe(role)
      expect(label).not.toMatch(/^[a-z]+(_[a-z]+)+$/)
    }
  })

  it('names a known role from diagnostic text with its label', () => {
    expect(reportingRoleNamed('expanded_uncertainty')).toBe(
      reportingRoleLabel('expanded_uncertainty'),
    )
  })

  it('never shows the key of a role it does not know', () => {
    for (const named of [reportingRoleNamed, tableRoleNamed, columnRoleNamed]) {
      const text = named('conformity_verdict')
      expect(text).not.toContain('conformity_verdict')
      expect(text).toBe('um papel que esta versão não reconhece')
    }
  })
})
