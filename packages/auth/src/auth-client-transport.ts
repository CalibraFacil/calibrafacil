// oxlint-disable-next-line typescript/triple-slash-reference
/// <reference path="./vite-env.d.ts" />
export function getApiBaseURL(): string {
  if (typeof window !== "undefined") {
    if (isDesktopRuntime()) {
      return (
        import.meta.env.VITE_DESKTOP_AUTH_API_URL ??
        import.meta.env.VITE_API_URL ??
        "http://localhost:3000"
      );
    }

    if (import.meta.env.VITE_API_URL) {
      return import.meta.env.VITE_API_URL;
    }

    return window.location.origin;
  }

  return "http://localhost:3000";
}

function isDesktopRuntime() {
  return (
    typeof window !== "undefined" &&
    ((typeof window.calibraBridge === "object" &&
      window.calibraBridge != null) ||
      window.navigator.userAgent.includes("Electron"))
  );
}

export async function desktopAuthFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
) {
  if (!isDesktopRuntime() || !window.calibraBridge?.authFetch) {
    return fetch(input, init);
  }

  const request = new Request(input, init);
  const body =
    request.method === "GET" || request.method === "HEAD"
      ? null
      : await request.clone().text();
  const response = await window.calibraBridge.authFetch({
    url: request.url,
    method: request.method,
    headers: [...request.headers.entries()],
    body,
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}
