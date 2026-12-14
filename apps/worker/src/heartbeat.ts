import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { log } from "./log";

const WORKER_HEARTBEAT_FILE = join(tmpdir(), "calibra-worker-heartbeat");

export async function touchHeartbeat(
  path: string = WORKER_HEARTBEAT_FILE,
  now: () => number = Date.now,
): Promise<void> {
  try {
    await writeFile(path, `${now()}\n`);
  } catch (error) {
    log.error("[Worker] could not write the heartbeat file", { error });
  }
}
