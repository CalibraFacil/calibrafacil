import { afterEach, describe, expect, it } from 'vitest'

import type { CertificateRenderFailure } from '@calibra-facil/contracts/certificate-render-failure'
import { activateLocale } from '@calibra-facil/i18n/activate'
import { formatCalendarDate } from '@calibra-facil/shared/format'

import { catalogLoaders } from '@/app/i18n'
import { renderFailureText } from './render-failure-text'

afterEach(async () => {
  await activateLocale('pt-BR', [])
})

describe('renderFailureText', { timeout: 60_000 }, () => {
  it('renders a stored failure code in the reader’s language, with its date format', async () => {
    await activateLocale('en', catalogLoaders)
    const text = renderFailureText({
      code: 'signing_certificate_lapsed',
      lapse: 'certificate_expired',
      expiredOn: '2026-03-12',
      icpBrasil: true,
    })
    expect(text).toContain(formatCalendarDate('2026-03-12'))
    expect(text).not.toContain('12/03/2026')
    expect(text).not.toMatch(/certificado|assinatura/)
  })

  it('names each missing piece of the layout as its own sentence', () => {
    expect(
      renderFailureText({
        code: 'layout_incomplete',
        gaps: [
          { gap: 'missing_approver' },
          {
            gap: 'no_result_points',
            tableKey: 'points',
            tableLabel: 'Pontos de calibração',
          },
        ],
      }),
    ).toBe(
      'O certificado não pode ser montado. Devolva a calibração para correção. A calibração não tem aprovador, que o certificado identifica como quem o autoriza. Nenhum ponto de resultado foi encontrado na tabela “Pontos de calibração”.',
    )
  })

  it('names a table by its label and a point as the certificate labels it, never by key or row', () => {
    const text = renderFailureText({
      code: 'layout_incomplete',
      gaps: [
        {
          gap: 'expanded_uncertainty_not_k_times_uc',
          tableKey: 'pontos_rotacao',
          tableLabel: 'Pontos de calibração de rotação',
          row: 2,
          point: { value: '1500.0', unit: 'rpm' },
          phase: 'after',
          expandedUncertainty: '0.5',
          coverageFactorTimesCombined: '0.4',
        },
        {
          gap: 'result_role_uncomputed',
          role: 'expanded_uncertainty',
          tableKey: 'pontos_rotacao',
          tableLabel: 'Pontos de calibração de rotação',
          row: 4,
          point: null,
        },
        {
          gap: 'input_role_undeclared',
          role: 'position',
          tableKey: 'excentricidade',
          tableLabel: 'Excentricidade',
        },
      ],
    })
    expect(text).toContain(
      'No ponto 1500,0 rpm da tabela “Pontos de calibração de rotação”, após o ajuste',
    )
    expect(text).toContain(
      'para o ponto da linha 5 da tabela “Pontos de calibração de rotação”',
    )
    expect(text).toContain('tabela “Excentricidade”')
    expect(text).not.toContain('pontos_rotacao')
    expect(text).not.toContain('“excentricidade”')
  })

  it('says why a fixed coverage factor was refused: too few degrees of freedom, or below the normal factor', () => {
    const at = {
      tableKey: 'pontos',
      tableLabel: 'Pontos',
      row: 0,
      point: { value: '10', unit: 'V' },
      phase: null,
      coverageFactor: '2.00',
      probability: '0.9545',
    }
    const text = renderFailureText({
      code: 'layout_incomplete',
      gaps: [
        {
          gap: 'fixed_coverage_factor_too_small',
          ...at,
          basis: 'student_t',
          requiredCoverageFactor: '2.37',
          effectiveDegreesOfFreedom: '8',
        },
        {
          gap: 'fixed_coverage_factor_too_small',
          ...at,
          basis: 'normal',
          probability: '0.99',
          requiredCoverageFactor: '2.58',
          effectiveDegreesOfFreedom: '∞',
        },
      ],
    })
    expect(text).toContain('ν(eff) = 8 fica abaixo de 9')
    expect(text).toContain('o fator dessa probabilidade é 2,37')
    expect(text).toContain(
      'o fator de uma distribuição normal para essa probabilidade é 2,58',
    )
  })

  it('tells a signing failure by its cause, never by the exception text', () => {
    expect(
      renderFailureText({ code: 'signing_failed', cause: 'timestamp' }),
    ).toBe(
      'Não foi possível obter o carimbo do tempo da autoridade configurada. Tente emitir de novo quando ela voltar a responder.',
    )
    expect(renderFailureText({ code: 'render_stuck', minutes: 60 })).toBe(
      'A geração não foi concluída em 60 min e não havia trabalho de geração pendente na fila. Tente emitir de novo.',
    )
  })

  it('has a translated sentence for every code in every catalog language', async () => {
    const failures: CertificateRenderFailure[] = [
      { code: 'frozen_input_invalid' },
      { code: 'job_data_missing' },
      { code: 'layout_incomplete', gaps: [{ gap: 'invalid_dates' }] },
      { code: 'pdf_conversion_failed' },
      { code: 'storage_failed' },
      { code: 'signature_required', cause: 'no_active_certificate' },
      { code: 'timestamp_authority_refused' },
      { code: 'timestamp_authority_missing' },
      { code: 'signing_custody_key_missing' },
      { code: 'signing_failed', cause: 'credential_unreadable' },
      { code: 'render_abandoned' },
      { code: 'unexpected' },
    ]
    const portuguese = failures.map(renderFailureText)
    await activateLocale('en', catalogLoaders)
    const english = failures.map(renderFailureText)
    english.forEach((text, index) => {
      expect(text).not.toBe(portuguese[index])
    })
  })
})
