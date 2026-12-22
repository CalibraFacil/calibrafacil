import {
  unfitCompositionWeights,
  weightFitnessFigure,
} from "@calibra-facil/shared/oiml-r111";
import { unprocessable, type DomainError } from "../../../lib/domain-errors";

export function nominalBoundWeightRefusal(
  dataFields: unknown,
  data: unknown,
): DomainError | null {
  const unfit = unfitCompositionWeights(dataFields, data).filter(
    (weight) => weight.basis === "nominal_tolerance",
  );
  const [first] = unfit;
  if (first === undefined) return null;
  const weightClass = first.weightClass ?? "—";
  const uncertainty = weightFitnessFigure(first.uncertaintyAtTwoMg);
  const limit = weightFitnessFigure(first.limitMg);
  return unprocessable(
    "weight_unfit_for_nominal_bound",
    `O peso ${first.nominal} ${first.unit} (classe ${weightClass}) tem incerteza expandida ${uncertainty} mg para k = 2, acima de um terço do erro máximo admissível da classe (${limit} mg). Este método usa o peso no valor nominal com o erro máximo como limite, e esse limite não vale para ele: troque o peso, ou use um método que tome o valor do certificado com a incerteza.`,
    {
      details: {
        weights: unfit.map((weight) => ({
          table: weight.table,
          row: weight.row,
          column: weight.column,
          nominal: weight.nominal,
          unit: weight.unit,
          weightClass: weight.weightClass,
          uncertaintyAtTwoMg: weight.uncertaintyAtTwoMg,
          limitMg: weight.limitMg,
        })),
      },
    },
  );
}
