import { t } from '@lingui/core/macro'

import {
  certificateLayoutGapSchema,
  type CertificateInputRole,
  type CertificateLayoutGap,
  type CertificateReportedPoint,
  type CertificateRequiredRole,
  type CertificateRenderFailure,
  type SigningFailureCause,
} from '@calibra-facil/contracts/certificate-render-failure'
import {
  FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM,
  formatCoveragePercent,
  formatDecimalValue,
  formatGroupedUpToDecimalPlaces,
  formatStatedDegreesOfFreedom,
} from '@calibra-facil/shared/decimal'
import { formatCalendarDate, formatList } from '@calibra-facil/shared/format'
import { reportedPointText } from '@calibra-facil/shared/measurement-report'

const TRY_AGAIN = () =>
  t`Tente emitir de novo; se persistir, avise quem administra o servidor.`

function certificateRoleText(role: CertificateRequiredRole): string {
  switch (role) {
    case 'result_value':
      return t`o valor do resultado (erro, valor medido ou indicação média)`
    case 'expanded_uncertainty':
      return t`a incerteza expandida U`
    case 'combined_standard_uncertainty':
      return t`a incerteza-padrão combinada u_c`
    case 'coverage_factor':
      return t`o fator de abrangência k`
    case 'effective_degrees_of_freedom':
      return t`os graus de liberdade efetivos ν_eff`
  }
}

function tableName(gap: { tableLabel: string }): string {
  return `“${gap.tableLabel}”`
}

function pointWhere(gap: {
  tableLabel: string
  row: number
  point: CertificateReportedPoint | null
}): string {
  const table = tableName(gap)
  if (gap.point) {
    const point = reportedPointText(gap.point)
    return t`ponto ${point} da tabela ${table}`
  }
  const row = gap.row + 1
  return t`ponto da linha ${row} da tabela ${table}`
}

function resultRowText(gap: {
  tableLabel: string
  phase: 'before' | 'after' | null
  row: number
  point: CertificateReportedPoint | null
}): string {
  const where = pointWhere(gap)
  if (gap.phase === 'before') return t`${where}, antes do ajuste`
  if (gap.phase === 'after') return t`${where}, após o ajuste`
  return where
}

function inputRoleText(role: CertificateInputRole, table: string): string {
  switch (role) {
    case 'reading':
      return t`Nenhuma coluna da tabela ${table} é declarada como leitura, e o certificado imprime as leituras dessa tabela. Declare o papel das colunas no método, publique-o e reexecute a calibração.`
    case 'position':
      return t`Nenhuma coluna da tabela ${table} é declarada como a posição da carga, que o certificado imprime em cada linha do ensaio de excentricidade. Declare-a no método, publique-o e reexecute a calibração.`
  }
}

