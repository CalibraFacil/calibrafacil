import { DELIVERY_USER_AGENT } from "../http";
import { DeliveryError, type DeliveryFetch } from "../types";

const SAT_STATUS_URL =
  "https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc";

export type SatCfdiStatus = {
  code: string;
  state: string;
  cancellable: string;
  cancellationStatus: string;
};

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function tag(xml: string, name: string): string {
  const match = new RegExp(
    `<(?:[A-Za-z0-9]+:)?${name}(?:\\s[^>]*)?>([^<]*)</(?:[A-Za-z0-9]+:)?${name}>`,
  ).exec(xml);
  return match?.[1]?.trim() ?? "";
}

export function satExpression(verificationUrl: string): string | null {
  const query = verificationUrl.split("?")[1];
  if (!query) return null;
  const params = new URLSearchParams(query);
  const id = params.get("id");
  const re = params.get("re");
  const rr = params.get("rr");
  const tt = params.get("tt");
  const fe = params.get("fe");
  if (!id || !re || !rr || !tt) return null;
  return `?re=${re}&rr=${rr}&tt=${tt}&id=${id}${fe ? `&fe=${fe}` : ""}`;
}

function readSatStatus(xml: string): SatCfdiStatus {
  return {
    code: tag(xml, "CodigoEstatus"),
    state: tag(xml, "Estado"),
    cancellable: tag(xml, "EsCancelable"),
    cancellationStatus: tag(xml, "EstatusCancelacion"),
  };
}

export async function querySatStatus(
  fetcher: DeliveryFetch,
  expression: string,
): Promise<SatCfdiStatus> {
  const envelope = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/"><soapenv:Header/><soapenv:Body><tem:Consulta><tem:expresionImpresa>${escape(expression)}</tem:expresionImpresa></tem:Consulta></soapenv:Body></soapenv:Envelope>`;
  let response: Response;
  try {
    response = await fetcher(SAT_STATUS_URL, {
      method: "POST",
      headers: {
        "content-type": "text/xml; charset=utf-8",
        soapaction: "http://tempuri.org/IConsultaCFDIService/Consulta",
        "user-agent": DELIVERY_USER_AGENT,
      },
      body: envelope,
    });
  } catch (error) {
    throw new DeliveryError({
      code: "network",
      message: error instanceof Error ? error.message : String(error),
    });
  }
  const text = await response.text();
  if (!response.ok) {
    throw new DeliveryError({
      code: response.status >= 500 ? "provider_unavailable" : "unknown",
      providerCode: `SAT HTTP ${response.status}`,
      message: text.slice(0, 500) || response.statusText,
      httpStatus: response.status,
    });
  }
  return readSatStatus(text);
}
