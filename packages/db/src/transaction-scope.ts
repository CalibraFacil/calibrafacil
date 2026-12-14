import { AsyncLocalStorage } from "node:async_hooks";
import { log } from "./log";

export type TransactionScope = {
  readonly tx: object;
  readonly afterCommit: Array<() => void | Promise<void>>;
  closed: boolean;
};

export const transactionScopeStorage =
  new AsyncLocalStorage<TransactionScope>();

export function currentTransactionScope(): TransactionScope | undefined {
  const scope = transactionScopeStorage.getStore();
  return scope && !scope.closed ? scope : undefined;
}

export function isInTransactionScope(): boolean {
  return currentTransactionScope() !== undefined;
}

export function afterTransactionCommit(
  callback: () => void | Promise<void>,
): void {
  const scope = currentTransactionScope();
  if (scope) {
    scope.afterCommit.push(callback);
    return;
  }
  try {
    void Promise.resolve(callback()).catch(logAfterCommitFailure);
  } catch (error) {
    logAfterCommitFailure(error);
  }
}

function logAfterCommitFailure(error: unknown) {
  log.error("[db] An after-commit callback failed:", { error });
}

export type OpenTransaction = <T>(
  callback: (tx: object) => Promise<T>,
) => Promise<T>;

export function createTransactionScopeRunner(open: OpenTransaction) {
  return async function runInTransactionScope<T>(
    work: () => Promise<T>,
  ): Promise<T> {
    if (currentTransactionScope()) return work();

    const afterCommit: Array<() => void | Promise<void>> = [];
    const scopedTransaction = async (tx: object) => {
      const scope: TransactionScope = { tx, afterCommit, closed: false };
      try {
        return await transactionScopeStorage.run(scope, work);
      } finally {
        scope.closed = true;
      }
    };
    markTransactionScopeCallback(scopedTransaction);
    const result = await open(scopedTransaction);
    for (const callback of afterCommit) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop
        await callback();
      } catch (error) {
        logAfterCommitFailure(error);
      }
    }
    return result;
  };
}

const scopeCallbacks = new WeakSet<object>();

function markTransactionScopeCallback(callback: object): void {
  scopeCallbacks.add(callback);
}

export function isMarkedTransactionScopeCallback(callback: object): boolean {
  return scopeCallbacks.has(callback);
}
