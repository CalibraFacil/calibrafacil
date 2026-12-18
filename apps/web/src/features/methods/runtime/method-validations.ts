import { t } from '@lingui/core/macro'
import { METHOD_VALIDATION_OPERATORS } from '@calibra-facil/shared'

import type { MethodValidation } from './types'

export function normalizeMethodValidations(
  validations: unknown,
): MethodValidation[] {
  if (!Array.isArray(validations)) return []
  return validations.map(normalizeMethodValidation)
}

function normalizeMethodValidation(validation: unknown): MethodValidation {
  if (!validation || typeof validation !== 'object') {
    return validationFallback('')
  }

  const value = Object.fromEntries(Object.entries(validation))
  if (
    typeof value.leftExpression === 'string' &&
    typeof value.operator === 'string' &&
    isValidationOperator(value.operator) &&
    typeof value.rightExpression === 'string'
  ) {
    return {
      leftExpression: value.leftExpression,
      operator: value.operator,
      rightExpression: value.rightExpression,
      message:
        typeof value.message === 'string' && value.message.trim()
          ? value.message
          : t`Critério de aceitação`,
      severity: value.severity === 'warning' ? 'warning' : 'error',
    }
  }

  if (typeof value.expression === 'string') {
    return normalizeMethodValidationExpression(
      value.expression,
      typeof value.message === 'string' && value.message.trim()
        ? value.message
        : t`Critério de aceitação`,
      value.severity === 'warning' ? 'warning' : 'error',
    )
  }

  return validationFallback('')
}

function normalizeMethodValidationExpression(
  expression: string,
  message: string,
  severity: MethodValidation['severity'],
): MethodValidation {
  const match = expression.match(/^\s*(.+?)\s*(<=|>=|==|!=|<|>)\s*(.+?)\s*$/)

  const operator = parseValidationOperator(match?.[2])

  return {
    leftExpression: match?.[1]?.trim() || expression,
    operator,
    rightExpression: match?.[3]?.trim() || '0',
    message,
    severity,
  }
}

function parseValidationOperator(
  operator: string | undefined,
): MethodValidation['operator'] {
  switch (operator) {
    case '<=':
    case '>=':
    case '==':
    case '!=':
    case '<':
    case '>':
      return operator
    default:
      return '!='
  }
}

function validationFallback(expression: string): MethodValidation {
  return normalizeMethodValidationExpression(
    expression || '0',
    t`Critério de aceitação`,
    'error',
  )
}

function isValidationOperator(
  operator: string,
): operator is MethodValidation['operator'] {
  return METHOD_VALIDATION_OPERATORS.some((known) => known === operator)
}
