import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine, type Transition } from "../state-machine";

function everyPair<S extends string, C extends string>(
  states: readonly S[],
  command: C,
): Transition<S, C>[] {
  const rows: Transition<S, C>[] = [];
  for (const from of states) {
    for (const to of states) {
      if (from !== to) rows.push({ from, command, to });
    }
  }
  return rows;
}

function createdIn<S extends string>(
  states: readonly S[],
): Transition<S, "create">[] {
  return states.map((to) => ({ from: null, command: "create", to }));
}

export const ASSET_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "MAINTENANCE",
  "SCRAPPED",
] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_STATUS = defineStatusVocabulary(ASSET_STATUSES, {
  ACTIVE: { label: uiText("Ativo"), tone: "ok", glyph: "steady" },
  INACTIVE: { label: uiText("Inativo"), tone: "neutral", glyph: "open" },
  MAINTENANCE: {
    label: uiText("Em manutenção"),
    tone: "warning",
    glyph: "paused",
  },
  SCRAPPED: {
    label: uiText("Descartado"),
    tone: "critical",
    glyph: "canceled",
  },
});

export const ASSET_MACHINE = defineStateMachine({
  name: "asset",
  states: ASSET_STATUSES,
  commands: ["create", "set_status"],
  transitions: [
    ...createdIn(ASSET_STATUSES),
    ...everyPair(ASSET_STATUSES, "set_status"),
  ],
});

export const REFERENCE_STANDARD_STATUSES = [
  "ACTIVE",
  "INACTIVE",
  "OUT_OF_TOLERANCE",
  "SENT_FOR_CALIBRATION",
] as const;
export type ReferenceStandardStatus =
  (typeof REFERENCE_STANDARD_STATUSES)[number];

export const REFERENCE_STANDARD_STATUS = defineStatusVocabulary(
  REFERENCE_STANDARD_STATUSES,
  {
    ACTIVE: { label: uiText("Ativo"), tone: "ok", glyph: "steady" },
    INACTIVE: { label: uiText("Inativo"), tone: "neutral", glyph: "open" },
    OUT_OF_TOLERANCE: {
      label: uiText("Fora de tolerância"),
      tone: "critical",
      glyph: "failed",
    },
    SENT_FOR_CALIBRATION: {
      label: uiText("Em calibração"),
      tone: "warning",
      glyph: "waiting",
    },
  },
);

export const REFERENCE_STANDARD_MACHINE = defineStateMachine({
  name: "reference standard",
  states: REFERENCE_STANDARD_STATUSES,
  commands: ["create", "set_status", "renew", "retire"],
  transitions: [
    ...createdIn(REFERENCE_STANDARD_STATUSES),
    ...everyPair(REFERENCE_STANDARD_STATUSES, "set_status").filter(
      (row) =>
        !(
          row.to === "ACTIVE" &&
          (row.from === "OUT_OF_TOLERANCE" ||
            row.from === "SENT_FOR_CALIBRATION")
        ),
    ),
    { from: "OUT_OF_TOLERANCE", command: "renew", to: "ACTIVE" },
    { from: "SENT_FOR_CALIBRATION", command: "renew", to: "ACTIVE" },
    { from: "ACTIVE", command: "retire", to: "INACTIVE" },
    { from: "INACTIVE", command: "retire", to: "INACTIVE" },
    { from: "OUT_OF_TOLERANCE", command: "retire", to: "INACTIVE" },
    { from: "SENT_FOR_CALIBRATION", command: "retire", to: "INACTIVE" },
  ],
});

const MASS_PROFILE_STATUSES = ["ACTIVE", "INACTIVE"] as const;
export type MassProfileStatus = (typeof MASS_PROFILE_STATUSES)[number];

export const MASS_PROFILE_MACHINE = defineStateMachine({
  name: "mass composition profile",
  states: MASS_PROFILE_STATUSES,
  commands: ["create", "reactivate", "retire"],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: "INACTIVE", command: "reactivate", to: "ACTIVE" },
    { from: "ACTIVE", command: "reactivate", to: "ACTIVE" },
    { from: "ACTIVE", command: "retire", to: "INACTIVE" },
  ],
});
