import { electricalIndicationTemplate } from "./templates/electrical-indication";
import { forceIndicationTemplate } from "./templates/force-indication";
import { frequencyIndicationTemplate } from "./templates/frequency-indication";
import { humidityMagnusTemplate } from "./templates/humidity-magnus";
import { volumeGlasswareTemplate } from "./templates/volume-glassware";
import { weighingInstrumentTemplate } from "./templates/weighing-instrument";
import type { TemplateKey, TemplateModule } from "./types";

export const TEMPLATE_REGISTRY = {
  "force-indication": forceIndicationTemplate,
  "frequency-indication": frequencyIndicationTemplate,
  "electrical-indication": electricalIndicationTemplate,
  "volume-glassware": volumeGlasswareTemplate,
  "humidity-magnus": humidityMagnusTemplate,
  "weighing-instrument": weighingInstrumentTemplate,
} as const satisfies Record<TemplateKey, TemplateModule>;

export function listTemplates(): readonly TemplateModule[] {
  return Object.values(TEMPLATE_REGISTRY);
}
