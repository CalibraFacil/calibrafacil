export async function inSequence<T, R>(
  items: readonly T[],
  run: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  await items.reduce<Promise<void>>(async (previous, item, index) => {
    await previous;
    results.push(await run(item, index));
  }, Promise.resolve());
  return results;
}
