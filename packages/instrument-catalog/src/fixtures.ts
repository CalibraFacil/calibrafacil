import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { isPamList, type PamList } from "./types";

export const INMETRO_FIXTURE_DIR = fileURLToPath(
  new URL("../fixtures/inmetro/__golden__/", import.meta.url),
);

export type CachedPage = { list: PamList; page: number; html: string };

export function readCachedPages(folder: string): CachedPage[] {
  const pagesDir = join(folder, "pages");
  return readdirSync(pagesDir)
    .flatMap((name): CachedPage[] => {
      const match = /^([a-z]+)-(\d+)(?:-[\w-]+)?\.html$/.exec(name);
      const list = match?.[1];
      if (!match || !isPamList(list)) return [];
      return [
        {
          list,
          page: Number(match[2]),
          html: readFileSync(join(pagesDir, name), "utf8"),
        },
      ];
    })
    .sort((a, b) => a.list.localeCompare(b.list) || a.page - b.page);
}

export function readCachedActTexts(folder: string): Map<number, string> {
  const actsDir = join(folder, "acts");
  const texts = new Map<number, string>();
  for (const name of readdirSync(actsDir)) {
    const match = /^PAM0*(\d+)\.txt$/i.exec(name);
    if (match)
      texts.set(Number(match[1]), readFileSync(join(actsDir, name), "utf8"));
  }
  return texts;
}

export function readGoldenAct(name: string): string {
  return readFileSync(join(INMETRO_FIXTURE_DIR, "acts", name), "utf8");
}

export function readGoldenPage(name: string): string {
  return readFileSync(join(INMETRO_FIXTURE_DIR, "pages", name), "utf8");
}
