import { flushSync } from "react-dom";

import { toast } from "./toast-facade";

export function showFieldErrors(
  root: Element | null | undefined,
  render: () => void,
  message: string,
): void {
  flushSync(render);
  const scope = root ?? document;
  const invalid = scope.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (invalid) {
    invalid.focus();
    return;
  }
  toast.error(message);
}
