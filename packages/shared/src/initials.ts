const LEGAL_SUFFIXES = new Set([
  "sa",
  "s/a",
  "ltda",
  "me",
  "epp",
  "eireli",
  "mei",
  "inc",
  "llc",
  "ltd",
  "plc",
  "co",
  "corp",
  "gmbh",
  "ag",
  "kg",
  "sarl",
  "sas",
  "srl",
  "spa",
  "bv",
  "nv",
  "sl",
  "sp",
  "zoo",
]);

function isNameWord(word: string): boolean {
  const bare = word.toLowerCase().replace(/[.,]/g, "");
  return /^\p{L}/u.test(word) && !LEGAL_SUFFIXES.has(bare);
}

export function initialsOf(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(isNameWord);
  const first = words[0]?.charAt(0) ?? "";
  const last = words.length > 1 ? (words.at(-1)?.charAt(0) ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase() || "?";
}
