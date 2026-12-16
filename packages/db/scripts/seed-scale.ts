import { parseArgs } from "node:util";
import postgres from "postgres";

type Sql = postgres.Sql;

type LabPlan = {
  lab: string;
  name: string;
  slug: string;
  customers: number;
  assets: number;
  jobs: number;
  serviceOrders: number;
  notifications: number;
  markLots: number;
  marksPerLot: number;
};

type Options = {
  template: string;
  seed: number;
  years: number;
  now: string;
  plans: LabPlan[];
};

const HELP = `Fills a laboratory with a large, realistic, deterministic data set for performance work.

  pnpm --filter @calibra-facil/db seed:scale [options]

The template laboratory (default demo-lab, filled by pnpm setup:dev) lends its methods,
services, standards, instruments and calibrated jobs; every generated record is a copy of
one of them with its own customer, instrument, dates, numbers and status. A second laboratory
is generated from the same templates so row-level security has another tenant to hide.

  --lab <id>               laboratory to fill (default demo-lab)
  --template <id>          laboratory whose records are copied (default demo-lab)
  --customers <n>          default 5000
  --assets <n>             default 50000
  --jobs <n>               calibration jobs over the period (default 200000)
  --service-orders <n>     default jobs / 10
  --notifications <n>      default jobs / 2
  --mark-lots <n>          default 100 (500 marks each)
  --years <n>              period covered, ending today (default 5)
  --now <yyyy-mm-dd>       the day the period ends (default today, UTC)
  --seed <n>               same seed and --now give the same data (default 1)
  --second-lab <id>        second tenant (default scale-lab-b, "none" to skip)
  --second-lab-share <f>   its size relative to the first (default 0.05)
  --allow-remote           allow a non-local DATABASE_URL

Connects with DATABASE_OWNER_URL (else DATABASE_URL) as the table owner; the role must be
allowed to set session_replication_role (a superuser, as in the docker-compose Postgres).`;

function parseOptions(): Options {
  const { values } = parseArgs({
    options: {
      lab: { type: "string", default: "demo-lab" },
      template: { type: "string", default: "demo-lab" },
      customers: { type: "string", default: "5000" },
      assets: { type: "string", default: "50000" },
      jobs: { type: "string", default: "200000" },
      "service-orders": { type: "string" },
      notifications: { type: "string" },
      "mark-lots": { type: "string", default: "100" },
      years: { type: "string", default: "5" },
      now: { type: "string" },
      seed: { type: "string", default: "1" },
      "second-lab": { type: "string", default: "scale-lab-b" },
      "second-lab-share": { type: "string", default: "0.05" },
      "allow-remote": { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) {
    console.log(HELP);
    process.exit(0);
  }
  const count = (name: string, raw: string | undefined, fallback: number) => {
    const value = raw === undefined ? fallback : Number(raw);
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`--${name} must be a non-negative integer`);
    }
    return value;
  };
  const jobs = count("jobs", values.jobs, 200_000);
  const first: LabPlan = {
    lab: values.lab,
    name: "Laboratório Modelo",
    slug: "laboratorio-demonstracao",
    customers: Math.max(1, count("customers", values.customers, 5000)),
    assets: Math.max(1, count("assets", values.assets, 50_000)),
    jobs,
    serviceOrders: count(
      "service-orders",
      values["service-orders"],
      Math.round(jobs / 10),
    ),
    notifications: count(
      "notifications",
      values.notifications,
      Math.round(jobs / 2),
    ),
    markLots: count("mark-lots", values["mark-lots"], 100),
    marksPerLot: 500,
  };
  const share = Number(values["second-lab-share"]);
  if (!(share > 0 && share <= 1)) {
    throw new Error("--second-lab-share must be in (0, 1]");
  }
  const plans = [first];
  const secondLab = values["second-lab"];
  if (secondLab !== "none") {
    if (secondLab === first.lab || secondLab === values.template) {
      throw new Error("--second-lab must differ from --lab and --template");
    }
    const scaled = (value: number) => Math.max(1, Math.round(value * share));
    plans.push({
      lab: secondLab,
      name: "Laboratório Vizinho",
      slug: secondLab,
      customers: scaled(first.customers),
      assets: scaled(first.assets),
      jobs: scaled(first.jobs),
      serviceOrders: scaled(first.serviceOrders),
      notifications: scaled(first.notifications),
      markLots: scaled(first.markLots),
      marksPerLot: first.marksPerLot,
    });
  }
  const now = values.now ?? new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(now)) throw new Error("--now is yyyy-mm-dd");
  const years = count("years", values.years, 5);
  if (years < 1) throw new Error("--years must be at least 1");
  return {
    template: values.template,
    seed: count("seed", values.seed, 1),
    years,
    now,
    plans,
  };
}

function connectionUrl(): string {
  const url = process.env.DATABASE_OWNER_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_OWNER_URL or DATABASE_URL must be set");
  const { hostname } = new URL(url);
  const local = ["localhost", "127.0.0.1", "::1", "postgres"].includes(
    hostname,
  );
  if (!local && !process.argv.includes("--allow-remote")) {
    throw new Error(
      `Refusing to generate data into ${hostname}: pass --allow-remote to override.`,
    );
  }
  return url;
}

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function ident(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`bad name ${name}`);
  return `"${name}"`;
}

const columnCache = new Map<string, string[]>();

async function columnsOf(sql: Sql, table: string): Promise<string[]> {
  const cached = columnCache.get(table);
  if (cached) return cached;
  const rows = await sql<{ column_name: string }[]>`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = ${table}
      and is_generated = 'NEVER' and column_name <> 'id'
    order by ordinal_position`;
  const names = rows.map((row) => row.column_name);
  if (names.length === 0) throw new Error(`table ${table} not found`);
  columnCache.set(table, names);
  return names;
}

async function insertSelect(
  sql: Sql,
  table: string,
  values: Record<string, string>,
  from: string,
  options: { copyRest?: boolean; suffix?: string } = {},
): Promise<number> {
  const columns = await columnsOf(sql, table);
  for (const key of Object.keys(values)) {
    if (!columns.includes(key)) throw new Error(`${table}.${key} not found`);
  }
  const chosen = options.copyRest
    ? columns
    : columns.filter((column) => column in values);
  const expressions = chosen.map(
    (column) => values[column] ?? `t.${ident(column)}`,
  );
  const result = await sql.unsafe(
    `insert into ${ident(table)} (${chosen.map(ident).join(", ")})
     select ${expressions.join(", ")} from ${from} ${options.suffix ?? ""}`,
  );
  return result.count;
}

type Journal = { sql: Sql; lab: string; done: Set<string> };

let journal: Journal | undefined;

async function openJournal(sql: Sql, lab: string): Promise<void> {
  const [row] = await sql<{ steps: unknown }[]>`
    select coalesce(nullif(metadata, '')::jsonb, '{}'::jsonb) -> 'scaleSeed' -> 'steps' as steps
    from organization where id = ${lab}`;
  const steps = Array.isArray(row?.steps) ? row.steps : [];
  journal = {
    sql,
    lab,
    done: new Set(steps.filter((value) => typeof value === "string")),
  };
}

async function step(
  label: string,
  work: () => Promise<number | void>,
): Promise<void> {
  const current = journal;
  if (current?.done.has(label)) {
    console.log(`  ${label}: done in an earlier run`);
    return;
  }
  const started = Date.now();
  const result = await work();
  const detail = typeof result === "number" ? ` ${result} rows` : "";
  console.log(
    `  ${label}:${detail} (${((Date.now() - started) / 1000).toFixed(1)}s)`,
  );
  if (!current) return;
  current.done.add(label);
  await current.sql`
    update organization
    set metadata = jsonb_set(
      coalesce(nullif(metadata, '')::jsonb, '{}'::jsonb),
      '{scaleSeed}',
      coalesce(nullif(metadata, '')::jsonb -> 'scaleSeed', '{}'::jsonb)
        || jsonb_build_object('steps', ${JSON.stringify([...current.done])}::text::jsonb)
    )::text
    where id = ${current.lab}`;
}

