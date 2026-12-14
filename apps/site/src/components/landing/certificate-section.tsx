import { Trans } from "@lingui/react/macro";

import { cn } from "@calibra-facil/ui/utils";

import { pageLocale } from "@/i18n";

import { REPOSITORY_URL } from "@/lib/site";

import { Nowrap } from "./citation";
import {
  Container,
  EXTERNAL,
  LEDE,
  PROOF_LINK,
  SectionTitle,
  SubTitle,
  reveal,
} from "./section";
import { Frame, Shot } from "./shot";
import {
  certificatePage,
  certificatePhoneResults,
  certificatePhoneTitle,
  verificationShot,
} from "./shots";

const SIGNING_URL = `${REPOSITORY_URL}/tree/main/packages/signing`;

export function CertificateSection() {
  const noted = pageLocale() !== "pt-BR";
  return (
    <section
      id="certificado"
      aria-labelledby="certificado-title"
      className="bg-stage"
    >
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="certificado-title">
            <Trans>O cliente confere o certificado sozinho</Trans>
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            <Trans>
              Aprovada, a calibração congela e vira o certificado em PDF com o
              que a <Nowrap>ISO/IEC 17025</Nowrap> pede. O QR code do documento
              abre uma página pública que confere o registro e compara o
              arquivo, sem ninguém ligar para o laboratório.
            </Trans>
          </p>
        </div>

        <div className="mt-12 grid gap-10 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-stretch lg:gap-12">
          <figure
            {...reveal(1)}
            className={cn("m-0 min-w-0", noted && "lg:flex lg:flex-col")}
          >
            <div
              className={cn(
                "c-sheet p-4 sm:w-fit sm:p-6",
                noted ? "lg:flex-1" : "lg:h-full",
              )}
            >
              <Shot
                spec={certificatePage()}
                className="max-sm:hidden sm:w-[600px]"
              />
              <div className="sm:hidden">
                <Shot spec={certificatePhoneTitle()} />
                <Shot spec={certificatePhoneResults()} className="mt-4" />
              </div>
            </div>
            <figcaption
              className={
                noted
                  ? "mt-3 text-[0.8125rem] leading-[1.55] text-tx-2"
                  : "sr-only"
              }
            >
              <Trans>
                O certificado CAL-2026-0093, em português, gerado pelo modelo de
                certificado do sistema, que também o emite em inglês, francês e
                espanhol.
              </Trans>
            </figcaption>
          </figure>
          <div className="flex min-w-0 flex-col gap-8 lg:justify-between">
            <figure {...reveal(2)} className="m-0">
              <Frame>
                <Shot spec={verificationShot()} />
              </Frame>
              <figcaption className="sr-only">
                <Trans>
                  A página pública que o QR code do certificado abre.
                </Trans>
              </figcaption>
            </figure>
            <div {...reveal(3)}>
              <SubTitle>
                <Trans>A página diz o que o PDF é</Trans>
              </SubTitle>
              <p className="mt-3 text-[0.9375rem] leading-[1.6] text-tx-2">
                <Trans>
                  No Brasil, com o certificado A1 <Nowrap>ICP-Brasil</Nowrap> do
                  laboratório, o PDF sai assinado em PAdES e a página confere a
                  assinatura. Sem ele, como nesta demonstração, a página avisa
                  que o PDF não tem assinatura.
                </Trans>
              </p>
              <a
                href={SIGNING_URL}
                {...EXTERNAL}
                className={cn(PROOF_LINK, "mt-3")}
              >
                <Trans>Código da assinatura</Trans>
              </a>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
