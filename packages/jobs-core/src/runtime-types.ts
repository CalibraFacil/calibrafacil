export interface ObjectBucket {
  get(key: string): Promise<{
    arrayBuffer(): Promise<ArrayBuffer>;
    contentType?: string;
  } | null>;
  put(
    key: string,
    body: Buffer | Uint8Array | ArrayBuffer,
    options?: { contentType?: string },
  ): Promise<void>;
}

export interface Env {
  CERTIFICATES_BUCKET: ObjectBucket;
  MEDIA_BUCKET: ObjectBucket;
  DATABASE_URL: string;
  DATABASE_OWNER_URL?: string;
  DATABASE_RLS_MODE?: "shadow" | "enforced";
  GOTENBERG_URL?: string;
  GOTENBERG_TOKEN?: string;
  SIGNING_MASTER_KEY?: string;
  SIGNING_MASTER_KEY_ID?: string;
  SIGNING_MASTER_KEY_PREVIOUS?: string;
  SIGNING_TSA_URL?: string;
  SIGNING_TSA_AUTH?: string;
  SIGNING_TSA_ICP_CONFORMANT?: string;
  SIGNING_TSA_TIMEOUT_MS?: string;
  SIGNING_TRUST_STORE_FILE?: string;
  INTEGRATIONS_MASTER_KEY?: string;
  PUBLIC_API_MASTER_KEY?: string;
  RESEND_API_KEY?: string;
  RESEND_FROM_EMAIL?: string;
  EMAIL_FROM?: string;
  EMAIL_LOGO_URL?: string;
  WEB_URL?: string;
  APP_URL?: string;
}

export interface DeliveryAttempt {
  attempt: number;
  maxAttempts: number;
}

export function isFinalDelivery(delivery?: DeliveryAttempt): boolean {
  return !delivery || delivery.attempt >= delivery.maxAttempts;
}
