import { readFileSync } from "node:fs";
const wasmPath = process.argv[2];
const inputPath = process.argv[3];
const bytes = readFileSync(wasmPath);
const module = new WebAssembly.Module(bytes);
class Exit extends Error { constructor(code) { super("exit"); this.code = code; } }
function run(inputText) {
  const input = new TextEncoder().encode(inputText); let offset = 0; const chunks = []; let memory;
  const view = () => new DataView(memory.buffer); const u8 = () => new Uint8Array(memory.buffer);
  const wasi = {
    fd_read(fd, iovs, iovsLen, nread) { if (fd !== 0) return 8; let total = 0; const dv = view(); for (let i = 0; i < iovsLen; i++) { const ptr = dv.getUint32(iovs + i * 8, true), len = dv.getUint32(iovs + i * 8 + 4, true); const n = Math.min(len, input.length - offset); u8().set(input.subarray(offset, offset + n), ptr); offset += n; total += n; if (n < len) break; } view().setUint32(nread, total, true); return 0; },
    fd_write(fd, iovs, iovsLen, nwritten) { let total = 0; const dv = view(); for (let i = 0; i < iovsLen; i++) { const ptr = dv.getUint32(iovs + i * 8, true), len = dv.getUint32(iovs + i * 8 + 4, true); if (fd === 1) chunks.push(u8().slice(ptr, ptr + len)); total += len; } view().setUint32(nwritten, total, true); return 0; },
    environ_sizes_get(count, size) { view().setUint32(count, 0, true); view().setUint32(size, 0, true); return 0; },
    environ_get() { return 0; },
    clock_time_get(id, precision, out) { view().setBigUint64(out, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
    proc_exit(code) { throw new Exit(code); },
  };
  const imports = { wasi_snapshot_preview1: new Proxy(wasi, { get(target, name) { if (name in target) return target[name]; return () => { throw new Error(`unexpected WASI call ${String(name)}`); }; } }) };
  const instance = new WebAssembly.Instance(module, imports); memory = instance.exports.memory;
  try { instance._start = instance.exports._start; instance.exports._start(); } catch (error) { if (!(error instanceof Exit) || error.code !== 0) throw error; }
  let size = 0; for (const c of chunks) size += c.length; const out = new Uint8Array(size); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; }
  return { text: new TextDecoder().decode(out), pages: memory.buffer.byteLength / 65536 };
}
const lines = readFileSync(inputPath, "utf8").split("\n").filter((l) => l.trim());
let all = "";
for (const line of lines) {
  const t0 = performance.now();
  const { text, pages } = run(line + "\n");
  const ms = performance.now() - t0;
  all += text;
  if (process.env.TIMING) {
    const m = /trials=(\d+)/.exec(text);
    const trials = m ? Number(m[1]) : 0;
    console.error(`# ${line.split(" ").slice(1, 3).join(" ")}: ${trials} trials in ${(ms / 1000).toFixed(3)} s = ${Math.round(trials / (ms / 1000))} trials/s (memory ${(pages * 65536 / 1048576).toFixed(0)} MiB)`);
  }
}
process.stdout.write(all);
