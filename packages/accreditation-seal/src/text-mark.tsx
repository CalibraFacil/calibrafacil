/** @jsxImportSource react */
import type { CSSProperties } from "react";
import {
  ACCREDITATION_SEAL_FONT_FAMILY,
  ACCREDITATION_STANDARD,
} from "@calibra-facil/shared/accreditation";

export type AccreditationTextMarkProps = {
  bodyName: string | null | undefined;
  numberText: string | null | undefined;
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
