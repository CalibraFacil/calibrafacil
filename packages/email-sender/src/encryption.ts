import { readEmailConfig } from "@calibra-facil/config";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export const EMAIL_DOMAIN_MASTER_KEY_ENV = "EMAIL_DOMAIN_MASTER_KEY";

export function getEmailDomainMasterKey(): string | undefined {
  return readEmailConfig().domainMasterKey;
}

function getValidatedKey(masterKey: string): Buffer {
  const key = Buffer.from(masterKey, "base64");
  if (key.length !== 32) {
    throw new Error(
      `${EMAIL_DOMAIN_MASTER_KEY_ENV} must be 256 bits (32 bytes, base64)`,
    );
  }
  return key;
}

export function encryptResendApiKey(
  apiKey: string,
  masterKey: string,
): { encrypted: string; iv: string } {
  const key = getValidatedKey(masterKey);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(apiKey, "utf8"),
    cipher.final(),
  ]);
  const combined = Buffer.concat([encrypted, cipher.getAuthTag()]);

  return {
    encrypted: combined.toString("base64"),
    iv: iv.toString("base64"),
  };
}

export function decryptResendApiKey(
  encrypted: string,
  iv: string,
  masterKey: string,
): string {
  const key = getValidatedKey(masterKey);
  const ivBuffer = Buffer.from(iv, "base64");
  const combined = Buffer.from(encrypted, "base64");

  const ciphertext = combined.subarray(0, combined.length - AUTH_TAG_LENGTH);
  const authTag = combined.subarray(combined.length - AUTH_TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, key, ivBuffer);
  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

export function resendApiKeyLast4(apiKey: string): string {
  return apiKey.slice(-4);
}

export function generateEmailDomainMasterKey(): string {
  return randomBytes(32).toString("base64");
}
