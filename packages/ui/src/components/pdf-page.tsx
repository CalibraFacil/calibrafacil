import { t } from "@lingui/core/macro";
import { useCallback, useState } from "react";

import { useMountEffect } from "../hooks/use-mount-effect";
import { cn } from "../lib/utils";
import {
  acquirePdfDocument,
  PdfLoadError,
  type OpenedPdf,
  type PdfPageHandle,
} from "./pdf-document";
import { canvasPixelRatio } from "./pdf-preview-model";

/**
 * Building blocks shared by `PdfThumbnail` and `PdfViewer`: the document
 * lease, element measurement and the page canvas / text layer. Nothing here
 * imports pdf.js; it arrives through `./pdf-document`'s lazy runtime.
 */

export type PdfLoadState =
  | { status: "loading" }
  | { status: "ready"; opened: OpenedPdf; firstPage: PdfPageHandle }
  | { status: "error"; error: PdfLoadError };

function toLoadError(error: unknown): PdfLoadError {
  if (error instanceof PdfLoadError) return error;
  return new PdfLoadError("parse", t`Não foi possível abrir o PDF.`, error);
}

/**
 * Opens (or shares) the PDF at `url` for as long as the calling component is
 * mounted. Read once: callers key the component by `documentKey ?? url`.
 */
export function usePdfDocument(
  url: string,
  documentKey?: string,
): PdfLoadState {
  const [state, setState] = useState<PdfLoadState>({ status: "loading" });

  useMountEffect(() => {
    const lease = acquirePdfDocument(url, documentKey ?? url);
    let active = true;
    lease.promise
      .then(async (opened) => {
        const firstPage = await opened.document.getPage(1);
        if (active) setState({ status: "ready", opened, firstPage });
      })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", error: toLoadError(error) });
      });
    return () => {
      active = false;
      lease.release();
    };
  });

  return state;
}

/**
 * A callback ref that reports the element's content width, kept current with
 * a ResizeObserver (React 19 runs the returned cleanup on detach).
 */
export function useElementWidth(): [
  number,
  (node: HTMLElement | null) => (() => void) | undefined,
] {
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node) return undefined;
    setWidth(node.clientWidth);
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      setWidth(node.clientWidth);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [width, ref];
}

function currentPixelRatio() {
  return canvasPixelRatio(
    typeof window === "undefined" ? 1 : window.devicePixelRatio,
  );
}

/**
 * One page drawn to a canvas at `scale` (pdf.js units: CSS px per point),
 * sharp at the screen's pixel ratio. Changing `page` or `scale` swaps the
 * callback ref, which cancels the running render and starts the next one.
 */
export function PdfPageCanvas({
  page,
  scale,
  className,
  onRendered,
  onError,
}: {
  page: PdfPageHandle;
  scale: number;
  className?: string;
  onRendered?: () => void;
  onError?: (error: unknown) => void;
}) {
  const ref = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (!canvas || scale <= 0) return undefined;
      const task = page.render(canvas, scale, currentPixelRatio());
      let active = true;
      task.promise.then(
        () => {
          if (active) onRendered?.();
        },
        (error: unknown) => {
          if (active) onError?.(error);
        },
      );
      return () => {
        active = false;
        task.cancel();
      };
    },
    [page, scale, onRendered, onError],
  );

  return (
    <canvas
      aria-hidden="true"
      className={cn("block", className)}
      ref={ref}
      style={{
        width: page.size.width * scale,
        height: page.size.height * scale,
      }}
    />
  );
}

/** pdf.js's selectable text over a page canvas of the same `scale`. */
export function PdfTextLayer({
  page,
  scale,
}: {
  page: PdfPageHandle;
  scale: number;
}) {
  const ref = useCallback(
    (container: HTMLDivElement | null) => {
      if (!container || scale <= 0) return undefined;
      const task = page.renderText(container, scale);
      // A text layer that fails leaves the canvas readable; nothing to show.
      task.promise.catch(() => {});
      return () => task.cancel();
    },
    [page, scale],
  );

  return <div className="textLayer" ref={ref} />;
}
