import type { ReactNode } from "react";

export function Steps({ children }: { children?: ReactNode }) {
  return <div data-steps>{children}</div>;
}
