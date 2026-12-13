import { useRef, useState, type RefObject } from "react";
import { t } from "@lingui/core/macro";
import { CheckIcon, CopyIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { cn } from "@calibra-facil/ui/utils";

const FEEDBACK_MS = 1800;

/**
 * Copies a command, following the lab app's CopyButton
 * (apps/web/src/shared/copy-button.tsx) without its toast, which the site
 * does not mount:
 *
 * - The accessible name stays "Copiar {subject}"; a polite live region says
 *   "Copiado" and the icon turns into a check for a moment. The caller
 *   passes both sentences whole, already translated, since the words around
 *   the subject change with the language.
 * - A blocked or missing clipboard selects the command instead, and the live
 *   region says to copy with Ctrl+C.
 * - The feedback timer is cleared when the button unmounts.
 */
export function CopyButton({
  value,
  label,
  copiedMessage,
  selectOnFailure,
  className,
}: {
  value: string;
  /** The button's accessible name: "Copiar os comandos de instalação". */
  label: string;
  /** What the live region says once copied: "Copiado: os comandos…". */
  copiedMessage: string;
  selectOnFailure: RefObject<HTMLElement | null>;
  className?: string;
}) {
  const [state, setState] = useState<"idle" | "copied" | "selected">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useMountEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  });

  const settle = (next: "copied" | "selected") => {
    setState(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), FEEDBACK_MS);
  };

  const fail = () => {
    const target = selectOnFailure.current;
    if (target) window.getSelection()?.selectAllChildren(target);
    settle("selected");
  };

  const copy = async () => {
    // Without a secure context there is no clipboard API at all.
    if (!navigator.clipboard) {
      fail();
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      fail();
      return;
    }
    settle("copied");
  };

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        className={cn(
          "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
          className,
        )}
        onClick={() => void copy()}
      >
        {state === "copied" ? (
          <CheckIcon className="size-4 text-success-foreground" />
        ) : (
          <CopyIcon className="size-4 text-muted-foreground" />
        )}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied"
          ? copiedMessage
          : state === "selected"
            ? t`Texto selecionado. Copie com Ctrl+C.`
            : ""}
      </span>
    </>
  );
}
