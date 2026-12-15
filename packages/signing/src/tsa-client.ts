import { createHash, randomBytes } from "node:crypto";
import * as asn1js from "asn1js";
import * as pkijs from "pkijs";

import type { TimestampTransport } from "./outbound.js";

export const OID_SHA256 = "2.16.840.1.101.3.4.2.1";
const OID_TST_INFO = "1.2.840.113549.1.9.16.1.4";
const OID_CN = "2.5.4.3";

export interface TimestampAuthority {
  url: string;
  headers?: Record<string, string>;
}

export interface TimestampToken {
  token: asn1js.AsnType;
  genTime: Date;
  tsaCommonName: string | null;
  certificates: pkijs.Certificate[];
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  return a.every((value, index) => value === b[index]);
}

function commonName(certificate: pkijs.Certificate): string | null {
  for (const entry of certificate.subject.typesAndValues) {
    if (entry.type !== OID_CN) continue;
    const value: unknown = entry.value.valueBlock.value;
    if (typeof value === "string" && value.length > 0) return value;
  }
  return null;
}

function positiveNonce(): Uint8Array {
  const nonce = new Uint8Array(randomBytes(12));
  nonce[0] = (nonce[0] ?? 0) & 0x7f || 0x01;
  return nonce;
}

function tokenBytes(response: asn1js.AsnType): Uint8Array {
  if (!(response instanceof asn1js.Sequence)) {
    throw new Error("the timestamp reply is not a sequence");
  }
  const token = response.valueBlock.value[1];
  if (!token) throw new Error("the timestamp reply carries no token");
  return new Uint8Array(token.valueBeforeDecodeView);
}

function primitiveContent(signedData: pkijs.SignedData): void {
  const content = signedData.encapContentInfo.eContent;
  if (!content || !content.idBlock.isConstructed) return;
  signedData.encapContentInfo.eContent = new asn1js.OctetString({
    valueHex: content.getValue(),
  });
}

export function parseTstInfo(signedData: pkijs.SignedData): pkijs.TSTInfo {
  const content = signedData.encapContentInfo;
  if (content.eContentType !== OID_TST_INFO || !content.eContent) {
    throw new Error("the token carries no TSTInfo");
  }
  const inner = asn1js.fromBER(content.eContent.getValue());
  if (inner.offset === -1) throw new Error("the TSTInfo cannot be read");
  return new pkijs.TSTInfo({ schema: inner.result });
}

export async function requestTimestampToken(
  data: Uint8Array,
  authority: TimestampAuthority,
  transport: TimestampTransport,
): Promise<TimestampToken> {
  const imprint = new Uint8Array(createHash("sha256").update(data).digest());
  const nonce = positiveNonce();
  const request = new pkijs.TimeStampReq({
    version: 1,
    messageImprint: new pkijs.MessageImprint({
      hashAlgorithm: new pkijs.AlgorithmIdentifier({ algorithmId: OID_SHA256 }),
      hashedMessage: new asn1js.OctetString({
        valueHex: toArrayBuffer(imprint),
      }),
    }),
    nonce: new asn1js.Integer({ valueHex: toArrayBuffer(nonce) }),
    certReq: true,
  });
  const reply = await transport.post(
    authority.url,
    new Uint8Array(request.toSchema().toBER(false)),
    authority.headers ?? {},
  );

  const parsed = asn1js.fromBER(toArrayBuffer(reply));
  if (parsed.offset === -1) {
    throw new Error("the timestamp authority answered with unreadable data");
  }
  const response = new pkijs.TimeStampResp({ schema: parsed.result });
  const status = response.status.status;
  if ((status !== 0 && status !== 1) || !response.timeStampToken) {
    throw new Error(
      `the timestamp authority refused the request (status ${status})`,
    );
  }

  const rawToken = asn1js.fromBER(toArrayBuffer(tokenBytes(parsed.result)));
  if (rawToken.offset === -1) {
    throw new Error("the timestamp token cannot be read");
  }
  const contentInfo = new pkijs.ContentInfo({ schema: rawToken.result });
  const signedData = new pkijs.SignedData({ schema: contentInfo.content });
  primitiveContent(signedData);
  const info = parseTstInfo(signedData);
  if (
    info.messageImprint.hashAlgorithm.algorithmId !== OID_SHA256 ||
    !equalBytes(
      new Uint8Array(info.messageImprint.hashedMessage.getValue()),
      imprint,
    )
  ) {
    throw new Error("the timestamp covers different data");
  }
  if (
    !info.nonce ||
    !equalBytes(new Uint8Array(info.nonce.valueBlock.valueHexView), nonce)
  ) {
    throw new Error("the timestamp nonce does not match the request");
  }

  let verified = false;
  try {
    verified = await signedData.verify({
      signer: 0,
      data: toArrayBuffer(data),
      checkChain: false,
    });
  } catch {
    verified = false;
  }
  if (!verified) {
    throw new Error("the timestamp token signature is not valid");
  }

  const certificates = (signedData.certificates ?? []).filter(
    (candidate): candidate is pkijs.Certificate =>
      candidate instanceof pkijs.Certificate,
  );
  const signerCertificate = certificates[0];
  return {
    token: rawToken.result,
    genTime: info.genTime,
    tsaCommonName: signerCertificate ? commonName(signerCertificate) : null,
    certificates,
  };
}
