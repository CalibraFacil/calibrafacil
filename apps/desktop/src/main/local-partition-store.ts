import { readFile } from "node:fs/promises";
import path from "node:path";

import { writeJsonFileAtomically } from "./atomic-json-file";
import {
  localDatabasePartitionSchema,
  type LocalDatabasePartition,
} from "@calibra-facil/contracts";
import { z } from "zod";

const rememberedPartitionSchema = z.object({
  partition: localDatabasePartitionSchema,
  authorizedAt: z.string(),
});

export type RememberedLocalPartition = z.infer<
  typeof rememberedPartitionSchema
>;

const storeDirectory = "settings";
const storeFileName = "local-partition.json";

export class LocalPartitionStore {
  private cached: RememberedLocalPartition | null = null;
  private loaded = false;
  private readonly filePath: string;

  constructor(userDataPath: string) {
    this.filePath = path.join(userDataPath, storeDirectory, storeFileName);
  }

  async load(): Promise<RememberedLocalPartition | null> {
    if (this.loaded) return this.cached;
    this.loaded = true;

    try {
      const parsed = rememberedPartitionSchema.safeParse(
        JSON.parse(await readFile(this.filePath, "utf8")),
      );
      this.cached = parsed.success ? parsed.data : null;
    } catch {
      this.cached = null;
    }

    return this.cached;
  }

  async remember(
    partition: LocalDatabasePartition,
    authorizedAt = new Date().toISOString(),
  ): Promise<RememberedLocalPartition> {
    const record = { partition, authorizedAt };
    this.cached = record;
    this.loaded = true;
    await this.persist(record);

    return record;
  }

  async forget(): Promise<void> {
    this.cached = null;
    this.loaded = true;
    await this.persist(null);
  }

  private async persist(record: RememberedLocalPartition | null) {
    await writeJsonFileAtomically(this.filePath, record);
  }
}
