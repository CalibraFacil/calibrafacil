import { observe } from "../recorder.js";

type AnyFunction = (...args: never[]) => unknown;

export function wrapPublic<F extends AnyFunction>(op: string, fn: F): F {
  const wrapped = (...args: Parameters<F>): unknown => observe(op, undefined, args, () => fn(...args));
  return wrapped as unknown as F;
}
