import { t } from "@lingui/core/macro";
import {
  ArrowLeftRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FileTextIcon,
  MinusIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import { useMountEffect } from "../hooks/use-mount-effect";
import { buttonVariants } from "../lib/button-variants";
import { Button } from "./button";
import { Dialog, DialogClose, DialogPopup, DialogTitle } from "./dialog";
import type { OpenedPdf, PdfPageHandle } from "./pdf-document";
import {
  PdfPageCanvas,
  PdfTextLayer,
  useElementWidth,
  usePdfDocument,
} from "./pdf-page";
import {
  clampPage,
  DEFAULT_PAGE_ASPECT,
  fitWidthScale,
  pageAtScroll,
  scaleToPercent,
  stepZoom,
  viewerKeyAction,
  VIEWER_PAGE_GUTTER,
  zoomToScale,
  type PdfZoom,
} from "./pdf-preview-model";
import { Skeleton } from "./skeleton";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

export type PdfViewerProps = {
  /** The PDF; `null` while its link is still resolving. */
  url: string | null;
  /** Stable name of the document when `url` is re-signed; see `PdfThumbnail`. */
  documentKey?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Heading and accessible name of the dialog ("Certificado CAL-…"). */
  title: string;
  /** File name for "Baixar" (defaults to `documento.pdf`). */
  fileName?: string;
  /**
   * Replaces the default "Baixar", which saves the bytes already fetched for
   * the preview (no second request, no expired link).
   */
  onDownload?: () => void;
  /**
   * Replaces the default "Abrir em nova aba" link to `url`. Pass it when the
   * link is short-lived (a presigned URL) so a fresh one is fetched.
   */
  onOpenExternal?: () => void;
};

/**
 * The whole PDF in a near-full-screen dialog: every page, rendered as it
 * scrolls into view, with selectable text, zoom (fit to width, 100%, steps),
 * page navigation and the file's own actions. Keys: Esc closes, Ctrl/⌘ + / −
 * / 0 zoom, PageUp/PageDown and Home/End move between pages.
 */
export function PdfViewer({
  url,
  documentKey,
  open,
  onOpenChange,
  title,
  fileName,
  onDownload,
  onOpenExternal,
}: PdfViewerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogPopup
        bottomStickOnMobile
        className="overflow-hidden"
        initialFocus={scrollRef}
        showCloseButton={false}
        // One-off sizes as inline styles, not utilities: they would only add
        // to every page's render-blocking CSS. The height leaves the mobile
        // sheet's 3rem top gap; on wider screens the dialog sits 1rem lower.
        style={{ height: "calc(100dvh - 3rem)", maxWidth: "64rem" }}
      >
        {url ? (
          <PdfViewerBody
            fileName={fileName}
            key={documentKey ?? url}
            onDownload={onDownload}
            onOpenExternal={onOpenExternal}
            scrollRef={scrollRef}
            title={title}
            url={url}
            documentKey={documentKey}
          />
        ) : (
          <ViewerFrame scrollRef={scrollRef} title={title} toolbar={null}>
            <PageSkeleton />
          </ViewerFrame>
        )}
      </DialogPopup>
    </Dialog>
  );
}

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function saveBlob(blob: Blob, fileName: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

function PdfViewerBody({
  url,
  documentKey,
  title,
  fileName,
  onDownload,
  onOpenExternal,
  scrollRef,
}: {
  url: string;
  documentKey?: string;
  title: string;
  fileName?: string;
  onDownload?: () => void;
  onOpenExternal?: () => void;
  scrollRef: RefObject<HTMLDivElement | null>;
}) {
  const state = usePdfDocument(url, documentKey);
  const [pages, setPages] = useState<PdfPageHandle[] | null>(null);
  const [zoom, setZoom] = useState<PdfZoom>({ mode: "fit" });
  const [currentPage, setCurrentPage] = useState(1);
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );
  const [containerWidth, measureRef] = useElementWidth();
  const pageElements = useRef(new Map<number, HTMLElement>());

  const attachScroll = useCallback(
    (node: HTMLDivElement | null) => {
      scrollRef.current = node;
      setScrollElement(node);
      return measureRef(node);
    },
    [measureRef, scrollRef],
  );

  const opened = state.status === "ready" ? state.opened : null;
  const pageCount = opened?.document.pageCount ?? 0;
  const widest = pages?.reduce(
    (max, page) => Math.max(max, page.size.width),
    0,
  );
  const fitScale = widest ? fitWidthScale(containerWidth, widest) : 0;
  const scale = fitScale > 0 ? zoomToScale(zoom, fitScale) : 0;

  const applyZoom = (next: PdfZoom) => {
    const element = scrollRef.current;
    if (!element || scale <= 0) {
      setZoom(next);
      return;
    }
    // Keep the point at the centre of the view where it is.
    const centreY =
      (element.scrollTop + element.clientHeight / 2) /
      Math.max(element.scrollHeight, 1);
    const centreX =
      (element.scrollLeft + element.clientWidth / 2) /
      Math.max(element.scrollWidth, 1);
    flushSync(() => setZoom(next));
    element.scrollTop =
      centreY * element.scrollHeight - element.clientHeight / 2;
    element.scrollLeft =
      centreX * element.scrollWidth - element.clientWidth / 2;
  };

  const goToPage = (page: number) => {
    const target = clampPage(page, pageCount);
    setCurrentPage(target);
    const element = pageElements.current.get(target);
    const scroller = scrollRef.current;
    if (!element || !scroller) return;
    scroller.scrollTo({
      top: element.offsetTop - VIEWER_PAGE_GUTTER,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  const handleScroll = () => {
    const scroller = scrollRef.current;
    if (!scroller || !pages) return;
    const tops = pages.map(
      (page) => pageElements.current.get(page.pageNumber)?.offsetTop ?? 0,
    );
    setCurrentPage(
      pageAtScroll(tops, scroller.scrollTop, scroller.clientHeight),
    );
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!pages || scale <= 0) return;
    const action = viewerKeyAction(event);
    if (!action) return;
    event.preventDefault();
    if (action === "zoom-in") applyZoom(stepZoom(scale, 1));
    else if (action === "zoom-out") applyZoom(stepZoom(scale, -1));
    else if (action === "zoom-fit") applyZoom({ mode: "fit" });
    else if (action === "next-page") goToPage(currentPage + 1);
    else if (action === "previous-page") goToPage(currentPage - 1);
    else if (action === "first-page") goToPage(1);
    else goToPage(pageCount);
  };

  const download = () => {
    if (onDownload) {
      onDownload();
      return;
    }
    if (opened) saveBlob(opened.blob, fileName ?? t`documento.pdf`);
  };

  const ready = Boolean(pages) && scale > 0;
  const toolbar = (
    <ViewerToolbar
      currentPage={currentPage}
      downloadDisabled={!onDownload && !opened}
      onDownload={download}
      onFit={() => applyZoom({ mode: "fit" })}
      onNextPage={() => goToPage(currentPage + 1)}
      onOpenExternal={onOpenExternal}
      onPreviousPage={() => goToPage(currentPage - 1)}
      onActualSize={() => applyZoom({ mode: "percent", value: 100 })}
      onZoomIn={() => applyZoom(stepZoom(scale, 1))}
      onZoomOut={() => applyZoom(stepZoom(scale, -1))}
      pageCount={pageCount}
      ready={ready}
      url={url}
      zoom={zoom}
      zoomPercent={scale > 0 ? scaleToPercent(scale) : null}
    />
  );

  let content: ReactNode;
  if (state.status === "error") {
    content = (
      <ViewerError
        message={state.error.message}
        onOpenExternal={onOpenExternal}
        url={url}
      />
    );
  } else if (!opened || !pages || scale <= 0) {
    content = <PageSkeleton />;
  } else {
    content = pages.map((page) => (
      <ViewerPage
        key={page.pageNumber}
        page={page}
        pageCount={pageCount}
        registerElement={(node) => {
          if (node) pageElements.current.set(page.pageNumber, node);
          else pageElements.current.delete(page.pageNumber);
        }}
        root={scrollElement}
        scale={scale}
      />
    ));
  }

  return (
    <ViewerFrame
      onKeyDown={handleKeyDown}
      onScroll={handleScroll}
      scrollRef={attachScroll}
      title={title}
      toolbar={toolbar}
    >
      {opened && !pages ? (
        <PageLoader onLoaded={setPages} opened={opened} />
      ) : null}
      {content}
    </ViewerFrame>
  );
}

/** Fetches every page's handle once (sizes only; drawing is lazy). */
function PageLoader({
  opened,
  onLoaded,
}: {
  opened: OpenedPdf;
  onLoaded: (pages: PdfPageHandle[]) => void;
}) {
  useMountEffect(() => {
    let active = true;
    const { document } = opened;
    Promise.all(
      Array.from({ length: document.pageCount }, (_, index) =>
        document.getPage(index + 1),
      ),
    ).then(
      (pages) => {
        if (active) onLoaded(pages);
      },
      () => {
        // A page that will not load shows as the skeleton; the thumbnail and
        // "Abrir em nova aba" still work.
      },
    );
    return () => {
      active = false;
    };
  });
  return null;
}

function ViewerFrame({
  title,
  toolbar,
  children,
  scrollRef,
  onScroll,
  onKeyDown,
}: {
  title: string;
  toolbar: ReactNode;
  children: ReactNode;
  scrollRef:
    | RefObject<HTMLDivElement | null>
    | ((node: HTMLDivElement | null) => (() => void) | undefined);
  onScroll?: () => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
}) {
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- key handling for the whole viewer; the controls inside are buttons
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2.5">
        <DialogTitle className="min-w-0 flex-1 truncate font-medium text-base">
          {title}
        </DialogTitle>
        {toolbar}
        <DialogClose
          render={
            <Button aria-label={t`Fechar`} size="icon-sm" variant="ghost" />
          }
        >
          <XIcon />
        </DialogClose>
      </div>
      <div
        aria-label={t`${title}: páginas`}
        className="relative min-h-0 flex-1 overflow-auto overscroll-contain bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        onScroll={onScroll}
        ref={scrollRef}
        role="region"
        tabIndex={0}
      >
        <div
          className="flex min-w-full flex-col items-center gap-4"
          // max-content: a zoomed page widens the column, so the scroll area
          // reaches both of its edges.
          style={{ padding: VIEWER_PAGE_GUTTER, width: "max-content" }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function PageSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label={t`Carregando PDF`}
      className="w-full max-w-3xl"
      role="status"
      style={{ aspectRatio: DEFAULT_PAGE_ASPECT }}
    >
      <Skeleton className="size-full rounded-lg bg-background/60" />
    </div>
  );
}

function ViewerError({
  message,
  url,
  onOpenExternal,
}: {
  message: string;
  url: string;
  onOpenExternal?: () => void;
}) {
  return (
    <div className="flex max-w-sm flex-col items-center gap-3 py-12 text-center">
      <FileTextIcon className="size-8 text-muted-foreground" />
      <p className="text-muted-foreground text-sm">{message}</p>
      <ExternalButton
        onOpenExternal={onOpenExternal}
        url={url}
        variant="outline"
      />
    </div>
  );
}

function ExternalButton({
  url,
  onOpenExternal,
  variant,
  iconOnly = false,
}: {
  url: string;
  onOpenExternal?: () => void;
  variant: "outline" | "ghost";
  iconOnly?: boolean;
}) {
  const label = t`Abrir em nova aba`;
  const icon = <ExternalLinkIcon />;
  if (!onOpenExternal) {
    // A real link (not a button-styled anchor with role="button"): it opens a
    // document, and the browser's own link affordances should apply.
    return (
      <a
        aria-label={iconOnly ? label : undefined}
        className={buttonVariants({
          size: iconOnly ? "icon-sm" : "sm",
          variant,
        })}
        href={url}
        rel="noopener noreferrer"
        target="_blank"
      >
        {icon}
        {iconOnly ? null : label}
      </a>
    );
  }
  if (iconOnly) {
    return (
      <Button
        aria-label={label}
        onClick={onOpenExternal}
        size="icon-sm"
        variant={variant}
      >
        {icon}
      </Button>
    );
  }
  return (
    <Button onClick={onOpenExternal} size="sm" variant={variant}>
      {icon}
      {label}
    </Button>
  );
}

function ToolbarIconButton({
  label,
  hint,
  icon: Icon,
  onClick,
  disabled,
  pressed,
}: {
  label: string;
  hint?: string;
  icon: typeof PlusIcon;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-label={label}
            aria-pressed={pressed}
            disabled={disabled}
            onClick={onClick}
            size="icon-sm"
            variant="ghost"
          />
        }
      >
        <Icon />
      </TooltipTrigger>
      <TooltipPopup>{hint ? `${label} (${hint})` : label}</TooltipPopup>
    </Tooltip>
  );
}

function modifierLabel() {
  if (typeof navigator === "undefined") return "Ctrl";
  return /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
}

function ViewerToolbar({
  ready,
  currentPage,
  pageCount,
  zoom,
  zoomPercent,
  url,
  downloadDisabled,
  onPreviousPage,
  onNextPage,
  onZoomIn,
  onZoomOut,
  onFit,
  onActualSize,
  onDownload,
  onOpenExternal,
}: {
  ready: boolean;
  currentPage: number;
  pageCount: number;
  zoom: PdfZoom;
  zoomPercent: number | null;
  url: string;
  downloadDisabled: boolean;
  onPreviousPage: () => void;
  onNextPage: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onActualSize: () => void;
  onDownload: () => void;
  onOpenExternal?: () => void;
}) {
  const mod = modifierLabel();
  return (
    <div className="flex min-w-0 items-center gap-1 max-sm:order-last max-sm:w-full">
      <div
        className="flex items-center gap-0.5"
        role="group"
        aria-label={t`Páginas`}
      >
        <ToolbarIconButton
          disabled={!ready || currentPage <= 1}
          // oxlint-disable-next-line calibra/no-unlocalized-strings -- the key's name, printed on the keyboard
          hint="Page Up"
          icon={ChevronUpIcon}
          label={t`Página anterior`}
          onClick={onPreviousPage}
        />
        <span
          aria-live="polite"
          className="min-w-12 text-center text-muted-foreground text-xs tabular-nums"
        >
          {ready ? t`${currentPage} de ${pageCount}` : "–"}
        </span>
        <ToolbarIconButton
          disabled={!ready || currentPage >= pageCount}
          // oxlint-disable-next-line calibra/no-unlocalized-strings -- the key's name, printed on the keyboard
          hint="Page Down"
          icon={ChevronDownIcon}
          label={t`Próxima página`}
          onClick={onNextPage}
        />
      </div>
      <div aria-hidden="true" className="mx-0.5 h-5 w-px bg-border" />
      <div
        className="flex items-center gap-0.5"
        role="group"
        aria-label={t`Zoom`}
      >
        <ToolbarIconButton
          disabled={!ready}
          hint={`${mod} −`}
          icon={MinusIcon}
          label={t`Diminuir zoom`}
          onClick={onZoomOut}
        />
        <span
          aria-live="polite"
          className="min-w-10 text-center font-mono text-muted-foreground text-xs tabular-nums"
        >
          {zoomPercent === null ? "–" : `${zoomPercent}%`}
        </span>
        <ToolbarIconButton
          disabled={!ready}
          hint={`${mod} +`}
          icon={PlusIcon}
          label={t`Aumentar zoom`}
          onClick={onZoomIn}
        />
        <ToolbarIconButton
          disabled={!ready}
          hint={`${mod} 0`}
          icon={ArrowLeftRightIcon}
          label={t`Ajustar à largura`}
          onClick={onFit}
          pressed={zoom.mode === "fit"}
        />
        <Button
          aria-pressed={zoom.mode === "percent" && zoom.value === 100}
          className="font-mono text-muted-foreground text-xs tabular-nums max-sm:hidden"
          disabled={!ready}
          onClick={onActualSize}
          size="sm"
          variant="ghost"
        >
          100%
        </Button>
      </div>
      <div className="ms-auto flex items-center gap-1">
        <Button
          aria-label={t`Baixar`}
          disabled={downloadDisabled}
          onClick={onDownload}
          size="sm"
          variant="outline"
        >
          <DownloadIcon />
          <span className="max-sm:sr-only">{t`Baixar`}</span>
        </Button>
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex" />}>
            <ExternalButton
              iconOnly
              onOpenExternal={onOpenExternal}
              url={url}
              variant="ghost"
            />
          </TooltipTrigger>
          <TooltipPopup>{t`Abrir em nova aba`}</TooltipPopup>
        </Tooltip>
      </div>
    </div>
  );
}

/**
 * One page: a white sheet of the page's size at `scale`, drawn (canvas and
 * text layer) only while it is within about a screen of the view.
 */
function ViewerPage({
  page,
  pageCount,
  scale,
  root,
  registerElement,
}: {
  page: PdfPageHandle;
  pageCount: number;
  scale: number;
  root: HTMLElement | null;
  registerElement: (node: HTMLElement | null) => void;
}) {
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const handleRendered = useCallback(() => setDrawn(true), []);

  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      registerElement(node);
      if (!node) return undefined;
      if (typeof IntersectionObserver === "undefined") {
        setNear(true);
        return () => registerElement(null);
      }
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          if (entry) setNear(entry.isIntersecting);
        },
        { root, rootMargin: "100% 0px" },
      );
      observer.observe(node);
      return () => {
        observer.disconnect();
        registerElement(null);
      };
    },
    // registerElement is a fresh closure each render but only writes a Map.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [root],
  );

  // pdf.js sizes the text layer from these custom properties.
  const pageStyle: CSSProperties & Record<`--${string}`, string> = {
    width: page.size.width * scale,
    height: page.size.height * scale,
    "--total-scale-factor": String(scale),
    "--scale-round-x": "1px",
    "--scale-round-y": "1px",
  };

  const pageNumber = page.pageNumber;
  return (
    <section
      aria-label={t`Página ${pageNumber} de ${pageCount}`}
      className="relative shrink-0 overflow-hidden rounded-lg bg-white shadow-md/5 ring-1 ring-black/8 dark:ring-white/12"
      ref={ref}
      style={pageStyle}
    >
      {near ? (
        <>
          <PdfPageCanvas
            className="absolute inset-0"
            onRendered={handleRendered}
            page={page}
            scale={scale}
          />
          <PdfTextLayer page={page} scale={scale} />
        </>
      ) : null}
      {!near || !drawn ? (
        <Skeleton className="absolute inset-0 rounded-none" />
      ) : null}
    </section>
  );
}
