import type { SwSapienConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { describe, expect, it } from "vitest";
import {
  MX_CALIBRATIONS,
  MX_CUSTOMER,
  MX_LAB,
  billingSource,
  taxLine,
} from "../clearance-fixtures.testing";
import { fakeFetch } from "../fake-fetch.testing";
import { cancelClearance, remoteStatus, sendDocument } from "../index";
import { testCsd } from "../keys.testing";
import type { DeliveryContext, OutgoingDocument } from "../types";
import { csdSigner } from "./csd";
import { buildCfdiDraft } from "./draft";

const config: SwSapienConnectionConfig = {
  provider: "sw_sapien",
  authMode: "token",
  rfc: "EKU9003173C9",
  issuerName: "ESCUELA KEMPER URGATE",
  taxRegime: "601",
  expeditionPostalCode: "42501",
  productCode: "81141504",
  unitCode: "E48",
  series: null,
  timeZone: "America/Mexico_City",
};

const csd = testCsd();
const signer = csdSigner({
  certificateBase64: csd.certificateBase64,
  keyBase64: csd.keyBase64,
  password: csd.password,
});

function context(
  fetch: DeliveryContext["fetch"],
  overrides: Partial<DeliveryContext> = {},
): DeliveryContext {
  return {
    fetch,
    environment: "sandbox",
    config,
    secret: JSON.stringify({ token: "sw-token" }),
    signer,
    now: () => new Date("2026-12-14T16:15:00Z"),
    ...overrides,
  };
}

const built = buildCfdiDraft({
  source: billingSource({
    number: "FAC-2026-0042",
    seller: MX_LAB,
    buyer: MX_CUSTOMER,
    currency: "MXN",
    items: MX_CALIBRATIONS,
    tax: taxLine("standard", "16", "IVA"),
  }),
  config,
  options: {
    kind: "cfdi",
    receiverTaxRegime: "601",
    use: "G03",
    paymentMethod: "PUE",
    paymentForm: "03",
  },
  originalUuid: null,
});

const document: OutgoingDocument = {
  kind: "invoice",
  number: "FAC-2026-0042",
  issueDate: "2026-12-14",
  trackingId: "t",
  fileName: "FAC-2026-0042.xml",
  mimeType: "application/xml",
  payload: built.ok ? JSON.stringify(built.draft) : "",
  syntax: "cfdi",
  recipient: null,
  processingRule: null,
  voucher: null,
  accounting: null,
  pdf: null,
};

const STAMPED = {
  data: {
    cadenaOriginalSAT: "||1.1|E710E588-269D-421E-81C3-2B77F58C31AA|...||",
    noCertificadoSAT: "30001000000500003456",
    noCertificadoCFDI: "30001000000500003416",
    uuid: "e710e588-269d-421e-81c3-2b77f58c31aa",
    selloSAT: "sat-seal",
    selloCFDI: "abcdefghIJKLMNOP",
    fechaTimbrado: "2026-12-14T10:14:30",
    qrCode: "png",
    cfdi: "<cfdi:Comprobante>stamped</cfdi:Comprobante>",
  },
  status: "success",
};

describe("SW Sapien PAC and the SAT status service, against fakes", () => {
  it("signs the draft, stamps it with the multipart xml field and keeps the stamped CFDI", async () => {
    const { fetch, calls } = fakeFetch([{ json: STAMPED }]);
    const result = await sendDocument(context(fetch), document);
    expect(calls[0]?.url).toBe(
      "https://services.test.sw.com.mx/cfdi33/stamp/v4",
    );
    expect(calls[0]?.headers.get("authorization")).toBe("bearer sw-token");
    expect(calls[0]?.body).toContain(
      'name="xml"; filename="FAC-2026-0042.xml"',
    );
    expect(calls[0]?.body).toContain('Fecha="2026-12-14T10:14:00"');
    expect(result).toMatchObject({
      reference: "E710E588-269D-421E-81C3-2B77F58C31AA",
      status: "CLEARED",
      clearance: {
        number: "E710E588-269D-421E-81C3-2B77F58C31AA",
        receipt: "<cfdi:Comprobante>stamped</cfdi:Comprobante>",
      },
    });
    expect(result.clearance?.at?.toISOString()).toBe(
      "2026-12-14T16:14:30.000Z",
    );
    expect(result.clearance?.verificationUrl).toBe(
      "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710E588-269D-421E-81C3-2B77F58C31AA&re=EKU9003173C9&rr=URE180429TM6&tt=4454.40&fe=IJKLMNOP",
    );
    expect(result.payloadAsSent).toContain(
      'NoCertificado="30001000000500003416"',
    );
  });

  it("a prior stamp (307) is the same CFDI, not a failure; a user and password get a token first", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { data: { token: "fresh" }, status: "success" } },
      {
        status: 400,
        json: {
          message: "307 - El comprobante contiene un timbre previo.",
          messageDetail: null,
          data: STAMPED.data,
          status: "error",
        },
      },
    ]);
    const result = await sendDocument(
      context(fetch, {
        config: { ...config, authMode: "user_password" },
        secret: JSON.stringify({ user: "u@example.test", password: "p" }),
      }),
      document,
    );
    expect(calls[0]?.url).toBe(
      "https://services.test.sw.com.mx/v2/security/authenticate",
    );
    expect(calls[1]?.headers.get("authorization")).toBe("bearer fresh");
    expect(result.status).toBe("CLEARED");
    expect(result.providerStatus).toBe("Timbre previo");
  });

  it("maps the PAC codes: a CSD problem, a refused key and a validation error", async () => {
    const certificate = fakeFetch([
      {
        status: 400,
        json: {
          message:
            "305 - La fecha de emisión no está dentro de la vigencia del CSD del Emisor.",
          status: "error",
        },
      },
    ]);
    await expect(
      sendDocument(context(certificate.fetch), document),
    ).rejects.toMatchObject({
      code: "certificate_invalid",
      providerCode: "305",
    });
    const key = fakeFetch([
      {
        status: 401,
        json: {
          message: "AU4000 - No fue posible validar el token.",
          status: "error",
        },
      },
    ]);
    await expect(
      sendDocument(context(key.fetch), document),
    ).rejects.toMatchObject({
      code: "credentials_rejected",
      providerCode: "AU4000",
    });
    const invalid = fakeFetch([
      {
        status: 400,
        json: {
          message: "CFDI40147 - El campo DomicilioFiscalReceptor no es válido.",
          messageDetail: "Detalle",
          status: "error",
        },
      },
    ]);
    await expect(
      sendDocument(context(invalid.fetch), document),
    ).rejects.toMatchObject({
      code: "document_rejected",
      providerCode: "CFDI40147",
      message:
        "CFDI40147 - El campo DomicilioFiscalReceptor no es válido. — Detalle",
    });
  });

  it("cancels with the reason, the replacement UUID and the CSD, and reads the SAT acuse", async () => {
    const { fetch, calls } = fakeFetch([
      {
        json: {
          data: {
            acuse:
              '<Acuse><Folios xmlns="http://cancelacfd.sat.gob.mx"><UUID>E710E588</UUID><EstatusUUID>201</EstatusUUID></Folios></Acuse>',
          },
          status: "success",
        },
      },
    ]);
    const result = await cancelClearance(context(fetch), {
      reason: "01",
      replacement: "A29C3936-89A6-4BFD-AC82-B41DA2C51AA4",
      clearanceNumber: "E710E588-269D-421E-81C3-2B77F58C31AA",
      receiverId: "URE180429TM6",
      totalCents: 445_440,
      seal: "x",
    });
    expect(result).toMatchObject({
      status: "CANCEL_REQUESTED",
      providerStatusCode: "201",
    });
    const body = JSON.parse(calls[0]?.body ?? "{}");
    expect(body).toMatchObject({
      uuid: "e710e588-269d-421e-81c3-2b77f58c31aa",
      rfc: "EKU9003173C9",
      motivo: "01",
      folioSustitucion: "a29c3936-89a6-4bfd-ac82-b41da2c51aa4",
      password: "12345678a",
      b64Cer: csd.certificateBase64,
      b64Key: csd.keyBase64,
    });
  });

  it("asks the SAT for the status: cancelled, refused by the receiver, or still valid", async () => {
    const url =
      "https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710E588-269D-421E-81C3-2B77F58C31AA&re=EKU9003173C9&rr=URE180429TM6&tt=4454.40&fe=IJKLMNOP";
    const reply = (estado: string, estatus: string) => ({
      text: `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ConsultaResponse xmlns="http://tempuri.org/"><ConsultaResult xmlns:a="http://schemas.datacontract.org/2004/07/Sat.Cfdi.Negocio.ConsultaCfdi.Servicio"><a:CodigoEstatus>S - Comprobante obtenido satisfactoriamente.</a:CodigoEstatus><a:EsCancelable>Cancelable con aceptación</a:EsCancelable><a:Estado>${estado}</a:Estado><a:EstatusCancelacion>${estatus}</a:EstatusCancelacion></ConsultaResult></ConsultaResponse></s:Body></s:Envelope>`,
    });
    const cancelled = fakeFetch([
      reply("Cancelado", "Cancelado con aceptación"),
    ]);
    const done = await remoteStatus(
      context(cancelled.fetch),
      "x",
      "invoice",
      url,
    );
    expect(done.status).toBe("CANCELLED");
    expect(cancelled.calls[0]?.body).toContain(
      "?re=EKU9003173C9&amp;rr=URE180429TM6&amp;tt=4454.40&amp;id=E710E588-269D-421E-81C3-2B77F58C31AA&amp;fe=IJKLMNOP",
    );
    const refused = fakeFetch([reply("Vigente", "Solicitud rechazada")]);
    expect(
      (await remoteStatus(context(refused.fetch), "x", "invoice", url)).status,
    ).toBe("CLEARED");
    const valid = fakeFetch([reply("Vigente", "")]);
    const still = await remoteStatus(context(valid.fetch), "x", "invoice", url);
    expect(still.status).toBeNull();
    expect(still.providerStatus).toBe("Vigente · Cancelable con aceptación");
  });
});
