import {
  evidenceGrantsBlock,
  readOnlyGlobalGrantsBlock,
  rlsSqlBlock,
} from "../src/rls-sql";

const blocks: Record<string, () => string> = {
  evidence: evidenceGrantsBlock,
  "read-only": readOnlyGlobalGrantsBlock,
};

console.log((blocks[process.argv[2] ?? ""] ?? rlsSqlBlock)());
