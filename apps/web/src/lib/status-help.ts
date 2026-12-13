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
 *
 * Each sentence is a getter, so it is translated where it is read (at render), in the
 * language active then; the maps are built once, before any language is.
 */
import { t } from '@lingui/core/macro'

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
  get DRAFT() {
    return t`Criada, ainda sem medição. O técnico atribuído mede na bancada e envia para revisão.`
  },
  get IN_PROGRESS() {
    return t`Medição em andamento na bancada. O técnico conclui e envia para revisão.`
  },
  get REVIEW() {
    return t`Medição concluída, aguardando um aprovador conferir os resultados e assinar ou devolver com um motivo.`
  },
  get GENERATING_PDF() {
    return t`Aprovada; o certificado está sendo gerado. Nenhuma ação necessária.`
  },
  get RENDER_FAILED() {
    return t`Aprovada, mas a geração do certificado falhou. Um aprovador emite de novo ou devolve ao técnico.`
  },
  get APPROVED() {
    return t`Aprovada e assinada; o certificado foi emitido. Só muda por retificação.`
  },
  get REJECTED() {
    return t`O revisor devolveu com um motivo. O técnico corrige e reenvia para revisão.`
  },
  get CANCELED() {
    return t`Cancelada antes da emissão. Não gera certificado.`
  },
  get SUPERSEDED() {
    return t`Substituída por uma retificação; o certificado novo é o que vale.`
  },
}

const SERVICE_ORDER: Record<ServiceOrderStatus, string> = {
  get opened() {
    return t`Registrada, ainda sem triagem. A recepção encaminha para avaliação.`
  },
  get awaiting_tech_evaluation() {
    return t`Instrumento recebido, aguardando um técnico avaliar o que precisa ser feito.`
  },
  get under_evaluation() {
    return t`Um técnico avalia o instrumento e define orçamento, calibração ou devolução.`
  },
  get awaiting_quote_approval() {
    return t`Orçamento enviado; aguardando o cliente aprovar ou recusar.`
  },
  get quote_approved() {
    return t`O cliente aprovou o orçamento. A oficina inicia o reparo ou segue para calibração.`
  },
  get quote_rejected() {
    return t`O cliente recusou o orçamento. O instrumento volta ao cliente sem o serviço.`
  },
  get repair_in_progress() {
    return t`Reparo em andamento na oficina. Ao terminar, segue para calibração ou para a revisão final.`
  },
  get awaiting_calibration() {
    return t`Aguardando a calibração no laboratório. Um técnico assume a calibração.`
  },
  get calibration_in_progress() {
    return t`Calibração em andamento. Ao terminar, a OS segue para a revisão final.`
  },
  get awaiting_final_review() {
    return t`Serviço concluído, aguardando a revisão final antes da liberação para retirada.`
  },
  get ready_for_pickup() {
    return t`Pronta para retirada ou envio. A expedição registra a entrega ao cliente.`
  },
  get delivered() {
    return t`Entregue ao cliente. Falta apenas encerrar a OS.`
  },
  get closed() {
    return t`Encerrada. Pode ser reaberta.`
  },
  get canceled() {
    return t`Cancelada. Pode ser reaberta na etapa em que parou.`
  },
  get warranty_return() {
    return t`Retorno em garantia, aguardando um técnico avaliar o defeito relatado.`
  },
}

const SERVICE_ORDER_QUOTE: Record<ServiceOrderQuoteStatus, string> = {
  get draft() {
    return t`Em preparo pelo laboratório; o cliente só o recebe depois de enviado.`
  },
  get sent() {
    return t`Enviado ao cliente, aguardando o cliente aprovar ou recusar.`
  },
  get approved() {
    return t`Aprovado pelo cliente; o serviço pode seguir.`
  },
  get rejected() {
    return t`Recusado pelo cliente.`
  },
}

const ASSET: Record<AssetStatus, string> = {
  get ACTIVE() {
    return t`Em uso pelo cliente.`
  },
  get INACTIVE() {
    return t`Fora de uso. A classificação pode voltar a ativo.`
  },
  get MAINTENANCE() {
    return t`Em manutenção. Volta a ativo quando o laboratório reclassificar o instrumento.`
  },
  get SCRAPPED() {
    return t`Descartado. A classificação pode ser revertida.`
  },
}

