import { translateUiText, uiText } from "@calibra-facil/shared/ui-text";
import { isApiErrorCode, type ApiErrorCode } from "@calibra-facil/contracts";

export class CalibraApiError extends Error {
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

export const NETWORK_ERROR_MESSAGE = uiText(
  "Sem conexão com o servidor. Tente de novo.",
);

export class CalibraNetworkError extends CalibraApiError {
  constructor(cause?: unknown) {
    super(translateUiText(NETWORK_ERROR_MESSAGE), 0);
    this.name = "CalibraNetworkError";
    if (cause !== undefined) this.cause = cause;
  }
}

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

export function networkSafeFetch(fetchImpl: typeof fetch): typeof fetch {
  return (input, init) => fetchOrNetworkError(() => fetchImpl(input, init));
}
