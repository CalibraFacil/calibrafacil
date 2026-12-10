import type { ReactNode } from "react";

/**
 * Standards and identifiers the page cites. Each is one unit when read, so a
 * line break inside one ("EURAMET cg-" / "15", "ICP-Brasil" / "A1") makes it
 * look like two things. `\s` also takes the non-breaking space.
 */
const CITATION =
  /((?:EURAMET\s+)?cg-\d+|EA-4\/02|ICP-Brasil(?:\s+A1)?|(?:NBR\s+)?ISO\/IEC\s+17025|RFC\s+3161|SHA-256|WMO\s+nº\s+\d+)/u;

/** Text that the line breaker keeps on one line. */
export function Nowrap({ children }: { children: ReactNode }) {
  return <span className="whitespace-nowrap">{children}</span>;
}

/** `text` with every citation in it kept on one line. */
export function keepCitations(text: string): ReactNode {
  // A capturing split puts the citations at the odd indexes; each piece is
  // keyed by where it starts in the text.
  const parts = text.split(CITATION);
  if (parts.length === 1) return text;
  let offset = 0;
  return parts.map((part, index) => {
    const start = offset;
    offset += part.length;
    return index % 2 === 1 ? <Nowrap key={start}>{part}</Nowrap> : part;
  });
}
