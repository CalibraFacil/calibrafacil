import path from "node:path";
import { LocalDomainError } from "@calibra-facil/local-db";

export function resolveLocalStoragePath(
  storageRoot: string,
  localPath: string,
) {
  const root = path.resolve(storageRoot);
  const target = path.resolve(root, localPath);

  if (target !== root && !target.startsWith(`${root}${path.sep}`)) {
    throw new LocalDomainError("Caminho de arquivo local invalido");
  }

  return target;
}
