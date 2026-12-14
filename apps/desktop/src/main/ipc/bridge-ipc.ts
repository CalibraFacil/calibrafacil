import {
  desktopBridge,
  desktopBridgeInvokeMethods,
  type DesktopBridgeEventMethod,
  type DesktopBridgeEventPayloads,
  type DesktopInvokeHandlers,
} from "@calibra-facil/contracts/desktop-bridge";

export type InvokeRegistry = {
  handle(
    channel: string,
    listener: (event: IpcInvokeEvent, ...args: unknown[]) => unknown,
  ): void;
};

export type IpcInvokeEvent = { senderFrame?: { url: string } | null };

export type EventTarget = {
  send(channel: string, payload: unknown): void;
};

export function registerBridgeHandlers(
  registry: InvokeRegistry,
  handlers: DesktopInvokeHandlers,
  assertTrustedSender: (event: IpcInvokeEvent) => void,
) {
  for (const method of desktopBridgeInvokeMethods) {
    const row = desktopBridge[method];
    const handler: (...args: never[]) => unknown = handlers[method];

    registry.handle(row.channel, async (event, ...args) => {
      assertTrustedSender(event);
      const parsedArgs = row.args.parse(args);
      return row.response.parse(
        await Reflect.apply(handler, undefined, parsedArgs),
      );
    });
  }
}

export function sendBridgeEvent<Method extends DesktopBridgeEventMethod>(
  target: EventTarget,
  method: Method,
  payload: DesktopBridgeEventPayloads[Method],
) {
  const row = desktopBridge[method];
  target.send(row.channel, row.payload.parse(payload));
}

export function broadcastBridgeEvent<Method extends DesktopBridgeEventMethod>(
  windows: () => readonly { webContents: EventTarget }[],
  method: Method,
  payload: DesktopBridgeEventPayloads[Method],
) {
  for (const window of windows()) {
    sendBridgeEvent(window.webContents, method, payload);
  }
}
