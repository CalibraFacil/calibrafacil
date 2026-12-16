import { t } from "@lingui/core/macro";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LockKeyholeIcon } from "lucide-react";

import { formatInstant } from "@calibra-facil/shared/format";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@calibra-facil/ui/card";
import { Skeleton } from "@calibra-facil/ui/skeleton";

import {
  PublicShell,
  PublicStatusCard,
} from "@/features/branding/public-shell";
import { portalShellApi } from "@/lib/portal-clients/shell";
import { portalPublicKeys } from "@/lib/portal-keys";

export function PrivacyPage() {
  const privacy = useQuery({
    queryKey: portalPublicKeys.privacy,
    queryFn: () => portalShellApi.privacy(),
  });
  const data = privacy.data;
  const updatedAt = data?.noticeUpdatedAt
    ? formatInstant(new Date(data.noticeUpdatedAt), "date")
    : null;
  const officer = data?.officer ?? null;
  const labName = data?.labName ?? null;
  const officerLines = officer
    ? [officer.name, officer.title, officer.email, officer.phone].filter(
        (line): line is string => Boolean(line),
      )
    : [];

  return (
    <PublicShell
      align="top"
      width="lg"
      footer={<Link to="/sign-in">{t`Voltar para o portal`}</Link>}
    >
      {privacy.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : !data || (!data.notice && !officer) ? (
        <PublicStatusCard
          icon={LockKeyholeIcon}
          title={t`Privacidade`}
          description={t`O laboratório ainda não publicou um aviso de privacidade. Fale com ele para saber como trata seus dados.`}
        />
      ) : (
        <div className="flex w-full flex-col gap-6">
          <h1 className="font-heading font-semibold text-xl tracking-tight">
            {labName ? t`Privacidade em ${labName}` : t`Privacidade`}
          </h1>
          {officer ? (
            <Card>
              <CardHeader>
                <CardTitle>{t`Responsável pela proteção de dados pessoais`}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col gap-1 text-sm">
                  {officerLines.map((line) => (
                    <li key={line}>
                      {line.includes("@") ? (
                        <a
                          className="text-link underline-offset-2 hover:underline"
                          href={`mailto:${line}`}
                        >
                          {line}
                        </a>
                      ) : (
                        line
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}
          {data.notice ? (
            <Card>
              <CardHeader>
                <CardTitle>{t`Aviso de privacidade`}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="whitespace-pre-wrap text-sm leading-relaxed">
                  {data.notice}
                </div>
                {updatedAt ? (
                  <p className="text-muted-foreground text-xs">
                    {t`Atualizado em ${updatedAt}`}
                  </p>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </PublicShell>
  );
}
