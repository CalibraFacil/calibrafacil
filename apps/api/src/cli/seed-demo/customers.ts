import { systemDb as ownerDb } from "@calibra-facil/db";
import {
  customer,
  customerPortalAccess,
  partyIdentifier,
  portalUser,
  user,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

import { LAB_ID, numberField } from "./api";
import { makeCnpj } from "./cnpj";
import type { SeedContext } from "./context";

export type DemoCustomer = {
  code: string;
  name: string;
  tradeName: string;
  cnpjRoot: string;
  email: string;
  phone: string;
  address: {
    postalCode: string;
    street: string;
    number: string;
    complement?: string;
    locality: string;
    city: string;
    subdivision: string;
  };
  weight: number;
};

export const DEMO_CUSTOMERS: readonly DemoCustomer[] = [
  {
    code: "LCB",
    name: "Laticínios Coxilha Branca Ltda",
    tradeName: "Coxilha Branca",
    cnpjRoot: "31406217",
    email: "qualidade@coxilhabranca.example",
    phone: "(41) 3322-1840",
    address: {
      postalCode: "83040-170",
      street: "Rodovia do Café",
      number: "4800",
      locality: "Distrito Industrial",
      city: "São José dos Pinhais",
      subdivision: "BR-PR",
    },
    weight: 26,
  },
  {
    code: "MHA",
    name: "Metalúrgica Horizonte Azul S.A.",
    tradeName: "Horizonte Azul",
    cnpjRoot: "44718903",
    email: "metrologia@horizonteazul.example",
    phone: "(47) 3431-7712",
    address: {
      postalCode: "89219-510",
      street: "Rua Ferreira de Andrade",
      number: "915",
      complement: "Galpão 2",
      locality: "Boa Vista",
      city: "Joinville",
      subdivision: "BR-SC",
    },
    weight: 22,
  },
  {
    code: "LES",
    name: "Laboratório Clínico Estrela do Sul Ltda",
    tradeName: "Estrela do Sul Análises Clínicas",
    cnpjRoot: "52093841",
    email: "controle@estreladosul.example",
    phone: "(19) 3255-0934",
    address: {
      postalCode: "13015-130",
      street: "Avenida Anchieta",
      number: "372",
      complement: "Conjunto 41",
      locality: "Centro",
      city: "Campinas",
      subdivision: "BR-SP",
    },
    weight: 18,
  },
  {
    code: "FIR",
    name: "Farmacêutica Ipê Roxo Ltda",
    tradeName: "Ipê Roxo Farma",
    cnpjRoot: "27650318",
    email: "garantiadaqualidade@iperoxo.example",
    phone: "(62) 3311-4586",
    address: {
      postalCode: "75094-080",
      street: "Via Industrial Norte",
      number: "1500",
      locality: "Distrito Agroindustrial",
      city: "Anápolis",
      subdivision: "BR-GO",
    },
    weight: 16,
  },
  {
    code: "CPS",
    name: "Cooperativa Agroindustrial Planalto Sereno",
    tradeName: "Coopersereno",
    cnpjRoot: "08573926",
    email: "laboratorio@coopersereno.example",
    phone: "(42) 3220-6107",
    address: {
      postalCode: "84016-210",
      street: "Rua Doutor Colares",
      number: "2210",
      locality: "Uvaranas",
      city: "Ponta Grossa",
      subdivision: "BR-PR",
    },
    weight: 11,
  },
  {
    code: "UPT",
    name: "Usinagem Precisão Tupã Ltda",
    tradeName: "Precisão Tupã",
    cnpjRoot: "19846275",
    email: "ferramentaria@precisaotupa.example",
    phone: "(54) 3028-3391",
    address: {
      postalCode: "95012-290",
      street: "Rua Os Dezoito do Forte",
      number: "640",
      locality: "São Pelegrino",
      city: "Caxias do Sul",
      subdivision: "BR-RS",
    },
    weight: 7,
  },
];

function customerCnpj(entry: DemoCustomer): string {
  return makeCnpj(entry.cnpjRoot);
}

export function portalUserId(entry: DemoCustomer): string {
  return `portal-${entry.code.toLowerCase()}`;
}

export async function demoPortalAccessId(
  entry: DemoCustomer,
  customerId: number,
): Promise<number> {
  const [row] = await ownerDb
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, portalUserId(entry)),
        eq(customerPortalAccess.customerId, customerId),
        eq(customerPortalAccess.status, "active"),
      ),
    )
    .limit(1);
  if (!row) throw new Error(`Customer ${customerId} has no portal access`);
  return row.id;
}

