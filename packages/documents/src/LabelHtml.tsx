/** @jsxImportSource react */
import {
  DEFAULT_DOCUMENT_LANGUAGE,
  type DocumentLanguage,
} from "@calibra-facil/shared/document-language";
import { formatCalendarDate } from "@calibra-facil/shared/format";
import { serviceOrderDocumentMessages } from "./service-order/messages/index.js";

export type LabelData = {
  jobId: string;
  labName: string;
  assetTag: string;
  calibrationDate: Date | string | null;
  qrCodeDataUrl: string;
  timeZone?: string;
  accreditationMark?: { text: string; imageDataUrl: string | null } | null;
};

const labelStyles = `
  @page {
    size: 50mm 30mm;
    margin: 0;
  }
  * {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
  }
  html, body {
    width: 50mm;
    height: 30mm;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: white;
  }
  .label {
    width: 50mm;
    height: 30mm;
    padding: 1.5mm;
    font-family: Arial, Helvetica, sans-serif;
    display: flex;
    gap: 1.5mm;
    background: white;
    color: black;
  }
  .qr-section {
    width: 22mm;
    height: 27mm;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .qr-section img {
    width: 22mm;
    height: 22mm;
    image-rendering: pixelated;
  }
  .info-section {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    min-width: 0;
  }
  .calibrado {
    font-size: 8pt;
    font-weight: bold;
    text-align: center;
    background: black;
    color: white;
    padding: 0.8mm 0.5mm;
    letter-spacing: 0.2mm;
    text-transform: uppercase;
  }
  .lab-name {
    font-size: 5.5pt;
    font-weight: bold;
    text-align: center;
    margin-top: 0.5mm;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .details {
    font-size: 6.5pt;
    line-height: 1.4;
    margin-top: 0.5mm;
  }
  .details .field {
    display: flex;
    gap: 1mm;
  }
  .details .field-label {
    font-weight: bold;
    flex-shrink: 0;
  }
  .details .field-value {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cert-number {
    font-size: 5pt;
    text-align: center;
    border-top: 0.3mm solid black;
    padding-top: 0.5mm;
    margin-top: auto;
    font-family: 'Courier New', monospace;
  }
`;

export function LabelHtml({
  label,
  language = DEFAULT_DOCUMENT_LANGUAGE,
}: {
  label: LabelData;
  language?: DocumentLanguage;
}) {
  const m = serviceOrderDocumentMessages(language).label;
  return (
    <html lang={language}>
      <head>
        <meta charSet="UTF-8" />
        <title>{m.htmlTitle(label.jobId)}</title>
        <style dangerouslySetInnerHTML={{ __html: labelStyles }} />
      </head>
      <body>
        <div className="label">
          <div className="qr-section">
            <img src={label.qrCodeDataUrl} alt="QR Code" />
          </div>
          <div className="info-section">
            <div className="calibrado">{m.calibrated}</div>
            <div className="lab-name">{label.labName}</div>
            {label.accreditationMark ? (
              <div
                data-accreditation-mark=""
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "1mm",
                  fontSize: "5pt",
                  fontWeight: "bold",
                  marginTop: "0.5mm",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                }}
              >
                {label.accreditationMark.imageDataUrl ? (
                  <img
                    src={label.accreditationMark.imageDataUrl}
                    alt=""
                    style={{ height: "5mm", width: "auto" }}
                  />
                ) : null}
                <span>{label.accreditationMark.text}</span>
              </div>
            ) : null}
            <div className="details">
              <div className="field">
                <span className="field-label">{m.tag}</span>
                <span className="field-value">{label.assetTag || "-"}</span>
              </div>
              <div className="field">
                <span className="field-label">{m.date}</span>
                <span className="field-value">
                  {formatCalendarDate(label.calibrationDate, "date", {
                    empty: "-",
                    timeZone: label.timeZone,
                  })}
                </span>
              </div>
            </div>
            <div className="cert-number">{label.jobId}</div>
          </div>
        </div>
      </body>
    </html>
  );
}