function decimalText(value: string): string {
  return formatDecimalValue(value, { maxFractionDigits: 10 })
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
      const table = tableName(gap)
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
      const table = tableName(gap)
      return t`O método não declara qual saída da tabela ${table} é ${role}, que o certificado precisa para declarar a incerteza com verdade. Declare o papel no método, publique-o e reexecute a calibração.`
    }
    case 'result_role_uncomputed': {
      const role = certificateRoleText(gap.role)
      const where = pointWhere(gap)
      return t`O cálculo não registrou ${role} para o ${where}. Complete as leituras desse ponto e reexecute a calibração.`
    }
    case 'input_role_undeclared':
      return inputRoleText(gap.role, tableName(gap))
    case 'coverage_unchecked':
      return t`O fator de abrangência e os graus de liberdade não foram conferidos na aprovação. Devolva a calibração e aprove-a de novo.`
    case 'expanded_uncertainty_not_k_times_uc': {
      const where = resultRowText(gap)
      const expanded = decimalText(gap.expandedUncertainty)
      const product = decimalText(gap.coverageFactorTimesCombined)
      return t`No ${where}, a incerteza expandida U = ${expanded} não é o fator de abrangência k vezes a incerteza-padrão combinada u_c (k·u_c = ${product}). No método, escreva a fórmula de U como a fórmula de k vezes a de u_c, publique-o e reexecute a calibração.`
    }
    case 'coverage_factor_not_declared': {
      const where = resultRowText(gap)
      const factor = decimalText(gap.coverageFactor)
      const declared = decimalText(gap.declaredFactor)
      return t`No ${where}, o fator de abrangência calculado (k = ${factor}) não é o fator fixo declarado no método (k = ${declared}). Use coverage_factor na fórmula de k, publique o método e reexecute a calibração.`
    }
    case 'coverage_factor_not_of_probability': {
      const where = resultRowText(gap)
      const factor = decimalText(gap.coverageFactor)
      const expected = gap.expectedCoverageFactor
        ? decimalText(gap.expectedCoverageFactor)
        : '—'
      const percent = formatCoveragePercent(gap.probability) ?? gap.probability
      const dof = formatStatedDegreesOfFreedom(gap.effectiveDegreesOfFreedom)
      return t`No ${where}, o certificado diria que k = ${factor} corresponde a ${percent} % com ν(eff) = ${dof}, mas o fator dessa probabilidade com esses graus de liberdade é ${expected}. O fator registrado não é o que o motor dá nesses graus de liberdade; reexecute a calibração.`
    }
    case 'fixed_coverage_factor_too_small': {
      const where = resultRowText(gap)
      const factor = decimalText(gap.coverageFactor)
      const required = gap.requiredCoverageFactor
        ? decimalText(gap.requiredCoverageFactor)
        : '—'
      const percent = formatCoveragePercent(gap.probability) ?? gap.probability
      const dof = formatStatedDegreesOfFreedom(gap.effectiveDegreesOfFreedom)
      const reliable = FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM
      return t`No ${where}, o método fixa k = ${factor} e declara que ele dá ${percent} %, mas ν(eff) = ${dof} fica abaixo de ${reliable}, os graus de liberdade de uma avaliação do Tipo A com dez leituras, a partir dos quais um fator fixo vale; com ν(eff) = ${dof}, o fator dessa probabilidade é ${required}. Faça mais leituras, ou tome k de uma probabilidade num modelo de medição; publique o método e reexecute a calibração.`
    }
    case 'fixed_coverage_factor_not_normal': {
      const where = resultRowText(gap)
      const factor = decimalText(gap.coverageFactor)
      const percent = formatCoveragePercent(gap.probability) ?? gap.probability
      const quantity = `“${gap.quantity}”`
      const distribution = dominantDistributionName(gap.distribution)
      return t`No ${where}, o método fixa k = ${factor} e declara que ele dá ${percent} %, mas a contribuição de ${quantity}, de distribuição ${distribution}, domina a incerteza combinada: a saída não é normal, e um fator fixo só dá essa probabilidade para uma saída normal. Tome k de uma probabilidade num modelo de medição, que usa o fator dessa distribuição; publique o método e reexecute a calibração.`
    }
    case 'degrees_of_freedom_below_one': {
      const where = resultRowText(gap)
      const dof = formatStatedDegreesOfFreedom(gap.effectiveDegreesOfFreedom)
      return t`No ${where}, os graus de liberdade efetivos (${dof}) ficaram abaixo de 1, e o fator de abrangência é tomado nos graus de liberdade truncados: nenhuma tabela tem um inteiro abaixo de 1. Faça mais leituras, que dão à repetibilidade mais graus de liberdade, e reexecute a calibração.`
    }
    case 'curve_fit_inconsistent': {
      const fit = gap.fit
      const chi = formatGroupedUpToDecimalPlaces(gap.chiSquared, 3) ?? ''
      const nu = gap.degreesOfFreedom
      return t`O ajuste “${fit}” não passa no teste qui-quadrado das incertezas declaradas (χ²obs = ${chi}, maior que ν = ${nu}): a curva não descreve os pontos dentro das suas incertezas, e o certificado não a imprime assim. Revise o grau do ajuste no método, ou as incertezas dos pontos, e reexecute a calibração.`
    }
  }
}

function dominantDistributionName(
  distribution: 'rectangular' | 'triangular' | 'uShaped',
): string {
  switch (distribution) {
    case 'rectangular':
      return t`retangular`
    case 'triangular':
      return t`triangular`
    case 'uShaped':
      return t`em U`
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

const refusalGapsSchema = certificateLayoutGapSchema.array()

export function certificateRefusalText(error: unknown): string | null {
  if (typeof error !== 'object' || error === null) return null
  const payload = Reflect.get(error, 'payload')
  if (typeof payload !== 'object' || payload === null) return null
  if (Reflect.get(payload, 'code') !== 'certificate_refused') return null
  const details = Reflect.get(payload, 'details')
  const gaps = refusalGapsSchema.safeParse(
    typeof details === 'object' && details !== null
      ? Reflect.get(details, 'gaps')
      : null,
  )
  return [
    t`O certificado não poderia declarar estes resultados com verdade, por isso a calibração não avançou.`,
    ...(gaps.success ? gaps.data.map(layoutGapText) : []),
  ].join(' ')
}
