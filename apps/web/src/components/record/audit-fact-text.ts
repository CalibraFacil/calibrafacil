import { plural, t } from '@lingui/core/macro'

import {
  type AuditFact,
  readAuditFact,
} from '@calibra-facil/contracts/audit-facts'

function auditFactText(fact: AuditFact): string {
  switch (fact.key) {
    case 'customer_deleted':
      return t`Removido junto com o cliente.`
    case 'job_approval_reverted': {
      const code = fact.jobCode
      return t`A aprovação da calibração ${code} foi revertida antes da emissão do certificado.`
    }
    case 'standard_recall_sent': {
      const count = fact.certificateCount
      return plural(count, {
        0: 'Recall aprovado: nenhum certificado notificado.',
        one: 'Recall aprovado: # certificado notificado.',
        other: 'Recall aprovado: # certificados notificados.',
      })
    }
    case 'user_deleted':
      return t`Usuário excluído.`
    case 'member_removed':
      return t`Membro removido do laboratório.`
  }
}

export function auditFactNote(changes: unknown): string | null {
  const fact = readAuditFact(changes)
  return fact ? auditFactText(fact) : null
}
