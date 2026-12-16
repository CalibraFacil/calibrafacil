import { isValidElement } from "react";

export function inferNativeButton(
  render: unknown,
  explicit: boolean | undefined,
): boolean | undefined {
  if (explicit !== undefined) return explicit;
  if (render == null) return undefined;
  return isValidElement(render) && render.type === "button";
}