async function createHelpers(sql: Sql, seed: number): Promise<void> {
  const salt = literal(`scale-${seed}`);
  await sql.unsafe(`
    create or replace function pg_temp.rnd(i bigint, tag text) returns double precision
    language sql immutable as $$
      select ('x' || substr(md5(${salt} || ':' || tag || ':' || i), 1, 12))::bit(48)::bigint
        / 281474976710656.0
    $$`);
  await sql.unsafe(`
    create or replace function pg_temp.pick(i bigint, tag text, n bigint) returns bigint
    language sql immutable as $$
      select least(n, floor(pg_temp.rnd(i, tag) * n)::bigint + 1)
    $$`);
  await sql.unsafe(`
    create or replace function pg_temp.uid(i bigint, tag text) returns text
    language sql immutable as $$
      select md5(${salt} || ':uid:' || tag || ':' || i)::uuid::text
    $$`);
  await sql.unsafe(`
    create or replace function pg_temp.cnpj(base bigint) returns text
    language plpgsql immutable as $$
    declare
      digits text := lpad((base % 100000000)::text, 8, '0') || '0001';
      w1 int[] := '{5,4,3,2,9,8,7,6,5,4,3,2}';
      w2 int[] := '{6,5,4,3,2,9,8,7,6,5,4,3,2}';
      total int := 0;
      check_digit int;
    begin
      for k in 1..12 loop total := total + substr(digits, k, 1)::int * w1[k]; end loop;
      check_digit := case when total % 11 < 2 then 0 else 11 - total % 11 end;
      digits := digits || check_digit;
      total := 0;
      for k in 1..13 loop total := total + substr(digits, k, 1)::int * w2[k]; end loop;
      check_digit := case when total % 11 < 2 then 0 else 11 - total % 11 end;
      return digits || check_digit;
    end
    $$`);
  await sql.unsafe(`
    create or replace function pg_temp.word(i bigint, tag text, words text[]) returns text
    language sql immutable as $$
      select words[pg_temp.pick(i, tag, cardinality(words))]
    $$`);
}

const CITIES: [string, string, string][] = [
  ["São Paulo", "BR-SP", "01"],
  ["Campinas", "BR-SP", "13"],
  ["Sorocaba", "BR-SP", "18"],
  ["Curitiba", "BR-PR", "80"],
  ["Londrina", "BR-PR", "86"],
  ["Ponta Grossa", "BR-PR", "84"],
  ["Joinville", "BR-SC", "89"],
  ["Blumenau", "BR-SC", "89"],
  ["Porto Alegre", "BR-RS", "90"],
  ["Caxias do Sul", "BR-RS", "95"],
  ["Belo Horizonte", "BR-MG", "30"],
  ["Uberlândia", "BR-MG", "38"],
  ["Rio de Janeiro", "BR-RJ", "20"],
  ["Goiânia", "BR-GO", "74"],
  ["Recife", "BR-PE", "50"],
  ["Salvador", "BR-BA", "40"],
  ["Manaus", "BR-AM", "69"],
  ["Cuiabá", "BR-MT", "78"],
];

function textArray(values: string[]): string {
  return `array[${values.map(literal).join(", ")}]::text[]`;
}

const NAME_KINDS = textArray([
  "Metalúrgica",
  "Indústria",
  "Laboratório",
  "Cooperativa",
  "Hospital",
  "Farmacêutica",
  "Alimentos",
  "Transportes",
  "Agroindustrial",
  "Química",
  "Siderúrgica",
  "Plásticos",
  "Cerâmica",
  "Têxtil",
  "Frigorífico",
  "Usina",
  "Distribuidora",
  "Construtora",
]);
const NAME_CORES = textArray([
  "Horizonte",
  "Planalto",
  "Serra",
  "Vale",
  "Atlântico",
  "Pampa",
  "Aurora",
  "Cruzeiro",
  "Estrela",
  "Ipê",
  "Araucária",
  "Guarani",
  "Tupã",
  "Itaipu",
  "Coxilha",
  "Litoral",
  "Iguaçu",
  "Sereno",
  "Jacarandá",
  "Bandeirantes",
  "Paineira",
  "Carijó",
]);
const NAME_TAILS = textArray([
  "Azul",
  "do Sul",
  "Verde",
  "do Norte",
  "Real",
  "Nova",
  "Central",
  "Unida",
  "Brasil",
  "Paulista",
  "Mineira",
  "Gaúcha",
]);
const NAME_LEGAL = textArray(["Ltda", "S.A.", "Ltda", "Ltda", "EIRELI", "ME"]);
const STREETS = textArray([
  "Rua das Indústrias",
  "Avenida Brasil",
  "Rodovia BR-116",
  "Rua XV de Novembro",
  "Avenida Paraná",
  "Rua Sete de Setembro",
  "Avenida das Nações",
  "Rua Marechal Deodoro",
  "Rua do Comércio",
  "Avenida Getúlio Vargas",
]);
const PEOPLE = textArray([
  "Ana",
  "Bruno",
  "Carla",
  "Diego",
  "Elisa",
  "Fábio",
  "Gabriela",
  "Henrique",
  "Isabela",
  "João",
  "Karina",
  "Lucas",
  "Mariana",
  "Nelson",
  "Olívia",
  "Paulo",
  "Renata",
  "Sérgio",
  "Tatiane",
  "Vinícius",
]);
const SURNAMES = textArray([
  "Silva",
  "Souza",
  "Oliveira",
  "Pereira",
  "Lima",
  "Carvalho",
  "Ferreira",
  "Rodrigues",
  "Almeida",
  "Costa",
  "Gomes",
  "Martins",
  "Rocha",
  "Ribeiro",
]);

type LabContext = {
  plan: LabPlan;
  index: number;
  unitId: number;
  owner: string;
  technician: string;
  reviewer: string;
  cloned: boolean;
};

async function ensureLab(
  sql: Sql,
  plan: LabPlan,
  index: number,
  template: string,
): Promise<LabContext> {
  const cloned = plan.lab !== template;
  const prefix = cloned ? `${plan.lab}-` : "demo-";
  const people = [
    { id: `${prefix}admin`, role: "owner", name: "Administração" },
    { id: `${prefix}reviewer`, role: "admin", name: "Revisão" },
    { id: `${prefix}technician`, role: "technician", name: "Técnica" },
  ];
  if (cloned) {
    await sql`
      insert into organization (id, name, slug, created_at, status, country, currency, time_zone)
      values (${plan.lab}, ${plan.name}, ${plan.slug}, now(), 'ACTIVE', 'BR', 'BRL', 'America/Sao_Paulo')
      on conflict (id) do nothing`;
    for (const person of people) {
      await sql`
        insert into "user" (id, name, email, email_verified)
        values (${person.id}, ${`${person.name} ${plan.name}`}, ${`${person.id}@scale.test`}, true)
        on conflict (id) do nothing`;
      await sql`
        insert into member (id, organization_id, user_id, role, created_at)
        values (${`member-${plan.lab}-${person.id}`}, ${plan.lab}, ${person.id}, ${person.role}, now())
        on conflict do nothing`;
    }
    const units = await sql<{ id: number }[]>`
      select id from organization_unit where organization_id = ${plan.lab} and is_default`;
    if (units.length === 0) {
      await sql`
        insert into organization_unit (organization_id, name, slug, status, is_default, created_by)
        values (${plan.lab}, 'Matriz', 'matriz', 'ACTIVE', true, ${people[0].id})`;
    }
  }
  const [unit] = await sql<{ id: number }[]>`
    select id from organization_unit where organization_id = ${plan.lab} and is_default limit 1`;
  if (!unit) {
    throw new Error(
      `Laboratory ${plan.lab} has no default unit: run pnpm setup:dev first.`,
    );
  }
  return {
    plan,
    index,
    unitId: unit.id,
    owner: people[0].id,
    reviewer: people[1].id,
    technician: people[2].id,
    cloned,
  };
}

const TEMPLATE_TABLES = {
  calibration_job: "organization_id",
  asset: "lab_organization_id",
  issued_certificate_snapshot: "organization_id",
  certificate_input: "organization_id",
  service_order: "organization_id",
  service_order_quote_item: "organization_id",
} as const;

