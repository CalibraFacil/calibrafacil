import { t } from '@lingui/core/macro'

import type {
  CertificateLayoutGap,
  CertificateRequiredRole,
  CertificateRenderFailure,
  SigningFailureCause,
} from '@calibra-facil/contracts/certificate-render-failure'
import { formatCalendarDate, formatList } from '@calibra-facil/shared/format'

const TRY_AGAIN = () =>
  t`Tente emitir de novo; se persistir, avise quem administra o servidor.`

function certificateRoleText(role: CertificateRequiredRole): string {
  switch (role) {
    case 'result_value':
      return t`o valor do resultado (erro, valor medido ou indicação média)`
    case 'expanded_uncertainty':
      return t`a incerteza expandida U`
    case 'coverage_factor':
      return t`o fator de abrangência k`
    case 'effective_degrees_of_freedom':
      return t`os graus de liberdade efetivos ν_eff`
  }
}

function layoutGapText(gap: CertificateLayoutGap): string {
  switch (gap.gap) {
    case 'no_results_table':
      return t`O método não declara qual saída é a incerteza expandida de uma tabela de pontos (uma fórmula com esse papel, ou um modelo de medição que relata o resultado), então não há tabela de resultados a montar.`
    case 'ambiguous_formulas': {
      const columns = formatList(gap.columns)
      return t`O método declara mais de uma fórmula para a mesma coluna (${columns}). Reexecute a calibração para congelar o método atualizado.`
    }
    case 'no_result_points': {
      const table = gap.tableKey
      return t`Nenhum ponto de resultado foi encontrado na tabela ${table}.`
    }
    case 'missing_approval_date':
      return t`A calibração não tem data de aprovação, que o certificado traz como data de emissão.`
    case 'missing_approver':
      return t`A calibração não tem aprovador, que o certificado identifica como quem o autoriza.`
    case 'invalid_dates':
      return t`As datas de calibração ou de emissão são inválidas.`
    case 'coverage_unrecorded':
      return t`O cálculo não registrou a abrangência da incerteza: nem a probabilidade de abrangência nem um fator de abrangência fixo. Declare a abrangência no método e reexecute a calibração.`
    case 'result_role_undeclared': {
      const role = certificateRoleText(gap.role)
      const table = gap.tableKey
      return t`O método não declara qual saída da tabela ${table} é ${role}, que o certificado precisa para declarar a incerteza com verdade. Declare o papel no método, publique-o e reexecute a calibração.`
    }
    case 'result_role_uncomputed': {
      const role = certificateRoleText(gap.role)
      const table = gap.tableKey
      const point = gap.row + 1
      return t`O cálculo não registrou ${role} para o ponto ${point} da tabela ${table}. Complete as leituras desse ponto e reexecute a calibração.`
    }
  }
}

function signingFailedText(cause: SigningFailureCause): string {
  switch (cause) {
    case 'timestamp':
      return t`Não foi possível obter o carimbo do tempo da autoridade configurada. Tente emitir de novo quando ela voltar a responder.`
    case 'certificate_expired':
      return t`A assinatura falhou: o certificado de assinatura está vencido.`
    case 'certificate_not_yet_valid':
      return t`A assinatura falhou: o certificado de assinatura ainda não é válido.`
    case 'certificate_revoked':
      return t`A assinatura falhou: o certificado de assinatura foi revogado.`
    case 'invalid_chain':
      return t`A assinatura falhou: a cadeia do certificado de assinatura não é válida.`
    case 'credential_unreadable':
      return t`A assinatura falhou: o arquivo ou a senha do certificado de assinatura não puderam ser lidos.`
    case 'other':
      return `${t`A assinatura digital do certificado falhou.`} ${TRY_AGAIN()}`
  }
}

function lapsedText(
  failure: Extract<
    CertificateRenderFailure,
    { code: 'signing_certificate_lapsed' }
  >,
): string {
  if (failure.lapse === 'master_key_missing') {
    return t`Certificado de assinatura indisponível: a chave de assinatura da plataforma não está configurada. A emissão sem assinatura foi bloqueada.`
  }
  const renew = failure.icpBrasil
    ? t`Envie um novo certificado A1 ICP-Brasil em Configurações > Assinatura.`
    : t`Envie um novo certificado de assinatura para o perfil do laboratório em Configurações > Assinatura.`
  if (failure.lapse === 'certificate_revoked') {
    return `${t`O último certificado de assinatura da unidade foi revogado e a emissão sem assinatura foi bloqueada.`} ${renew}`
  }
  if (failure.lapse === 'certificate_expired') {
    const expiredOn = failure.expiredOn
      ? formatCalendarDate(failure.expiredOn)
      : null
    return expiredOn
      ? `${t`O último certificado de assinatura da unidade expirou em ${expiredOn} e a emissão sem assinatura foi bloqueada.`} ${renew}`
      : `${t`O último certificado de assinatura da unidade expirou e a emissão sem assinatura foi bloqueada.`} ${renew}`
  }
  return `${t`Nenhum certificado de assinatura está definido como padrão na unidade e a emissão sem assinatura foi bloqueada.`} ${renew}`
}

export function renderFailureText(failure: CertificateRenderFailure): string {
  switch (failure.code) {
    case 'frozen_input_invalid':
      return t`Os dados congelados na aprovação não conferem com o seu resumo e não podem ser usados. Devolva a calibração para correção e aprove-a de novo.`
    case 'job_data_missing':
      return t`Os dados da calibração não foram encontrados para gerar o certificado. Avise quem administra o servidor.`
    case 'layout_incomplete':
      return [
        t`O certificado não pode ser montado. Devolva a calibração para correção.`,
        ...failure.gaps.map(layoutGapText),
      ].join(' ')
    case 'pdf_conversion_failed':
      return `${t`O serviço de conversão para PDF não respondeu.`} ${TRY_AGAIN()}`
    case 'storage_failed':
      return `${t`O PDF não pôde ser guardado no armazenamento.`} ${TRY_AGAIN()}`
    case 'signing_certificate_lapsed':
      return lapsedText(failure)
    case 'signature_required':
      return failure.cause === 'master_key_missing'
        ? t`Assinatura obrigatória para esta unidade, mas a chave de assinatura da plataforma não está configurada. Avise quem administra o servidor.`
        : t`Assinatura obrigatória para esta unidade, mas nenhum certificado de assinatura está ativo. Envie um certificado em Configurações > Assinatura ou reveja a política de assinatura da unidade.`
    case 'timestamp_authority_refused':
      return t`A autoridade de carimbo do tempo configurada no laboratório não é aceita. Corrija o endereço em Configurações > Assinatura.`
    case 'timestamp_authority_missing':
      return t`O perfil de assinatura do laboratório exige carimbo do tempo: configure a autoridade de carimbo do tempo (TSA) em Configurações > Assinatura.`
    case 'signing_custody_key_missing':
      return t`A assinatura digital não está configurada no servidor: falta a chave de custódia. Avise quem administra o servidor.`
    case 'signing_failed':
      return signingFailedText(failure.cause)
    case 'render_stuck': {
      const minutes = failure.minutes
      return t`A geração não foi concluída em ${minutes} min e não havia trabalho de geração pendente na fila. Tente emitir de novo.`
    }
    case 'render_abandoned':
      return t`A geração foi interrompida de forma inesperada na última tentativa e a fila desistiu do trabalho. Tente emitir de novo.`
    case 'unexpected':
      return `${t`O PDF não foi gerado por um erro inesperado.`} ${TRY_AGAIN()}`
  }
}
