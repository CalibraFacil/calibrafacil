import { createHash } from "node:crypto";
import { readRuntimeConfig, readStorageConfig } from "@calibra-facil/config";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
  resolveS3EndpointConfig,
  resolveS3EndpointConfigFromProcess,
} from "@calibra-facil/shared/storage-endpoint";
import type { StorageBucket } from "@calibra-facil/shared/storage-keys";
import { toRecord } from "@calibra-facil/shared/record";

export interface R2Env {
  R2_ACCOUNT_ID?: string;
  R2_ENDPOINT?: string;
  R2_REGION?: string;
  R2_ACCESS_KEY_ID: string;
  R2_SECRET_ACCESS_KEY: string;
  R2_BUCKET_NAME: string;
  R2_MEDIA_BUCKET_NAME: string;
}

export type StorageSettingsInput = {
  accountId?: string | null;
  endpoint?: string | null;
  region?: string | null;
  accessKeyId?: string | null;
  secretAccessKey?: string | null;
  bucketName?: string | null;
  mediaBucketName?: string | null;
};

function present(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function r2EnvFromSettings(
  settings: StorageSettingsInput,
): R2Env | null {
  const accountId = present(settings.accountId);
  const endpoint = present(settings.endpoint);
  const accessKeyId = present(settings.accessKeyId);
  const secretAccessKey = present(settings.secretAccessKey);
  const bucketName = present(settings.bucketName);
  const mediaBucketName = present(settings.mediaBucketName);
  if (
    (!accountId && !endpoint) ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucketName ||
    !mediaBucketName
  ) {
    return null;
  }
  return {
    ...(accountId ? { R2_ACCOUNT_ID: accountId } : {}),
    ...(endpoint ? { R2_ENDPOINT: endpoint } : {}),
    ...(present(settings.region)
      ? { R2_REGION: present(settings.region) }
      : {}),
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    R2_BUCKET_NAME: bucketName,
    R2_MEDIA_BUCKET_NAME: mediaBucketName,
  };
}

export function r2EnvFromStorageConfig(): R2Env | null {
  return r2EnvFromSettings(readStorageConfig());
}

export class StorageNotConfiguredError extends Error {
  constructor(purpose: string) {
    super(`Object storage is not configured: cannot ${purpose}`);
    this.name = "StorageNotConfiguredError";
  }
}

export function r2EnvForStorageDependentWork(purpose: string): R2Env | null {
  const env = r2EnvFromStorageConfig();
  if (!env && readRuntimeConfig().isProduction) {
    throw new StorageNotConfiguredError(purpose);
  }
  return env;
}

export function resolveBucketName(env: R2Env, bucket: StorageBucket): string {
  return bucket === "media" ? env.R2_MEDIA_BUCKET_NAME : env.R2_BUCKET_NAME;
}

export function attachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(
    filename,
  )}`;
}

type R2S3Client = S3Client & {
  send(command: GetObjectCommand): Promise<unknown>;
  send(command: PutObjectCommand | DeleteObjectCommand): Promise<unknown>;
  send(command: HeadObjectCommand): Promise<unknown>;
};

async function objectExists(
  client: R2S3Client,
  bucket: string,
  key: string,
): Promise<boolean> {
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function resolveReadBucketName(
  client: R2S3Client,
  env: R2Env,
  preferred: StorageBucket,
  key: string,
): Promise<string> {
  const preferredName = resolveBucketName(env, preferred);
  if (await objectExists(client, preferredName, key)) return preferredName;
  const otherName = resolveBucketName(
    env,
    preferred === "media" ? "documents" : "media",
  );
  if (await objectExists(client, otherName, key)) return otherName;
  return preferredName;
}

export function createR2Client(env: R2Env): R2S3Client {
  const { endpoint, region, forcePathStyle } =
    resolveS3EndpointConfigFromProcess(env);
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return new S3Client({
    region,
    endpoint,
    forcePathStyle,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  }) as R2S3Client;
}

let publicPresignClient: { endpoint: string; client: R2S3Client } | undefined;

function presignClientFor(client: R2S3Client): R2S3Client {
  const storage = readStorageConfig();
  const endpoint = storage.publicEndpoint?.replace(/\/+$/, "");
  const accessKeyId = storage.accessKeyId;
  const secretAccessKey = storage.secretAccessKey;
  if (!endpoint || !accessKeyId || !secretAccessKey) return client;

  if (publicPresignClient?.endpoint !== endpoint) {
    const config = resolveS3EndpointConfig({
      R2_ENDPOINT: endpoint,
      R2_REGION: storage.region,
    });
    // oxlint-disable-next-line typescript/consistent-type-assertions
    const presigner = new S3Client({
      ...config,
      credentials: { accessKeyId, secretAccessKey },
    }) as R2S3Client;
    publicPresignClient = { endpoint, client: presigner };
  }
  return publicPresignClient.client;
}

export interface PresignedUrlOptions {
  expiresIn?: number;
  responseContentDisposition?: string;
}

export async function generatePresignedUrl(
  client: R2S3Client,
  bucket: string,
  key: string,
  options: number | PresignedUrlOptions = 900,
): Promise<string> {
  const opts: PresignedUrlOptions =
    typeof options === "number" ? { expiresIn: options } : options;
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: opts.responseContentDisposition,
  });
  return getSignedUrl(presignClientFor(client), command, {
    expiresIn: opts.expiresIn ?? 900,
  });
}

export async function generatePresignedUploadUrl(
  client: R2S3Client,
  bucket: string,
  key: string,
  contentType: string,
  expiresIn: number = 900,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(presignClientFor(client), command, { expiresIn });
}

export async function generateBoundPresignedUploadUrl(
  client: R2S3Client,
  bucket: string,
  key: string,
  binding: { contentType: string; contentLength: number },
  expiresIn: number = 900,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: binding.contentType,
    ContentLength: binding.contentLength,
  });
  return getSignedUrl(presignClientFor(client), command, {
    expiresIn,
    signableHeaders: new Set(["content-type", "content-length"]),
  });
}

export interface StoredObjectHead {
  sizeBytes: number;
  contentType: string | null;
  etag: string | null;
}

export async function headObject(
  client: R2S3Client,
  bucket: string,
  key: string,
): Promise<StoredObjectHead | null> {
  let response: unknown;
  try {
    response = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: key }),
    );
  } catch (error) {
    if (isObjectNotFoundError(error)) return null;
    throw error;
  }
  const record = toRecord(response);
  const length = record.ContentLength;
  const contentType = record.ContentType;
  const etag = record.ETag;
  return {
    sizeBytes: typeof length === "number" ? length : -1,
    contentType: typeof contentType === "string" ? contentType : null,
    etag: typeof etag === "string" ? etag.replace(/^"|"$/g, "") : null,
  };
}

function isObjectNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const metadata: unknown = Reflect.get(error, "$metadata");
  const status =
    metadata && typeof metadata === "object" && "httpStatusCode" in metadata
      ? metadata.httpStatusCode
      : undefined;
  const name: unknown = Reflect.get(error, "name");
  return status === 404 || name === "NotFound" || name === "NoSuchKey";
}

export function extractKeyFromUrl(certificateUrl: string): string {
  const url = new URL(certificateUrl);
  return url.pathname.slice(1);
}

export async function uploadToR2(
  client: R2S3Client,
  bucket: string,
  key: string,
  body: Buffer | Uint8Array | ArrayBuffer,
  contentType: string,
): Promise<void> {
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: body instanceof ArrayBuffer ? new Uint8Array(body) : body,
    ContentType: contentType,
  });
  await client.send(command);
}

export type StreamedObjectHash =
  | { ok: true; sha256: string; sizeBytes: number }
  | { ok: false; reason: "missing" | "changed" | "too_large" };

export async function hashObjectSha256(
  client: R2S3Client,
  bucket: string,
  key: string,
  options: { etag: string | null; maxBytes: number },
): Promise<StreamedObjectHash> {
  let response: unknown;
  try {
    response = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key,
        ...(options.etag === null ? {} : { IfMatch: `"${options.etag}"` }),
      }),
    );
  } catch (error) {
    if (isObjectNotFoundError(error)) return { ok: false, reason: "missing" };
    const metadata: unknown = Reflect.get(
      error && typeof error === "object" ? error : {},
      "$metadata",
    );
    if (
      metadata &&
      typeof metadata === "object" &&
      "httpStatusCode" in metadata &&
      metadata.httpStatusCode === 412
    ) {
      return { ok: false, reason: "changed" };
    }
    throw error;
  }

  const body: unknown =
    response && typeof response === "object"
      ? Reflect.get(response, "Body")
      : undefined;
  const toWebStream: unknown =
    body && typeof body === "object"
      ? Reflect.get(body, "transformToWebStream")
      : undefined;
  if (typeof toWebStream !== "function") {
    throw new Error(`R2 object body is not streamable: ${key}`);
  }
  const stream: unknown = Reflect.apply(toWebStream, body, []);
  if (!(stream instanceof ReadableStream)) {
    throw new Error(`R2 object body is not streamable: ${key}`);
  }

  const hash = createHash("sha256");
  let sizeBytes = 0;
  for await (const chunk of stream) {
    const bytes: unknown = chunk;
    if (!(bytes instanceof Uint8Array)) {
      throw new Error(`R2 object chunk is not binary: ${key}`);
    }
    sizeBytes += bytes.byteLength;
    if (sizeBytes > options.maxBytes) {
      return { ok: false, reason: "too_large" };
    }
    hash.update(bytes);
  }
  return { ok: true, sha256: hash.digest("hex"), sizeBytes };
}

export async function downloadFromR2(
  client: R2S3Client,
  bucket: string,
  key: string,
): Promise<Uint8Array> {
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });
  const response = await client.send(command);
  const responseRecord = toRecord(response);
  const body = responseRecord.Body;
  const bodyRecord = toRecord(body);

  if (!body) {
    throw new Error(`R2 object not found: ${key}`);
  }

  if (typeof bodyRecord.transformToByteArray === "function") {
    return bodyRecord.transformToByteArray();
  }

  if (typeof bodyRecord.transformToString === "function") {
    return new TextEncoder().encode(await bodyRecord.transformToString());
  }

  throw new Error(`R2 object body is not readable: ${key}`);
}

export async function deleteFromR2(
  client: R2S3Client,
  bucket: string,
  key: string,
): Promise<void> {
  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: key,
  });
  await client.send(command);
}
