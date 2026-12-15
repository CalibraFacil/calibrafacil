export interface TrustListFetcher {
  fetchXml(url: string, options?: { timeoutMs?: number }): Promise<string>;
}

export interface TrustListFetchPolicy {
  attempts: number;
  timeoutMs: number;
  backoffMs: number;
  sleep: (ms: number) => Promise<void>;
}

const DEFAULT_TRUST_LIST_FETCH_POLICY: TrustListFetchPolicy = {
  attempts: 3,
  timeoutMs: 45_000,
  backoffMs: 2_000,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

export function fetchPolicyOf(
  overrides: Partial<TrustListFetchPolicy> = {},
): TrustListFetchPolicy {
  return { ...DEFAULT_TRUST_LIST_FETCH_POLICY, ...overrides };
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`timed out after ${timeoutMs / 1000} s`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function attempt(
  fetcher: TrustListFetcher,
  url: string,
  policy: TrustListFetchPolicy,
  number: number,
  attempts: number,
): Promise<string> {
  try {
    return await withTimeout(
      fetcher.fetchXml(url, { timeoutMs: policy.timeoutMs }),
      policy.timeoutMs,
    );
  } catch (error) {
    if (number >= attempts) {
      const reason = errorText(error);
      throw new Error(
        attempts === 1 ? reason : `${reason} (after ${attempts} attempts)`,
        { cause: error },
      );
    }
    await policy.sleep(policy.backoffMs * 2 ** (number - 1));
    return attempt(fetcher, url, policy, number + 1, attempts);
  }
}

export function fetchTrustList(
  fetcher: TrustListFetcher,
  url: string,
  policy: TrustListFetchPolicy,
): Promise<string> {
  return attempt(fetcher, url, policy, 1, Math.max(1, policy.attempts));
}
