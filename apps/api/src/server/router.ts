import { Hono, type Env as HonoEnv } from "hono";
import { applyErrorHandling } from "./error-handling";

export function createRouter(): Hono;
export function createRouter<E extends HonoEnv>(): Hono<E>;
export function createRouter<E extends HonoEnv>() {
  return applyErrorHandling(new Hono<E>());
}
