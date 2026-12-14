const IDENTIFIER = /(?<![A-Za-z0-9_.])[A-Za-z_][A-Za-z0-9_]*/g

export function expressionIdentifiers(expression: string): Set<string> {
  return new Set(expression.match(IDENTIFIER) ?? [])
}

type ValidationExpressions = {
  leftExpression: string
  rightExpression: string
}

export function validationTargets(
  validation: ValidationExpressions,
  outputKey: string,
): boolean {
  return (
    expressionIdentifiers(validation.leftExpression).has(outputKey) ||
    expressionIdentifiers(validation.rightExpression).has(outputKey)
  )
}

export function findValidationFor<T extends ValidationExpressions>(
  validations: readonly T[],
  outputKey: string,
): T | undefined {
  return validations.find((validation) =>
    validationTargets(validation, outputKey),
  )
}
