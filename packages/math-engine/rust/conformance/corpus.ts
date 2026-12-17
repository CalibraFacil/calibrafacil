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
