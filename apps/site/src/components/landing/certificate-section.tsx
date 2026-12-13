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

/**
 * The certificate and the page its QR code opens, side by side with equal
 * tops: on the left the paper (its title, the standards, the QR code and the
 * results) with what signing adds under it, on the right the public page at
 * the width it was captured at. On a tablet the two stack at full width; on
 * a phone the paper keeps its title and the QR code.
 */
export function CertificateSection() {
  // On the English page the caption is visible: it says the certificate is
  // issued in Portuguese.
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
              Aprovada, a calibração congela e vira o PDF da{" "}
              <Nowrap>ISO/IEC 17025</Nowrap> §7.8. O QR code do documento abre
              uma página pública que confere o registro e compara o arquivo, sem
              ninguém ligar para o laboratório.
            </Trans>
          </p>
        </div>

        {/* An equal-height pair: the paper on the left, and on the right
            the public page its QR code opens with what signing adds under
            it, the two columns sharing their top and bottom edges. */}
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
            {/* The product issues certificates in pt-BR only (the PDF is
                rendered on the server, which never switches language), so
                an English reader is told what they are looking at. */}
            <figcaption
              className={
                noted
                  ? "mt-3 text-[0.8125rem] leading-[1.55] text-tx-2"
                  : "sr-only"
              }
            >
              <Trans>
                O certificado CAL-2026-0093, gerado pelo modelo de certificado
                do sistema.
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
                  Com o certificado A1 <Nowrap>ICP-Brasil</Nowrap> do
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
