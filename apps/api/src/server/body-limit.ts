import { readRuntimeConfig } from "@calibra-facil/config";
import type { ApiErrorBody } from "@calibra-facil/contracts";
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { Env } from "./env";

export function applyBodyLimit(app: Hono<{ Bindings: Env }>) {
  app.use(
    "/api/*",
    bodyLimit({
      maxSize: readRuntimeConfig().maxBodyBytes,
      onError: (c) =>
        c.json(
          {
            error: "O conteúdo enviado é maior do que o permitido.",
            code: "payload_too_large",
          } satisfies ApiErrorBody,
          413,
        ),
    }),
  );
}
