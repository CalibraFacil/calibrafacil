/** @jsxImportSource react */
import type { CSSProperties } from "react";
import {
  ACCREDITATION_SEAL_FONT_FAMILY,
  ACCREDITATION_STANDARD,
} from "@calibra-facil/shared/accreditation";

/**
 * The accreditation as TEXT, for any accrediting body other than Cgcre: the
 * standard, the body's name and the number exactly as stored, in a plain
 * ruled box where the Cgcre seal would sit. No artwork, no logo, nothing a
 * reader could take for a body's symbol: each body's symbol rules are its own
 * and none of them is implemented (discussion #416). Only the Cgcre/RBC seal
 * (`AccreditationSealSvg`) is artwork.
 *
 * The standard line is "ISO/IEC 17025", never "ABNT NBR ISO/IEC 17025": the
 * ABNT adoption is the Brazilian scheme's norm.
 *
 * Self-contained inline styles in `em`, so the same block prints on the PDF
 * (the caller sets the font size) and previews in the apps. It is a document
 * element, white with black text, in either app theme.
 */
export type AccreditationTextMarkProps = {
  /** The body's name ("A2LA", or the free-text name of another body). */
  bodyName: string | null | undefined;
  /** The number exactly as stored ("7486.01"). */
  numberText: string | null | undefined;
  /** The words before the number; the certificate's (pt-BR) by default. */
  numberLabel?: string;
  className?: string;
  style?: CSSProperties;
};

export const ACCREDITATION_TEXT_MARK_NUMBER_LABEL = "Acreditação nº";

export function AccreditationTextMark({
  bodyName,
  numberText,
  numberLabel = ACCREDITATION_TEXT_MARK_NUMBER_LABEL,
  className,
  style,
}: AccreditationTextMarkProps) {
  return (
    <div
      className={className}
      data-accreditation-mark="text"
      style={{
        boxSizing: "border-box",
        border: "1px solid #1f1f1f",
        borderRadius: "0.3em",
        padding: "0.6em 0.8em 0.65em",
        background: "#ffffff",
        color: "#000000",
        fontFamily: ACCREDITATION_SEAL_FONT_FAMILY,
        lineHeight: 1.2,
        textAlign: "center",
        ...style,
      }}
    >
      <div
        style={{
          fontSize: "0.78em",
          fontWeight: 700,
          letterSpacing: "0.04em",
          color: "#4a4a4a",
        }}
      >
        {ACCREDITATION_STANDARD}
      </div>
      {bodyName ? (
        <div
          style={{
            fontSize: "1.35em",
            fontWeight: 700,
            margin: "0.2em 0 0.25em",
            overflowWrap: "anywhere",
          }}
        >
          {bodyName}
        </div>
      ) : null}
      {numberText ? (
        <div style={{ fontSize: "0.9em", overflowWrap: "anywhere" }}>
          {numberLabel}{" "}
          <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
            {numberText}
          </span>
        </div>
      ) : null}
    </div>
  );
}
