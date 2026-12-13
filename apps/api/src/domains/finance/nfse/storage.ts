import { nfseDocumentKey } from "@calibra-facil/shared/storage-keys";
import { DomainError } from "../../../lib/domain-errors";
import {
  attachmentDisposition,
  createR2Client,
  deleteFromR2,
  downloadFromR2,
  generatePresignedUrl,
  r2EnvFromStorageConfig,
  resolveBucketName,
  uploadToR2,
} from "../../../lib/storage";

/**
 * Where the files of an NFS-e live: the authorised XML (the fiscal document)
 * and its DANFSe PDF, in the documents bucket under the note's access key.
 */
export type NfseObjectStore = {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
  /** A link that downloads the object under `fileName`, valid for 15 minutes. */
  signedUrl(key: string, fileName: string): Promise<string>;
};

/** The store, or a 503 that says the server has no object storage configured. */
export function nfseObjectStore(): NfseObjectStore {
  const env = r2EnvFromStorageConfig();
  if (!env) {
    throw new DomainError({
      code: "nfse_storage_unavailable",
      status: 503,
      message:
        "O armazenamento de arquivos não está configurado neste servidor; a NFS-e não pode ser guardada",
    });
  }
  const client = createR2Client(env);
  const bucket = resolveBucketName(env, "documents");
  return {
    put: (key, body, contentType) =>
      uploadToR2(client, bucket, key, body, contentType),
    get: (key) => downloadFromR2(client, bucket, key),
    remove: (key) => deleteFromR2(client, bucket, key),
    signedUrl: (key, fileName) =>
      generatePresignedUrl(client, bucket, key, {
        responseContentDisposition: attachmentDisposition(fileName),
      }),
  };
}

export function nfseXmlObjectKey(
  org: { id: string; slug: string },
  accessKey: string,
): string {
  return nfseDocumentKey({ org, accessKey, kind: "xml" }).key;
}

export function nfsePdfObjectKey(
  org: { id: string; slug: string },
  accessKey: string,
): string {
  return nfseDocumentKey({ org, accessKey, kind: "pdf" }).key;
}

export function nfseCancelEventObjectKey(
  org: { id: string; slug: string },
  accessKey: string,
): string {
  return nfseDocumentKey({ org, accessKey, kind: "cancel-event" }).key;
}

export function nfseFileName(accessKey: string, kind: "xml" | "pdf"): string {
  return kind === "xml" ? `nfse-${accessKey}.xml` : `danfse-${accessKey}.pdf`;
}
