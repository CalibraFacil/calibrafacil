import { isTrustedUrl, type TrustedOrigins } from "./trusted-origins";

export function externalUrlToOpen(rawUrl: unknown): string | null {
  if (typeof rawUrl !== "string") return null;

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username !== "" || url.password !== "") return null;

  return url.toString();
}

export type NavigationDecision =
  | { action: "allow" }
  | { action: "block"; openExternally: string | null };

export function decideNavigation(
  rawUrl: unknown,
  trusted: TrustedOrigins,
): NavigationDecision {
  if (isTrustedUrl(rawUrl, trusted)) return { action: "allow" };

  return { action: "block", openExternally: externalUrlToOpen(rawUrl) };
}

type NavigationEvent = {
  url: string;
  isMainFrame: boolean;
  preventDefault(): void;
};

type NavigationListener = (event: NavigationEvent) => void;

export type GuardedWebContents = {
  on(eventName: "will-navigate", listener: NavigationListener): unknown;
  on(eventName: "will-redirect", listener: NavigationListener): unknown;
  on(eventName: "will-frame-navigate", listener: NavigationListener): unknown;
  on(
    eventName: "will-attach-webview",
    listener: (event: { preventDefault(): void }) => void,
  ): unknown;
  setWindowOpenHandler(
    handler: (details: { url: string }) => { action: "deny" },
  ): void;
};

export type NavigationGuardOptions = {
  trustedOrigins: () => TrustedOrigins;
  openExternal: (url: string) => void;
  now?: () => number;
};

const duplicateOpenWindowMs = 1000;

export function installNavigationGuards(
  contents: GuardedWebContents,
  options: NavigationGuardOptions,
) {
  const now = options.now ?? Date.now;
  let lastOpened: { url: string; at: number } | null = null;

  const openExternally = (url: string) => {
    const at = now();
    if (
      lastOpened &&
      lastOpened.url === url &&
      at - lastOpened.at < duplicateOpenWindowMs
    ) {
      return;
    }

    lastOpened = { url, at };
    options.openExternal(url);
  };

  const guard: NavigationListener = (event) => {
    if (!event.isMainFrame) return;

    const decision = decideNavigation(event.url, options.trustedOrigins());
    if (decision.action === "allow") return;

    event.preventDefault();
    if (decision.openExternally) openExternally(decision.openExternally);
  };

  contents.on("will-navigate", guard);
  contents.on("will-redirect", guard);
  contents.on("will-frame-navigate", guard);

  contents.on("will-attach-webview", (event) => {
    event.preventDefault();
  });

  contents.setWindowOpenHandler(({ url }) => {
    const external = externalUrlToOpen(url);
    if (external) openExternally(external);

    return { action: "deny" };
  });
}
