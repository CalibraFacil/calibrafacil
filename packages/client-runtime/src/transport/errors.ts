import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import { isApiErrorCode, type ApiErrorCode } from "@calibra-facil/contracts";

export class CalibraApiError extends Error {
  /**
   * Stable machine-readable error code from the API body (`{ error, code }`),
   * when the server sent one this client knows. Branch on this, not on the
   * pt-BR `message`. Undefined for bodies without a code; `payload` keeps what
   * the server sent.
   */
  readonly code: ApiErrorCode | undefined;

  constructor(
    message: string,
    public readonly status: number,
    public readonly payload?: unknown,
  ) {
    super(message);
    this.name = "CalibraApiError";
    this.code = readApiErrorCode(payload);
  }
}

function readApiErrorCode(payload: unknown): ApiErrorCode | undefined {
  if (typeof payload !== "object" || payload === null) return undefined;
  const code: unknown = Reflect.get(payload, "code");
  return isApiErrorCode(code) ? code : undefined;
}

/** What every screen shows when the request never reached the server. */
export const NETWORK_ERROR_MESSAGE = uiText(
  "Sem conexão com o servidor. Tente de novo.",
);

/**
 * The request failed before any answer (offline, DNS, refused, CORS preflight):
 * browsers raise a `TypeError` whose English text differs per engine. Status 0,
 * because there was no HTTP status.
 */
export class CalibraNetworkError extends CalibraApiError {
  constructor(cause?: unknown) {
    super(translateUiText(NETWORK_ERROR_MESSAGE), 0);
    this.name = "CalibraNetworkError";
    if (cause !== undefined) this.cause = cause;
  }
}

/** A `fetch` that rejected for a network reason ("Failed to fetch", "Load failed", ...). */
export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof CalibraNetworkError) return true;
  if (error instanceof TypeError) {
    return /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(
      error.message,
    );
  }
  return (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === "NetworkError"
  );
}

/**
 * Runs a request and turns a network failure into {@link CalibraNetworkError}
 * (pt-BR, one message for every screen). Anything else, an abort included,
 * passes through untouched.
 */
export async function fetchOrNetworkError(
  request: () => Promise<Response>,
): Promise<Response> {
  try {
    return await request();
  } catch (error) {
    if (isNetworkFailure(error)) throw new CalibraNetworkError(error);
    throw error;
  }
}

/** `fetchImpl` with {@link fetchOrNetworkError} applied to every call. */
export function networkSafeFetch(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => fetchOrNetworkError(() => fetchImpl(input, init));
}
