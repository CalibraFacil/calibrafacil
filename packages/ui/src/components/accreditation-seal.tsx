import {
  AccreditationSealSvg,
  AccreditationTextMark,
} from "@calibra-facil/accreditation-seal";

export function AccreditationSeal({
  accreditationNumber,
  bodyCode,
  bodyName,
  numberLabel,
  width = 92,
}: {
  accreditationNumber: string | null | undefined;
  bodyCode?: string | null;
  bodyName?: string | null;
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
