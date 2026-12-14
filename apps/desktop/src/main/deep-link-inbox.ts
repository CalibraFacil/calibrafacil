import { desktopBridge } from "@calibra-facil/contracts/desktop-bridge";
import { describeDeepLinkRejection, resolveDeepLink } from "./deep-links";

export type DeepLinkWindow = {
  isDestroyed(): boolean;
  webContents: { send(channel: string, payload: unknown): void };
};

export class DeepLinkInbox {
  #pendingPath: string | null = null;
  #rendererReady = false;

  constructor(
    private readonly deps: {
      currentWindow(): DeepLinkWindow | null;
      log: Pick<Console, "warn">;
    },
  ) {}

  receive(rawUrl: string) {
    const resolved = resolveDeepLink(rawUrl);

    if (!resolved.ok) {
      this.deps.log.warn("[desktop-deep-link] rejected", {
        reason: resolved.reason,
        message: describeDeepLinkRejection(resolved.reason),
      });
      return;
    }

    this.deliver(resolved.path);
  }

  deliver(path: string) {
    const window = this.deps.currentWindow();
    if (!this.#rendererReady || !window || window.isDestroyed()) {
      this.#pendingPath = path;
      return;
    }

    window.webContents.send(desktopBridge.onDeepLink.channel, path);
  }

  markRendererReady() {
    this.#rendererReady = true;
    const pending = this.#pendingPath;
    this.#pendingPath = null;
    if (pending) this.deliver(pending);
  }

  markRendererGone() {
    this.#rendererReady = false;
  }
}
