import { cn } from "@calibra-facil/ui/utils";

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
  CERTIFICATE_PAGE,
  CERTIFICATE_PHONE_RESULTS,
  CERTIFICATE_PHONE_TITLE,
  VERIFICATION_SHOT,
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
  return (
    <section
      id="certificado"
      aria-labelledby="certificado-title"
      className="bg-stage"
    >
      <Container className="py-16 sm:py-24">
        <div {...reveal()} className="max-w-[44rem]">
          <SectionTitle id="certificado-title">
            O cliente confere o certificado sozinho
          </SectionTitle>
          <p className={cn(LEDE, "mt-4")}>
            Aprovada, a calibração congela e vira o PDF da{" "}
            <Nowrap>ISO/IEC 17025</Nowrap> §7.8. O QR code do documento abre uma
            página pública que confere o registro e compara o arquivo, sem
            ninguém ligar para o laboratório.
          </p>
        </div>

        {/* An equal-height pair: the paper on the left, and on the right
            the public page its QR code opens with what signing adds under
            it, the two columns sharing their top and bottom edges. */}
        <div className="mt-12 grid gap-10 sm:mt-14 lg:grid-cols-[minmax(0,1fr)_440px] lg:items-stretch lg:gap-12">
          <figure {...reveal(1)} className="m-0 min-w-0">
            <div className="c-sheet p-4 sm:w-fit sm:p-6 lg:h-full">
              <Shot
                spec={CERTIFICATE_PAGE}
                className="max-sm:hidden sm:w-[600px]"
              />
              <div className="sm:hidden">
                <Shot spec={CERTIFICATE_PHONE_TITLE} />
                <Shot spec={CERTIFICATE_PHONE_RESULTS} className="mt-4" />
              </div>
            </div>
            <figcaption className="sr-only">
              O certificado CAL-2026-0093, gerado pelo modelo de certificado do
              sistema.
            </figcaption>
          </figure>
          <div className="flex min-w-0 flex-col gap-8 lg:justify-between">
            <figure {...reveal(2)} className="m-0">
              <Frame>
                <Shot spec={VERIFICATION_SHOT} />
              </Frame>
              <figcaption className="sr-only">
                A página pública que o QR code do certificado abre.
              </figcaption>
            </figure>
            <div {...reveal(3)}>
              <SubTitle>A página diz o que o PDF é</SubTitle>
              <p className="mt-3 text-[0.9375rem] leading-[1.6] text-tx-2">
                Com o certificado A1 <Nowrap>ICP-Brasil</Nowrap> do laboratório,
                o PDF sai assinado em PAdES e a página confere a assinatura. Sem
                ele, como nesta demonstração, a página avisa que o PDF não tem
                assinatura.
              </p>
              <a
                href={SIGNING_URL}
                {...EXTERNAL}
                className={cn(PROOF_LINK, "mt-3")}
              >
                Código da assinatura
              </a>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
