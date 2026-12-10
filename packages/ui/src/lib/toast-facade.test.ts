import { describe, expect, it, vi } from "vitest";

describe("toast facade", () => {
  it("queues calls until a sink registers, then replays them in order", async () => {
    vi.resetModules();
    const { toast, registerToastSink } = await import("./toast-facade");
    const add = vi.fn();
    const close = vi.fn();

    const first = toast.success("Salvo", { id: "a", duration: Infinity });
    toast.error("Falhou");
    expect(add).not.toHaveBeenCalled();

    registerToastSink({ add, close });
    expect(first).toBe("a");
    expect(add).toHaveBeenCalledTimes(2);
    expect(add.mock.calls[0]?.[0]).toMatchObject({
      id: "a",
      title: "Salvo",
      type: "success",
      priority: "low",
      timeout: 0,
    });
    expect(add.mock.calls[1]?.[0]).toMatchObject({
      type: "error",
      priority: "high",
    });
  });

  it("forwards straight to a registered sink and closes after an action", async () => {
    vi.resetModules();
    const { toast, registerToastSink } = await import("./toast-facade");
    const add = vi.fn();
    const close = vi.fn();
    registerToastSink({ add, close });

    const onClick = vi.fn();
    const id = toast.info("Desfazer?", {
      action: { label: "Desfazer", onClick },
      duration: 3000,
    });
    const options = add.mock.calls[0]?.[0];
    expect(options.timeout).toBe(3000);
    options.actionProps.onClick();
    expect(onClick).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith(id);
  });
});
