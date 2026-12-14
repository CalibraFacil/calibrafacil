import type {
  MetrologyRegime,
  RegulatedInterval,
} from "@calibra-facil/schemas";

export type AssetRegimeWriteInput = {
  metrologyRegime: MetrologyRegime | undefined;
  regulatedInterval: RegulatedInterval | null | undefined;
  current: {
    metrologyRegime: MetrologyRegime;
    regulatedInterval: RegulatedInterval | null;
  };
};

export type AssetRegimeWriteResult = {
  metrologyRegime: MetrologyRegime;
  regulatedInterval: RegulatedInterval | null;
};

export function resolveAssetRegimeWrite(
  input: AssetRegimeWriteInput,
): AssetRegimeWriteResult {
  const metrologyRegime: MetrologyRegime =
    input.metrologyRegime ?? input.current.metrologyRegime;

  const regulatedInterval: RegulatedInterval | null =
    metrologyRegime !== "LEGAL"
      ? null
      : input.regulatedInterval !== undefined
        ? input.regulatedInterval
        : input.current.regulatedInterval;

  return { metrologyRegime, regulatedInterval };
}