type TemplateTable = keyof typeof TEMPLATE_TABLES;

async function templateBounds(
  sql: Sql,
  template: string,
): Promise<Record<TemplateTable, number>> {
  const [row] = await sql<{ bounds: unknown }[]>`
    select coalesce(nullif(metadata, '')::jsonb, '{}'::jsonb) -> 'scaleSeed' -> 'templateMaxIds' as bounds
    from organization where id = ${template}`;
  const stored = row?.bounds;
  const bounds: Record<TemplateTable, number> = {
    calibration_job: 0,
    asset: 0,
    issued_certificate_snapshot: 0,
    certificate_input: 0,
    service_order: 0,
    service_order_quote_item: 0,
  };
  const tables = Object.keys(bounds).filter(
    (name): name is TemplateTable => name in TEMPLATE_TABLES,
  );
  if (typeof stored === "object" && stored !== null) {
    for (const table of tables) {
      const value: unknown = Reflect.get(stored, table);
      if (typeof value === "number") bounds[table] = value;
    }
    return bounds;
  }
  for (const table of tables) {
    const [max] = await sql.unsafe<{ id: number | null }[]>(
      `select max(id)::int as id from ${ident(table)} where ${ident(TEMPLATE_TABLES[table])} = ${literal(template)}`,
    );
    bounds[table] = max?.id ?? 0;
  }
  await sql`
    update organization
    set metadata = jsonb_set(
      coalesce(nullif(metadata, '')::jsonb, '{}'::jsonb),
      '{scaleSeed}',
      coalesce(nullif(metadata, '')::jsonb -> 'scaleSeed', '{}'::jsonb)
        || jsonb_build_object('templateMaxIds', ${JSON.stringify(bounds)}::text::jsonb)
    )::text
    where id = ${template}`;
  return bounds;
}

async function prepareTemplates(sql: Sql, template: string): Promise<void> {
  const bounds = await templateBounds(sql, template);
  await sql.unsafe(`
    create temp table tmpl_job on commit preserve rows as
    select j.*, row_number() over (partition by j.asset_id order by j.id) as k,
           count(*) over (partition by j.asset_id) as n
    from calibration_job j
    where j.organization_id = ${literal(template)} and j.status = 'APPROVED'
      and j.results is not null and j.id <= ${bounds.calibration_job}`);
  await sql.unsafe(`
    create temp table tmpl_asset on commit preserve rows as
    select a.*, row_number() over (order by a.id) as k
    from asset a
    where a.lab_organization_id = ${literal(template)} and a.id <= ${bounds.asset}
      and exists (select 1 from tmpl_job j where j.asset_id = a.id)`);
  await sql.unsafe(`
    create temp table tmpl_cert on commit preserve rows as
    select s.*, row_number() over (order by s.id) as k from issued_certificate_snapshot s
    where s.organization_id = ${literal(template)} and s.id <= ${bounds.issued_certificate_snapshot}`);
  await sql.unsafe(`
    create temp table tmpl_input on commit preserve rows as
    select i.*, row_number() over (order by i.id) as k from certificate_input i
    where i.organization_id = ${literal(template)} and i.id <= ${bounds.certificate_input}`);
  await sql.unsafe(`
    create temp table tmpl_so on commit preserve rows as
    select s.*, row_number() over (order by s.id) as k from service_order s
    where s.organization_id = ${literal(template)} and s.id <= ${bounds.service_order}`);
  await sql.unsafe(`
    create temp table tmpl_quote_item on commit preserve rows as
    select q.*, row_number() over (order by q.id) as k from service_order_quote_item q
    where q.organization_id = ${literal(template)} and q.id <= ${bounds.service_order_quote_item}`);
  const [counts] = await sql<
    {
      assets: number;
      jobs: number;
      certs: number;
      inputs: number;
      orders: number;
    }[]
  >`
    select (select count(*)::int from tmpl_asset) as assets,
           (select count(*)::int from tmpl_job) as jobs,
           (select count(*)::int from tmpl_cert) as certs,
           (select count(*)::int from tmpl_input) as inputs,
           (select count(*)::int from tmpl_so) as orders`;
  if (
    !counts ||
    counts.assets === 0 ||
    counts.certs === 0 ||
    counts.inputs === 0 ||
    counts.orders === 0
  ) {
    throw new Error(
      `Template laboratory ${template} has no calibrated instruments, certificates or service orders: run pnpm setup:dev (with the demo data) first.`,
    );
  }
  console.log(
    `Templates from ${template}: ${counts.assets} instruments, ${counts.jobs} approved jobs, ${counts.certs} certificates, ${counts.orders} service orders`,
  );
}

async function cloneCatalog(
  sql: Sql,
  ctx: LabContext,
  template: string,
): Promise<void> {
  const lab = literal(ctx.plan.lab);
  const tag = `catalog-${ctx.plan.lab}`;
  await sql.unsafe(`
    create temp table map_method (old_id int, new_id int) on commit preserve rows;
    create temp table map_service (old_id int, new_id int) on commit preserve rows;
    create temp table map_standard (old_id int, new_id int) on commit preserve rows`);
  if (!ctx.cloned) {
    await sql.unsafe(`
      insert into map_method select id, id from calibration_method where organization_id = ${lab};
      insert into map_service select id, id from service where organization_id = ${lab};
      insert into map_standard select id, id from reference_standard where organization_id = ${lab}`);
    return;
  }
  const source = literal(template);
  await step("catalog methods", () =>
    insertSelect(
      sql,
      "calibration_method",
      {
        public_id: `pg_temp.uid(t.id, ${literal(`${tag}-method`)})`,
        organization_id: lab,
        parent_id: "null",
        created_by: literal(ctx.owner),
        published_by: `case when t.published_by is null then null else ${literal(ctx.owner)} end`,
        approved_by: `case when t.approved_by is null then null else ${literal(ctx.owner)} end`,
        technical_reviewed_by: `case when t.technical_reviewed_by is null then null else ${literal(ctx.reviewer)} end`,
      },
      `calibration_method t where t.organization_id = ${source} order by t.id`,
      { copyRest: true },
    ),
  );
  await sql.unsafe(`
    insert into map_method
    select t.id, n.id from calibration_method t
    join calibration_method n on n.public_id = pg_temp.uid(t.id, ${literal(`${tag}-method`)})
    where t.organization_id = ${source}`);
  await step("catalog services", () =>
    insertSelect(
      sql,
      "service",
      {
        public_id: `pg_temp.uid(t.id, ${literal(`${tag}-service`)})`,
        organization_id: lab,
        unit_id: String(ctx.unitId),
        method_id:
          "(select m.new_id from map_method m where m.old_id = t.method_id)",
      },
      `service t where t.organization_id = ${source} order by t.id`,
      { copyRest: true },
    ),
  );
  await sql.unsafe(`
    insert into map_service
    select t.id, n.id from service t
    join service n on n.public_id = pg_temp.uid(t.id, ${literal(`${tag}-service`)})
    where t.organization_id = ${source}`);
  const standardColumns = await columnsOf(sql, "reference_standard");
  const standardValues: Record<string, string> = {
    public_id: `pg_temp.uid(t.id, ${literal(`${tag}-standard`)})`,
    organization_id: lab,
  };
  if (standardColumns.includes("unit_id")) {
    standardValues.unit_id = String(ctx.unitId);
  }
  for (const column of ["created_by", "updated_by"]) {
    if (standardColumns.includes(column)) {
      standardValues[column] = literal(ctx.owner);
    }
  }
  await step("catalog standards", () =>
    insertSelect(
      sql,
      "reference_standard",
      standardValues,
      `reference_standard t where t.organization_id = ${source} order by t.id`,
      { copyRest: true },
    ),
  );
  await sql.unsafe(`
    insert into map_standard
    select t.id, n.id from reference_standard t
    join reference_standard n on n.public_id = pg_temp.uid(t.id, ${literal(`${tag}-standard`)})
    where t.organization_id = ${source}`);
}

