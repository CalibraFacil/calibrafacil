import {
  isMarkedTransactionScopeCallback,
  transactionScopeStorage,
} from "./transaction-scope.js";

export function isTransactionScopeCallback(callback: object): boolean {
  return isMarkedTransactionScopeCallback(callback);
}

export function outsideTransactionScope<T>(callback: () => T): T {
  return transactionScopeStorage.exit(callback);
}

export type { OpenTransaction } from "./transaction-scope.js";
export {
  createTransactionScopeRunner,
  currentTransactionScope,
} from "./transaction-scope.js";
