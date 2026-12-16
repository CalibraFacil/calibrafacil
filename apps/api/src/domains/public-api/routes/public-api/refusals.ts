import type { Context, Env } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { DomainError } from "../../../../lib/domain-errors";
import { buildPublicApiError } from "../../public-api";

const PUBLIC_API_REFUSALS: Partial<
  Record<
    DomainError["code"],
    { status: ContentfulStatusCode; message?: string }
  >
> = {
  customer_not_found: { status: 404, message: "Cliente não encontrado" },
  asset_type_not_found: {
    status: 404,
    message: "Tipo de instrumento não encontrado",
  },
  asset_not_found: { status: 404, message: "Ativo não encontrado" },
  asset_tag_conflict: { status: 409, message: "Tag já está em uso" },
  asset_base_measurement_unit_required: { status: 400 },
};

export function publicApiRefusal(error: unknown): {
  status: ContentfulStatusCode;
  body: Record<string, unknown>;
} | null {
  if (!(error instanceof DomainError)) return null;
  const refusal = PUBLIC_API_REFUSALS[error.code];
  if (!refusal) return null;
  return {
    status: refusal.status,
    body: buildPublicApiError({
      code: error.code,
      message: refusal.message ?? error.message,
    }),
  };
}

export async function answeringRefusals<E extends Env>(
  c: Context<E>,
  run: () => Promise<Response>,
): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    const refusal = publicApiRefusal(error);
    if (!refusal) throw error;
    return c.json(refusal.body, refusal.status);
  }
}
