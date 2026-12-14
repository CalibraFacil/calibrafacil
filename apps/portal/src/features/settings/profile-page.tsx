import { t } from "@lingui/core/macro";
import { LogOutIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";

import {
  portalSignOut,
  usePortalSession,
} from "@calibra-facil/auth/portal-client";

import { Avatar, AvatarFallback, AvatarImage } from "@calibra-facil/ui/avatar";
import { Button } from "@calibra-facil/ui/button";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { DetailsItem, DetailsList } from "@calibra-facil/ui/details-list";
import { Panel, PanelHeader } from "@calibra-facil/ui/instrument-panel";

import { portalAccessesQueryOptions } from "@/features/shell/portal-startup";

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

async function handleSignOut() {
  await portalSignOut({
    fetchOptions: {
      onSuccess: () => {
        window.location.href = "/sign-in";
      },
    },
  });
}

export function ProfileSettingsPage() {
  const { data: session, isPending } = usePortalSession();
  const { data: accesses } = useQuery(portalAccessesQueryOptions());
  const activeAccess = accesses?.find((access) => access.active);

  if (isPending) {
    return (
      <Panel className="space-y-4 p-5">
        <Skeleton className="h-5 w-32" />
        <div className="flex items-center gap-4">
          <Skeleton className="size-14 rounded-xl" />
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </div>
        <Skeleton className="h-16 w-full" />
      </Panel>
    );
  }

  const user = session?.user;
  if (!user) return null;

  return (
    <div className="flex flex-col gap-6">
      <Panel className="p-5">
        <PanelHeader
          title={t`Perfil`}
          description={t`Seus dados de acesso ao portal do cliente.`}
        />
        <div className="mt-5 flex items-center gap-4">
          <Avatar className="size-14 rounded-xl">
            <AvatarImage src={user.image ?? ""} alt={user.name} />
            <AvatarFallback className="rounded-xl text-base font-semibold">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{user.name}</p>
            <p className="truncate text-sm text-muted-foreground">
              {user.email}
            </p>
          </div>
        </div>
        <DetailsList className="mt-5">
          <DetailsItem label={t`Empresa`}>
            {activeAccess?.name ?? t`Nenhuma selecionada`}
          </DetailsItem>
          <DetailsItem label={t`Acesso`}>{t`Portal do cliente`}</DetailsItem>
          <DetailsItem
            label={t`Entrada`}
          >{t`Link por e-mail, sem senha`}</DetailsItem>
        </DetailsList>
        <p className="mt-3 text-xs text-muted-foreground text-pretty">{t`O e-mail de acesso é definido pelo laboratório que gerencia o seu convite.`}</p>
      </Panel>

      <Panel className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{t`Sair do portal`}</h2>
          <p className="text-sm text-muted-foreground">{t`Encerra a sessão neste navegador.`}</p>
        </div>
        <Button variant="outline" onClick={() => void handleSignOut()}>
          <LogOutIcon />
          {t`Sair`}
        </Button>
      </Panel>
    </div>
  );
}
