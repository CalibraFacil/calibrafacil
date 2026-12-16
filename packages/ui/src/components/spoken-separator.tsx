import type { ReactElement } from "react";

export function SpokenGap(): ReactElement {
  return <span className="sr-only">, </span>;
}

export function Middot({ spaced = false }: { spaced?: boolean }): ReactElement {
  return (
    <>
      <span aria-hidden="true">{spaced ? " · " : "·"}</span>
      <SpokenGap />
    </>
  );
}
