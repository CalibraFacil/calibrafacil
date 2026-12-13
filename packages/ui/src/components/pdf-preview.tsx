import { t } from "@lingui/core/macro";
import { ExternalLinkIcon, FileTextIcon } from "lucide-react";
import { useCallback, useState, type ReactNode } from "react";

import { buttonVariants } from "../lib/button-variants";
import { cn } from "../lib/utils";
import { PdfLoadError } from "./pdf-document";
import { PdfPageCanvas, useElementWidth, usePdfDocument } from "./pdf-page";
import { DEFAULT_PAGE_ASPECT, pageCountLabel } from "./pdf-preview-model";
import { Skeleton } from "./skeleton";

export { PdfViewer, type PdfViewerProps } from "./pdf-viewer";
export { PdfLoadError };
export type { PdfLoadErrorKind } from "./pdf-document";

/**
 * The sheet of paper every preview sits on: white in both themes (it is the
 * document), rounded corners that clip the canvas, the coss soft shadow and a
 * hairline ring that keeps the edge visible on a white card.
 */
export const PDF_PAPER_CLASS =
  "relative overflow-hidden rounded-lg bg-white shadow-md/5 ring-1 ring-black/8 dark:ring-white/12";

export type PdfThumbnailProps = {
  /**
   * The PDF to show. `null` while the link is still being resolved (a
   * presigned URL in flight): the skeleton shows and nothing is fetched.
   */
  url: string | null;
  /**
   * Names the document when `url` changes without the file changing (a
   * presigned link re-signed on refetch): same key, no reload.
   */
  documentKey?: string;
  /** What the document is, for the accessible name ("Certificado CAL-…"). */
  title: string;
  /** Opens the full viewer. Without it the thumbnail is a plain image. */
  onOpen?: () => void;
  /**
   * Shown instead of the thumbnail when the PDF cannot be fetched or parsed
   * (a storage without CORS, a CSP without the storage in `connect-src`, a
   * broken file). Defaults to a card with an "Abrir PDF" link.
   */
  renderFallback?: (error: PdfLoadError) => ReactNode;
  className?: string;
};

/**
 * Page 1 of a PDF as a sharp, fit-to-width image on white paper, with the
 * page count. pdf.js loads on first mount (its own chunk); the skeleton keeps
 * the page's shape meanwhile.
 */
export function PdfThumbnail(props: PdfThumbnailProps) {
  if (!props.url) {
    return <PdfThumbnailSkeleton className={props.className} />;
  }
  return (
    <PdfThumbnailBody
      key={props.documentKey ?? props.url}
      {...props}
      url={props.url}
    />
  );
}

function PdfThumbnailSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-busy="true"
      aria-label={t`Carregando prévia do PDF`}
      className={cn("w-full", className)}
      role="status"
      style={{ aspectRatio: DEFAULT_PAGE_ASPECT }}
    >
      <Skeleton className="size-full rounded-lg" />
    </div>
  );
}

function PdfThumbnailBody({
  url,
  documentKey,
  title,
  onOpen,
  renderFallback,
  className,
}: PdfThumbnailProps & { url: string }) {
  const state = usePdfDocument(url, documentKey);
  const [width, measureRef] = useElementWidth();
  const [rendered, setRendered] = useState(false);
  const [renderError, setRenderError] = useState<PdfLoadError | null>(null);
  const handleRendered = useCallback(() => setRendered(true), []);

  if (state.status === "error" || renderError) {
    const error =
      renderError ?? (state.status === "error" ? state.error : null);
    if (error && renderFallback) return <>{renderFallback(error)}</>;
    return <PdfThumbnailFallback className={className} url={url} />;
  }

  const page = state.status === "ready" ? state.firstPage : null;
  const aspect = page
    ? page.size.width / page.size.height
    : DEFAULT_PAGE_ASPECT;
  const scale = page && width > 0 ? width / page.size.width : 0;
  const pageCount =
    state.status === "ready" ? state.opened.document.pageCount : 0;

  const paper = (
    <div
      className={cn(PDF_PAPER_CLASS, "w-full")}
      ref={measureRef}
      style={{ aspectRatio: aspect }}
    >
      {page && scale > 0 ? (
        <PdfPageCanvas
          className="absolute inset-0 size-full"
          onError={() =>
            setRenderError(
              new PdfLoadError("parse", t`Não foi possível desenhar o PDF.`),
            )
          }
          onRendered={handleRendered}
          page={page}
          scale={scale}
        />
      ) : null}
      {!rendered ? (
        <Skeleton className="absolute inset-0 rounded-none" />
      ) : null}
    </div>
  );

  // The page count sits under the paper, never on it: any corner of a
  // certificate page carries text (lab name, number, page footer).
  const pages =
    pageCount > 1 ? (
      <span className="mt-1.5 block text-center text-muted-foreground text-xs tabular-nums">
        {pageCountLabel(pageCount)}
      </span>
    ) : null;

  if (!onOpen) {
    return (
      <div
        aria-busy={!rendered}
        aria-label={title}
        className={cn("w-full", className)}
        role="img"
      >
        {paper}
        {pages}
      </div>
    );
  }

  return (
    <button
      aria-busy={!rendered}
      aria-label={t`Abrir ${title}`}
      className={cn(
        "block w-full cursor-pointer rounded-lg outline-none transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background motion-reduce:transition-none",
        className,
      )}
      disabled={!rendered}
      onClick={onOpen}
      type="button"
    >
      {paper}
      {pages}
    </button>
  );
}

function PdfThumbnailFallback({
  url,
  className,
}: {
  url: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex w-full flex-col items-center justify-center gap-3 rounded-lg border bg-muted/40 p-4 text-center",
        className,
      )}
      style={{ aspectRatio: DEFAULT_PAGE_ASPECT }}
    >
      <FileTextIcon className="size-8 text-muted-foreground" />
      <p className="text-muted-foreground text-sm">
        {t`Não foi possível exibir a prévia.`}
      </p>
      <a
        className={buttonVariants({ size: "sm", variant: "outline" })}
        href={url}
        rel="noopener noreferrer"
        target="_blank"
      >
        <ExternalLinkIcon />
        {t`Abrir PDF`}
      </a>
    </div>
  );
}
