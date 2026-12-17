import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";

import { pageLocale } from "@/i18n";

import { REPOSITORY_URL } from "@/lib/site";

import { Nowrap } from "./citation";
import {
  Band,
  Cell,
  CellCaption,
  CellGroup,
  CellMedia,
  SectionHeading,
} from "./section";
import { Shot } from "./shot";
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
    <Band
      id="certificado"
      labelledBy="certificado-title"
      className="border-y border-line bg-band"
    >
      <SectionHeading
        id="certificado-title"
        title={<Trans>O cliente confere o certificado sozinho</Trans>}
        continuation={
          <Trans>
            O QR code abre uma página pública que confere o registro e compara o
            arquivo
          </Trans>
        }
      />

      <CellGroup columns={2} className="mt-12 sm:mt-16">
        <Cell>
          <figure className="m-0 flex flex-1 flex-col">
            <CellMedia className="px-5 pt-6 sm:h-[560px] sm:px-10 sm:pt-10">
              <div className="c-sheet p-4 sm:w-[648px] sm:rounded-b-none sm:p-6 sm:pb-0">
                <Shot spec={certificatePage()} className="max-sm:hidden" />
                <div className="sm:hidden">
                  <Shot spec={certificatePhoneTitle()} />
                  <Shot spec={certificatePhoneResults()} className="mt-4" />
                </div>
              </div>
            </CellMedia>
            <figcaption className="contents">
              <CellCaption lead={<Trans>O certificado em PDF</Trans>}>
                <Trans>
                  Aprovada, a calibração congela e vira o certificado com o que
                  a <Nowrap>ISO/IEC 17025</Nowrap> pede.
                </Trans>
                {noted ? (
                  <>
                    {" "}
                    <Trans>
                      O certificado CAL-2026-0054, em português, gerado pelo
                      modelo de certificado do sistema, que também o emite em
                      inglês, francês e espanhol.
                    </Trans>
                  </>
                ) : null}
              </CellCaption>
            </figcaption>
          </figure>
        </Cell>
        <Cell index={1}>
          <figure className="m-0 flex flex-1 flex-col">
            <CellMedia className="px-5 pt-6 sm:h-[560px] sm:px-10 sm:pt-10">
              <div className="mx-auto overflow-hidden rounded-xl bg-bg ring-1 ring-line sm:w-[440px] sm:rounded-b-none">
                <Shot spec={verificationShot()} />
              </div>
            </CellMedia>
            <figcaption className="contents">
              <CellCaption
                lead={<Trans>A página diz o que o PDF é</Trans>}
                link={{ href: SIGNING_URL, label: t`Código da assinatura` }}
              >
                <Trans>
                  No Brasil, com o certificado A1 <Nowrap>ICP-Brasil</Nowrap> do
                  laboratório, o PDF sai assinado em PAdES e a página confere a
                  assinatura. Sem ele, como nesta demonstração, a página avisa
                  que o PDF não tem assinatura.
                </Trans>
              </CellCaption>
            </figcaption>
          </figure>
        </Cell>
      </CellGroup>
    </Band>
  );
}