async function generateCustomers(
  sql: Sql,
  ctx: LabContext,
  now: string,
): Promise<void> {
  const { plan } = ctx;
  const lab = literal(plan.lab);
  const tag = (name: string) => literal(`${plan.lab}-customer-${name}`);
  const cities = `(values ${CITIES.map(
    ([city, state, cep], index) =>
      `(${index + 1}, ${literal(city)}, ${literal(state)}, ${literal(cep)})`,
  ).join(", ")}) as city(k, name, state, cep)`;
  await step("customers", () =>
    insertSelect(
      sql,
      "customer",
      {
        public_id: `pg_temp.uid(g.i, ${tag("id")})`,
        name: `pg_temp.word(g.i, ${tag("kind")}, ${NAME_KINDS}) || ' ' || pg_temp.word(g.i, ${tag("core")}, ${NAME_CORES}) || ' ' || pg_temp.word(g.i, ${tag("tail")}, ${NAME_TAILS}) || ' ' || pg_temp.word(g.i, ${tag("legal")}, ${NAME_LEGAL})`,
        trade_name: `pg_temp.word(g.i, ${tag("core")}, ${NAME_CORES}) || ' ' || pg_temp.word(g.i, ${tag("tail")}, ${NAME_TAILS})`,
        country: "'BR'",
        email: `'metrologia' || g.i || '@cliente' || g.i || '.example'`,
        phone: `'(' || (11 + (g.i % 80)) || ') 3' || lpad(((g.i * 7919) % 10000000)::text, 7, '0')`,
        address: `jsonb_build_object('street', pg_temp.word(g.i, ${tag("street")}, ${STREETS}), 'number', (1 + (g.i * 37) % 4000)::text, 'locality', 'Distrito Industrial', 'city', city.name, 'subdivision', city.state, 'country', 'BR', 'postalCode', city.cep || lpad(((g.i * 131) % 1000)::text, 3, '0') || '-' || lpad((g.i % 1000)::text, 3, '0'))`,
        lab_organization_id: lab,
        party_kind: "'company'",
        tax_treatment: "'auto'",
        created_at: `(${literal(now)}::date - (floor(pg_temp.rnd(g.i, ${tag("created")}) * 1800))::int)::timestamp`,
        updated_at: "now()",
      },
      `generate_series(1, ${plan.customers}) g(i)
       join ${cities} on city.k = pg_temp.pick(g.i, ${tag("city")}, ${CITIES.length})
       order by g.i`,
    ),
  );
  await sql.unsafe(`
    create temp table scale_customer on commit preserve rows as
    select g.i as seq, c.id from generate_series(1, ${plan.customers}) g(i)
    join customer c on c.public_id = pg_temp.uid(g.i, ${tag("id")});
    create unique index on scale_customer (seq)`);
  await step("customer identifiers", () =>
    insertSelect(
      sql,
      "party_identifier",
      {
        organization_id: lab,
        owner_kind: "'customer'",
        customer_id: "s.id",
        scheme: "'BR_CNPJ'",
        value: `pg_temp.cnpj(${(ctx.index + 1) * 10_000_000} + s.seq * 7)`,
        display: `regexp_replace(pg_temp.cnpj(${(ctx.index + 1) * 10_000_000} + s.seq * 7), '^(\\d{2})(\\d{3})(\\d{3})(\\d{4})(\\d{2})$', '\\1.\\2.\\3/\\4-\\5')`,
        issuing_country: "'BR'",
        is_primary: "true",
        validation_state: "'valid'",
        created_by: literal(ctx.owner),
      },
      "scale_customer s order by s.seq",
    ),
  );
  await step("customer contacts", () =>
    insertSelect(
      sql,
      "customer_contact",
      {
        public_id: `pg_temp.uid(s.seq, ${tag("contact")})`,
        organization_id: lab,
        customer_id: "s.id",
        name: `pg_temp.word(s.seq, ${tag("first")}, ${PEOPLE}) || ' ' || pg_temp.word(s.seq, ${tag("last")}, ${SURNAMES})`,
        email: `'contato' || s.seq || '@cliente' || s.seq || '.example'`,
        is_primary: "true",
        created_by: literal(ctx.owner),
      },
      "scale_customer s order by s.seq",
    ),
  );
}

function dayOffset(now: string, days: string): string {
  return `(${literal(now)}::date + (${days})::int)`;
}

async function generateAssets(
  sql: Sql,
  ctx: LabContext,
  now: string,
): Promise<void> {
  const { plan } = ctx;
  const lab = literal(plan.lab);
  const tag = (name: string) => literal(`${plan.lab}-asset-${name}`);
  const next = dayOffset(
    now,
    `-180 + floor(pg_temp.rnd(g.i, ${tag("due")}) * 545)`,
  );
  await step("instruments", () =>
    insertSelect(
      sql,
      "asset",
      {
        public_id: `pg_temp.uid(g.i, ${tag("id")})`,
        unit_id: String(ctx.unitId),
        customer_id: "c.id",
        lab_organization_id: lab,
        serial_number: `upper(substr(md5(${tag("serial")} || g.i), 1, 4)) || '-' || lpad(g.i::text, 6, '0')`,
        tag: `'TAG-' || lpad(g.i::text, 6, '0')`,
        status: `case when pg_temp.rnd(g.i, ${tag("status")}) < 0.92 then 'ACTIVE' when pg_temp.rnd(g.i, ${tag("status")}) < 0.96 then 'INACTIVE' when pg_temp.rnd(g.i, ${tag("status")}) < 0.98 then 'MAINTENANCE' else 'SCRAPPED' end`,
        next_calibration_date: next,
        last_calibration_date: `(${next} - interval '12 months')::date`,
        calibration_interval_months: "12",
        deleted_at: "null",
        created_at: `(${literal(now)}::date - (floor(pg_temp.rnd(g.i, ${tag("created")}) * 1800))::int)::timestamp`,
        updated_at: "now()",
      },
      `generate_series(1, ${plan.assets}) g(i)
       join tmpl_asset t on t.k = pg_temp.pick(g.i, ${tag("tmpl")}, (select count(*) from tmpl_asset))
       join scale_customer c on c.seq = least(${plan.customers}, 1 + floor(${plan.customers} * power(pg_temp.rnd(g.i, ${tag("customer")}), 3))::int)
       order by g.i`,
      { copyRest: true },
    ),
  );
  await step("portal access to the largest customer", () =>
    sql
      .unsafe(
        `insert into portal_user (id, name, email, email_verified, created_at, updated_at)
         values (${literal(`${plan.lab}-portal`)}, 'Portal do maior cliente', ${literal(`portal@${plan.lab}.scale.test`)}, true, now(), now())
         on conflict (id) do nothing;
         insert into customer_portal_access (lab_organization_id, customer_id, portal_user_id, status, invited_at, accepted_at, created_at)
         select ${lab}, c.id, ${literal(`${plan.lab}-portal`)}, 'active', now(), now(), now()
         from scale_customer c where c.seq = 1`,
      )
      .then(() => 1),
  );
  await sql.unsafe(`
    create temp table scale_asset on commit preserve rows as
    select g.i as seq, a.id, a.customer_id, t.id as tmpl_id
    from generate_series(1, ${plan.assets}) g(i)
    join asset a on a.public_id = pg_temp.uid(g.i, ${tag("id")})
    join tmpl_asset t on t.k = pg_temp.pick(g.i, ${tag("tmpl")}, (select count(*) from tmpl_asset));
    create unique index on scale_asset (seq)`);
  await step("instrument history", () =>
    insertSelect(
      sql,
      "asset_audit_log",
      {
        organization_id: lab,
        asset_id: "s.id",
        action: "'create'",
        changes: "jsonb_build_object('source', 'seed-scale')",
        performed_by: literal(ctx.owner),
        performed_at: "a.created_at",
      },
      "scale_asset s join asset a on a.id = s.id order by s.seq",
    ),
  );
}

