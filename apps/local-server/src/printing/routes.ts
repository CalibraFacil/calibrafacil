import { randomUUID } from "node:crypto";

import {
  deletePrinterProfile,
  getDefaultPrinterProfile,
  getPrinterProfile,
  listPrinterProfiles,
  upsertPrinterProfile,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import { renderTestLabel } from "@calibra-facil/label-rendering";
import {
  PrinterProfileSchema,
  PrintLabelRequestSchema,
  PrintTestRequestSchema,
  SavePrinterProfileSchema,
  type PrinterProfile,
  type PrintResult,
} from "@calibra-facil/schemas";
import type { Hono } from "hono";

import { discoverPrinters } from "./discovery";
import { PrinterTransportError } from "./errors";
import { sendToPrinter } from "./transport-types";
import { errorMessage } from "@calibra-facil/shared/telemetry";
import { errorBody, invalidBody } from "../error-body";

function resolveProfile(
  database: LocalDatabase,
  target: { profileId?: string; profile?: PrinterProfile },
): PrinterProfile | null {
  if (target.profile) return target.profile;
  if (target.profileId) return getPrinterProfile(database, target.profileId);
  return getDefaultPrinterProfile(database);
}

async function printCommands(
  profile: PrinterProfile,
  commands: string,
): Promise<PrintResult> {
  try {
    const bytesSent = await sendToPrinter(profile, commands);
    return { success: true, bytesSent };
  } catch (error) {
    if (error instanceof PrinterTransportError) {
      return { success: false, error: error.message };
    }
    return {
      success: false,
      error: errorMessage(error),
    };
  }
}

export function registerPrinterRoutes(
  app: Hono,
  database: LocalDatabase,
): void {
  app.get("/api/printer/profiles", (c) => {
    return c.json({ profiles: listPrinterProfiles(database) });
  });

  app.get("/api/printer/discover", async (c) => {
    return c.json(await discoverPrinters());
  });

  app.post("/api/printer/profiles", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = SavePrinterProfileSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        invalidBody("Perfil de impressora inválido", parsed.error.issues),
        400,
      );
    }

    const profile = PrinterProfileSchema.parse({
      ...parsed.data,
      id: parsed.data.id ?? randomUUID(),
      isDefault: parsed.data.isDefault ?? false,
    });
    upsertPrinterProfile(database, profile);
    return c.json({ profile });
  });

  app.delete("/api/printer/profiles/:id", (c) => {
    deletePrinterProfile(database, c.req.param("id"));
    return c.json({ success: true });
  });

  app.post("/api/printer/print", async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    const parsed = PrintLabelRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(
        errorBody("invalid_request", "Requisição de impressão inválida"),
        400,
      );
    }
    if (!parsed.data.commands) {
      return c.json(
        errorBody(
          "unprocessable",
          "Comandos são obrigatórios. Gere a etiqueta antes de imprimir.",
        ),
        422,
      );
    }

    const profile = resolveProfile(database, parsed.data);
    if (!profile) {
      return c.json(
        errorBody("not_found", "Nenhuma impressora configurada."),
        404,
      );
    }

    return c.json(await printCommands(profile, parsed.data.commands));
  });

  app.post("/api/printer/test", async (c) => {
    const body: unknown = await c.req.json().catch(() => ({}));
    const parsed = PrintTestRequestSchema.safeParse(body);
    if (!parsed.success) {
      return c.json(errorBody("invalid_request", "Requisição inválida"), 400);
    }

    const profile = resolveProfile(database, parsed.data);
    if (!profile) {
      return c.json(
        errorBody("not_found", "Nenhuma impressora configurada."),
        404,
      );
    }

    return c.json(await printCommands(profile, renderTestLabel(profile)));
  });
}
