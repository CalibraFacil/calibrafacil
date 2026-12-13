/**
 * @calibra-facil/nfse
 *
 * The laboratory's own NFS-e of the national standard (Sistema Nacional
 * NFS-e). See docs/integrations/nfse-research.md for the sources.
 */
export {
  ICP_OID_COMPANY_CNPJ,
  ICP_OID_PERSON_DATA,
  inspectNfseCertificate,
  keyUsageAllowsNfse,
} from "./certificate";
export type {
  NfseCertificateHolder,
  NfseCertificateInspection,
  NfseCertificateKeyUsage,
} from "./certificate";