async function generateJobs(
  sql: Sql,
  ctx: LabContext,
  options: Options,
): Promise<void> {
  const { plan } = ctx;
  const lab = literal(plan.lab);
  const now = literal(options.now);
  const tag = (name: string) => literal(`${plan.lab}-job-${name}`);
  const span = options.years * 365;
  await sql.unsafe(`
    create temp table scale_job_plan on commit preserve rows as
    select g.i as seq, a.id as asset_id, a.customer_id, tj.id as tmpl_id,
      (${now}::date - ${span} + floor((g.i::numeric - 1) * ${span} / ${plan.jobs})::int)::timestamp
        + make_interval(mins => floor(pg_temp.rnd(g.i, ${tag("minute")}) * 600)::int + 480) as created_at,
      pg_temp.rnd(g.i, ${tag("status")}) as roll
    from generate_series(1, ${plan.jobs}) g(i)
    join scale_asset a on a.seq = pg_temp.pick(g.i, ${tag("asset")}, ${plan.assets})
    join lateral (select count(*) as n from tmpl_job x where x.asset_id = a.tmpl_id) c on true
    join tmpl_job tj on tj.asset_id = a.tmpl_id and tj.k = pg_temp.pick(g.i, ${tag("tmpl")}, c.n);
    alter table scale_job_plan add column status text;
    update scale_job_plan set status = case
      when created_at < ${now}::date - 45 then case
        when roll < 0.95 then 'APPROVED'
        when roll < 0.97 then 'CANCELED'
        when roll < 0.985 then 'REJECTED'
        else 'SUPERSEDED' end
      else case
        when roll < 0.15 then 'DRAFT'
        when roll < 0.40 then 'IN_PROGRESS'
        when roll < 0.55 then 'REVIEW'
        when roll < 0.58 then 'REJECTED'
        else 'APPROVED' end
      end;
    create unique index on scale_job_plan (seq)`);
  const performed =
    "j.created_at + make_interval(days => 1 + (j.seq % 4), hours => 2)";
  const approved = `${performed} + make_interval(days => 1 + (j.seq % 3))`;
  const prefix = ctx.cloned ? "CB" : "CAL";
  const service = ctx.cloned
    ? "(select m.new_id from map_service m where m.old_id = t.service_id)"
    : "t.service_id";
  await step("calibration jobs", () =>
    insertSelect(
      sql,
      "calibration_job",
      {
        public_id: `pg_temp.uid(j.seq, ${tag("id")})`,
        job_id: `'${prefix}-' || to_char(j.created_at, 'YYYY') || '-' || lpad(j.seq::text, 6, '0')`,
        certificate_name: `'Certificado ${prefix}-' || to_char(j.created_at, 'YYYY') || '-' || lpad(j.seq::text, 6, '0')`,
        organization_id: lab,
        unit_id: String(ctx.unitId),
        customer_id: "j.customer_id",
        asset_id: "j.asset_id",
        service_id: service,
        technician_id: literal(ctx.technician),
        status: "j.status",
        visit_id: "null",
        source_service_order_id: "null",
        due_date: "(j.created_at + interval '10 days')::date",
        performed_at: `case when j.status = 'DRAFT' then null else ${performed} end`,
        data: "case when j.status = 'DRAFT' then null else t.data end",
        results:
          "case when j.status in ('DRAFT', 'IN_PROGRESS') then null else t.results end",
        certificate_url: `case when j.status in ('APPROVED', 'SUPERSEDED') then t.certificate_url end`,
        label_url: `case when j.status in ('APPROVED', 'SUPERSEDED') then t.label_url end`,
        verification_token: `pg_temp.uid(j.seq, ${tag("verify")})`,
        created_at: "j.created_at",
        created_by: literal(ctx.owner),
        updated_at: `case when j.status in ('APPROVED', 'SUPERSEDED') then ${approved} else ${performed} end`,
        submitted_by: `case when j.status in ('REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED') then ${literal(ctx.technician)} end`,
        submitted_at: `case when j.status in ('REVIEW', 'APPROVED', 'REJECTED', 'SUPERSEDED') then ${performed} end`,
        approved_by: `case when j.status in ('APPROVED', 'SUPERSEDED') then ${literal(ctx.reviewer)} end`,
        approved_at: `case when j.status in ('APPROVED', 'SUPERSEDED') then ${approved} end`,
        rejected_by: `case when j.status = 'REJECTED' then ${literal(ctx.reviewer)} end`,
        rejected_at: `case when j.status = 'REJECTED' then ${approved} end`,
        rejection_reason: `case when j.status = 'REJECTED' then 'Leituras fora do procedimento' end`,
        supersedes_id: "null",
        superseded_by_id: "null",
        superseded_at: `case when j.status = 'SUPERSEDED' then ${approved} + interval '20 days' end`,
        amendment_number: "null",
        amendment_reason: "null",
      },
      "scale_job_plan j join tmpl_job t on t.id = j.tmpl_id order by j.seq",
      { copyRest: true },
    ),
  );
  await sql.unsafe(`
    create temp table scale_job on commit preserve rows as
    select p.seq, c.id, p.status, p.customer_id, p.asset_id, p.tmpl_id, c.service_id,
           c.created_at, c.approved_at, c.job_id
    from scale_job_plan p join calibration_job c on c.public_id = pg_temp.uid(p.seq, ${tag("id")});
    create unique index on scale_job (seq);
    create index on scale_job (status)`);
  await step("commercial snapshots", () =>
    insertSelect(
      sql,
      "job_commercial_snapshot",
      {
        job_id: "j.id",
        organization_id: lab,
        customer_id: "j.customer_id",
        unit_id: String(ctx.unitId),
        service_id: "j.service_id",
        agreement_id: "null",
        source_type: "'SERVICE_PRICE'",
        service_name: "coalesce(s.name, 'Calibração')",
        price_cents: "coalesce(s.price, 25000)",
        currency: "'BRL'",
        payment_term_days: "30",
        captured_at: "j.created_at",
        captured_by_system_version: "'seed-scale'",
      },
      "scale_job j left join service s on s.id = j.service_id order by j.seq",
    ),
  );
  await step("standards used", () =>
    insertSelect(
      sql,
      "job_standard",
      {
        organization_id: lab,
        job_id: "j.id",
        standard_id: "m.new_id",
        used_at: "j.created_at",
        created_at: "j.created_at",
      },
      `scale_job j join job_standard t on t.job_id = j.tmpl_id
       join map_standard m on m.old_id = t.standard_id
       where j.status <> 'DRAFT' order by j.seq, t.id`,
    ),
  );
  const issuedStatuses = "('APPROVED', 'SUPERSEDED')";
  await step("certificate inputs", () =>
    insertSelect(
      sql,
      "certificate_input",
      { organization_id: lab, job_id: "j.id", created_at: "j.approved_at" },
      `scale_job j join tmpl_input t on t.k = 1 + (j.seq % (select count(*) from tmpl_input))
       where j.status in ${issuedStatuses} order by j.seq`,
      { copyRest: true },
    ),
  );
  await step("issued certificates", () =>
    insertSelect(
      sql,
      "issued_certificate_snapshot",
      {
        organization_id: lab,
        job_id: "j.id",
        template_id: "null",
        template_version_id: "null",
        certificate_number: "j.job_id",
        status: `case when j.status = 'SUPERSEDED' then 'SUPERSEDED' else 'ISSUED' end`,
        issued_by: literal(ctx.reviewer),
        issued_at: "j.approved_at",
        superseded_by_id: "null",
        created_at: "j.approved_at",
      },
      `scale_job j join tmpl_cert t on t.k = 1 + (j.seq % (select count(*) from tmpl_cert))
       where j.status in ${issuedStatuses} order by j.seq`,
      { copyRest: true },
    ),
  );
  await step("certificate events", () =>
    insertSelect(
      sql,
      "issued_certificate_status_event",
      {
        organization_id: lab,
        certificate_id: "s.id",
        job_id: "j.id",
        event: "'ISSUED'",
        actor_user_id: literal(ctx.reviewer),
        source: "'worker'",
        occurred_at: "j.approved_at",
      },
      `scale_job j join issued_certificate_snapshot s on s.job_id = j.id order by j.seq`,
    ),
  );
  const actions = `(values
    (1, 'create', 'DRAFT IN_PROGRESS REVIEW APPROVED REJECTED CANCELED SUPERSEDED'),
    (2, 'execute', 'IN_PROGRESS REVIEW APPROVED REJECTED SUPERSEDED'),
    (3, 'submit', 'REVIEW APPROVED REJECTED SUPERSEDED'),
    (4, 'approve', 'APPROVED SUPERSEDED'),
    (5, 'reject', 'REJECTED'),
    (6, 'certificate_generated', 'APPROVED SUPERSEDED'),
    (7, 'cancel', 'CANCELED')) as act(k, action, statuses)`;
  await step("job history", () =>
    insertSelect(
      sql,
      "job_audit_log",
      {
        organization_id: lab,
        job_id: "j.id",
        action: "act.action",
        changes: "jsonb_build_object('status', j.status)",
        performed_by: `case when act.k in (4, 5) then ${literal(ctx.reviewer)} when act.k in (2, 3) then ${literal(ctx.technician)} else ${literal(ctx.owner)} end`,
        performed_at:
          "j.created_at + make_interval(days => act.k - 1, hours => act.k)",
      },
      `scale_job j join ${actions} on position(j.status in act.statuses) > 0 order by j.seq, act.k`,
    ),
  );
}

