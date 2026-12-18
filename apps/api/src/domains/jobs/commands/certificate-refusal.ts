import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import { toApiErrorJson } from "@calibra-facil/contracts";
import { unprocessable, type DomainError } from "../../../lib/domain-errors";

const CERTIFICATE_REFUSED_CODE = "certificate_refused";

export function certificateRefusedError(
  gaps: readonly CertificateLayoutGap[],
): DomainError {
  return unprocessable(
    CERTIFICATE_REFUSED_CODE,
    "O certificado não pode declarar estes resultados: corrija o método ou as leituras e reenvie a calibração.",
    { details: { gaps: toApiErrorJson(gaps) } },
  );
}
