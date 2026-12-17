/**
 * The shape of a case in a corpus file and the one place that writes it, so that
 * the recorder and the generators produce the same bytes for the same case.
 */

import { requestUsesLibm } from "./libm.js";
import type { WireRequest, WireResponse } from "./dispatch.js";

export interface CorpusCase {
  readonly id: string;
  readonly op: string;
  readonly engine?: unknown;
  readonly args: readonly unknown[];
  readonly expect: WireResponse;
  readonly class?: "libm";
}

export const CONFORMANCE_ROOT = new URL(".", import.meta.url).pathname;

export function hasEngine(request: { readonly engine?: unknown }): boolean {
  return Object.prototype.hasOwnProperty.call(request, "engine");
}

/** What makes two requests the same request. */
export function requestKey(request: WireRequest): string {
  return JSON.stringify([request.op, hasEngine(request), hasEngine(request) ? request.engine : null, request.args]);
}

/** The ops whose reference runs the getter of an accessor property it meets: the expectation would record the stand-in getter's 1, an artefact. */
export const ACCESSOR_READING_OPS: ReadonlySet<string> = new Set(["canonicalJson", "fingerprintCanonical"]);

/** Whether a wire value holds an accessor tag (property or element, enumerable or not) at any depth. */
export function containsAccessorTag(value: unknown): boolean {
  if (Array.isArray(value)) return value.some((item) => containsAccessorTag(item));
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.$js === "accessor") return true;
  return Object.keys(record).some((key) => containsAccessorTag(record[key]));
}

/** A request the corpus may not hold: an accessor in an argument that its op reads through. */
export function readsAccessor(request: { readonly op: string; readonly args: readonly unknown[] }): boolean {
  return ACCESSOR_READING_OPS.has(request.op) && containsAccessorTag(request.args);
}

export function toRequest(entry: CorpusCase): WireRequest {
  return {
    op: entry.op,
    ...(hasEngine(entry) ? { engine: entry.engine } : {}),
    args: entry.args,
  };
}

export function classOf(request: WireRequest): "libm" | undefined {
  return requestUsesLibm(request.op, request.args) ? "libm" : undefined;
}

/** One line of a corpus file: id, op, engine, args, expect, class, in that order. */
export function formatCase(id: string, request: WireRequest, expect: WireResponse): string {
  const libm = classOf(request);
  return JSON.stringify({
    id,
    op: request.op,
    ...(hasEngine(request) ? { engine: request.engine } : {}),
    args: request.args,
    expect,
    ...(libm === undefined ? {} : { class: libm }),
  });
}

export function padIndex(index: number, width = 6): string {
  return String(index).padStart(width, "0");
}
