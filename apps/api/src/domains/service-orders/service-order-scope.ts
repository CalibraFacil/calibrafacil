import type { ResolvedUnitScope } from "../../lib/units";

export type ServiceOrderScope = Pick<
  ResolvedUnitScope,
  "selectedUnitScope" | "activeUnitId" | "accessibleUnitIds"
> & { organizationId: string };
