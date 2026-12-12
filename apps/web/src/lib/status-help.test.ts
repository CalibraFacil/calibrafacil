/**
 * Ties every status-help sentence to its state machine, so a sentence that tells the reader the
 * wrong next step fails here (as the first CAPA "Verificação" sentence would have: it said the
 * effectiveness check was still pending, but `verify` only runs from IMPLEMENTATION).
 *
 * For each lifecycle, `STEPS` lists the phrases a sentence uses to name a next step and the move
 * each phrase claims (a command, a target state, or both). Three rules follow:
 *   1. every step a sentence names is a legal move from that state in the machine;
 *   2. every state with a way forward names at least one of its moves, except the moves listed in
 *      `UNSTATED` (exception paths such as cancel, edits that keep the state, system retries);
 *   3. a state no command leaves never says something is still pending.
 * The people a job sentence names are checked against the role definitions (`@calibra-facil/auth`).
 */
import {
  rolesAllowedTo,
  type CalibrationAction,
} from '@calibra-facil/auth/access'
import { deriveCertificateLifecycle } from '@calibra-facil/schemas/certificate-lifecycle'
import {
  JOB_COMMANDS,
  JOB_TRANSITIONS,
} from '@calibra-facil/schemas/job-transitions'
import {
  ASSET_MACHINE,
  CALIBRATION_REQUEST_MACHINE,
  CORRECTIVE_ACTION_MACHINE,
  METHOD_MACHINE,
  NON_CONFORMANCE_MACHINE,
  REFERENCE_STANDARD_MACHINE,
  SERVICE_ORDER_MACHINE,
  SERVICE_ORDER_QUOTE_MACHINE,
  VISIT_MACHINE,
} from '@calibra-facil/schemas/machines'
import {
  defineStateMachine,
  type Transition,
} from '@calibra-facil/schemas/state-machine'
import { describe, expect, it } from 'vitest'

import { STATUS_HELP } from './status-help'

type Move = { command?: string; to?: string }
type Step = readonly [RegExp, Move]

type Lifecycle = {
  sentences: Readonly<Record<string, string>>
  transitions: readonly Transition<string, string>[]
  steps: readonly Step[]
  /** Commands a sentence may leave out (named with the reason in the table below). */
  unstated: readonly string[]
}

const JOB_MACHINE = defineStateMachine({
  name: 'calibration job',
  states: [
    'DRAFT',
    'IN_PROGRESS',
    'REVIEW',
    'GENERATING_PDF',
    'RENDER_FAILED',
    'APPROVED',
    'REJECTED',
    'CANCELED',
    'SUPERSEDED',
  ],
  commands: JOB_COMMANDS,
  transitions: JOB_TRANSITIONS,
})

/**
 * The certificate lifecycle is derived from events, not a machine table; this is the table its
 * module comment draws (amendment, withdraw, reinstate), checked against the derivation below.
 */
const CERTIFICATE_TRANSITIONS: Transition<string, string>[] = [
  { from: null, command: 'issue', to: 'ISSUED' },
  { from: 'ISSUED', command: 'amend', to: 'SUPERSEDED' },
  { from: 'ISSUED', command: 'withdraw', to: 'WITHDRAWN' },
  { from: 'SUPERSEDED', command: 'withdraw', to: 'WITHDRAWN' },
  { from: 'WITHDRAWN', command: 'reinstate', to: 'ISSUED' },
  { from: 'WITHDRAWN', command: 'reinstate', to: 'SUPERSEDED' },
]

