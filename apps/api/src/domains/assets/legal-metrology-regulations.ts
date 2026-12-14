import { db } from "@calibra-facil/db";
import { legalMetrologyRegulation } from "@calibra-facil/db/schema";

export async function listLegalMetrologyRegulations() {
  return db
    .select({
      id: legalMetrologyRegulation.id,
      category: legalMetrologyRegulation.category,
      kind: legalMetrologyRegulation.kind,
      valueMonths: legalMetrologyRegulation.valueMonths,
      byTechnology: legalMetrologyRegulation.byTechnology,
      anchor: legalMetrologyRegulation.anchor,
      operationalizedByDelegate:
        legalMetrologyRegulation.operationalizedByDelegate,
      regulationReference: legalMetrologyRegulation.regulationReference,
      provenance: legalMetrologyRegulation.provenance,
      note: legalMetrologyRegulation.note,
    })
    .from(legalMetrologyRegulation)
    .orderBy(legalMetrologyRegulation.category);
}
