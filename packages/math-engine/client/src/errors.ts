// What a refused request looks like to an application, and the failures that
// are not a request's fault.
//
// A refusal is a `MathEngineError`: the engine's `code`, `path` and `params`,
// typed per code from the tables of protocol.ts, and the engine's own English
// `message`, which is a convenience: an application renders its own sentence
// from the code and the parameters. `error.detail` is the same data as a
// discriminated union, so that
//
//   switch (error.detail.code) {
//     case "ERR_DOMAIN": error.detail.params.function; ...
//     default: { const unhandled: never = error.detail; }
//   }
//
// is checked for exhaustiveness by the compiler. The `CLIENT_*` codes are the
// faults the client finds before the module is called (protocol.ts).

import { CLIENT_ERROR_CODES, DIAGNOSTIC_CODES, ERROR_CODES } from "./protocol.ts";
import type { ClientErrorCode, DiagnosticCode, ErrorCode, ParamSpec } from "./protocol.ts";
import type { DecimalText } from "./decimal.ts";

type Simplify<T> = { [K in keyof T]: T[K] } & {};

type ParamValue<S> = S extends "text" | "text?"
  ? string
  : S extends "decimal" | "decimal?"
    ? DecimalText
    : S extends "list" | "list?"
      ? readonly string[]
      : S extends "boolean" | "boolean?"
        ? boolean
        : S extends { readonly oneOf: readonly (infer V)[] }
          ? V
          : never;

type IsOptional<S> = S extends `${string}?` ? true : S extends { readonly optional: true } ? true : false;

/** The parameters a table entry of protocol.ts describes, as a type. */
export type ParamsOf<P extends Readonly<Record<string, ParamSpec>>> = Simplify<
  { readonly [K in keyof P as IsOptional<P[K]> extends true ? never : K]: ParamValue<P[K]> } & {
    readonly [K in keyof P as IsOptional<P[K]> extends true ? K : never]?: ParamValue<P[K]>;
  }
>;

export type ErrorParams<C extends ErrorCode> = ParamsOf<(typeof ERROR_CODES)[C]["params"]>;
export type DiagnosticParams<C extends DiagnosticCode> = ParamsOf<(typeof DIAGNOSTIC_CODES)[C]["params"]>;
export type ClientErrorParams<C extends ClientErrorCode> = ParamsOf<(typeof CLIENT_ERROR_CODES)[C]["params"]>;

/** One refusal of the engine, discriminated by `code`. */
export type EngineErrorDetail = { [C in ErrorCode]: { readonly code: C; readonly path: string; readonly params: ErrorParams<C> } }[ErrorCode];

/** One refusal of the client, before any call, discriminated by `code`. */
export type ClientErrorDetail = {
  [C in ClientErrorCode]: { readonly code: C; readonly path: string; readonly params: ClientErrorParams<C> };
}[ClientErrorCode];

export type MathEngineErrorDetail = EngineErrorDetail | ClientErrorDetail;

/** A diagnostic of a result, discriminated by `code`; `severity` is the one PROTOCOL 7 gives the code. */
export type Diagnostic = {
  [C in DiagnosticCode]: {
    readonly code: C;
    readonly severity: (typeof DIAGNOSTIC_CODES)[C]["severity"];
    readonly params: DiagnosticParams<C>;
  };
}[DiagnosticCode];

/** A step of a worksheet that failed: the error of a refused request, without throwing (PROTOCOL 4.3.1). */
export type StepError = EngineErrorDetail & { readonly message: string };

/**
 * The request was refused: by the engine (an `ERR_*` code, with the engine's English `message`) or by the client
 * before the module was called (a `CLIENT_*` code, whose `message` is only the code and the path).
 */
export class MathEngineError extends Error {
  override readonly name: string = "MathEngineError";
  readonly detail: MathEngineErrorDetail;
  readonly code: ErrorCode | ClientErrorCode;
  readonly path: string;
  readonly params: MathEngineErrorDetail["params"];

  constructor(detail: MathEngineErrorDetail, message?: string, options?: { cause?: unknown }) {
    super(message ?? (detail.path === "" ? detail.code : `${detail.code} at ${detail.path}`), options);
    this.detail = detail;
    this.code = detail.code;
    this.path = detail.path;
    this.params = detail.params;
  }

  /** Whether the engine refused the request (as opposed to the client, before any call). */
  isEngineError(): this is MathEngineError & { readonly detail: EngineErrorDetail } {
    return this.code.startsWith("ERR_");
  }
}

/** The module could not be loaded: not WebAssembly, not the pinned bytes, not this module's interface, or not the protocol this client speaks. */
export class MathEngineLoadError extends Error {
  override readonly name: string = "MathEngineLoadError";
}

/**
 * The module trapped, ran out of the host's stack, or exited with a failure. Nothing it wrote is a result. Every
 * call runs in a fresh instance, so the next call is unaffected.
 */
export class MathEngineTrapError extends Error {
  override readonly name: string = "MathEngineTrapError";
}

/**
 * The module answered something this client does not read as the protocol: a member it does not know or misses, a
 * value of another type, a number that is not canonical decimal text, a code it does not know. Module and client
 * disagree, which is a defect of one of them; `path` names the place in the response (`result.budget[2].share`).
 */
export class MathEngineDecodeError extends Error {
  override readonly name: string = "MathEngineDecodeError";
  readonly path: string;

  constructor(path: string, problem: string) {
    super(`the module's response does not decode at ${path === "" ? "the top" : path}: ${problem}`);
    this.path = path;
  }
}

export function clientError<C extends ClientErrorCode>(code: C, path: string, params: ClientErrorParams<C>, cause?: unknown): MathEngineError {
  const detail = clientDetail(code, path, params);
  return cause === undefined ? new MathEngineError(detail) : new MathEngineError(detail, undefined, { cause });
}

function clientDetail<C extends ClientErrorCode>(code: C, path: string, params: ClientErrorParams<C>): ClientErrorDetail;
function clientDetail(code: ClientErrorCode, path: string, params: ClientErrorDetail["params"]): ClientErrorDetail {
  const detail = { code, path, params };
  if (!isClientErrorDetail(detail)) throw new TypeError(`the client built an error it does not describe: ${code}`);
  return detail;
}

function isClientErrorDetail(value: { code: ClientErrorCode; path: string; params: unknown }): value is ClientErrorDetail {
  return typeof value.params === "object" && value.params !== null;
}