const LIFECYCLES: Record<keyof typeof STATUS_HELP, Lifecycle> = {
  job: {
    sentences: STATUS_HELP.job,
    transitions: JOB_MACHINE.transitions,
    steps: [
      [/\bmede\b/, { command: 'execute' }],
      [/envia para revisão/, { command: 'submit' }],
      [/\bassinar\b/, { command: 'approve' }],
      [/\bdevolve(r)?\b/, { command: 'reject' }],
      [/sendo gerado/, { command: 'complete_render' }],
      [/emite de novo/, { command: 'retry_render' }],
      [/por retificação/, { command: 'amend' }],
    ],
    // cancel: the exception path; edit/assign keep the status; a failed render and a reverted
    // approval are the system's own recoveries, not someone's next step.
    unstated: ['cancel', 'edit', 'assign', 'fail_render', 'revert_approval'],
  },
  serviceOrder: {
    sentences: STATUS_HELP.serviceOrder,
    transitions: SERVICE_ORDER_MACHINE.transitions,
    steps: [
      [/encaminha para avaliação/, { to: 'awaiting_tech_evaluation' }],
      [/\bavalia(r)?\b/, { command: 'evaluate' }],
      [/cliente aprovar/, { command: 'approve_quote' }],
      [/ou recusar/, { command: 'reject_quote' }],
      [/inicia o reparo/, { command: 'start_repair' }],
      [/segue para calibração/, { to: 'awaiting_calibration' }],
      [/para a revisão final/, { to: 'awaiting_final_review' }],
      [/volta ao cliente/, { to: 'ready_for_pickup' }],
      [/assume a calibração/, { to: 'calibration_in_progress' }],
      [/liberação para retirada/, { to: 'ready_for_pickup' }],
      [/\bentrega\b/, { command: 'deliver' }],
      [/encerrar a OS/, { command: 'close' }],
      [/reaberta/, { command: 'reopen' }],
    ],
    // set_status is the manual one-step change from almost every stage; send_quote and cancel are
    // possible from every open stage. The sentences name the main path.
    unstated: ['set_status', 'send_quote', 'cancel', 'finish_repair'],
  },
  serviceOrderQuote: {
    sentences: STATUS_HELP.serviceOrderQuote,
    transitions: SERVICE_ORDER_QUOTE_MACHINE.transitions,
    steps: [
      [/depois de enviado/, { command: 'send' }],
      [/cliente aprovar/, { command: 'approve' }],
      [/ou recusar/, { command: 'reject' }],
    ],
    unstated: ['edit'],
  },
  asset: {
    sentences: STATUS_HELP.asset,
    transitions: ASSET_MACHINE.transitions,
    steps: [
      [/volta(r)? a ativo/i, { to: 'ACTIVE' }],
      [/pode ser revertida/, { command: 'set_status' }],
    ],
    // A free classification (every status to every other): no state has a next step it must name;
    // rule 1 still checks the moves a sentence does name.
    unstated: ['set_status'],
  },
  referenceStandard: {
    sentences: STATUS_HELP.referenceStandard,
    transitions: REFERENCE_STANDARD_MACHINE.transitions,
    steps: [[/renovação do certificado/, { command: 'renew', to: 'ACTIVE' }]],
    unstated: ['set_status', 'retire'],
  },
  method: {
    sentences: STATUS_HELP.method,
    transitions: METHOD_MACHINE.transitions,
    steps: [
      [/segue para revisão técnica/, { command: 'request_approval' }],
      [/aguardando a revisão técnica/, { command: 'technical_review' }],
      [/aprovação da qualidade para publicar/, { command: 'publish' }],
    ],
    // return_to_draft is the exception path; archive/supersede end a published version.
    unstated: ['edit', 'return_to_draft', 'archive', 'supersede'],
  },
  calibrationRequest: {
    sentences: STATUS_HELP.calibrationRequest,
    transitions: CALIBRATION_REQUEST_MACHINE.transitions,
    steps: [
      [/aguardando a análise/, { command: 'review' }],
      [/\baprova\b/, { command: 'approve' }],
      [/\brecusa\b/, { command: 'reject' }],
      [/\bconverte\b/, { command: 'convert' }],
    ],
    unstated: ['edit'],
  },
  nonConformance: {
    sentences: STATUS_HELP.nonConformance,
    transitions: NON_CONFORMANCE_MACHINE.transitions,
    steps: [
      [/define a disposição/, { command: 'set_disposition' }],
      [/\bresolve\b/, { command: 'resolve' }],
    ],
    unstated: [],
  },
  correctiveAction: {
    sentences: STATUS_HELP.correctiveAction,
    transitions: CORRECTIVE_ACTION_MACHINE.transitions,
    steps: [
      [/investiga a causa/, { command: 'investigate' }],
      [/ação a implementar/, { command: 'implement' }],
      [/verifica-se a eficácia|verificação de eficácia/, { command: 'verify' }],
      [/não for eficaz, volta/, { command: 'verify', to: 'IMPLEMENTATION' }],
      [/\bencerrar\b/, { command: 'close' }],
    ],
    unstated: ['edit'],
  },
  certificate: {
    sentences: STATUS_HELP.certificate,
    transitions: CERTIFICATE_TRANSITIONS,
    steps: [[/restabelecido/, { command: 'reinstate' }]],
    // A certificate in force or superseded stays so unless someone withdraws or amends it.
    unstated: ['amend', 'withdraw'],
  },
  visit: {
    sentences: STATUS_HELP.visit,
    transitions: VISIT_MACHINE.transitions,
    steps: [
      [/confirma a data/, { command: 'confirm' }],
      [/conclui a visita/, { command: 'complete' }],
    ],
    // start and settle follow the visit's jobs; edit keeps the status; cancel is the exception.
    unstated: ['start', 'settle', 'edit', 'cancel'],
  },
}

function isLegal(lifecycle: Lifecycle, from: string, move: Move) {
  return lifecycle.transitions.some(
    (transition) =>
      transition.from === from &&
      (move.command === undefined || transition.command === move.command) &&
      (move.to === undefined || transition.to === move.to),
  )
}

function stepsIn(lifecycle: Lifecycle, sentence: string) {
  return lifecycle.steps.filter(([phrase]) => phrase.test(sentence))
}

/** Moves out of `from` to another state that a sentence is expected to name. */
function forwardMoves(lifecycle: Lifecycle, from: string) {
  return lifecycle.transitions.filter(
    (transition) =>
      transition.from === from &&
      transition.to !== from &&
      !lifecycle.unstated.includes(transition.command),
  )
}

const PENDING = /aguardando|\bfalta\b|em andamento|ainda não/

