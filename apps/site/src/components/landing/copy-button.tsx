import { useRef, useState, type RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons";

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
 *   "Copiado" and the icon turns into a check for a moment.
 * - A blocked or missing clipboard selects the command instead, and the live
 *   region says to copy with Ctrl+C.
 * - The feedback timer is cleared when the button unmounts.
 */
export function CopyButton({
  value,
  subject,
  selectOnFailure,
  className,
}: {
  value: string;
  /** What is copied, in the middle of a sentence: "o comando de clonar". */
  subject: string;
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
        aria-label={`Copiar ${subject}`}
        className={cn(
          "pointer-coarse:min-h-11 pointer-coarse:min-w-11",
          className,
        )}
        onClick={() => void copy()}
      >
        <HugeiconsIcon
          icon={state === "copied" ? Tick02Icon : Copy01Icon}
          className={cn(
            "size-4",
            state === "copied"
              ? "text-success-foreground"
              : "text-muted-foreground",
          )}
        />
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {state === "copied"
          ? `Copiado: ${subject}`
          : state === "selected"
            ? "Texto selecionado. Copie com Ctrl+C."
            : ""}
      </span>
    </>
  );
}
