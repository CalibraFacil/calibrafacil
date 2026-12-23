import { setTimeout as sleep } from "node:timers/promises";

export async function connectChromeDevTools(port) {
  const startedAt = Date.now();
  let lastError;

  while (Date.now() - startedAt < 30_000) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      const pages = await response.json();
      const page =
        pages.find(
          (item) => item.type === "page" && item.webSocketDebuggerUrl,
        ) ?? pages[0];

      if (page?.webSocketDebuggerUrl) {
        return connectWebSocketPage(page.webSocketDebuggerUrl);
      }
    } catch (error) {
      lastError = error;
    }

    await sleep(250);
  }

  throw lastError ?? new Error("Chrome DevTools did not become ready");
}

async function connectWebSocketPage(webSocketDebuggerUrl) {
  const webSocket = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    webSocket.addEventListener("open", resolve, { once: true });
    webSocket.addEventListener("error", reject, { once: true });
  });

  let id = 0;
  const pending = new Map();
  webSocket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) {
        request.reject(new Error(JSON.stringify(message.error)));
      } else {
        request.resolve(message.result);
      }
    }
  });

  return {
    send(method, params = {}) {
      const requestId = ++id;
      webSocket.send(JSON.stringify({ id: requestId, method, params }));
      return new Promise((resolve, reject) => {
        pending.set(requestId, { resolve, reject });
      });
    },
    close() {
      webSocket.close();
    },
  };
}

export async function evaluate(page, expression) {
  const result = await page.send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails));
  }

  return result.result?.value;
}

export async function waitForBridge(page) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30_000) {
    const ready = await evaluate(
      page,
      "Boolean(window.calibraBridge && window.calibraBridge.authFetch)",
    );
    if (ready) return;
    await sleep(250);
  }

  throw new Error("desktop bridge did not become ready");
}

export async function waitForLocalBootstrap(page) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30_000) {
    const bootstrap = await evaluate(
      page,
      "window.calibraBridge.getLocalEnvironmentBootstrap()",
    );
    if (bootstrap?.httpBaseUrl && bootstrap?.localApiToken) {
      return bootstrap;
    }

    await sleep(250);
  }

  throw new Error("local environment bootstrap did not become ready");
}
