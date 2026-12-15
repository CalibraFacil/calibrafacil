import forge from "node-forge";

const OID_QC_STATEMENTS = "1.3.6.1.5.5.7.1.3";
const OID_QC_COMPLIANCE = "0.4.0.1862.1.1";
const OID_QC_SSCD = "0.4.0.1862.1.4";
const OID_QC_TYPE = "0.4.0.1862.1.6";
const OID_QC_TYPE_ESIGN = "0.4.0.1862.1.6.1";
const OID_QC_TYPE_ESEAL = "0.4.0.1862.1.6.2";
const OID_QC_TYPE_WEB = "0.4.0.1862.1.6.3";

export type QcType = "esign" | "eseal" | "web";

export interface QcStatements {
  present: boolean;
  compliance: boolean;
  qscd: boolean;
  types: QcType[];
}

function oidOf(node: forge.asn1.Asn1 | undefined): string | null {
  if (!node || node.type !== forge.asn1.Type.OID) return null;
  return typeof node.value === "string"
    ? forge.asn1.derToOid(node.value)
    : null;
}

function asList(node: forge.asn1.Asn1 | undefined): forge.asn1.Asn1[] {
  if (!node || !Array.isArray(node.value)) return [];
  return node.value;
}

function qcTypeOf(oid: string | null): QcType | null {
  if (oid === OID_QC_TYPE_ESIGN) return "esign";
  if (oid === OID_QC_TYPE_ESEAL) return "eseal";
  if (oid === OID_QC_TYPE_WEB) return "web";
  return null;
}

function extensionDer(certificate: forge.pki.Certificate): string | null {
  const extensions: unknown[] = certificate.extensions;
  for (const extension of extensions) {
    if (typeof extension !== "object" || extension === null) continue;
    if (Reflect.get(extension, "id") !== OID_QC_STATEMENTS) continue;
    const value: unknown = Reflect.get(extension, "value");
    return typeof value === "string" ? value : null;
  }
  return null;
}

export function readQcStatements(
  certificate: forge.pki.Certificate,
): QcStatements {
  const der = extensionDer(certificate);
  const empty: QcStatements = {
    present: false,
    compliance: false,
    qscd: false,
    types: [],
  };
  if (der === null) return empty;
  let root: forge.asn1.Asn1;
  try {
    root = forge.asn1.fromDer(der);
  } catch {
    return empty;
  }
  const result: QcStatements = { ...empty, present: true };
  for (const statement of asList(root)) {
    const [idNode, infoNode] = asList(statement);
    const id = oidOf(idNode);
    if (id === OID_QC_COMPLIANCE) result.compliance = true;
    if (id === OID_QC_SSCD) result.qscd = true;
    if (id === OID_QC_TYPE) {
      for (const typeNode of asList(infoNode)) {
        const type = qcTypeOf(oidOf(typeNode));
        if (type && !result.types.includes(type)) result.types.push(type);
      }
    }
  }
  return result;
}

export function keyUsageAllowsSigning(
  certificate: forge.pki.Certificate,
): boolean {
  const usage: unknown = certificate.getExtension("keyUsage");
  if (typeof usage !== "object" || usage === null) return false;
  const flag = (name: string): boolean =>
    name in usage && Reflect.get(usage, name) === true;
  return flag("digitalSignature") || flag("nonRepudiation");
}
