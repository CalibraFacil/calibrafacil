import type { ReactElement, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, PlusIcon } from "lucide-react";
import { Button } from "@calibra-facil/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
  CardTitle,
} from "@calibra-facil/ui/card";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { formatInstant } from "@calibra-facil/shared/format";

import { getCalibrationStatus } from "@/lib/calibration-status";
import { ootNoticeAnchor } from "@/features/out-of-tolerance/status";
import type { Asset, InstrumentNextAction } from "./instrument-timeline";

/** The anchor of the open impact assessment form on the page. */
export const OOT_ASSESSMENT_ANCHOR = "avaliacao-de-impacto";

function RequestCalibrationButton({
  asset,
  variant = "default",
}: {
  asset: Asset;
  variant?: "default" | "outline";
}) {
  return (
    <Button
      variant={variant}
      className="w-full"
      render={<Link to="/requests/new" search={{ assetIds: [asset.id] }} />}
    >
      <PlusIcon />
      Solicitar calibração
    </Button>
  );
}

/**
 * The card of an instrument that waits on nobody: where it stands relative to
 * its due date. The date itself lives in the properties, not here.
 */
function dueCopy(asset: Asset): { title: string; description: string } {
  const due = getCalibrationStatus(asset.nextCalibrationDate);
  switch (due.status) {
    case "OVERDUE":
      return {
        title: "Calibração vencida",
        description: `${due.description}. Peça a calibração para regularizar.`,
      };
    case "DUE_SOON":
      return {
        title: "Calibração vence em breve",
        description: `${due.description}. Peça com antecedência para não ficar sem o instrumento.`,
      };
    case "UNSCHEDULED":
      return {
        title: "Sem próxima calibração",
        description: "Peça uma calibração quando precisar.",
      };
    default:
      return {
        title: "Nada pendente com você",
        description: `${due.description}.`,
      };
  }
}

/**
 * The rail's first card: the one thing this instrument waits on, in a
 * sentence, with the button that does it. `null` action = the sources are
 * still loading.
 */
export function NextActionCard({
  asset,
  action,
  drifting,
  driftHref,
}: {
  asset: Asset;
  action: InstrumentNextAction | null;
  /** The reliability engine flags a drift: one line under the action. */
  drifting: boolean;
  /** Where the drift analysis lives (the "Deriva" tab). */
  driftHref: ReactElement;
}) {
  let title: string;
  let description: string;
  let primary: ReactNode = null;
  let secondary: ReactNode = null;

  if (action === null) {
    return (
      <Card size="sm" aria-busy="true">
        <CardPanel className="flex flex-col gap-3">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-8 w-full" />
        </CardPanel>
      </Card>
    );
  }

  switch (action.kind) {
    case "acknowledge": {
      // The §7.10 acknowledgement is taken only on Fora de tolerância, with
      // the whole notice in view: this card says what it covers and links to
      // that notice; it never confirms anything itself.
      const { notice } = action;
      const sent = notice.sentAt ?? notice.createdAt;
      title = "Aviso de fora de tolerância para confirmar";
      description = [
        `O laboratório avisou em ${formatInstant(sent, "date")} que este instrumento chegou fora de tolerância (aviso ${notice.ncNumber}${notice.certificateNumber ? `, certificado ${notice.certificateNumber}` : ""}).`,
        notice.affectedScope
          ? `Escopo afetado: ${notice.affectedScope}.`
          : null,
        "Leia o aviso e confirme o recebimento em Fora de tolerância.",
      ]
        .filter(Boolean)
        .join(" ");
      primary = (
        <Button
          className="w-full"
          render={
            <Link to="/out-of-tolerance" hash={ootNoticeAnchor(notice)} />
          }
        >
          Ler o aviso
          <ChevronRightIcon />
        </Button>
      );
      break;
    }
    case "assess":
      title = "Avalie o impacto do fora de tolerância";
      description = `Chegou fora de tolerância em ${formatInstant(action.event.detectedAt, "date")}. Registre se as medições feitas com ele foram afetadas.`;
      primary = (
        <Button
          className="w-full"
          render={<a href={`#${OOT_ASSESSMENT_ANCHOR}`} />}
        >
          Avaliar impacto
          <ChevronRightIcon />
        </Button>
      );
      break;
    case "quote":
      title = "Orçamento aguardando sua aprovação";
      description = `A ordem de serviço ${action.order.serviceOrderNumber} só continua depois da sua decisão.`;
      primary = (
        <Button
          className="w-full"
          render={
            <Link
              to="/service-orders/$id/quote"
              params={{ id: action.order.publicId }}
            />
          }
        >
          Revisar orçamento
          <ChevronRightIcon />
        </Button>
      );
      break;
    case "in-lab":
      title = "No laboratório";
      description = action.order
        ? `Ordem de serviço ${action.order.serviceOrderNumber}: ${action.order.statusLabel.toLocaleLowerCase("pt-BR")}. O certificado aparece na linha do tempo quando for emitido.`
        : "Em calibração. O certificado aparece na linha do tempo quando for emitido.";
      secondary = action.order ? (
        <Button
          variant="outline"
          className="w-full"
          render={
            <Link
              to="/service-orders/$id"
              params={{ id: action.order.publicId }}
            />
          }
        >
          Acompanhar a ordem de serviço
        </Button>
      ) : null;
      break;
    case "request": {
      const copy = dueCopy(asset);
      title = copy.title;
      description = copy.description;
      primary = <RequestCalibrationButton asset={asset} />;
      break;
    }
    case "none":
      title = "Instrumento inativo";
      description =
        "Este instrumento não está em uso; não há calibração a pedir.";
      break;
  }

  // A blocking step does not hide the request: it steps down to a secondary.
  if (
    (action.kind === "acknowledge" ||
      action.kind === "assess" ||
      action.kind === "quote") &&
    !asset.inLab &&
    asset.status === "ACTIVE"
  ) {
    secondary = <RequestCalibrationButton asset={asset} variant="outline" />;
  }

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription className="text-pretty">{description}</CardDescription>
      </CardHeader>
      {primary || secondary || drifting ? (
        <CardPanel className="flex flex-col gap-2">
          {primary}
          {secondary}
          {drifting ? (
            <p className="text-xs text-muted-foreground">
              Deriva detectada no histórico.{" "}
              <Button
                variant="link"
                size="xs"
                className="h-auto! p-0"
                render={driftHref}
              >
                Ver análise
              </Button>
            </p>
          ) : null}
        </CardPanel>
      ) : null}
    </Card>
  );
}
