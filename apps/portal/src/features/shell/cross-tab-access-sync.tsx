import { useQueryClient } from "@tanstack/react-query";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";

import { portalApi } from "@/lib/portal-api";
import { watchOtherTabAccess } from "@/lib/portal-access-sync";

export function CrossTabAccessSync() {
  const queryClient = useQueryClient();

  useMountEffect(() =>
    watchOtherTabAccess(queryClient, (accessId) =>
      portalApi.shell.setActiveAccess({ body: { accessId } }),
    ),
  );

  return null;
}
