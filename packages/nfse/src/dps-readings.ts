export const DPS_SIMPLES_RELEASE_FROM = "2026-12-24";

export const DPS_READING_SWITCHES = ["auto", "on", "off"] as const;
export type DpsReadingSwitch = (typeof DPS_READING_SWITCHES)[number];

export type DpsReadings = {
  simplesFields: boolean;
  emptyClassGroup: boolean;
};

export const DPS_READINGS_BEFORE_RELEASE: DpsReadings = {
  simplesFields: false,
  emptyClassGroup: false,
};

export function parseDpsReadingSwitch(
  value: string | null | undefined,
): DpsReadingSwitch {
  const normalized = (value ?? "").trim().toLowerCase();
  return DPS_READING_SWITCHES.find((option) => option === normalized) ?? "auto";
}

function brasiliaDay(instant: Date): string {
  return new Date(instant.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

function decide(setting: DpsReadingSwitch, automatic: boolean): boolean {
  if (setting === "on") return true;
  if (setting === "off") return false;
  return automatic;
}

export function resolveDpsReadings(input: {
  issuedAt: Date;
  simplesFields?: DpsReadingSwitch;
  emptyClassGroup?: DpsReadingSwitch;
}): DpsReadings {
  const simplesFields = decide(
    input.simplesFields ?? "auto",
    brasiliaDay(input.issuedAt) >= DPS_SIMPLES_RELEASE_FROM,
  );
  return {
    simplesFields,
    emptyClassGroup: decide(input.emptyClassGroup ?? "auto", simplesFields),
  };
}