export const SHARED_PORTAL_USER = {
  id: "portal-grupo-horizonte",
  name: "Marina Couto",
  email: "compras@grupohorizonte.example",
  customerCodes: ["MHA", "UPT"],
} as const;

async function grantPortalAccess(
  ctx: SeedContext,
  person: { id: string; name: string; email: string },
  customerId: number,
): Promise<void> {
  await ownerDb
    .insert(portalUser)
    .values({
      id: person.id,
      name: person.name,
      email: person.email,
      emailVerified: true,
    })
    .onConflictDoNothing();
  await ownerDb
    .insert(user)
    .values({
      id: person.id,
      name: person.name,
      email: `${person.id}@portal-actor.invalid`,
      emailVerified: true,
    })
    .onConflictDoNothing();
  const [existing] = await ownerDb
    .select({ id: customerPortalAccess.id })
    .from(customerPortalAccess)
    .where(
      and(
        eq(customerPortalAccess.portalUserId, person.id),
        eq(customerPortalAccess.customerId, customerId),
        eq(customerPortalAccess.status, "active"),
      ),
    )
    .limit(1);
  if (existing) return;
  await ownerDb.insert(customerPortalAccess).values({
    labOrganizationId: LAB_ID,
    customerId,
    portalUserId: person.id,
    status: "active",
    invitedAt: ctx.now,
    acceptedAt: ctx.now,
    createdAt: ctx.now,
  });
}

async function ensurePortalUser(
  ctx: SeedContext,
  entry: DemoCustomer,
  customerId: number,
): Promise<void> {
  await grantPortalAccess(
    ctx,
    {
      id: portalUserId(entry),
      name: `Responsável da qualidade (${entry.tradeName})`,
      email: entry.email,
    },
    customerId,
  );
}

export type CustomerIds = Map<string, number>;

export async function seedCustomers(ctx: SeedContext): Promise<CustomerIds> {
  const ids: CustomerIds = new Map();
  for (const entry of DEMO_CUSTOMERS) {
    const taxId = customerCnpj(entry);
    const [existing] = await ownerDb
      .select({ id: customer.id })
      .from(customer)
      .innerJoin(
        partyIdentifier,
        and(
          eq(partyIdentifier.customerId, customer.id),
          eq(partyIdentifier.ownerKind, "customer"),
        ),
      )
      .where(
        and(
          eq(customer.labOrganizationId, LAB_ID),
          eq(partyIdentifier.scheme, "BR_CNPJ"),
          eq(partyIdentifier.display, taxId),
        ),
      )
      .limit(1);
    if (existing) {
      ids.set(entry.code, existing.id);
      await ensurePortalUser(ctx, entry, existing.id);
      continue;
    }
    const created = await ctx.api.call("owner", "POST", "/api/customers", {
      name: entry.name,
      tradeName: entry.tradeName,
      identifiers: [{ scheme: "BR_CNPJ", value: taxId, isPrimary: true }],
      country: "BR",
      phone: entry.phone,
      address: entry.address,
    });
    const id = numberField(created, "id");
    await ownerDb
      .update(customer)
      .set({ email: entry.email })
      .where(eq(customer.id, id));
    ids.set(entry.code, id);
    await ensurePortalUser(ctx, entry, id);
    ctx.log(`  customer ${entry.code} -> #${id} ${entry.name}`);
  }
  for (const code of SHARED_PORTAL_USER.customerCodes) {
    const customerId = ids.get(code);
    if (!customerId) throw new Error(`Unknown customer ${code}`);
    await grantPortalAccess(ctx, SHARED_PORTAL_USER, customerId);
  }
  ctx.log(
    `  portal: ${SHARED_PORTAL_USER.email} sees ${SHARED_PORTAL_USER.customerCodes.join(" and ")}`,
  );
  return ids;
}
