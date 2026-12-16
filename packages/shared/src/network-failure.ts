const NETWORK_MESSAGE =
  /failed to fetch|load failed|networkerror|network request failed|fetch failed/i;

export function isNetworkFailure(error: unknown): boolean {
  if (error instanceof Error && error.name === "CalibraNetworkError") {
    return true;
  }
  if (error instanceof TypeError) return NETWORK_MESSAGE.test(error.message);
  return (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === "NetworkError"
  );
}
