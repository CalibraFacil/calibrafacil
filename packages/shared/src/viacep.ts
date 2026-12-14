import { z } from "zod";

import type { Address } from "./address";

export function getCepDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export function viaCepUrl(cep: string): string {
  return `https://viacep.com.br/ws/${getCepDigits(cep)}/json/`;
}

export const ViaCepResponseSchema = z.looseObject({
  cep: z.string().optional(),
  logradouro: z.string().optional(),
  complemento: z.string().optional(),
  bairro: z.string().optional(),
  localidade: z.string().optional(),
  uf: z.string().optional(),
  erro: z.union([z.boolean(), z.string()]).optional(),
});

export type ViaCepResponse = z.infer<typeof ViaCepResponseSchema>;

export type ViaCepAddress = Required<
  Pick<Address, "cep" | "street" | "neighbourhood" | "city" | "state">
>;

export function mapViaCepResponse(
  response: ViaCepResponse,
): ViaCepAddress | null {
  if (response.erro === true || response.erro === "true") {
    return null;
  }

  return {
    cep: response.cep ?? "",
    street: response.logradouro ?? "",
    neighbourhood: response.bairro ?? "",
    city: response.localidade ?? "",
    state: response.uf ?? "",
  };
}

export function mergeViaCepAddress<TAddress extends Address>(
  currentAddress: TAddress,
  viaCepAddress: ViaCepAddress,
): TAddress {
  return Object.assign({}, currentAddress, {
    cep: viaCepAddress.cep || currentAddress.cep,
    street: viaCepAddress.street,
    neighbourhood: viaCepAddress.neighbourhood,
    city: viaCepAddress.city,
    state: viaCepAddress.state,
  });
}
