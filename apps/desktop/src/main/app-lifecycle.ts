import path from "node:path";
import { app, BrowserWindow } from "electron";
import { desktopDeepLinkScheme, findDeepLinkInArgv } from "./deep-links";
import type { DeepLinkInbox } from "./deep-link-inbox";

export function installSingleInstanceDeepLinks(deps: {
  focusWindow(): void;
  deepLinks: Pick<DeepLinkInbox, "receive">;
}) {
  const hasSingleInstanceLock = app.requestSingleInstanceLock();

  if (!hasSingleInstanceLock) {
    app.quit();
    return;
  }

  app.on("second-instance", (_event, argv) => {
    deps.focusWindow();
    const link = findDeepLinkInArgv(argv);
    if (link) deps.deepLinks.receive(link);
  });

  app.on("open-url", (event, url) => {
    event.preventDefault();
    deps.focusWindow();
    deps.deepLinks.receive(url);
  });
}

export function registerDeepLinkScheme() {
  if (process.defaultApp) {
    const [entryScript] = process.argv.slice(1);
    if (entryScript) {
      app.setAsDefaultProtocolClient(desktopDeepLinkScheme, process.execPath, [
        path.resolve(entryScript),
      ]);
      return;
    }
  }

  app.setAsDefaultProtocolClient(desktopDeepLinkScheme);
}

export function deliverLaunchDeepLink(
  deepLinks: Pick<DeepLinkInbox, "receive">,
) {
  const launchLink = findDeepLinkInArgv(process.argv);
  if (launchLink) deepLinks.receive(launchLink);
}

export function installAppLifecycle(deps: {
  shutdown(): void;
  flushWindowState(): Promise<void>;
  reopenWindow(): void;
}) {
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });

  let windowStateFlushed = false;

  app.on("before-quit", (event) => {
    deps.shutdown();

    if (windowStateFlushed) return;

    event.preventDefault();
    void (async () => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) window.close();
      }

      await deps.flushWindowState();
      windowStateFlushed = true;
      app.quit();
    })();
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      deps.reopenWindow();
    }
  });
}
