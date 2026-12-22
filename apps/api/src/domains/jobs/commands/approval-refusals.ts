import { toApiErrorJson } from "@calibra-facil/contracts";
import {
  DomainError,
  conflict,
  forbidden,
  invalid,
  unprocessable,
} from "../../../lib/domain-errors";
import { jobNotFound } from "../job-access";
import type { ApproveJobResult } from "./approve-job";
import { approvalStandardsRefusalDomainError } from "./standards-judgement";
import { certificateRefusedError } from "./certificate-refusal";

export function approvalRefusalError(
  result: Exclude<ApproveJobResult, { status: "approved" }>,
): DomainError {
  switch (result.status) {
    case "not_found":
      return jobNotFound();
    case "invalid_status":
      return invalid(
        "job_not_approvable",
        `Não é possível aprovar um job com status ${result.currentStatus}. O job deve estar em REVIEW.`,
      );
    case "approval_requires_signatory":
      return forbidden(
        "approval_requires_signatory",
        "Apenas um signatário autorizado pode aprovar a calibração.",
      );
    case "role_not_permitted":
      return forbidden(
        "APPROVAL_ROLE_NOT_PERMITTED",
        "Seu papel não permite aprovar calibrações.",
      );
    case "dispatch_failed":
      return new DomainError({
        code: "approval_dispatch_failed",
        status: 503,
        message:
          "Não foi possível enfileirar a geração do certificado. A aprovação foi revertida; tente novamente.",
      });
    case "concurrent_approval":
      return conflict(
        "approval_conflict",
        "A calibração foi alterada por outra aprovação ou revisão em andamento. Atualize e tente novamente.",
      );
    case "self_approval_blocked":
      return forbidden(
        "self_approval_blocked",
        "Separação de responsabilidades (ISO/IEC 17025): quem executou, criou ou submeteu a calibração para revisão não pode aprová-la. Solicite a aprovação a outro membro autorizado.",
      );
    case "signatory_roster_empty":
      return forbidden(
        "APPROVAL_ROSTER_EMPTY",
        "O laboratório acreditado não mantém signatários autorizados ativos: ninguém pode liberar o certificado. Cadastre ao menos um signatário autorizado e tente novamente.",
      );
    case "standards_refused":
      return approvalStandardsRefusalDomainError(result.refusal);
    case "certificate_refused":
      return certificateRefusedError(result.gaps);
    case "not_authorized_signatory":
      return forbidden(
        "APPROVER_NOT_AUTHORIZED_SIGNATORY",
        "O aprovador não é um signatário autorizado para este tipo de instrumento. A liberação do certificado deve ser feita por um signatário autorizado.",
      );
    case "environmental_justification_required":
      return invalid(
        "environmental_justification_required",
        "Condições ambientais fora dos limites. Forneça uma justificativa para aprovar.",
        {
          details: {
            environmentalSnapshot: toApiErrorJson(result.environmentalSnapshot),
          },
        },
      );
    case "weight_unfit":
      return result.error;
    case "unexamined_doubts":
      return unprocessable(
        "unexamined_first_order_doubt",
        "O resultado desta calibração tem uma dúvida sobre o intervalo de primeira ordem que a validação por Monte Carlo do método não examinou (uma contribuição não normal dominante, termos de segunda ordem significativos ou incerteza combinada nula). Confirme que a revisou para aprovar, e acrescente um cenário assim à validação do método.",
        { details: { doubts: result.doubts } },
      );
    case "scope_violation":
      return unprocessable(
        "scope_violation",
        "O resultado não está inteiramente dentro do escopo da acreditação. Confira os pontos e confirme a emissão fora do escopo: o certificado sai sem o símbolo de acreditação.",
        {
          details: {
            scopeCompliance: toApiErrorJson(result.scopeCompliance),
            scopeVerdict: result.scopeVerdict,
          },
        },
      );
  }
}
