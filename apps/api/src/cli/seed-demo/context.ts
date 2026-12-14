import type { SeedApi } from "./api";
import type { Rng } from "./prng";

export type SeedContext = {
  api: SeedApi;
  rng: Rng;
  now: Date;
  log: (message: string) => void;
};

export type SeedRefs = {
  unitId: number;
  assetTypeIds: Map<string, number>;
};