const REFERENCE_STANDARD: Record<ReferenceStandardStatus, string> = {
  get ACTIVE() {
    return t`Liberado para uso nas medições.`
  },
  get INACTIVE() {
    return t`Fora de uso; não pode ser escolhido numa medição.`
  },
  get OUT_OF_TOLERANCE() {
    return t`Bloqueado para medições. Volta ao uso só com a renovação do certificado.`
  },
  get SENT_FOR_CALIBRATION() {
    return t`Fora do laboratório para calibração. Volta ao uso só com a renovação do certificado.`
  },
}

const METHOD: Record<MethodStatus, string> = {
  get DRAFT() {
    return t`Em edição; ainda não pode ser usado em calibrações. Ao terminar, segue para revisão técnica.`
  },
  get PENDING_APPROVAL() {
    return t`Congelado para revisão, aguardando a revisão técnica de um administrador.`
  },
  get TECHNICAL_REVIEWED() {
    return t`Revisão técnica feita, aguardando a aprovação da qualidade para publicar.`
  },
  get PUBLISHED() {
    return t`Publicado e liberado para uso nas calibrações.`
  },
  get ARCHIVED() {
    return t`Arquivado; substituído por uma versão nova ou retirado de uso.`
  },
}

const CALIBRATION_REQUEST: Record<CalibrationRequestStatus, string> = {
  get PENDING() {
    return t`Recebida do cliente, aguardando a análise do laboratório, que aprova ou recusa.`
  },
  get UNDER_REVIEW() {
    return t`Em análise pelo laboratório, que aprova ou recusa a solicitação.`
  },
  get APPROVED() {
    return t`Aprovada; o laboratório converte em calibrações.`
  },
  get REJECTED() {
    return t`Recusada pelo laboratório ou cancelada pelo cliente.`
  },
  get CONVERTED() {
    return t`Convertida em calibrações.`
  },
}

const NON_CONFORMANCE: Record<NonConformanceStatus, string> = {
  get open() {
    return t`Registrada, ainda sem disposição. A qualidade define a disposição e resolve.`
  },
  get under_review() {
    return t`Disposição definida; a qualidade resolve a NC.`
  },
  get resolved() {
    return t`Tratada e resolvida.`
  },
}

const CORRECTIVE_ACTION: Record<CorrectiveActionStatus, string> = {
  get OPEN() {
    return t`Aberta. O responsável investiga a causa raiz e define a ação a implementar.`
  },
  get INVESTIGATION() {
    return t`Investigando a causa raiz. Em seguida, define-se a ação a implementar.`
  },
  get IMPLEMENTATION() {
    return t`Ação em implementação. Ao terminar, verifica-se a eficácia (se não for eficaz, volta para cá).`
  },
  get VERIFICATION() {
    return t`Eficácia verificada; falta encerrar a ação.`
  },
  get CLOSED() {
    return t`Eficácia verificada e ação encerrada.`
  },
}

const CERTIFICATE: Record<CertificateLifecycleStatus, string> = {
  get ISSUED() {
    return t`Certificado em vigor para este instrumento.`
  },
  get SUPERSEDED() {
    return t`Retificado: substituído por um certificado novo, que é o que vale.`
  },
  get WITHDRAWN() {
    return t`Retirado de circulação, com motivo registrado; não vale enquanto não for restabelecido.`
  },
}

const VISIT: Record<VisitStatus, string> = {
  get PROPOSED() {
    return t`Data proposta, ainda não confirmada. O laboratório confirma a data e o técnico.`
  },
  get CONFIRMED() {
    return t`Data e técnico definidos. O laboratório conclui a visita depois da ida a campo.`
  },
  get IN_PROGRESS() {
    return t`Uma calibração da visita já começou. O laboratório conclui a visita ao terminar.`
  },
  get COMPLETED() {
    return t`Visita concluída.`
  },
  get CANCELLED() {
    return t`Cancelada.`
  },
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