async function generateServiceOrders(
  sql: Sql,
  ctx: LabContext,
  options: Options,
): Promise<void> {
  const { plan } = ctx;
  if (plan.serviceOrders === 0) return;
  const lab = literal(plan.lab);
  const now = literal(options.now);
  const tag = (name: string) => literal(`${plan.lab}-so-${name}`);
  const span = options.years * 365;
  const recent = [
    "opened",
    "awaiting_tech_evaluation",
    "under_evaluation",
    "awaiting_quote_approval",
    "quote_approved",
    "repair_in_progress",
    "awaiting_calibration",
    "calibration_in_progress",
    "awaiting_final_review",
    "ready_for_pickup",
    "delivered",
    "closed",
  ];
  await sql.unsafe(`
    create temp table scale_so_plan on commit preserve rows as
    select g.i as seq, a.id as asset_id, a.customer_id,
      (${now}::date - ${span} + floor((g.i::numeric - 1) * ${span} / ${plan.serviceOrders})::int)::timestamp
        + interval '9 hours' as opened_at,
      pg_temp.rnd(g.i, ${tag("status")}) as roll
    from generate_series(1, ${plan.serviceOrders}) g(i)
    join scale_asset a on a.seq = pg_temp.pick(g.i, ${tag("asset")}, ${plan.assets});
    alter table scale_so_plan add column status text;
    update scale_so_plan set status = case
      when opened_at < ${now}::date - 60 then case
        when roll < 0.86 then 'closed' when roll < 0.92 then 'delivered'
        when roll < 0.96 then 'canceled' else 'quote_rejected' end
      else (${textArray(recent)})[1 + floor(roll * ${recent.length})::int] end;
    create unique index on scale_so_plan (seq)`);
  const prefix = ctx.cloned ? "OSB" : "OS";
  const reached = (statuses: string[]) =>
    `p.status in (${statuses.map(literal).join(", ")})`;
  const quoted = [
    "awaiting_quote_approval",
    "quote_approved",
    "quote_rejected",
    "repair_in_progress",
    "awaiting_calibration",
    "calibration_in_progress",
    "awaiting_final_review",
    "ready_for_pickup",
    "delivered",
    "closed",
  ];
  await step("service orders", () =>
    insertSelect(
      sql,
      "service_order",
      {
        organization_id: lab,
        unit_id: String(ctx.unitId),
        service_order_number: `'${prefix}-' || to_char(p.opened_at, 'YYYY') || '-' || lpad(p.seq::text, 6, '0')`,
        public_id: `pg_temp.uid(p.seq, ${tag("id")})`,
        customer_id: "p.customer_id",
        client_contact_id: "null",
        asset_id: "p.asset_id",
        source_service_order_id: "null",
        status: "p.status",
        opened_at: "p.opened_at",
        opened_by_user_id: literal(ctx.owner),
        responsible_technician_id: literal(ctx.technician),
        service_started_at: "p.opened_at + interval '1 day'",
        evaluated_at: `case when p.status not in ('opened', 'awaiting_tech_evaluation', 'under_evaluation', 'canceled') then p.opened_at + interval '2 days' end`,
        quoted_at: `case when ${reached(quoted)} then p.opened_at + interval '3 days' end`,
        approved_at: `case when ${reached(quoted.filter((status) => status !== "awaiting_quote_approval" && status !== "quote_rejected"))} then p.opened_at + interval '5 days' end`,
        rejected_at: `case when p.status = 'quote_rejected' then p.opened_at + interval '5 days' end`,
        repair_started_at: "null",
        repair_finished_at: "null",
        ready_at: `case when ${reached(["ready_for_pickup", "delivered", "closed"])} then p.opened_at + interval '12 days' end`,
        delivered_at: `case when ${reached(["delivered", "closed"])} then p.opened_at + interval '14 days' end`,
        closed_at: `case when p.status = 'closed' then p.opened_at + interval '15 days' end`,
        canceled_at: `case when p.status = 'canceled' then p.opened_at + interval '4 days' end`,
        cancel_reason: `case when p.status = 'canceled' then 'Cliente desistiu' end`,
        currency: "'BRL'",
        total_quoted_cents: `case when ${reached(quoted)} then 20000 + (p.seq * 7919) % 300000 else 0 end`,
        total_approved_cents: `case when ${reached(quoted.filter((status) => status !== "awaiting_quote_approval" && status !== "quote_rejected"))} then 20000 + (p.seq * 7919) % 300000 else 0 end`,
        billing_document_id: "null",
        created_at: "p.opened_at",
        updated_at: "p.opened_at + interval '15 days'",
      },
      `scale_so_plan p join tmpl_so t on t.k = 1 + (p.seq % (select count(*) from tmpl_so)) order by p.seq`,
      { copyRest: true },
    ),
  );
  await sql.unsafe(`
    create temp table scale_so on commit preserve rows as
    select p.seq, s.id, s.status, s.opened_at, s.service_order_number, s.total_quoted_cents,
           s.quoted_at, s.approved_at, s.rejected_at
    from scale_so_plan p join service_order s on s.public_id = pg_temp.uid(p.seq, ${tag("id")});
    create unique index on scale_so (seq)`);
  const events = `(values
    (1, 'service_order.created', null),
    (2, 'service_order.technician_assigned', null),
    (3, 'service_order.evaluation_completed', 'evaluated'),
    (4, 'service_order.quote_sent', 'quoted'),
    (5, 'service_order.status_changed', 'approved'),
    (6, 'service_order.delivered', 'delivered'),
    (7, 'service_order.closed', 'closed')) as ev(k, event_type, needs)`;
  await step("service order events", () =>
    insertSelect(
      sql,
      "service_order_event_log",
      {
        organization_id: lab,
        unit_id: String(ctx.unitId),
        service_order_id: "s.id",
        actor_type: "'lab_user'",
        actor_id: literal(ctx.owner),
        event_type: "ev.event_type",
        new_value: "jsonb_build_object('status', s.status)",
        created_at: "s.opened_at + make_interval(days => ev.k - 1)",
      },
      `scale_so s join service_order o on o.id = s.id join ${events}
         on ev.needs is null
         or (ev.needs = 'evaluated' and o.evaluated_at is not null)
         or (ev.needs = 'quoted' and o.quoted_at is not null)
         or (ev.needs = 'approved' and o.approved_at is not null)
         or (ev.needs = 'delivered' and o.delivered_at is not null)
         or (ev.needs = 'closed' and o.closed_at is not null)
       order by s.seq, ev.k`,
    ),
  );
  await step("quotes", () =>
    insertSelect(
      sql,
      "service_order_quote",
      {
        organization_id: lab,
        service_order_id: "s.id",
        quote_number: `'ORC-' || lpad(s.seq::text, 6, '0')`,
        version: "1",
        status: `case when s.rejected_at is not null then 'rejected' when s.approved_at is not null then 'approved' else 'sent' end`,
        subtotal_services_cents: "s.total_quoted_cents",
        subtotal_parts_cents: "0",
        discount_cents: "0",
        freight_cents: "0",
        total_cents: "s.total_quoted_cents",
        valid_until: "s.quoted_at + interval '15 days'",
        sent_at: "s.quoted_at",
        sent_by_user_id: literal(ctx.owner),
        approved_at: "s.approved_at",
        approved_manually_by_user_id: `case when s.approved_at is not null then ${literal(ctx.owner)} end`,
        manual_approval_by_name: `case when s.approved_at is not null then 'Responsável do cliente' end`,
        approved_optional_item_ids: "'{}'",
        rejected_at: "s.rejected_at",
        created_by_user_id: literal(ctx.owner),
        created_at: "s.quoted_at",
        updated_at: "coalesce(s.approved_at, s.rejected_at, s.quoted_at)",
      },
      "scale_so s where s.quoted_at is not null order by s.seq",
    ),
  );
  await step("quote items", () =>
    insertSelect(
      sql,
      "service_order_quote_item",
      {
        organization_id: lab,
        quote_id: "q.id",
        material_id: "null",
        optional: "false",
        unit_price_cents: "q.total_cents / 2",
        total_price_cents: "q.total_cents / 2",
        sort_order: "x.n",
        created_at: "q.created_at",
      },
      `service_order_quote q join scale_so s on s.id = q.service_order_id
       cross join generate_series(0, 1) x(n)
       join tmpl_quote_item t on t.k = 1 + ((s.seq * 2 + x.n) % (select count(*) from tmpl_quote_item))
       order by s.seq, x.n`,
      { copyRest: true },
    ),
  );
}

