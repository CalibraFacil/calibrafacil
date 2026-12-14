import { app, BrowserWindow, dialog, screen } from "electron";
import { desktopBridge } from "@calibra-facil/contracts/desktop-bridge";
import {
  buildDesktopUserAgent,
  buildMainWindowOptions,
  desktopAppName,
  hideMainWindowMenu,
  mainWindowSizeConstraints,
} from "./main-window";
import {
  formatErrorMessage,
  installRendererDiagnostics,
} from "./renderer-diagnostics";
import { installUnloadConfirmation } from "./unload-confirmation";
import {
  resolveWindowState,
  type DesktopWindowStateStore,
  type ResolvedWindowState,
} from "./window-state";

type MainWindowHostDeps = {
  windowStateStore: Pick<DesktopWindowStateStore, "load" | "save">;
  rendererUrl: string;
  preloadPath: string;
  iconPath: string;
  onDocumentLoadStarted(): void;
};

export class MainWindowHost {
  #window: BrowserWindow | null = null;

  constructor(private readonly deps: MainWindowHostDeps) {}

  current() {
    return this.#window;
  }

  live() {
    const window = this.#window;
    return window && !window.isDestroyed() ? window : null;
  }

  isFocused() {
    return this.#window?.isFocused() ?? false;
  }

  focus() {
    const window = this.live();
    if (!window) return;

    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  }

  async open() {
    this.#create(
      resolveWindowState({
        saved: await this.deps.windowStateStore.load(),
        displays: screen.getAllDisplays(),
        constraints: mainWindowSizeConstraints,
      }),
    );
  }

  #create(restored: ResolvedWindowState) {
    const desktopUserAgent = buildDesktopUserAgent(app.getVersion());
    const window = new BrowserWindow(
      buildMainWindowOptions(
        this.deps.preloadPath,
        this.deps.iconPath,
        restored,
      ),
    );
    this.#window = window;
    window.webContents.setUserAgent(desktopUserAgent);
    installRendererDiagnostics(window);
    hideMainWindowMenu(window);
    this.#installWindowStatePersistence(window, restored);
    installUnloadConfirmation(window, () => {
      const choice = dialog.showMessageBoxSync(window, {
        type: "warning",
        title: desktopAppName,
        message: "Há leituras não salvas. Sair sem salvar?",
        detail:
          "Um rascunho local será mantido neste dispositivo e poderá ser restaurado ao reabrir a execução.",
        buttons: ["Sair sem salvar", "Continuar editando"],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      });
      return choice === 0;
    });

    window.on("page-title-updated", (event) => {
      event.preventDefault();
      window.setTitle(desktopAppName);
    });

    window
      .loadURL(this.deps.rendererUrl, {
        userAgent: desktopUserAgent,
      })
      .catch((error) => {
        console.error("[desktop-renderer] loadURL failed", {
          url: this.deps.rendererUrl,
          error: formatErrorMessage(error),
        });
      });
  }

  #installWindowStatePersistence(
    window: BrowserWindow,
    restored: ResolvedWindowState,
  ) {
    if (restored.maximized) window.maximize();
    if (restored.fullScreen) window.setFullScreen(true);

    window.once("ready-to-show", () => window.show());
    installHistoryGestures(window);

    window.webContents.on(
      "did-start-navigation",
      (_event, _url, isInPlace, isMainFrame) => {
        if (isMainFrame && !isInPlace) this.deps.onDocumentLoadStarted();
      },
    );

    const capture = () => {
      if (window.isDestroyed()) return;

      void this.deps.windowStateStore.save({
        bounds: window.getNormalBounds(),
        maximized: window.isMaximized(),
        fullScreen: window.isFullScreen(),
      });
    };

    window.on("resized", capture);
    window.on("moved", capture);
    window.on("maximize", capture);
    window.on("unmaximize", capture);
    window.on("enter-full-screen", capture);
    window.on("leave-full-screen", capture);

    window.on("close", capture);
  }
}

function installHistoryGestures(window: BrowserWindow) {
  const send = (command: "back" | "forward") => {
    if (window.isDestroyed()) return;
    window.webContents.send(desktopBridge.onHistoryCommand.channel, command);
  };

  window.on("app-command", (event, command) => {
    if (command === "browser-backward") {
      event.preventDefault();
      send("back");
    } else if (command === "browser-forward") {
      event.preventDefault();
      send("forward");
    }
  });

  window.on("swipe", (_event, direction) => {
    if (direction === "right") send("back");
    else if (direction === "left") send("forward");
  });
}
