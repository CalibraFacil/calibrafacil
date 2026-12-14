import { useQueryClient } from "@tanstack/react-query";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";

import { portalShellApi } from "@/lib/portal-clients/shell";
import { watchOtherTabAccess } from "@/lib/portal-access-sync";

export function CrossTabAccessSync() {
  const queryClient = useQueryClient();

  useMountEffect(() =>
    watchOtherTabAccess(queryClient, (accessId) =>
      portalShellApi.setActiveAccess({ body: { accessId } }),
    ),
  );

  return null;
}
