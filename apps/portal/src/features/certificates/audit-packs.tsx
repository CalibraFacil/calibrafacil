import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { formatFileSize, pluralize } from "@calibra-facil/shared/format";
import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Download04Icon, FolderZipIcon } from "@hugeicons/core-free-icons";
import type { DateRange } from "react-day-picker";
import { toast } from "@calibra-facil/ui/toast-facade";

import { Button } from "@calibra-facil/ui/button";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { DateRangePicker } from "@calibra-facil/ui/date-range-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@calibra-facil/ui/dialog";
import { Label } from "@calibra-facil/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@calibra-facil/ui/native-select";
import { Panel } from "@calibra-facil/ui/instrument-panel";
import { StatusPill } from "@/components/status-pill";
import { usePortalUnits } from "@/features/fleet/queries";
import type { PortalAuditPack } from "@calibra-facil/contracts/portal-client";
import { useAuditPacks, useRequestAuditPack } from "./queries";
import { portalApi } from "@/lib/portal-api";

type AuditPack = PortalAuditPack;
type AuditPackStatus = AuditPack["status"];

function toDateParam(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatPeriod(dateFrom: string, dateTo: string): string {
  const br = (value: string) => {
    const [year, month, day] = value.split("-");
    return year && month && day ? `${day}/${month}/${year}` : value;
  };
  return `${br(dateFrom)} – ${br(dateTo)}`;
}

function defaultDateRange(): DateRange {
  const to = new Date();
  const from = new Date();
  from.setFullYear(from.getFullYear() - 1);
  return { from, to };
}

const STATUS_PILL: Record<
  AuditPackStatus,
  { label: string; tone: SignalTone }
> = {
  PENDING: { label: "Preparando", tone: "info" },
  PROCESSING: { label: "Preparando", tone: "info" },
  COMPLETED: { label: "Pronto", tone: "ok" },
  FAILED: { label: "Falhou", tone: "critical" },
};

function AuditPackDownloadButton({ pack }: { pack: AuditPack }) {
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      const { url, filename } = await portalApi.auditPacks.download(
        { params: { id: pack.id } },
        { serverErrorMessage: true },
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Falha ao baixar o pacote.",
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void handleDownload()}
      loading={isDownloading}
    >
      <HugeiconsIcon icon={Download04Icon} />
      Baixar ZIP
    </Button>
  );
}

