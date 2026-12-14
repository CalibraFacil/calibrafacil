import { z } from "zod";

export const ReferenceStandardKindSchema = z.enum([
  "mass_single",
  "mass_set",
  "thermohygrometer",
  "thermometer",
  "hygrometer",
  "barometer",
  "manometer",
  "dimensional",
  "electrical",
  "time_frequency",
  "volume",
  "force_torque",
  "rpm",
  "generic_scalar",
  "generic_multi_channel",
]);

export type ReferenceStandardKind = z.infer<typeof ReferenceStandardKindSchema>;
