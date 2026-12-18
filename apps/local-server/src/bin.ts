import { Buffer } from "node:buffer";
import { parseLocalServerBootstrapConfig } from "./bootstrap";
import {
  createLocalServerFromConfig,
  createLocalServerFromEnv,
} from "./server";
import { serve } from "@hono/node-server";
import { loadMathEngine } from "@calibra-facil/math-engine/client";
import {
  LOCAL_SERVER_BOOTSTRAP_STDIN_ENV,
  rawEnv,
} from "@calibra-facil/config";

void main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Failed to start local server.",
  );
  process.exit(1);
});

async function main() {
  const env = rawEnv();
  const engine = await loadMathEngine();
  if (!engine.identity.verified) {
    throw new Error(
      `The calculation engine module ${engine.identity.moduleSha256} was loaded without checking its SHA-256.`,
    );
  }
  const { app, config, database } =
    env[LOCAL_SERVER_BOOTSTRAP_STDIN_ENV] === "1"
      ? createLocalServerFromConfig(
          parseLocalServerBootstrapConfig(await readStdin()),
          engine,
        )
      : createLocalServerFromEnv(env, engine);

  const server = serve({
    hostname: config.host,
    port: config.port,
    fetch: app.fetch,
  });

  console.log(
    `CalibraFacil local server listening on http://${config.host}:${config.port} [desktop:${config.desktopRunId}] [local-server:${config.localServerRunId}]`,
  );

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      database.close();
      server.close(() => process.exit(0));
    });
  }
}

async function readStdin() {
  const chunks: Buffer[] = [];

  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}
