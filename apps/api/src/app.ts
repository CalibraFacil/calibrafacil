import { Hono } from "hono";
import { applyBodyLimit } from "./server/body-limit";
import { applyCors } from "./server/cors";
import { applyRequestObservability } from "./server/observability";
import { applyValidationErrorShape } from "./server/validation-error-shape";
import { applyOriginGuard } from "./server/origin-guard";
import { applyRateLimit } from "./server/rate-limit";
import { applyErrorHandling } from "./server/error-handling";
import { applyRuntimeEnv } from "./server/runtime-env";
import { applySecurityHeaders } from "./server/security-headers";
import { mountAuthRoutes } from "./server/auth-routes";
import { mountApiRoutes } from "./server/route-mounts";
import type { Env } from "./server/env";
import { installMethodEngine, type MethodEngine } from "./lib/method-engine";

export type ApiAppDependencies = {
  methodEngine: MethodEngine;
};

export function createApiApp(dependencies: ApiAppDependencies) {
  installMethodEngine(dependencies.methodEngine);
  const app = new Hono<{ Bindings: Env }>();

  applyRequestObservability(app);
  applyCors(app);
  applySecurityHeaders(app);
  applyOriginGuard(app);
  applyRateLimit(app);
  applyBodyLimit(app);
  applyRuntimeEnv(app);
  applyErrorHandling(app);
  applyValidationErrorShape(app);
  mountAuthRoutes(app);

  return mountApiRoutes(app);
}
