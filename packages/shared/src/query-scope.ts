export function keepPreviousDataInScope<TData>(
  scope: ReadonlyArray<unknown>,
): (
  previousData: TData | undefined,
  previousQuery: { queryKey: ReadonlyArray<unknown> } | undefined,
) => TData | undefined {
  return (previousData, previousQuery) => {
    if (!previousQuery) return undefined;

    const sameScope = scope.every((part, index) =>
      Object.is(previousQuery.queryKey[index], part),
    );

    return sameScope ? previousData : undefined;
  };
}
