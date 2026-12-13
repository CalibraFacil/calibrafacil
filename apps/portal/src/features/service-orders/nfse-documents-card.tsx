import { t } from "@lingui/core/macro";
import type { PortalServiceOrderNfse } from "@calibra-facil/contracts/portal-client";
import { formatInstant, formatMoneyBRL } from "@calibra-facil/shared/format";
import { DetailsSection } from "@calibra-facil/ui/details-list";

const LINK_CLASS =
  "rounded-lg border px-3 py-1.5 text-sm outline-none hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The service invoices of the order, in the rail next to the financial block.
 * It shows only what the customer can open: with no note, or while the list
 * loads, it renders nothing, so no card appears only to vanish.
 */
export function NfseDocumentsCard({
  notes,
}: {
  notes?: PortalServiceOrderNfse[];
}) {
  if (!notes || notes.length === 0) return null;

  return (
    <DetailsSection title={t`Nota fiscal de serviço`}>
      <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-xs/5">
        {notes.map((note) => {
          const number = note.nfseNumber;
          const issuedAt = formatInstant(note.issuedAt, "date-long", {
            empty: "",
          });
          const title = number ? t`Nota nº ${number}` : t`Nota fiscal`;
          return (
            <li key={note.publicId} className="flex flex-col gap-2 px-3.5 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {[
                    issuedAt,
                    note.serviceAmountCents === null
                      ? null
                      : formatMoneyBRL(note.serviceAmountCents),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <p className="font-mono text-xs break-all text-muted-foreground tabular-nums">
                {note.accessKey}
              </p>
              <div className="flex flex-wrap gap-2">
                {note.pdfUrl ? (
                  <a
                    href={note.pdfUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t`Baixar PDF da ${title}`}
                    className={LINK_CLASS}
                  >
                    {t`Baixar PDF`}
                  </a>
                ) : null}
                {note.xmlUrl ? (
                  <a
                    href={note.xmlUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t`Baixar XML da ${title}`}
                    className={LINK_CLASS}
                  >
                    {t`Baixar XML`}
                  </a>
                ) : null}
                {note.consultUrl ? (
                  <a
                    href={note.consultUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t`Conferir a autenticidade da ${title}`}
                    className={LINK_CLASS}
                  >
                    {t`Conferir autenticidade`}
                  </a>
                ) : null}
                {!note.pdfUrl && !note.xmlUrl && !note.consultUrl ? (
                  <span className="text-sm text-muted-foreground">
                    {t`Arquivos disponíveis no laboratório`}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </DetailsSection>
  );
}
