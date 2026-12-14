export function isReleaseExhausting(
  currentAttempts: number,
  maxAttempts: number,
): boolean {
  return currentAttempts + 1 >= maxAttempts;
}
