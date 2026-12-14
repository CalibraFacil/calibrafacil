export type UnloadConfirmationTarget = {
  webContents: {
    on(
      eventName: "will-prevent-unload",
      listener: (event: { preventDefault(): void }) => void,
    ): unknown;
  };
};

export function installUnloadConfirmation(
  window: UnloadConfirmationTarget,
  confirmLeave: () => boolean,
) {
  window.webContents.on("will-prevent-unload", (event) => {
    if (confirmLeave()) {
      event.preventDefault();
    }
  });
}
