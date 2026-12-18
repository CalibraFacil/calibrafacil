/** @jsxImportSource react */
import type { ReactNode } from "react";
import {
  DEFAULT_CERTIFICATE_LANGUAGE,
  certificateLanguageParts,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";

import {
  certificateMessages,
  secondaryCertificateMessages,
  type CertificateMessageKey,
  type CertificateMessages,
  type CertificateTextRevision,
} from "./messages/index.js";

type SecondLanguagePlacement = "block" | "inline";

export type CertificateText = {
  m: CertificateMessages;
  m2: CertificateMessages | null;
  lang: string;
  lang2: string | null;
  tx: (
    key: CertificateMessageKey,
    placement?: SecondLanguagePlacement,
  ) => ReactNode;
  both: (
    first: ReactNode,
    second: string | null | undefined,
    placement?: SecondLanguagePlacement,
  ) => ReactNode;
};

export function certificateText(
  language: CertificateLanguage | null | undefined,
  revision: CertificateTextRevision = "current",
): CertificateText {
  const resolved = language ?? DEFAULT_CERTIFICATE_LANGUAGE;
  const parts = certificateLanguageParts(resolved);
  const m = certificateMessages(resolved, revision);
  const m2 = secondaryCertificateMessages(resolved, revision);
  const lang2 = parts.secondary;

  const both: CertificateText["both"] = (first, second, placement = "block") =>
    second && lang2 ? (
      <>
        {first}
        <span
          className={placement === "inline" ? "l2 l2--inline" : "l2"}
          lang={lang2}
        >
          {placement === "inline" ? ` / ${second}` : second}
        </span>
      </>
    ) : (
      first
    );

  return {
    m,
    m2,
    lang: parts.primary,
    lang2,
    tx: (key, placement) => (m2 ? both(m[key], m2[key], placement) : m[key]),
    both,
  };
}