function AuditPackDialog() {
  const unitsQuery = usePortalUnits();
  const units = unitsQuery.data?.units ?? [];
  const showUnitFilter = units.length > 1;

  const [open, setOpen] = useState(false);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(
    defaultDateRange,
  );
  const [unitId, setUnitId] = useState<number | null>(null);
  const [includeCertificates, setIncludeCertificates] = useState(true);
  const [includeFleetReport, setIncludeFleetReport] = useState(true);
  const [includeVerificationIndex, setIncludeVerificationIndex] =
    useState(true);

  const requestMutation = useRequestAuditPack({
    onSuccess: () => {
      setOpen(false);
      toast.success(
        "Pacote em preparação. Você receberá um e-mail quando estiver pronto.",
      );
    },
    onError: (error) => {
      toast.error(error.message || "Falha ao solicitar o pacote.");
    },
  });

  const hasContent =
    includeCertificates || includeFleetReport || includeVerificationIndex;
  const canSubmit =
    Boolean(dateRange?.from && dateRange?.to) &&
    hasContent &&
    !requestMutation.isPending;

  const handleSubmit = () => {
    if (!dateRange?.from || !dateRange.to) return;
    requestMutation.mutate({
      dateFrom: toDateParam(dateRange.from),
      dateTo: toDateParam(dateRange.to),
      ...(unitId !== null ? { unitId } : {}),
      include: {
        certificates: includeCertificates,
        fleetReport: includeFleetReport,
        verificationIndex: includeVerificationIndex,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <HugeiconsIcon icon={FolderZipIcon} />
            Gerar pacote
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Pacote de auditoria</DialogTitle>
          <DialogDescription>
            Um único ZIP com os certificados do período, o relatório de situação
            dos instrumentos e o índice com os links de verificação, pronto para
            apresentar em auditorias.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Período (data de aprovação)</Label>
            <DateRangePicker
              value={dateRange}
              onChange={setDateRange}
              placeholder="Selecione o período"
            />
          </div>

          {showUnitFilter && (
            <div className="space-y-2">
              <Label htmlFor="audit-pack-unit">Unidade</Label>
              <NativeSelect
                id="audit-pack-unit"
                value={unitId === null ? "" : String(unitId)}
                onChange={(event) => {
                  const value = event.target.value;
                  setUnitId(value ? Number.parseInt(value, 10) : null);
                }}
                className="w-full"
              >
                <NativeSelectOption value="">
                  Todas as unidades
                </NativeSelectOption>
                {units.map((unit) => (
                  <NativeSelectOption key={unit.id} value={String(unit.id)}>
                    {unit.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          )}

          <div className="space-y-2">
            <Label>Conteúdo</Label>
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={includeCertificates}
                  onCheckedChange={(checked) =>
                    setIncludeCertificates(checked === true)
                  }
                />
                Certificados (PDF)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={includeFleetReport}
                  onCheckedChange={(checked) =>
                    setIncludeFleetReport(checked === true)
                  }
                />
                Relatório de situação da frota (PDF + XLSX)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={includeVerificationIndex}
                  onCheckedChange={(checked) =>
                    setIncludeVerificationIndex(checked === true)
                  }
                />
                Índice com links de verificação
              </label>
            </div>
            {!hasContent && (
              <p className="text-destructive-foreground text-xs">
                Selecione ao menos um conteúdo para o pacote.
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={requestMutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit && !requestMutation.isPending}
            loading={requestMutation.isPending}
          >
            Gerar pacote
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AuditPackRow({ pack }: { pack: AuditPack }) {
  const pill: { label: string; tone: SignalTone } = pack.expired
    ? { label: "Expirado", tone: "neutral" }
    : STATUS_PILL[pack.status];

  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium tabular-nums">
            {formatPeriod(pack.dateFrom, pack.dateTo)}
          </span>
          <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
        </div>
        <p className="text-muted-foreground text-xs">
          {pack.unitName ? `${pack.unitName} · ` : ""}
          {pack.status === "COMPLETED" && pack.certificateCount !== null
            ? pluralize(pack.certificateCount, "certificado", "certificados")
            : null}
          {pack.status === "COMPLETED" && pack.fileSizeBytes
            ? ` · ${formatFileSize(pack.fileSizeBytes)}`
            : null}
          {pack.status === "FAILED"
            ? "Não foi possível gerar o pacote. Tente novamente."
            : null}
          {pack.status === "PENDING" || pack.status === "PROCESSING"
            ? "Preparando pacote… Você receberá um e-mail quando estiver pronto."
            : null}
          {pack.expired
            ? "Download expirado. Gere um novo pacote se necessário."
            : null}
        </p>
      </div>
      {pack.status === "COMPLETED" && !pack.expired && (
        <AuditPackDownloadButton pack={pack} />
      )}
    </li>
  );
}

/**
 * Audit-pack section of the certificates page: request dialog + the list of
 * recent packs with live status (polls while a pack is being generated).
 */
export function AuditPacksPanel() {
  const { data } = useAuditPacks();
  const packs = data?.data ?? [];

  return (
    <Panel aria-labelledby="audit-packs-title" className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <HugeiconsIcon
              icon={FolderZipIcon}
              aria-hidden
              className="size-[18px]"
            />
          </span>
          <div className="min-w-0">
            <h2 id="audit-packs-title" className="text-sm font-semibold">
              Pacote de auditoria
            </h2>
            <p className="text-sm text-muted-foreground text-pretty">
              Todos os certificados de um período em um único ZIP, com os links
              públicos de verificação.
            </p>
          </div>
        </div>
        <AuditPackDialog />
      </div>
      {packs.length > 0 && (
        <ul className="divide-y border-t">
          {packs.map((pack) => (
            <AuditPackRow key={pack.id} pack={pack} />
          ))}
        </ul>
      )}
    </Panel>
  );
}
