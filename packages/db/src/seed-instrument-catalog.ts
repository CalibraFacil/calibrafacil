import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  buildCatalog,
  type ReadAct,
} from "@calibra-facil/instrument-catalog/build";
import {
  INMETRO_FIXTURE_DIR,
  readCachedActTexts,
  readCachedPages,
} from "@calibra-facil/instrument-catalog/fixtures";
import {
  parseResultPage,
  readActText,
  sealingPlansIn,
} from "@calibra-facil/instrument-catalog/pam";

import { systemDb } from "./db";
import {
  handRows,
  rowsOfBuilt,
  writeInstrumentCatalog,
  type CatalogDatabase,
} from "./instrument-catalog-store";

export type InstrumentCatalogSeedResult = {
  acts: number;
  outOfScope: number;
  actTextsRead: number;
  approvals: number;
  brands: number;
  models: number;
  handBrands: number;
  handModels: number;
  deleted: number;
  retired: number;
};

export function readCatalogFolder(folder: string): ReadAct[] {
  const acts: ReadAct[] = [];
  const seen = new Set<number>();
  for (const page of readCachedPages(folder)) {
    for (const listing of parseResultPage(page.html)) {
      if (seen.has(listing.seqAto)) continue;
      seen.add(listing.seqAto);
      acts.push({ list: page.list, listing });
    }
  }
  const texts = existsSync(join(folder, "acts"))
    ? readCachedActTexts(folder)
    : new Map<number, string>();
  return acts.map((act) => {
    const text = texts.get(act.listing.seqAto);
    return text
      ? { ...act, text: readActText(text), sealingPlans: sealingPlansIn(text) }
      : act;
  });
}

export async function seedInstrumentCatalog(
  options: {
    folder?: string;
    reconcile?: boolean;
    database?: CatalogDatabase;
  } = {},
): Promise<InstrumentCatalogSeedResult> {
  const acts = readCatalogFolder(options.folder ?? INMETRO_FIXTURE_DIR);
  const built = buildCatalog(acts);
  const fromActs = rowsOfBuilt(built, "inmetro");
  const hand = handRows();
  const reconciled = await writeInstrumentCatalog(
    {
      manufacturers: [...fromActs.manufacturers, ...hand.manufacturers],
      brands: [...fromActs.brands, ...hand.brands],
      models: [...fromActs.models, ...hand.models],
      built,
      reconcile: options.reconcile ?? false,
    },
    options.database ?? systemDb,
  );
  return {
    acts: built.counts.acts,
    outOfScope: built.counts.outOfScope,
    actTextsRead: acts.filter((act) => act.text).length,
    approvals: built.approvals.length,
    brands: built.brands.length,
    models: built.models.length,
    handBrands: hand.brands.length,
    handModels: hand.models.length,
    deleted: reconciled?.deleted ?? 0,
    retired: reconciled?.retired ?? 0,
  };
}

const invokedDirectly =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  process.argv[1].includes("seed-instrument-catalog");

if (invokedDirectly) {
  const args = process.argv.slice(2);
  const folder = args.find((arg) => !arg.startsWith("--"));
  seedInstrumentCatalog({
    ...(folder ? { folder } : {}),
    reconcile: args.includes("--reconcile"),
  })
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((error) => {
      console.error("Instrument catalog seed failed:", error);
      process.exit(1);
    });
}
