import { t } from "@lingui/core/macro";
import { Link } from "@tanstack/react-router";
import { CalibrationCertificateIcon } from "@calibra-facil/ui/metrology-icons";

import { Button } from "@calibra-facil/ui/button";
import { EmptyState } from "@calibra-facil/ui/empty";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { isPortalNotFound } from "@/lib/api-fetch";
import { useAssetDetail } from "@/features/assets/queries";
import { CertificateDetailView } from "./certificate-detail-view";
import {
  instrumentNextCalibration,
  type InstrumentNextCalibration,
} from "./verdict";
import { useCertificateDetail } from "./queries";

/** `id` is the certificate's job code (`jobId`). */
export function CertificateDetailPage({ id }: { id: string }) {
  const {
    data: certificate,
    isLoading,
    error,
    isFetching,
    refetch,
  } = useCertificateDetail(id);
  // The next calibration belongs to the instrument, not to the certificate
  // (whose `dueDate` is the lab's job deadline): read it from the asset.
  const asset = useAssetDetail(certificate?.assetPublicId ?? "", {
    enabled: Boolean(certificate),
  });
  const nextCalibration: InstrumentNextCalibration | null = !certificate
    ? null
    : asset.data
      ? instrumentNextCalibration(certificate, asset.data)
      : asset.isPending
        ? { state: "loading" }
        : null;

  if (isLoading) {
    return (
      <PortalPage aria-busy="true">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Skeleton className="h-64 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </PortalPage>
    );
  }

  // Full-page error only when there is nothing to show: a failed background
  // refetch (window focus) keeps the loaded certificate and says so inline.
  if (error && !certificate && !isPortalNotFound(error)) {
    return (
      <PortalPage>
        <QueryErrorAlert
          title={t`Não foi possível carregar o certificado`}
          onRetry={() => void refetch()}
          retrying={isFetching}
        />
      </PortalPage>
    );
  }

  if (!certificate) {
    return (
      <PortalPage>
        <EmptyState
          icon={CalibrationCertificateIcon}
          titleAs="h2"
          title={t`Certificado não encontrado`}
          description={t`Este certificado não existe ou não está disponível para o seu acesso.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/certificates" />}
            >{t`Ver certificados`}</Button>
          }
        />
      </PortalPage>
    );
  }

  return (
    <CertificateDetailView
      certificate={certificate}
      nextCalibration={nextCalibration}
      notice={
        error ? (
          <RefetchErrorAlert
            onRetry={() => void refetch()}
            retrying={isFetching}
          />
        ) : null
      }
    />
  );
}
