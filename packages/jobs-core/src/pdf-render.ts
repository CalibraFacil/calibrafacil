import {
  gotenbergPaper,
  type PaperSize,
} from "@calibra-facil/shared/paper-size";
import {
  Client,
  defaults,
  types,
  type CustomTypesConfig,
  type QueryResult,
  type QueryResultRow,
} from "pg";
import { inOrganizationTransaction } from "./job-events.js";
import { type Env } from "./runtime-types.js";

export type DatabaseEnv = Pick<Env, "DATABASE_URL">;

export type SystemDatabaseEnv = Pick<
  Env,
  "DATABASE_URL" | "DATABASE_OWNER_URL" | "DATABASE_RLS_MODE"
>;

const DATE_OID = 1082;
const TIMESTAMP_WITHOUT_TIME_ZONE_OID = 1114;
const TIMESTAMP_WITH_TIME_ZONE_OID = 1184;

export const utcTimestampTypes: CustomTypesConfig = {
  getTypeParser: ((oid: number, format?: "text" | "binary") => {
    if (oid === DATE_OID && format !== "binary") {
      return (value: string) =>
        value === "infinity" || value === "-infinity"
          ? types.getTypeParser(DATE_OID)(value)
          : new Date(`${value}T00:00:00.000Z`);
    }
    if (oid === TIMESTAMP_WITHOUT_TIME_ZONE_OID && format !== "binary") {
      const parseWithZone = types.getTypeParser(TIMESTAMP_WITH_TIME_ZONE_OID);
      return (value: string) =>
        parseWithZone(
          value === "infinity" || value === "-infinity" ? value : `${value}+00`,
        );
    }
    return types.getTypeParser(oid, format);
  }) satisfies CustomTypesConfig["getTypeParser"],
};

defaults.parseInputDatesAsUTC = true;

export async function withDbClient<T>(
  env: DatabaseEnv,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({
    connectionString: env.DATABASE_URL,
    types: utcTimestampTypes,
  });
  await client.connect();
  try {
    return await operation(client);
  } finally {
    await client.end();
  }
}

export async function withSystemDbClient<T>(
  env: Pick<Env, "DATABASE_URL" | "DATABASE_OWNER_URL">,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  return withDbClient(
    { ...env, DATABASE_URL: env.DATABASE_OWNER_URL || env.DATABASE_URL },
    operation,
  );
}

export async function findOrganizationOnSystemPath(
  env: SystemDatabaseEnv,
  subject: string,
  lookupSql: string,
  values: unknown[],
): Promise<string | null> {
  return withSystemDbClient(env, async (client) => {
    const result = await client.query<{ organization_id: string }>(
      lookupSql,
      values,
    );
    const organizationId = result.rows[0]?.organization_id ?? null;
    if (
      organizationId === null &&
      env.DATABASE_RLS_MODE === "enforced" &&
      !env.DATABASE_OWNER_URL
    ) {
      throw new Error(
        `Cannot tell which laboratory ${subject} belongs to: DATABASE_RLS_MODE=enforced but DATABASE_OWNER_URL is not set, so the lookup ran as the application role. Set DATABASE_OWNER_URL on the worker.`,
      );
    }
    return organizationId;
  });
}

export async function findJobOrganization(
  env: Env,
  jobId: number,
): Promise<string | null> {
  return findOrganizationOnSystemPath(
    env,
    `job ${jobId}`,
    "select organization_id from calibration_job where id = $1 limit 1",
    [jobId],
  );
}

export function withOrgDbClient<T>(
  env: DatabaseEnv,
  organizationId: string,
  operation: (client: Client) => Promise<T>,
): Promise<T> {
  return withDbClient(env, (client) =>
    inOrganizationTransaction(client, organizationId, () => operation(client)),
  );
}

export interface OrgSession {
  readonly organizationId: string;
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[],
  ): Promise<QueryResult<R>>;
  transaction<T>(operation: (client: Client) => Promise<T>): Promise<T>;
}

export function withOrgSession<T>(
  env: DatabaseEnv,
  organizationId: string,
  operation: (session: OrgSession) => Promise<T>,
): Promise<T> {
  return withDbClient(env, (client) => {
    const transaction = <R>(run: (client: Client) => Promise<R>) =>
      inOrganizationTransaction(client, organizationId, () => run(client));
    return operation({
      organizationId,
      transaction,
      query: <R extends QueryResultRow = QueryResultRow>(
        text: string,
        values?: unknown[],
      ) => transaction((tx) => tx.query<R>(text, values)),
    });
  });
}