async function generateBilling(
  sql: Sql,
  ctx: LabContext,
  options: Options,
): Promise<void> {
  const { plan } = ctx;
  const lab = literal(plan.lab);
  const now = literal(options.now);
  const prefix = ctx.cloned ? "FB" : "FAT";
  await sql.unsafe(`
    create temp table scale_bill on commit preserve rows as
    select row_number() over (order by date_trunc('month', j.approved_at), j.customer_id) as seq,
           j.customer_id, date_trunc('month', j.approved_at) as month,
           sum(coalesce(c.price_cents, 25000))::int as total, count(*) as items
    from scale_job j join job_commercial_snapshot c on c.job_id = j.id
    where j.status in ('APPROVED', 'SUPERSEDED') and j.approved_at < ${now}::date - 20
    group by j.customer_id, date_trunc('month', j.approved_at);
    create unique index on scale_bill (customer_id, month)`);
  await step("billing documents", () =>
    insertSelect(
      sql,
      "billing_document",
      {
        public_id: `pg_temp.uid(b.seq, ${literal(`${plan.lab}-bill`)})`,
        organization_id: lab,
        customer_id: "b.customer_id",
        unit_id: String(ctx.unitId),
        document_number: `'${prefix}-' || to_char(b.month, 'YYYY') || '-' || lpad(b.seq::text, 6, '0')`,
        status: `case when b.seq % 50 = 0 then 'VOID' when b.month > ${now}::date - 60 then 'ISSUED' when b.seq % 23 = 0 then 'OVERDUE' else 'PAID' end`,
        issue_date: "(b.month + interval '1 month' - interval '1 day')::date",
        due_date: "(b.month + interval '2 months' - interval '1 day')::date",
        currency: "'BRL'",
        subtotal_cents: "b.total",
        discount_cents: "0",
        tax_cents: "0",
        total_cents: "b.total",
        tax_treatment: "'domestic'",
        legal_mentions: "'[]'::jsonb",
        issued_by: literal(ctx.owner),
        export_status: "'NOT_EXPORTED'",
        created_by: literal(ctx.owner),
        updated_by: literal(ctx.owner),
        created_at: "b.month + interval '1 month' - interval '1 day'",
        updated_at: "b.month + interval '1 month'",
      },
      "scale_bill b order by b.seq",
    ),
  );
  await step("billing items", () =>
    insertSelect(
      sql,
      "billing_document_item",
      {
        organization_id: lab,
        document_id: "d.id",
        job_id: "j.id",
        job_commercial_snapshot_id: "c.id",
        description: "c.service_name || ' ' || j.job_id",
        quantity: "1",
        unit_price_cents: "coalesce(c.price_cents, 25000)",
        total_cents: "coalesce(c.price_cents, 25000)",
        sort_order: "0",
        created_at: "d.created_at",
      },
      `scale_job j join job_commercial_snapshot c on c.job_id = j.id
       join scale_bill b on b.customer_id = j.customer_id and b.month = date_trunc('month', j.approved_at)
       join billing_document d on d.public_id = pg_temp.uid(b.seq, ${literal(`${plan.lab}-bill`)})
       order by b.seq, j.seq`,
    ),
  );
  await step("receivables", () =>
    insertSelect(
      sql,
      "receivable_installment",
      {
        organization_id: lab,
        document_id: "d.id",
        installment_number: "1",
        status: `case d.status when 'PAID' then 'PAID' when 'VOID' then 'VOID' else 'OPEN' end`,
        due_date: "d.due_date",
        amount_cents: "d.total_cents",
        currency: "'BRL'",
        paid_at: `case when d.status = 'PAID' then d.due_date - 3 end`,
        created_at: "d.created_at",
        updated_at: "d.updated_at",
      },
      `billing_document d where d.organization_id = ${lab} and d.status <> 'DRAFT'
         and not exists (select 1 from receivable_installment r where r.document_id = d.id)
       order by d.id`,
    ),
  );
}

