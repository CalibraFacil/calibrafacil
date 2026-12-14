import { PENDING_OBJECT_KEY_PREFIX } from "@calibra-facil/shared/storage-keys";
import { like, not } from "drizzle-orm";
import {
  referenceStandardCertificateDocument,
  type ReferenceStandardCertificateDocumentSnapshot,
} from "./schema";

export function finalizedStandardCertificateDocument() {
  return not(
    like(
      referenceStandardCertificateDocument.r2Key,
      `${PENDING_OBJECT_KEY_PREFIX}%`,
    ),
  );
}

export function standardCertificateDocumentSnapshot(
  document: typeof referenceStandardCertificateDocument.$inferSelect,
): ReferenceStandardCertificateDocumentSnapshot {
  return {
    documentId: document.id,
    r2Key: document.r2Key,
    fileName: document.fileName,
    fileSize: document.fileSize,
    sha256: document.sha256,
    uploadedAt: document.uploadedAt,
    certificateNumber: document.certificateNumber,
    calibrationDate: document.calibrationDate,
    nextCalibrationDate: document.nextCalibrationDate,
  };
}
