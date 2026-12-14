import { computeCnpjCheckDigits, formatCnpj } from "@calibra-facil/shared/cnpj";

export function makeCnpj(root: string, branch = "0001"): string {
  if (!/^\d{8}$/.test(root)) throw new Error("CNPJ root must be 8 digits");
  if (!/^\d{4}$/.test(branch)) throw new Error("CNPJ branch must be 4 digits");
  const base = `${root}${branch}`;
  return formatCnpj(`${base}${computeCnpjCheckDigits(base)}`);
}
