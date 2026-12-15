import { createElement } from "react";
import { renderToString } from "react-dom/server";
import {
  CERTIFICATE_FORMAT_LOCALES,
  DEFAULT_CERTIFICATE_LANGUAGE,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import {
  DEFAULT_DOCUMENT_LANGUAGE,
  documentFormatLocale,
  documentLanguageOfCertificate,
  type DocumentLanguage,
} from "@calibra-facil/shared/document-language";
import { withFormatLocale } from "@calibra-facil/shared/format";

import { LabelHtml, type LabelData } from "../LabelHtml.js";
import {
  ServiceOrderDeliveryReceiptHtml,
  ServiceOrderIntakeDocumentHtml,
  ServiceOrderQuoteHtml,
  ServiceOrderTagHtml,
  type ServiceOrderDeliveryReceiptData,
  type ServiceOrderDocumentData,
  type ServiceOrderQuoteData,
  type ServiceOrderTagData,
} from "../ServiceOrderHtml.js";

export type ServiceOrderDocumentRenderOptions = {
  language?: DocumentLanguage;
  labCountry?: string | null;
};

function inDocumentLocale(
  options: ServiceOrderDocumentRenderOptions,
  render: (language: DocumentLanguage) => string,
): string {
  const language = options.language ?? DEFAULT_DOCUMENT_LANGUAGE;
  return withFormatLocale(
    documentFormatLocale(language, options.labCountry),
    () => render(language),
  );
}

export function renderServiceOrderIntakeDocumentHtml(
  data: ServiceOrderDocumentData,
  options: ServiceOrderDocumentRenderOptions = {},
): string {
  return inDocumentLocale(options, (language) =>
    renderToString(
      createElement(ServiceOrderIntakeDocumentHtml, { data, language }),
    ),
  );
}

export function renderServiceOrderQuoteHtml(
  data: ServiceOrderQuoteData,
  options: ServiceOrderDocumentRenderOptions = {},
): string {
  return inDocumentLocale(options, (language) =>
    renderToString(createElement(ServiceOrderQuoteHtml, { data, language })),
  );
}

export function renderServiceOrderDeliveryReceiptHtml(
  data: ServiceOrderDeliveryReceiptData,
  options: ServiceOrderDocumentRenderOptions = {},
): string {
  return inDocumentLocale(options, (language) =>
    renderToString(
      createElement(ServiceOrderDeliveryReceiptHtml, { data, language }),
    ),
  );
}

export function renderServiceOrderTagHtml(
  tag: ServiceOrderTagData,
  options: ServiceOrderDocumentRenderOptions = {},
): string {
  return inDocumentLocale(options, (language) =>
    renderToString(createElement(ServiceOrderTagHtml, { tag, language })),
  );
}

export function renderLabelHtml(
  label: LabelData,
  certificateLanguage: CertificateLanguage = DEFAULT_CERTIFICATE_LANGUAGE,
): string {
  return withFormatLocale(CERTIFICATE_FORMAT_LOCALES[certificateLanguage], () =>
    renderToString(
      createElement(LabelHtml, {
        label,
        language: documentLanguageOfCertificate(certificateLanguage),
      }),
    ),
  );
}
