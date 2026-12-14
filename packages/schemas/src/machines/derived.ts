import { uiText } from "@calibra-facil/shared/ui-text";
import { CERTIFICATE_RELEASE_STATUSES } from "@calibra-facil/shared";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine, type Transition } from "../state-machine";

function moves<S extends string, C extends string>(
  from: readonly S[],
  command: C,
  to: readonly S[],
): Transition<S, C>[] {
  return from.flatMap((f) => to.map((t) => ({ from: f, command, to: t })));
}

export const PT_OVERALL_STATUSES = [
  "pending",
  "satisfactory",
  "questionable",
  "unsatisfactory",
] as const;
export type PtOverallStatus = (typeof PT_OVERALL_STATUSES)[number];

export const PT_OVERALL_STATUS = defineStatusVocabulary(PT_OVERALL_STATUSES, {
  pending: { label: uiText("Pendente"), tone: "neutral" },
  satisfactory: { label: uiText("Satisfatório"), tone: "ok" },
  questionable: { label: uiText("Questionável"), tone: "warning" },
  unsatisfactory: { label: uiText("Insatisfatório"), tone: "critical" },
});

const PT_RESULTS = ["satisfactory", "questionable", "unsatisfactory"] as const;

export const PT_OVERALL_MACHINE = defineStateMachine({
  name: "proficiency test",
  states: PT_OVERALL_STATUSES,
  commands: ["create", "record_results"],
  transitions: [
    { from: null, command: "create", to: "pending" },
    ...moves(PT_OVERALL_STATUSES, "record_results", PT_RESULTS),
  ],
});

export const SPC_STATUSES = [
  "insufficient_data",
  "in_control",
  "trending",
  "out_of_control",
] as const;
export type SpcStatus = (typeof SPC_STATUSES)[number];

export const SPC_STATUS = defineStatusVocabulary(SPC_STATUSES, {
  insufficient_data: { label: uiText("Dados insuficientes"), tone: "neutral" },
  in_control: { label: uiText("Sob controle"), tone: "ok" },
  trending: { label: uiText("Tendência"), tone: "warning" },
  out_of_control: { label: uiText("Fora de controle"), tone: "critical" },
});

export const SPC_MACHINE = defineStateMachine({
  name: "control chart",
  states: SPC_STATUSES,
  commands: ["create", "recompute"],
  transitions: [
    { from: null, command: "create", to: "insufficient_data" },
    ...moves(SPC_STATUSES, "recompute", SPC_STATUSES),
  ],
});

const POLICY_OUTCOMES = [
  "HELD_FOR_BILLING",
  "HELD_FOR_PAYMENT",
  "RELEASED",
] as const;

export const CERTIFICATE_RELEASE_MACHINE = defineStateMachine({
  name: "certificate release",
  states: CERTIFICATE_RELEASE_STATUSES,
  commands: ["create", "evaluate", "release_by_exception"],
  transitions: [
    ...CERTIFICATE_RELEASE_STATUSES.map((to) => ({
      from: null,
      command: "create" as const,
      to,
    })),
    ...moves(POLICY_OUTCOMES, "evaluate", POLICY_OUTCOMES),
    {
      from: "RELEASED_BY_EXCEPTION",
      command: "evaluate",
      to: "RELEASED_BY_EXCEPTION",
    },
    ...moves(CERTIFICATE_RELEASE_STATUSES, "release_by_exception", [
      "RELEASED_BY_EXCEPTION",
    ] as const),
  ],
});
