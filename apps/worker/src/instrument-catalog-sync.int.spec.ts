import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createRoleDatabase } from "@calibra-facil/db/role-connection";
import {
  inmetroCatalogSyncRun,
  instrumentModel,
} from "@calibra-facil/db/schema";
import { seedInstrumentCatalog } from "@calibra-facil/db/seed-instrument-catalog";
import {
  INMETRO_FIXTURE_DIR,
  readCachedPages,
  readGoldenAct,
} from "@calibra-facil/instrument-catalog/fixtures";
import {
  INMETRO_LISTS,
  runInstrumentCatalogSync,
  type InstrumentCatalogSyncSettings,
} from "@calibra-facil/jobs-core/instrument-catalog-sync";
import { db, truncateAll } from "../test/integration/db";
import { ownerDatabaseUrl } from "../test/integration/application-role";

const SETTINGS: InstrumentCatalogSyncSettings = {
  enabled: true,
  pagesPerList: 2,
  pdfsPerRun: 5,
  pauseMs: 2000,
  userAgent: "test-reader",
};

const SCALE_PARAM = INMETRO_LISTS[0]?.param ?? "";
const scalePage =
  readCachedPages(INMETRO_FIXTURE_DIR).find((page) => page.list === "balanca")
    ?.html ?? "";
const NEW_SEQ = 9999;
const pageWithNewAct = scalePage
  .replaceAll("seq_ato=8894", `seq_ato=${NEW_SEQ}`)
  .replaceAll("PAM008894.pdf", `PAM00${NEW_SEQ}.pdf`)
  .replace(
    "Aprovar os modelos da família INPSC-XXXX-ID-12B 4.0, de instrumentos de pesagem não automáticos,classe de exatidão III, marca INOVE",
    "Aprovar os modelos da família VTX-xxx de instrumentos de pesagem não automáticos, classe de exatidão III, marca Mettler Toledo",
  );
const EMPTY_PAGE = "<html><body>Nenhum registro encontrado</body></html>";
const BLOCK_PAGE = "<html><title>Aplicação Bloqueada</title></html>";

function fakeInmetro(firstScalePage: string) {
  const requests: string[] = [];
  const encoder = new TextEncoder();
  return {
    requests,
    fetchBytes: async (url: string) => {
      requests.push(url);
      if (url.endsWith(".pdf")) return encoder.encode("pdf");
      const params = new URL(url).searchParams;
      const isScale = params.get("sel_tipo_instrumento_medida") === SCALE_PARAM;
      const page = params.get("vPagina");
      return encoder.encode(
        isScale && page === "1" ? firstScalePage : EMPTY_PAGE,
      );
    },
  };
}

const pauses: number[] = [];
const dependencies = (fetchBytes: (url: string) => Promise<Uint8Array>) => ({
  settings: SETTINGS,
  fetchBytes,
  pdfText: async () => readGoldenAct("portaria-424-2026.pdfjs.txt"),
  pause: async (ms: number) => {
    pauses.push(ms);
  },
  database: db,
});

const openRoleDatabases: Array<{ close: () => Promise<void> }> = [];

beforeEach(async () => {
  await truncateAll();
  pauses.length = 0;
  await seedInstrumentCatalog({ database: db });
});

afterEach(async () => {
  await Promise.all(openRoleDatabases.splice(0).map((open) => open.close()));
});

