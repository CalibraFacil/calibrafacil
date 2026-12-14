import type { DesktopInvokeHandlers } from "@calibra-facil/contracts/desktop-bridge";

export type HandlersFor<Method extends keyof DesktopInvokeHandlers> = Pick<
  DesktopInvokeHandlers,
  Method
>;