async function generateMarks(
  sql: Sql,
  ctx: LabContext,
  options: Options,
): Promise<void> {
  const { plan } = ctx;
  if (plan.markLots === 0) return;
  const lab = literal(plan.lab);
  const now = literal(options.now);
  await step("legal metrology authorization", () =>
    sql`
      insert into legal_metrology_authorization
        (organization_id, unit_id, kind, authority, number, region, capabilities, valid_from, valid_until, created_by)
      values (${plan.lab}, ${ctx.unitId}, 'BR_PERMISSIONARIA', 'IPEM', ${`PERM-${plan.lab}`}, 'BR-PR',
        '["repair", "seal"]'::jsonb, ${options.now}::date - 3650, ${options.now}::date + 365, ${ctx.owner})`.then(
      (result) => result.count,
    ),
  );
  const [authorization] = await sql<{ id: number }[]>`
    select id from legal_metrology_authorization
    where organization_id = ${plan.lab} and number = ${`PERM-${plan.lab}`}
    order by id limit 1`;
  if (!authorization) throw new Error("authorization insert failed");
  const span = options.years * 365;
  const size = plan.marksPerLot;
  await step("mark lots", () =>
    insertSelect(
      sql,
      "mark_lot",
      {
        public_id: `pg_temp.uid(g.i, ${literal(`${plan.lab}-lot`)})`,
        organization_id: lab,
        unit_id: String(ctx.unitId),
        authorization_id: String(authorization.id),
        mark_type:
          "case when g.i % 3 = 0 then 'BR_REPAIR_MARK' else 'BR_SEALING_SEAL' end",
        tracking: "'serial'",
        number_scheme: "'GENERIC'",
        first_number: `lpad(((g.i - 1) * ${size} + 1)::text, 8, '0')`,
        last_number: `lpad((g.i * ${size})::text, 8, '0')`,
        quantity: String(size),
        supply_model: "'authority_fee_slip'",
        received_on: `${now}::date - ${span} + ((g.i - 1) * ${span} / ${plan.markLots})`,
        received_by: literal(ctx.owner),
        created_at: `(${now}::date - ${span} + ((g.i - 1) * ${span} / ${plan.markLots}))::timestamp`,
        updated_at: "now()",
      },
      `generate_series(1, ${plan.markLots}) g(i) order by g.i`,
    ),
  );
  await sql.unsafe(`
    create temp table scale_mark_plan on commit preserve rows as
    select l.id as lot_id, l.mark_type, l.received_on, n.k,
      (substr(l.first_number, 1, 8)::bigint + n.k)::bigint as number,
      pg_temp.rnd(l.id * 100000 + n.k, ${literal(`${plan.lab}-mark`)}) as roll,
      row_number() over (order by l.id, n.k) as seq
    from mark_lot l cross join generate_series(0, ${size - 1}) n(k)
    where l.organization_id = ${lab};
    alter table scale_mark_plan add column status text;
    update scale_mark_plan set status = case
      when received_on > ${now}::date - 120 and roll < 0.5 then 'available'
      when received_on > ${now}::date - 120 and roll < 0.6 then 'with_technician'
      when roll < 0.82 then 'applied'
      when roll < 0.92 then 'removed'
      when roll < 0.95 then 'spoiled'
      when roll < 0.96 then 'lost'
      else 'available' end`);
  await step("marks", () =>
    insertSelect(
      sql,
      "mark",
      {
        organization_id: lab,
        lot_id: "p.lot_id",
        mark_type: "p.mark_type",
        number: "lpad(p.number::text, 8, '0')",
        display_number: "lpad(p.number::text, 8, '0')",
        status: "p.status",
        holder_user_id: `case when p.status = 'with_technician' then ${literal(ctx.technician)} end`,
        held_since: `case when p.status = 'with_technician' then ${now}::date - 10 end`,
        closed_on: `case when p.status in ('spoiled', 'lost') then p.received_on + 90 end`,
        closed_by: `case when p.status in ('spoiled', 'lost') then ${literal(ctx.owner)} end`,
        created_at: "p.received_on::timestamp",
        updated_at: "now()",
      },
      "scale_mark_plan p order by p.seq",
    ),
  );
  const jobCount = Math.max(1, plan.jobs);
  await step("mark entries", () =>
    insertSelect(
      sql,
      "mark_entry",
      {
        organization_id: lab,
        client_entry_id: `pg_temp.uid(m.id, ${literal(`${plan.lab}-entry`)})`,
        asset_id: "j.asset_id",
        calibration_job_id: "j.id",
        service_order_id: "null",
        action: "'applied'",
        origin: "'own_stock'",
        mark_type: "m.mark_type",
        mark_id: "m.id",
        lot_id: "m.lot_id",
        number_text: "m.number",
        performed_by_user_id: literal(ctx.technician),
        performed_at: "coalesce(j.approved_at, j.created_at)",
        source: "'cloud'",
        created_at: "coalesce(j.approved_at, j.created_at)",
      },
      `mark m join scale_mark_plan p on p.lot_id = m.lot_id and lpad(p.number::text, 8, '0') = m.number
       join scale_job j on j.seq = 1 + ((p.seq * 7919) % ${jobCount})
       where m.organization_id = ${lab} and m.status in ('applied', 'removed') order by p.seq`,
    ),
  );
  await sql.unsafe(`
    update mark m set applied_entry_id = e.id
    from mark_entry e where e.mark_id = m.id and e.organization_id = ${lab} and m.organization_id = ${lab}`);
}

async function generateNotifications(
  sql: Sql,
  ctx: LabContext,
  options: Options,
): Promise<void> {
  const { plan } = ctx;
  if (plan.notifications === 0) return;
  const lab = literal(plan.lab);
  const now = literal(options.now);
  const span = options.years * 365;
  const users = textArray([ctx.owner, ctx.reviewer, ctx.technician]);
  await step("notifications", () =>
    insertSelect(
      sql,
      "notification",
      {
        recipient_user_id: `(${users})[1 + (g.i % 3)]`,
        organization_id: lab,
        type: `case g.i % 4 when 0 then 'JOB_APPROVED' when 1 then 'JOB_SUBMITTED_FOR_REVIEW' when 2 then 'JOB_ASSIGNED' else 'CERTIFICATE_ISSUED' end`,
        priority: `case when g.i % 10 = 0 then 'HIGH' else 'NORMAL' end`,
        content: `case g.i % 4 when 0 then jsonb_build_object('key', 'job.approved', 'actorName', null, 'jobCode', c.job_id) when 1 then jsonb_build_object('key', 'job.submitted_for_review', 'actorName', null, 'jobCode', c.job_id) when 2 then jsonb_build_object('key', 'job.assigned_self', 'jobCode', c.job_id) else jsonb_build_object('key', 'job.certificate_issued', 'jobCode', c.job_id) end`,
        related_entity:
          "jsonb_build_object('entityId', j.id, 'entityType', 'job')",
        action_url: "'/dashboard/jobs/' || c.public_id",
        status: `case when created < ${now}::date - 14 then case when g.i % 5 = 0 then 'ARCHIVED' else 'READ' end when g.i % 3 = 0 then 'READ' else 'UNREAD' end`,
        read_at: `case when created < ${now}::date - 14 or g.i % 3 = 0 then created + interval '1 hour' end`,
        created_at: "created",
      },
      `generate_series(1, ${plan.notifications}) g(i)
       cross join lateral (select (${now}::date - ${span} + floor((g.i::numeric - 1) * ${span} / ${plan.notifications})::int)::timestamp + interval '10 hours' as created) d
       join scale_job j on j.seq = 1 + ((g.i - 1)::bigint * ${Math.max(1, plan.jobs)} / ${plan.notifications})
       join calibration_job c on c.id = j.id
       order by g.i`,
    ),
  );
}

async function generateChangeLog(sql: Sql, ctx: LabContext): Promise<void> {
  const lab = literal(ctx.plan.lab);
  await step("sync change log", () =>
    sql
      .unsafe(
        `insert into sync_change_log (organization_id, entity_type, entity_id, op, unit_id, changed_at)
       select ${lab}, 'customer', s.id, 'upsert', null, now() from scale_customer s
       union all select ${lab}, 'asset', s.id, 'upsert', ${ctx.unitId}, now() from scale_asset s
       union all select ${lab}, 'calibration_job', s.id, 'upsert', ${ctx.unitId}, now() from scale_job s
       union all select ${lab}, 'service_order', s.id, 'upsert', ${ctx.unitId}, now() from scale_so s`,
      )
      .then((result) => result.count),
  );
}

async function dropScratch(sql: Sql): Promise<void> {
  await sql.unsafe(`
    drop table if exists map_method, map_service, map_standard, scale_customer, scale_asset,
      scale_job_plan, scale_job, scale_so_plan, scale_so, scale_bill, scale_mark_plan`);
}

async function main(): Promise<void> {
  const options = parseOptions();
  const sql = postgres(connectionUrl(), {
    max: 1,
    max_lifetime: null,
    idle_timeout: 0,
    onnotice: () => {},
    connection: { application_name: "seed-scale" },
  });
  const started = Date.now();
  try {
    await sql`set session_replication_role = replica`;
    await sql`set synchronous_commit = off`;
    await sql`set statement_timeout = 0`;
    await createHelpers(sql, options.seed);
    await prepareTemplates(sql, options.template);
    for (const [index, plan] of options.plans.entries()) {
      console.log(
        `${plan.lab}: ${plan.customers} customers, ${plan.assets} instruments, ${plan.jobs} jobs over ${options.years} years`,
      );
      const ctx = await ensureLab(sql, plan, index, options.template);
      await openJournal(sql, plan.lab);
      await cloneCatalog(sql, ctx, options.template);
      await generateCustomers(sql, ctx, options.now);
      await generateAssets(sql, ctx, options.now);
      await generateJobs(sql, ctx, options);
      await generateServiceOrders(sql, ctx, options);
      await generateBilling(sql, ctx, options);
      await generateMarks(sql, ctx, options);
      await generateNotifications(sql, ctx, options);
      await generateChangeLog(sql, ctx);
      await dropScratch(sql);
      journal = undefined;
    }
    await sql`set session_replication_role = origin`;
    for (const plan of options.plans) {
      await step(`${plan.lab} audit chain`, () =>
        sql`select calibra_audit_chain_backfill('job_audit_log', ${plan.lab}, true)`.then(
          () => undefined,
        ),
      );
    }
    await step("analyze", () => sql`analyze`.then(() => undefined));
  } finally {
    await sql.end({ timeout: 5 });
  }
  console.log(
    `Scale data ready in ${Math.round((Date.now() - started) / 1000)}s.`,
  );
}

main().catch((error: unknown) => {
  console.error("Scale seed failed:", error);
  process.exit(1);
});
