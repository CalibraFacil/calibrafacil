import { describe, expect, it } from 'vitest'

import { loadMathEngine } from '@calibra-facil/math-engine'
import {
  compileMethodDraft,
  productFormatToMethodDraft,
} from '@calibra-facil/method-definition'
import { massBalance } from '@calibra-facil/method-templates'

import { methodDiagnosticText } from '../runtime/method-diagnostic-messages'
import { draftToMethodSavePayload, methodDataToDraft } from './adapters'
import {
  declaredPhaseBlocks,
  parsePhaseBlockForm,
  phaseAssignmentOf,
  tablePhaseBlock,
  withPhaseAssignment,
  withReportedPhase,
  withTablePhaseBlock,
} from './phase-blocks'
import type { MethodDraft, MethodDraftInput, MethodRecordData } from './types'

const engine = await loadMathEngine()

const source = massBalance.localization.source

function templateDraft(): MethodDraft {
  const loaded: MethodRecordData = JSON.parse(
    JSON.stringify({
      name: source.name,
      dataFields: source.dataFields,
      formulas: source.formulas,
      measurementModels: source.measurementModels,
    }),
  )
  return methodDataToDraft(loaded)
}

function withoutBlocks(draft: MethodDraft): MethodDraft {
  return {
    ...draft,
    inputs: draft.inputs.map((input) => withTablePhaseBlock(input, null)),
    formulas: draft.formulas.map((formula) =>
      withPhaseAssignment(formula, null),
    ),
    measurementModels: draft.measurementModels.map((model) =>
      withPhaseAssignment(model, null),
    ),
  }
}

function compiled(draft: MethodDraft) {
  return compileMethodDraft(
    productFormatToMethodDraft({
      ...draftToMethodSavePayload(draft),
      id: 'balanca',
      version: 1,
      status: 'DRAFT',
    }),
    { engine },
  )
}

describe('the phase-block form', () => {
  const inputs = templateDraft().inputs

  it('takes a key and the name the technician reads', () => {
    expect(
      parsePhaseBlockForm(
        { key: ' leituras ', label: ' Leituras ' },
        inputs,
        null,
      ),
    ).toEqual({ ok: true, block: { key: 'leituras', label: 'Leituras' } })
  })

  it('refuses, in sentences, an empty key, a key that is not a name, a key another table declares, and an empty name', () => {
    const errors = (form: { key: string; label: string }) => {
      const parsed = parsePhaseBlockForm(form, inputs, null)
      return parsed.ok ? [] : parsed.errors
    }
    expect(errors({ key: '', label: 'Bloco' })).toEqual([
      'Dê uma chave ao bloco de fases.',
      'A chave do bloco começa com uma letra e tem só letras, números e sublinhado.',
    ])
    expect(errors({ key: '1bloco', label: 'Bloco' })).toEqual([
      'A chave do bloco começa com uma letra e tem só letras, números e sublinhado.',
    ])
    expect(errors({ key: 'indication', label: 'Indicação' })).toEqual([
      'Outra tabela já declara um bloco com esta chave; para juntar as duas tabelas no mesmo bloco, escolha-o na lista.',
    ])
    expect(errors({ key: 'novo', label: ' ' })).toEqual([
      'Dê ao bloco o nome que o técnico lê na execução.',
    ])
  })

  it('lets a table keep its own key when its name changes', () => {
    const indication = inputs.find(
      (input) => input.phaseBlockKey === 'indication',
    )
    expect(
      parsePhaseBlockForm(
        { key: 'indication', label: 'Indicação do ponto' },
        inputs,
        indication ? (tablePhaseBlock(indication)?.key ?? null) : null,
      ),
    ).toEqual({
      ok: true,
      block: { key: 'indication', label: 'Indicação do ponto' },
    })
  })
})

describe('the builder rebuilds the balance template’s phase blocks', () => {
  it('declares the three blocks the template declares', () => {
    expect(declaredPhaseBlocks(templateDraft().inputs)).toEqual([
      { key: 'indication', label: 'Indicação' },
      { key: 'repeatability', label: 'Repetibilidade' },
      { key: 'eccentricity', label: 'Excentricidade' },
    ])
  })

  it('from a method without blocks, the form functions give back the template’s method, fingerprint included', () => {
    const template = templateDraft()
    const bare = withoutBlocks(template)
    expect(declaredPhaseBlocks(bare.inputs)).toEqual([])

    const inputs = bare.inputs.reduce<MethodDraftInput[]>(
      (built, input, index) => {
        const original = tablePhaseBlock(template.inputs[index] ?? input)
        if (original === null) return [...built, input]
        const parsed = parsePhaseBlockForm(
          original,
          [...built, ...bare.inputs.slice(index)],
          null,
        )
        if (!parsed.ok) throw new Error(parsed.errors.join(' '))
        return [...built, withTablePhaseBlock(input, parsed.block)]
      },
      [],
    )
    const rebuilt: MethodDraft = {
      ...bare,
      inputs,
      formulas: bare.formulas.map((formula, index) =>
        withPhaseAssignment(
          formula,
          phaseAssignmentOf(template.formulas[index] ?? formula),
        ),
      ),
      measurementModels: bare.measurementModels.map((model, index) =>
        withPhaseAssignment(
          model,
          phaseAssignmentOf(template.measurementModels[index] ?? model),
        ),
      ),
    }

    expect(draftToMethodSavePayload(rebuilt)).toEqual(
      draftToMethodSavePayload(template),
    )
    const fromTemplate = compiled(template)
    const fromBuilder = compiled(rebuilt)
    if (!fromTemplate.ok || !fromBuilder.ok) {
      throw new Error('the balance does not compile')
    }
    expect(fromBuilder.method.methodFingerprint).toBe(
      fromTemplate.method.methodFingerprint,
    )
  })

  it('moving a model to the other phase while it reads this phase’s mean is refused, in a sentence', () => {
    const template = templateDraft()
    const moved: MethodDraft = {
      ...template,
      measurementModels: template.measurementModels.map((model) =>
        model.key === 'erro_indicacao_antes'
          ? withReportedPhase(model, 'after')
          : model,
      ),
    }
    const result = compiled(moved)
    expect(result.ok).toBe(false)
    const refusal = result.diagnostics.find(
      (diagnostic) => diagnostic.code === 'PHASE_READS_OTHER_PHASE',
    )
    if (!refusal) throw new Error('no phase refusal')
    expect(methodDiagnosticText(refusal, 'author')).toBe(
      '“erro_indicacao_antes” é calculado após o ajuste, mas lê “media_indicacao_antes”, registrado antes do ajuste: quando só uma fase é realizada, falta-lhe o valor.',
    )
  })

  it('a model left in a block no table declares any more is refused, in a sentence', () => {
    const template = templateDraft()
    const result = compiled({
      ...template,
      inputs: template.inputs.map((input) =>
        input.phaseBlockKey === 'indication'
          ? withTablePhaseBlock(input, null)
          : input,
      ),
    })
    const refusal = result.diagnostics.find(
      (diagnostic) => diagnostic.code === 'PHASE_BLOCK_UNDECLARED',
    )
    if (!refusal) throw new Error('no phase refusal')
    expect(methodDiagnosticText(refusal, 'author')).toContain(
      'que nenhuma tabela do método declara',
    )
  })
})
