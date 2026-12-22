import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import { SITE_LOCALES, pageLocale, type SiteLocale } from "@/i18n";
import { REPOSITORY_URL } from "@/lib/site";

import { POINTS } from "./calibration-example";
import { Nowrap } from "./citation";
import { LANGUAGE_NAMES } from "./language-link";
import { formatUncertaintyGrams } from "./report-format";
import {
  BODY,
  Container,
  EXTERNAL,
  SPLIT,
  SectionHead,
  TEXT_LINK,
} from "./section";
import { Shot, preloadShot } from "./shot";
import {
  certificatePhoneResults,
  certificatePhoneTitle,
  certificatePage,
  verificationShot,
} from "./shots";

const SIGNING_URL = `${REPOSITORY_URL}/tree/main/packages/signing`;

function CertificateLanguages({
  chosen,
  onChoose,
}: {
  chosen: SiteLocale;
  onChoose: (locale: SiteLocale) => void;
}) {
  return (
    <div
      role="group"
      aria-label={t`Idioma do certificado`}
      className="grid max-w-[30rem] grid-cols-2 gap-0.5 rounded-[10px] bg-ghost p-0.5 sm:grid-cols-4"
    >
      {SITE_LOCALES.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === chosen}
          onClick={() => onChoose(locale)}
          className={cn(
            "h-10 cursor-pointer rounded-lg px-2 text-[0.875rem] font-medium text-tx-2 transition-colors duration-150 ease-out outline-none hover:text-tx focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11",
            locale === chosen && "bg-s1 text-tx shadow-sm dark:bg-s3",
          )}
        >
          {LANGUAGE_NAMES[locale]}
        </button>
      ))}
    </div>
  );
}

export function CertificateSection() {
  const page = pageLocale();
  const [chosen, setChosen] = useState<SiteLocale>(page);
  const [shown, setShown] = useState<SiteLocale>(page);
  const latest = useRef<SiteLocale>(page);
  const expanded = formatUncertaintyGrams(POINTS[0]?.expanded ?? 0);

  const choose = (locale: SiteLocale) => {
    latest.current = locale;
    setChosen(locale);
    const show = () => {
      if (latest.current === locale) setShown(locale);
    };
    preloadShot(certificatePage(), locale).then(show, show);
  };

  return (
    <section
      id="certificado"
      aria-labelledby="certificado-title"
      className="py-20 sm:py-28 lg:py-36"
    >
      <Container>
        <SectionHead
          id="certificado-title"
          title={<Trans>O cliente confere o certificado sozinho</Trans>}
        >
          <Trans>
            O QR code do papel abre uma página pública que confirma o registro.
          </Trans>
        </SectionHead>
      </Container>

      <div className="mt-10 bg-s3 sm:mt-16 dark:bg-s1">
        <Container
          className={cn(SPLIT, "items-center gap-y-6 py-8 sm:py-16 lg:py-20")}
        >
          <div className="c-sheet mx-auto w-full max-w-[43rem] p-4 sm:p-9">
            <Shot
              spec={certificatePage()}
              locale={shown}
              className="max-sm:hidden"
            />
            <div className="sm:hidden">
              <Shot spec={certificatePhoneTitle()} locale={shown} />
              <Shot
                spec={certificatePhoneResults()}
                locale={shown}
                className="mt-4"
              />
            </div>
          </div>
          <div className="c-window mx-auto w-full max-w-[27.5rem] rounded-[20px]">
            <Shot spec={verificationShot()} locale={shown} />
          </div>
        </Container>
      </div>

      <Container className={cn(SPLIT, "mt-10 items-start gap-y-12 sm:mt-14")}>
        <div>
          <h3 className="text-xl font-medium tracking-[-0.025em] text-tx sm:text-[1.625rem]">
            <Trans>No idioma do cliente</Trans>
          </h3>
          <p className={cn(BODY, "mt-3 max-w-[30rem]")}>
            <Trans>
              Troque o idioma. Os números não mudam: a primeira linha dos
              resultados traz os {expanded} g do cálculo acima.
            </Trans>
          </p>
          <div className="mt-6">
            <CertificateLanguages chosen={chosen} onChoose={choose} />
          </div>
        </div>
        <div>
          <h3 className="text-xl font-medium tracking-[-0.025em] text-tx sm:text-[1.625rem]">
            <Trans>A página diz o que o PDF é</Trans>
          </h3>
          <p className={cn(BODY, "mt-3")}>
            <Trans>
              No Brasil, com o certificado A1 <Nowrap>ICP-Brasil</Nowrap> do
              laboratório, o PDF sai assinado em PAdES e a página confere a
              assinatura. Sem ele, como nesta demonstração, a página avisa que o
              PDF não tem assinatura.
            </Trans>
          </p>
          <p className="mt-4 text-[0.9375rem]">
            <a href={SIGNING_URL} {...EXTERNAL} className={TEXT_LINK}>
              <Trans>Código da assinatura</Trans>
            </a>
          </p>
        </div>
      </Container>
    </section>
  );
}
