import type { ReactNode } from "react";

/** Text that the line breaker keeps on one line. */
export function Nowrap({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}
