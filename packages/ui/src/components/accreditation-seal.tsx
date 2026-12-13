import {
  AccreditationSealSvg,
  AccreditationTextMark,
} from "@calibra-facil/accreditation-seal";

/**
 * The accreditation mark as the issued certificate printed it, in the lab app
 * and the client portal.
 *
 * Cgcre/RBC (and a certificate issued before the body was modelled, which
 * sends no `bodyCode`): the seal, pixel-identical at rest to the one on the
 * PDF (`AccreditationSealSvg` in `@calibra-facil/accreditation-seal` is the one
 * artwork); hovering adds a web-only specular sweep, styled by
 * `styles/accreditation-seal.css`, which `tokens.css` imports (the tilt there
 * matches the `rotate(18 ...)` of the sheen layer the SVG draws).
 *
 * Any other body: no artwork, the same text block the certificate prints (the
 * body's name and the number as stored).
 */
export function AccreditationSeal({
  accreditationNumber,
  bodyCode,
  bodyName,
  numberLabel,
  width = 92,
}: {
  /** A Cgcre number's digits ("CAL" is the seal's), or another body's number as stored. */
  accreditationNumber: string | null | undefined;
  /** "cgcre" or another body's code; absent = Cgcre. */
  bodyCode?: string | null;
  bodyName?: string | null;
  /** The words before another body's number (translated by the app). */
  numberLabel?: string;
  width?: number;
}) {
  if (bodyCode && bodyCode !== "cgcre") {
    return (
      <AccreditationTextMark
        className="shrink-0"
        bodyName={bodyName}
        numberText={accreditationNumber}
        {...(numberLabel ? { numberLabel } : {})}
        style={{
          fontSize: `${Math.max(10, Math.round(width / 7))}px`,
          minWidth: width,
        }}
      />
    );
  }
  return (
    <div className="accreditation-seal">
      <AccreditationSealSvg
        accreditationNumber={accreditationNumber}
        effect="sheen"
        width={width}
      />
    </div>
  );
}
