import { evidenceGrantsBlock, rlsSqlBlock } from "../src/rls-sql";

console.log(
  process.argv[2] === "evidence" ? evidenceGrantsBlock() : rlsSqlBlock(),
);
