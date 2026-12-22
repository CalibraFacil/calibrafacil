import { UpdateMethodSchema } from "@calibra-facil/schemas";
import { listTemplates } from "@calibra-facil/method-templates";
import { describe, expect, it } from "vitest";

import { procedureCodeUpdate } from "./methods";

describe("the demo seed's procedure-code update", () => {
  const weighing = listTemplates().find(
    (template) => template.key === "weighing-instrument",
  );
  if (!weighing) throw new Error("weighing-instrument template");
  const definition = weighing.productDefinition;

  it("leaves the weighing method's fitted curve and pooled repeatabilities as stored, for it does not name them", () => {
    expect(definition.curveFits.length).toBeGreaterThan(0);
    const update = UpdateMethodSchema.parse(
      procedureCodeUpdate(
        {
          assetTypeId: 1,
          name: definition.name,
          description: definition.description ?? null,
          dataFields: definition.dataFields,
          variableBindings: definition.variableBindings,
          formulas: definition.formulas,
          measurementModels: definition.measurementModels,
          validations: definition.validations,
          uncertaintyParams: definition.uncertaintyParams,
        },
        "weighing-instrument",
        weighing,
      ),
    );
    expect("curveFits" in update).toBe(false);
    expect("pooledRepeatabilities" in update).toBe(false);
    expect(update.certificateContent?.procedureCode).toBeTruthy();
  });
});
