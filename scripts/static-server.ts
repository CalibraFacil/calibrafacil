import { stat } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";

const port = Number(process.env.PORT ?? 8080);
const root = resolve(process.env.STATIC_DIR ?? "dist");
const spaFallback = process.env.SPA_FALLBACK !== "false";

const runtimeEnvScript = `window.calibraRuntimeEnv = ${JSON.stringify(
  Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.startsWith("VITE_")),
  ),
)};\n`;

async function findFile(pathname: string): Promise<string | null> {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  const target = resolve(root, `.${decoded}`);
  if (target !== root && !target.startsWith(root + sep)) return null;

  for (const candidate of [target, resolve(target, "index.html")]) {
    const info = await stat(candidate).catch(() => null);
    if (info?.isFile()) return candidate;
  }
  return null;
}

function cacheControl(path: string): string {
  return relative(root, path).startsWith(`assets${sep}`)
    ? "public, max-age=31536000, immutable"
    : "no-cache";
}

Bun.serve({
  port,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/runtime-env.js") {
      return new Response(runtimeEnvScript, {
        headers: {
          "content-type": "text/javascript; charset=utf-8",
          "cache-control": "no-cache",
          "x-content-type-options": "nosniff",
        },
      });
    }

    let path = await findFile(pathname);

    if (!path && spaFallback && extname(pathname) === "") {
      path = await findFile("/index.html");
    }
    if (!path) return new Response("Not Found", { status: 404 });

    return new Response(Bun.file(path), {
      headers: {
        "cache-control": cacheControl(path),
        "x-content-type-options": "nosniff",
      },
    });
  },
});

console.info(`Static server listening on :${port} from ${root}`);