describe("weekly reading of Inmetro's model approvals", () => {
  it("reads nothing and records nothing while the flag is off", async () => {
    const inmetro = fakeInmetro(pageWithNewAct);
    const result = await runInstrumentCatalogSync({
      ...dependencies(inmetro.fetchBytes),
      settings: { ...SETTINGS, enabled: false },
    });
    expect(result.outcome).toBe("off");
    expect(inmetro.requests).toEqual([]);
    expect(await db.select().from(inmetroCatalogSyncRun)).toEqual([]);
  });

  it("keeps a new act, reads its PDF, and leaves its model pending for a reviewer", async () => {
    const inmetro = fakeInmetro(pageWithNewAct);
    const result = await runInstrumentCatalogSync(
      dependencies(inmetro.fetchBytes),
    );
    expect(result).toMatchObject({
      outcome: "ok",
      actsNew: 1,
      modelsNew: 1,
      pdfsRead: 1,
    });
    expect(inmetro.requests.filter((url) => url.endsWith(".pdf"))).toEqual([
      `http://sistema-sil.inmetro.gov.br/pam/PAM00${NEW_SEQ}.pdf`,
    ]);
    expect(pauses.every((ms) => ms === 2000)).toBe(true);
    expect(pauses).toHaveLength(inmetro.requests.length);
    const [model] = await db
      .select()
      .from(instrumentModel)
      .where(eq(instrumentModel.id, "m-mettlertoledo-vtxxxx"));
    expect(model).toMatchObject({
      review: "pending",
      source: "inmetro_sync",
      family: true,
    });
    expect(model?.defaultSpecs?.max).toEqual({
      from: 50000,
      to: 250000,
      unit: "kg",
    });
    const [run] = await db.select().from(inmetroCatalogSyncRun);
    expect(run).toMatchObject({ outcome: "ok", actsNew: 1, modelsNew: 1 });
    expect(run?.backfill?.[SCALE_PARAM]).toBe(-1);
  });

  it("never overrides a reviewer's decision and stops at known acts", async () => {
    const inmetro = fakeInmetro(pageWithNewAct);
    await runInstrumentCatalogSync(dependencies(inmetro.fetchBytes));
    await db
      .update(instrumentModel)
      .set({ review: "rejected" })
      .where(eq(instrumentModel.id, "m-mettlertoledo-vtxxxx"));
    await db.execute(
      sql`delete from instrument_model_approval where approval_id = ${`a-${NEW_SEQ}`}`,
    );
    await db.execute(
      sql`delete from inmetro_type_approval where seq_ato = ${NEW_SEQ}`,
    );
    const again = fakeInmetro(pageWithNewAct);
    const result = await runInstrumentCatalogSync(
      dependencies(again.fetchBytes),
    );
    expect(result.actsNew).toBe(1);
    const [model] = await db
      .select({ review: instrumentModel.review })
      .from(instrumentModel)
      .where(eq(instrumentModel.id, "m-mettlertoledo-vtxxxx"));
    expect(model?.review).toBe("rejected");

    const third = fakeInmetro(pageWithNewAct);
    const quiet = await runInstrumentCatalogSync(
      dependencies(third.fetchBytes),
    );
    expect(quiet).toMatchObject({ actsNew: 0, modelsNew: 0, pdfsRead: 0 });
    expect(third.requests).toHaveLength(INMETRO_LISTS.length);
  });

  it("stops at the block page, writes nothing and says so", async () => {
    const inmetro = fakeInmetro(BLOCK_PAGE);
    const result = await runInstrumentCatalogSync(
      dependencies(inmetro.fetchBytes),
    );
    expect(result.outcome).toBe("blocked");
    expect(inmetro.requests).toHaveLength(1);
    const pending = await db
      .select()
      .from(instrumentModel)
      .where(eq(instrumentModel.review, "pending"));
    expect(pending).toEqual([]);
    const [run] = await db.select().from(inmetroCatalogSyncRun);
    expect(run).toMatchObject({ outcome: "blocked", note: "block page" });
  });

  it("refuses every catalog write from the application role", async () => {
    const application = createRoleDatabase(ownerDatabaseUrl(), {
      role: "calibra_app",
      max: 1,
    });
    openRoleDatabases.push(application);
    const asApplication = await application.db.execute(
      sql`select count(*)::int as n from instrument_model`,
    );
    const asOwner = await db.execute(
      sql`select count(*)::int as n from instrument_model`,
    );
    expect(JSON.stringify(asApplication)).toBe(JSON.stringify(asOwner));
    expect(JSON.stringify(asOwner)).not.toContain('"n":0');
    for (const statement of [
      sql`update instrument_model set review = 'accepted'`,
      sql`delete from instrument_model_approval`,
      sql`insert into instrument_brand (id, name) values ('b-x', 'X')`,
      sql`insert into inmetro_catalog_sync_run (note) values ('x')`,
    ]) {
      await expect(application.db.execute(statement)).rejects.toThrow(
        /permission denied/,
      );
    }
  });
});
