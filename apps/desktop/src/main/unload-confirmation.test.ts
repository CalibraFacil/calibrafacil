import { describe, expect, it, vi } from "vitest";

import { installUnloadConfirmation } from "./unload-confirmation";

function fakeWindow() {
  let listener: ((event: { preventDefault(): void }) => void) | undefined;
  return {
    window: {
      webContents: {
        on(
          eventName: "will-prevent-unload",
          handler: (event: { preventDefault(): void }) => void,
        ) {
          expect(eventName).toBe("will-prevent-unload");
          listener = handler;
        },
      },
    },
    fire() {
      const event = { preventDefault: vi.fn() };
      listener?.(event);
      return event;
    },
  };
}

describe("installUnloadConfirmation", () => {
  it("lets the window close or reload when the technician chooses to leave", () => {
    const { window, fire } = fakeWindow();
    installUnloadConfirmation(window, () => true);

    expect(fire().preventDefault).toHaveBeenCalledTimes(1);
  });

  it("keeps the window open when the technician chooses to stay", () => {
    const { window, fire } = fakeWindow();
    installUnloadConfirmation(window, () => false);

    expect(fire().preventDefault).not.toHaveBeenCalled();
  });
});
