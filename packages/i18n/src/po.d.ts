// A `.po` catalog imported through @lingui/vite-plugin compiles to its
// messages on the fly (no `lingui compile` step).
declare module "*.po" {
  import type { Messages } from "@lingui/core";
  export const messages: Messages;
}
