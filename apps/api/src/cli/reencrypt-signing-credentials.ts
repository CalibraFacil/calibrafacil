import { readSigningConfig } from "@calibra-facil/config";

import { reencryptSigningCredentials, runReencryptCli } from "../domains/org";

runReencryptCli(process.argv.slice(2), {
  readSigning: readSigningConfig,
  reencrypt: reencryptSigningCredentials,
  log: (line) => console.log(line),
  error: (line) => console.error(line),
})
  .then((code) => process.exit(code))
  .catch(() => {
    console.error("reencrypt-signing-credentials failed unexpectedly.");
    process.exit(1);
  });
