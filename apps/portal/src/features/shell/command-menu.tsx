import { t } from "@lingui/core/macro";
import { useRef, useState, type RefObject } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Command } from "cmdk";
import { ChevronRightIcon, SearchIcon, type LucideIcon } from "lucide-react";

import { cn } from "@calibra-facil/ui/utils";
import { usePortalKeys } from "@/lib/portal-keys";
import { getCalibrationStatus } from "@/lib/calibration-status";
import { PORTAL_ICONS } from "@/components/portal-icons";
import { portalCommandRoutes } from "@/lib/route-registry";
import { Dialog, DialogPopup } from "@calibra-facil/ui/dialog";
import { StatusPill } from "@/components/status-pill";
import { portalApi } from "@/lib/portal-api";

type AssetHit = {
  id: number;
  publicId: string;
  name: string;
  tag: string;
  serialNumber: string;
  nextCalibrationDate: string | null;
};

type CertificateHit = {
  id: number;
  jobId: string;
  assetName: string;
  assetTag: string;
};

/** The palette is best-effort: a failed or malformed search is an empty list. */
async function searchAssets(query: string): Promise<Array<AssetHit>> {
  try {
    const result = await portalApi.assets.list({
      query: { query, page: 1, limit: 5 },
    });
    return result.data;
  } catch {
    return [];
  }
}

async function searchCertificates(
  query: string,
): Promise<Array<CertificateHit>> {
  try {
    const result = await portalApi.certificates.list({
      query: { query, page: 1, limit: 5 },
    });
    return result.data;
  } catch {
    return [];
  }
}

