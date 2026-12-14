import { readRuntimeConfig } from "@calibra-facil/config";
import type { CertificateImageReader } from "@calibra-facil/jobs-core/certificate-input";
import type { StorageBucket } from "@calibra-facil/shared/storage-keys";
import {
  createR2Client,
  downloadFromR2,
  r2EnvFromStorageConfig,
  resolveBucketName,
  type R2Env,
} from "../../../lib/storage";

export const CERTIFICATE_IMAGE_READ_TIMEOUT_MS = 10_000;

export class CertificateImageStorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CertificateImageStorageError";
  }
}

function isMissingObject(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "NoSuchKey" || error.name === "NotFound")
  );
}

async function withTimeout<T>(
  read: Promise<T>,
  key: string,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stalled = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new CertificateImageStorageError(
            `Reading ${key} from object storage took longer than ${timeoutMs} ms`,
          ),
        ),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([read, stalled]);
  } finally {
    clearTimeout(timer);
  }
}

async function downloadIfPresent(
  env: R2Env,
  bucket: StorageBucket,
  key: string,
): Promise<Uint8Array | null> {
  try {
    return await withTimeout(
      downloadFromR2(createR2Client(env), resolveBucketName(env, bucket), key),
      key,
      CERTIFICATE_IMAGE_READ_TIMEOUT_MS,
    );
  } catch (error) {
    if (isMissingObject(error)) return null;
    throw error;
  }
}

export const readCertificateImage: CertificateImageReader = async (key) => {
  const env = r2EnvFromStorageConfig();
  if (!env) {
    if (readRuntimeConfig().isProduction) {
      throw new CertificateImageStorageError(
        `Object storage is not configured: cannot read ${key} for the certificate`,
      );
    }
    return null;
  }
  return (
    (await downloadIfPresent(env, "media", key)) ??
    (await downloadIfPresent(env, "documents", key))
  );
};
