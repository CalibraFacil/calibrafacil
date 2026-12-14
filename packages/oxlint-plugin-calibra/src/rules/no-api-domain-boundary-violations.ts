import {
  importSourceOf,
  isTestFile,
  normalizedFilename,
  resolveRelativeImport,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";

const API_SRC = /(^|\/)apps\/api\/src\/(.*)$/;
const DOMAIN_PATH = /^domains\/([^/]+)(?:\/(.*))?$/;

const PLATFORM_MESSAGE =
  "lib/ and middleware/ are the platform layer: they must not import apps/api/src/domains/*. Move the shared piece down into the platform (or the platform file into the domain that owns it). See docs/architecture/api-domains.md.";
const DEEP_MESSAGE =
  "Import another domain only through its public entry (apps/api/src/domains/<domain>, i.e. its index.ts), not a deep path. Export the name from the target domain's index.ts. See docs/architecture/api-domains.md.";
const UPPER_LAYER_MESSAGE =
  "lib/ and middleware/ are the platform layer: they must not import server/, cron/ or cli/ (the layers that use them). Move the shared piece down into lib/, or the file up into the layer that owns it. See docs/architecture/api-domains.md.";
const DOMAIN_UPPER_MESSAGE =
  "A domain must not import cron/, cli/ or server/ (they use the domains): the schedule and the runner call a domain's entry. Only server/router (createRouter) is platform code a domain may import. See docs/architecture/api-domains.md.";
const ROUTES_MESSAGE =
  "A domain's routers are mounted only by server/ (through domains/<domain>/routes). Another domain imports the domain's library entry (domains/<domain>), which carries no routers. See docs/architecture/api-domains.md.";

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Platform code must not import apps/api domains; other code reaches a domain only through domains/<d>/index.ts.",
    },
  },
  create(context: RuleContext) {
    const filename = normalizedFilename(context);
    const own = API_SRC.exec(filename);
    if (!own || isTestFile(filename)) return {};
    const ownPath = own[2] ?? "";
    const ownDomain = DOMAIN_PATH.exec(ownPath)?.[1] ?? null;
    const isPlatform = /^(lib|middleware)\//.test(ownPath);
    const isServer = ownPath.startsWith("server/");

    const check = (node: unknown) => {
      const source = importSourceOf(node);
      if (source === null) return;
      const resolved = resolveRelativeImport(filename, source);
      if (resolved === null) return;
      const target = API_SRC.exec(resolved)?.[2];
      if (target === undefined) return;
      const upper = /^(server|cron|cli)(\/|$)/.exec(target)?.[1];
      if (upper !== undefined) {
        if (isPlatform) {
          context.report({ node, message: UPPER_LAYER_MESSAGE });
        } else if (
          ownDomain !== null &&
          !(upper === "server" && /^server\/router(\.ts)?$/.test(target))
        ) {
          context.report({ node, message: DOMAIN_UPPER_MESSAGE });
        }
        return;
      }
      const hit = DOMAIN_PATH.exec(target);
      if (!hit) return;
      const [, targetDomain, rest = ""] = hit;
      if (isPlatform) {
        context.report({ node, message: PLATFORM_MESSAGE });
        return;
      }
      if (targetDomain === ownDomain) return;
      if (rest === "" || rest === "index" || rest === "index.ts") return;
      if (/^routes(\/index(\.ts)?)?$/.test(rest)) {
        if (!isServer) context.report({ node, message: ROUTES_MESSAGE });
        return;
      }
      context.report({ node, message: DEEP_MESSAGE });
    };

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

export default rule;