export function CommandMenu({
  open,
  onOpenChange,
  returnFocusRef,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets focus back on dismiss; a navigation lets the new page take it. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const navigate = useNavigate();
  // The "Ir para" pages and the actions are the registry's `command` entries
  // (read at render: their labels follow the active language).
  const commandRoutes = portalCommandRoutes();
  const pageRoutes = commandRoutes.filter((route) => route.kind === "page");
  const actionRoutes = commandRoutes.filter((route) => route.kind === "action");
  const [query, setQuery] = useState("");
  const term = query.trim();
  const isSearching = term.length >= 2;

  const keys = usePortalKeys();
  const { data: assets = [] } = useQuery({
    queryKey: keys.commandAssets(term),
    enabled: open && isSearching,
    queryFn: () => searchAssets(term),
    staleTime: 30_000,
  });

  const { data: certificates = [] } = useQuery({
    queryKey: keys.commandCertificates(term),
    enabled: open && isSearching,
    queryFn: () => searchCertificates(term),
    staleTime: 30_000,
  });

  const navigatedRef = useRef(false);

  function run(action: () => void) {
    navigatedRef.current = true;
    onOpenChange(false);
    setQuery("");
    action();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup
        data-command-menu=""
        finalFocus={() => {
          // A chosen command navigates and its page takes focus; Esc, an
          // outside click or the shortcut again go back to where the user was.
          const navigated = navigatedRef.current;
          navigatedRef.current = false;
          if (navigated) return false;
          const target = returnFocusRef?.current;
          return target?.isConnected ? target : true;
        }}
        showCloseButton={false}
        className="overflow-hidden sm:max-w-xl"
      >
        <Command
          shouldFilter={false}
          label={t`Buscar no portal`}
          className="flex flex-col"
        >
          <div className="border-border/70 flex items-center gap-2.5 border-b px-4">
            <SearchIcon className="text-muted-foreground size-4 shrink-0" />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={t`Buscar instrumentos, certificados, solicitações…`}
              className="placeholder:text-muted-foreground h-12 w-full bg-transparent text-sm outline-none"
            />
            <kbd className="text-muted-foreground bg-muted hidden rounded px-1.5 py-0.5 text-[10px] font-medium sm:inline-block">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[60vh] overflow-y-auto overflow-x-hidden p-2">
            {isSearching ? (
              <Command.Empty className="text-muted-foreground py-8 text-center text-sm">
                {t`Nenhum resultado para “${term}”.`}
              </Command.Empty>
            ) : null}

            {!isSearching ? (
              <>
                <Group heading={t`Ir para`}>
                  {pageRoutes.map((route) => (
                    <Item
                      key={route.to}
                      icon={PORTAL_ICONS[route.icon]}
                      label={route.label}
                      onSelect={() => run(() => navigate({ to: route.to }))}
                    />
                  ))}
                </Group>
                <Group heading={t`Ações`}>
                  {actionRoutes.map((route) => (
                    <Item
                      key={route.to}
                      icon={PORTAL_ICONS[route.icon]}
                      label={route.label}
                      onSelect={() => run(() => navigate({ to: route.to }))}
                    />
                  ))}
                </Group>
              </>
            ) : null}

            {isSearching && assets.length > 0 ? (
              <Group heading={t`Instrumentos`}>
                {assets.map((asset) => {
                  const status = getCalibrationStatus(
                    asset.nextCalibrationDate,
                  );
                  return (
                    <Item
                      key={`asset-${asset.id}`}
                      icon={PORTAL_ICONS.assets}
                      label={asset.name}
                      hint={`${asset.tag} · ${asset.serialNumber}`}
                      monoHint
                      trailing={
                        <StatusPill tone={status.tone} size="sm">
                          {status.label}
                        </StatusPill>
                      }
                      onSelect={() =>
                        run(() =>
                          navigate({
                            to: "/assets/$id",
                            params: { id: asset.publicId },
                          }),
                        )
                      }
                    />
                  );
                })}
              </Group>
            ) : null}

            {isSearching && certificates.length > 0 ? (
              <Group heading={t`Certificados`}>
                {certificates.map((certificate) => (
                  <Item
                    key={`cert-${certificate.id}`}
                    icon={PORTAL_ICONS.certificates}
                    label={certificate.jobId}
                    monoLabel
                    hint={`${certificate.assetName} · ${certificate.assetTag}`}
                    onSelect={() =>
                      run(() =>
                        navigate({
                          to: "/certificates/$id",
                          params: { id: certificate.jobId },
                        }),
                      )
                    }
                  />
                ))}
              </Group>
            ) : null}
          </Command.List>
        </Command>
      </DialogPopup>
    </Dialog>
  );
}

function Group({
  heading,
  children,
}: {
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <Command.Group
      heading={heading}
      className="text-muted-foreground [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-mono [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.12em]"
    >
      {children}
    </Command.Group>
  );
}

function Item({
  icon: Icon,
  label,
  hint,
  monoLabel = false,
  monoHint = false,
  trailing,
  onSelect,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Render the label as a console identifier (font-mono tabular-nums). */
  monoLabel?: boolean;
  /** Render the hint as a console identifier (font-mono tabular-nums). */
  monoHint?: boolean;
  trailing?: React.ReactNode;
  onSelect: () => void;
}) {
  return (
    <Command.Item
      value={`${label} ${hint ?? ""}`}
      onSelect={onSelect}
      className={cn(
        "group flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm",
        "data-[selected=true]:bg-muted",
      )}
    >
      <span className="bg-muted text-muted-foreground group-data-[selected=true]:bg-background flex size-8 shrink-0 items-center justify-center rounded-lg">
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "truncate font-medium",
            monoLabel && "font-mono tabular-nums",
          )}
        >
          {label}
        </p>
        {hint ? (
          <p
            className={cn(
              "text-muted-foreground truncate text-xs",
              monoHint && "font-mono tabular-nums",
            )}
          >
            {hint}
          </p>
        ) : null}
      </div>
      {trailing ?? (
        <ChevronRightIcon className="text-muted-foreground/0 size-4 shrink-0 transition-colors group-data-[selected=true]:text-muted-foreground" />
      )}
    </Command.Item>
  );
}