describe('STATUS_HELP against the state machines', () => {
  for (const [name, lifecycle] of Object.entries(LIFECYCLES)) {
    describe(name, () => {
      for (const [state, sentence] of Object.entries(lifecycle.sentences)) {
        it(`${state}: every step it names is legal from ${state}`, () => {
          for (const [phrase, move] of stepsIn(lifecycle, sentence)) {
            expect(
              isLegal(lifecycle, state, move),
              `"${sentence}" names ${phrase} (${JSON.stringify(move)}), which the machine does not allow from ${state}`,
            ).toBe(true)
          }
        })

        it(`${state}: names a next step when the machine has one`, () => {
          const moves = forwardMoves(lifecycle, state)
          if (moves.length === 0) return
          const named = stepsIn(lifecycle, sentence).some(([, move]) =>
            moves.some(
              (transition) =>
                (move.command === undefined ||
                  transition.command === move.command) &&
                (move.to === undefined || transition.to === move.to),
            ),
          )
          expect(
            named,
            `"${sentence}" names none of ${moves.map((m) => `${m.command}→${m.to}`).join(', ')}`,
          ).toBe(true)
        })
      }

      it('a state no command leaves never says something is pending', () => {
        for (const [state, sentence] of Object.entries(lifecycle.sentences)) {
          const leaves = lifecycle.transitions.some(
            (transition) =>
              transition.from === state && transition.to !== state,
          )
          if (!leaves) expect(sentence, state).not.toMatch(PENDING)
        }
      })

      it('has one sentence per state of the machine', () => {
        const states = new Set(
          lifecycle.transitions.flatMap((transition) => [
            transition.to,
            ...(transition.from === null ? [] : [transition.from]),
          ]),
        )
        expect(new Set(Object.keys(lifecycle.sentences))).toEqual(states)
      })
    })
  }
})

describe('the facts behind the regulated sentences', () => {
  it('CAPA: VERIFICATION is reached by an effective verify and only close leaves it', () => {
    expect(
      CORRECTIVE_ACTION_MACHINE.targetsOf('IMPLEMENTATION', 'verify'),
    ).toEqual(['VERIFICATION', 'IMPLEMENTATION'])
    expect(CORRECTIVE_ACTION_MACHINE.commandsFrom('VERIFICATION')).toEqual([
      'edit',
      'close',
    ])
    expect(STATUS_HELP.correctiveAction.VERIFICATION).toBe(
      'Eficácia verificada; falta encerrar a ação.',
    )
  })

  it('NC: under_review is reached by set_disposition, so the disposition exists', () => {
    expect(NON_CONFORMANCE_MACHINE.allowedFrom('set_disposition')).toContain(
      'open',
    )
    expect(
      NON_CONFORMANCE_MACHINE.targetsOf('open', 'set_disposition'),
    ).toEqual(['under_review'])
    expect(STATUS_HELP.nonConformance.under_review).toMatch(
      /^Disposição definida/,
    )
  })

  it('certificate: the table above is what the derivation does', () => {
    const at = '2026-01-01T00:00:00Z'
    const withdrawn = [
      { id: 1, event: 'ISSUED' as const, reason: null, occurredAt: at },
      { id: 2, event: 'WITHDRAWN' as const, reason: 'x', occurredAt: at },
    ]
    expect(deriveCertificateLifecycle(withdrawn, null).status).toBe('WITHDRAWN')
    const reinstated = [
      ...withdrawn,
      { id: 3, event: 'REINSTATED' as const, reason: null, occurredAt: at },
    ]
    expect(deriveCertificateLifecycle(reinstated, null).status).toBe('ISSUED')
    expect(deriveCertificateLifecycle(reinstated, 7).status).toBe('SUPERSEDED')
  })
})

describe('the people the job sentences name hold the permission', () => {
  /** A word a job sentence uses for a person, and the actions that person is said to take. */
  const PEOPLE: ReadonlyArray<
    readonly [RegExp, readonly CalibrationAction[], 'technician' | 'approver']
  > = [
    [
      /\btécnico (atribuído )?(mede|conclui|corrige)/,
      ['edit', 'submit'],
      'technician',
    ],
    [/\baprovador\b/, ['approve', 'reject'], 'approver'],
    [/\brevisor devolveu\b/, ['reject'], 'approver'],
  ]

  it('a technician can execute and submit but cannot approve or reject', () => {
    for (const action of ['edit', 'submit'] as const) {
      expect(rolesAllowedTo(action)).toContain('technician')
    }
    for (const action of ['approve', 'reject'] as const) {
      expect(rolesAllowedTo(action)).not.toContain('technician')
    }
  })

  for (const [state, sentence] of Object.entries(STATUS_HELP.job)) {
    it(`${state}: the person named can take the step named`, () => {
      for (const [word, actions, who] of PEOPLE) {
        if (!word.test(sentence)) continue
        for (const action of actions) {
          const allowed = rolesAllowedTo(action)
          if (who === 'technician') expect(allowed).toContain('technician')
          else {
            expect(allowed).toContain('admin')
            expect(allowed).not.toContain('technician')
          }
        }
      }
    })
  }
})