function requireGotenbergUrl(env: Env): string {
  if (!env.GOTENBERG_URL) {
    throw new Error("GOTENBERG_URL is required for HTML to PDF conversion.");
  }
  const raw = env.GOTENBERG_URL.trim().replace(/\/$/, "");
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

export async function gotenbergHtmlToPdf(
  env: Env,
  html: string,
  properties: Record<string, string>,
  extraFiles: Record<string, string> = {},
): Promise<Uint8Array> {
  const url = requireGotenbergUrl(env);
  const form = new FormData();
  form.append(
    "files",
    new Blob([`<!DOCTYPE html>${html}`], { type: "text/html" }),
    "index.html",
  );
  for (const [filename, content] of Object.entries(extraFiles)) {
    form.append("files", new Blob([content], { type: "text/html" }), filename);
  }
  for (const [key, value] of Object.entries(properties)) {
    form.set(key, value);
  }

  const headers: Record<string, string> = {};
  if (env.GOTENBERG_TOKEN) {
    headers["X-Gotenberg-Token"] = env.GOTENBERG_TOKEN;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(`${url}/forms/chromium/convert/html`, {
      method: "POST",
      body: form,
      headers,
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(
        `Falha na renderização do PDF — o serviço de conversão retornou ${response.status}. Tente novamente; se persistir, avise quem administra o servidor.`,
      );
    }
    return new Uint8Array(await response.arrayBuffer());
  } finally {
    clearTimeout(timeout);
  }
}

const A4_PAPER = { paperWidth: "8.27", paperHeight: "11.69" } as const;

const DOC_PAGE_FOOTER_HTML =
  '<!DOCTYPE html><html><head><meta charset="utf-8" /></head>' +
  '<body><div style="width:100%;font-size:9px;text-align:center;color:#666;">' +
  'Página <span class="pageNumber"></span> de <span class="totalPages"></span>' +
  "</div></body></html>";

export function resolvePdfRenderRequest(
  html: string,
  options: { headerHtml?: string; footerHtml?: string; paper?: PaperSize } = {},
): { properties: Record<string, string>; extraFiles: Record<string, string> } {
  if (html.includes('data-pdf-layout="certificate"')) {
    const extraFiles: Record<string, string> = {};
    if (options.headerHtml) extraFiles["header.html"] = options.headerHtml;
    if (options.footerHtml) extraFiles["footer.html"] = options.footerHtml;
    return {
      properties: { preferCssPageSize: "true", printBackground: "true" },
      extraFiles,
    };
  }

  if (html.includes('data-pdf-layout="full-page"')) {
    return {
      properties: {
        preferCssPageSize: "true",
        printBackground: "true",
        marginTop: "0",
        marginBottom: "0",
        marginLeft: "0",
        marginRight: "0",
      },
      extraFiles: {},
    };
  }

  return {
    properties: {
      ...(options.paper === "Letter" ? gotenbergPaper("Letter") : A4_PAPER),
      printBackground: "true",
      marginTop: "0.3937",
      marginBottom: "0.5906",
      marginLeft: "0.3937",
      marginRight: "0.3937",
    },
    extraFiles: { "footer.html": DOC_PAGE_FOOTER_HTML },
  };
}

export const PDF_A3B_STAGES = JSON.stringify([
  { op: "remediate", profile: "PDF/A-3b" },
]);

export type PdfRenderOptions = {
  headerHtml?: string;
  footerHtml?: string;
  paper?: PaperSize;
  archival?: "PDF/A-3b";
};

export function pdfRenderProperties(
  html: string,
  options: PdfRenderOptions = {},
): { properties: Record<string, string>; extraFiles: Record<string, string> } {
  const { properties, extraFiles } = resolvePdfRenderRequest(html, options);
  return {
    properties: options.archival
      ? { ...properties, stages: PDF_A3B_STAGES }
      : properties,
    extraFiles,
  };
}

export async function generatePdfFromHtml(
  env: Env,
  html: string,
  options: PdfRenderOptions = {},
): Promise<Uint8Array> {
  const { properties, extraFiles } = pdfRenderProperties(html, options);
  return gotenbergHtmlToPdf(env, html, properties, extraFiles);
}
