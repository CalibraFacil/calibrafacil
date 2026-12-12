/**
 * One sentence per lifecycle state: what the state means and who acts next. Shown as the second
 * line of a status badge's tooltip (StatusBadge `description`) in lists, peeks, record headers and
 * the command palette.
 *
 * Each map is a `Record` over the state union of its status vocabulary (the vocabularies sit next
 * to the state machines in `@calibra-facil/schemas` and `@calibra-facil/shared`), so a state added
 * to a machine fails type-checking here until it has its sentence. The sentences describe the
 * machine's next commands; they do not assume who is reading (no "nada a fazer por você").
 * `status-help.test.ts` ties every sentence to its machine: each next step a sentence names must be
 * a legal command from that state, every non-terminal state names its next step, and the people it
 * names hold the permission of that command.
 */
import type {
  AssetStatus,
  CertificateLifecycleStatus,
  JobStatus,
  ReferenceStandardStatus,
} from '@calibra-facil/schemas'
import type {
  CalibrationRequestStatus,
  CorrectiveActionStatus,
  MethodStatus,
  NonConformanceStatus,
  VisitStatus,
} from '@calibra-facil/schemas/machines'
import type {
  ServiceOrderQuoteStatus,
  ServiceOrderStatus,
} from '@calibra-facil/shared/service-orders'

const JOB: Record<JobStatus, string> = {
  DRAFT:
    'Criada, ainda sem medição. O técnico atribuído mede na bancada e envia para revisão.',
  IN_PROGRESS:
    'Medição em andamento na bancada. O técnico conclui e envia para revisão.',
  REVIEW:
    'Medição concluída, aguardando um aprovador conferir os resultados e assinar ou devolver com um motivo.',
  GENERATING_PDF:
    'Aprovada; o certificado está sendo gerado. Nenhuma ação necessária.',
  RENDER_FAILED:
    'Aprovada, mas a geração do certificado falhou. Um aprovador emite de novo ou devolve ao técnico.',
  APPROVED:
    'Aprovada e assinada; o certificado foi emitido. Só muda por retificação.',
  REJECTED:
    'O revisor devolveu com um motivo. O técnico corrige e reenvia para revisão.',
  CANCELED: 'Cancelada antes da emissão. Não gera certificado.',
  SUPERSEDED:
    'Substituída por uma retificação; o certificado novo é o que vale.',
}

const SERVICE_ORDER: Record<ServiceOrderStatus, string> = {
  opened: 'Registrada, ainda sem triagem. A recepção encaminha para avaliação.',
  awaiting_tech_evaluation:
    'Instrumento recebido, aguardando um técnico avaliar o que precisa ser feito.',
  under_evaluation:
    'Um técnico avalia o instrumento e define orçamento, calibração ou devolução.',
  awaiting_quote_approval:
    'Orçamento enviado; aguardando o cliente aprovar ou recusar.',
  quote_approved:
    'O cliente aprovou o orçamento. A oficina inicia o reparo ou segue para calibração.',
  quote_rejected:
    'O cliente recusou o orçamento. O instrumento volta ao cliente sem o serviço.',
  repair_in_progress:
    'Reparo em andamento na oficina. Ao terminar, segue para calibração ou para a revisão final.',
  awaiting_calibration:
    'Aguardando a calibração no laboratório. Um técnico assume a calibração.',
  calibration_in_progress:
    'Calibração em andamento. Ao terminar, a OS segue para a revisão final.',
  awaiting_final_review:
    'Serviço concluído, aguardando a revisão final antes da liberação para retirada.',
  ready_for_pickup:
    'Pronta para retirada ou envio. A expedição registra a entrega ao cliente.',
  delivered: 'Entregue ao cliente. Falta apenas encerrar a OS.',
  closed: 'Encerrada. Pode ser reaberta.',
  canceled: 'Cancelada. Pode ser reaberta na etapa em que parou.',
  warranty_return:
    'Retorno em garantia, aguardando um técnico avaliar o defeito relatado.',
}

const SERVICE_ORDER_QUOTE: Record<ServiceOrderQuoteStatus, string> = {
  draft:
    'Em preparo pelo laboratório; o cliente só o recebe depois de enviado.',
  sent: 'Enviado ao cliente, aguardando o cliente aprovar ou recusar.',
  approved: 'Aprovado pelo cliente; o serviço pode seguir.',
  rejected: 'Recusado pelo cliente.',
}

