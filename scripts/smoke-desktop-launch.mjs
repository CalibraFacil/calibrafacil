import { spawn } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { assert, getAvailablePort } from "./lib/script-helpers.mjs";
import {
  connectChromeDevTools,
  evaluate,
  waitForBridge,
} from "./lib/packaged-desktop-app.mjs";

const root = path.resolve(import.meta.dirname, "..");
const [binaryPath] = process.argv.slice(2);
if (!binaryPath || !fs.existsSync(binaryPath)) {
  console.error(
    `Usage: node scripts/smoke-desktop-launch.mjs <packaged app binary> (got ${binaryPath ?? "nothing"})`,
  );
  process.exit(2);
}

const { version } = JSON.parse(
  fs.readFileSync(path.join(root, "apps/desktop/package.json"), "utf8"),
);
const userData = await mkdtemp(path.join(os.tmpdir(), "calibra-launch-"));
const debuggingPort = await getAvailablePort();
const output = [];
const child = spawn(
  binaryPath,
  [
    `--remote-debugging-port=${debuggingPort}`,
    `--user-data-dir=${userData}`,
    "--disable-gpu",
    ...(process.platform === "linux" ? ["--no-sandbox"] : []),
  ],
  { stdio: ["ignore", "pipe", "pipe"] },
);
child.stdout.on("data", (chunk) => output.push(chunk));
child.stderr.on("data", (chunk) => output.push(chunk));
const exited = new Promise((resolve) => {
  child.once("close", (code, signal) => resolve({ code, signal }));
});

try {
  await Promise.race([
    exercise(),
    exited.then(({ code, signal }) => {
      throw new Error(`the app exited early (code=${code}, signal=${signal})`);
    }),
  ]);
  console.log(`Desktop launch smoke passed for ${binaryPath} (${version}).`);
} catch (error) {
  console.error(Buffer.concat(output).toString("utf8"));
  throw error;
} finally {
  child.kill();
  const forced = setTimeout(() => child.kill("SIGKILL"), 5_000);
  await exited;
  clearTimeout(forced);
  await rm(userData, {
    force: true,
    maxRetries: 10,
    recursive: true,
    retryDelay: 200,
  });
}

async function exercise() {
  const page = await connectChromeDevTools(debuggingPort);
  await waitForBridge(page);

  const info = await evaluate(page, "window.calibraBridge.getAppInfo()");
  assert(info.isPackaged === true, "the app does not run as a packaged app");
  assert(
    JSON.stringify(info).includes(version),
    `the app does not report version ${version}: ${JSON.stringify(info)}`,
  );

  await waitForSignInScreen(page);
}

async function waitForSignInScreen(page) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < 30_000) {
    const visible = await evaluate(
      page,
      "Boolean(document.querySelector('input[type=email]')?.checkVisibility())",
    );
    if (visible) return;
    await sleep(250);
  }

  const shown = await evaluate(
    page,
    "JSON.stringify({ url: location.href, text: document.body.innerText.slice(0, 500) })",
  );
  throw new Error(`the sign-in screen did not appear: ${shown}`);
}