const ASSET: Record<AssetStatus, string> = {
  ACTIVE: 'Em uso pelo cliente.',
  INACTIVE: 'Fora de uso. A classificação pode voltar a ativo.',
  MAINTENANCE:
    'Em manutenção. Volta a ativo quando o laboratório reclassificar o instrumento.',
  SCRAPPED: 'Descartado. A classificação pode ser revertida.',
}

const REFERENCE_STANDARD: Record<ReferenceStandardStatus, string> = {
  ACTIVE: 'Liberado para uso nas medições.',
  INACTIVE: 'Fora de uso; não pode ser escolhido numa medição.',
  OUT_OF_TOLERANCE:
    'Bloqueado para medições. Volta ao uso só com a renovação do certificado.',
  SENT_FOR_CALIBRATION:
    'Fora do laboratório para calibração. Volta ao uso só com a renovação do certificado.',
}

const METHOD: Record<MethodStatus, string> = {
  DRAFT:
    'Em edição; ainda não pode ser usado em calibrações. Ao terminar, segue para revisão técnica.',
  PENDING_APPROVAL:
    'Congelado para revisão, aguardando a revisão técnica de um administrador.',
  TECHNICAL_REVIEWED:
    'Revisão técnica feita, aguardando a aprovação da qualidade para publicar.',
  PUBLISHED: 'Publicado e liberado para uso nas calibrações.',
  ARCHIVED: 'Arquivado; substituído por uma versão nova ou retirado de uso.',
}

const CALIBRATION_REQUEST: Record<CalibrationRequestStatus, string> = {
  PENDING:
    'Recebida do cliente, aguardando a análise do laboratório, que aprova ou recusa.',
  UNDER_REVIEW:
    'Em análise pelo laboratório, que aprova ou recusa a solicitação.',
  APPROVED: 'Aprovada; o laboratório converte em calibrações.',
  REJECTED: 'Recusada pelo laboratório ou cancelada pelo cliente.',
  CONVERTED: 'Convertida em calibrações.',
}

const NON_CONFORMANCE: Record<NonConformanceStatus, string> = {
  open: 'Registrada, ainda sem disposição. A qualidade define a disposição e resolve.',
  under_review: 'Disposição definida; a qualidade resolve a NC.',
  resolved: 'Tratada e resolvida.',
}

const CORRECTIVE_ACTION: Record<CorrectiveActionStatus, string> = {
  OPEN: 'Aberta. O responsável investiga a causa raiz e define a ação a implementar.',
  INVESTIGATION:
    'Investigando a causa raiz. Em seguida, define-se a ação a implementar.',
  IMPLEMENTATION:
    'Ação em implementação. Ao terminar, verifica-se a eficácia (se não for eficaz, volta para cá).',
  VERIFICATION: 'Eficácia verificada; falta encerrar a ação.',
  CLOSED: 'Eficácia verificada e ação encerrada.',
}

const CERTIFICATE: Record<CertificateLifecycleStatus, string> = {
  ISSUED: 'Certificado em vigor para este instrumento.',
  SUPERSEDED:
    'Retificado: substituído por um certificado novo, que é o que vale.',
  WITHDRAWN:
    'Retirado de circulação, com motivo registrado; não vale enquanto não for restabelecido.',
}

const VISIT: Record<VisitStatus, string> = {
  PROPOSED:
    'Data proposta, ainda não confirmada. O laboratório confirma a data e o técnico.',
  CONFIRMED:
    'Data e técnico definidos. O laboratório conclui a visita depois da ida a campo.',
  IN_PROGRESS:
    'Uma calibração da visita já começou. O laboratório conclui a visita ao terminar.',
  COMPLETED: 'Visita concluída.',
  CANCELLED: 'Cancelada.',
}

/** Status help per lifecycle: `STATUS_HELP.job[status]`, `STATUS_HELP.serviceOrder[status]`… */
export const STATUS_HELP = {
  job: JOB,
  serviceOrder: SERVICE_ORDER,
  serviceOrderQuote: SERVICE_ORDER_QUOTE,
  asset: ASSET,
  referenceStandard: REFERENCE_STANDARD,
  method: METHOD,
  calibrationRequest: CALIBRATION_REQUEST,
  nonConformance: NON_CONFORMANCE,
  correctiveAction: CORRECTIVE_ACTION,
  certificate: CERTIFICATE,
  visit: VISIT,
} as const
