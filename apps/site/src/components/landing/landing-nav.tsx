import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  GithubIcon,
  Menu01Icon,
} from "@hugeicons/core-free-icons";

import { Button } from "@calibra-facil/ui/button";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { cn } from "@calibra-facil/ui/utils";

import {
  DOCS_URL,
  REPOSITORY_URL,
  RUN_LOCALLY_LABEL,
  RUN_LOCALLY_URL,
} from "@/lib/site";

import { BrandLockup } from "./brand";
import { EXTERNAL } from "./section";

const NAV_LINKS: { label: string; href: string }[] = [
  { label: "Produto", href: "/#produto" },
  { label: "Métodos", href: "/#metodos" },
  { label: "Confiança", href: "/#confianca" },
  { label: "Documentação", href: DOCS_URL },
];

export function LandingNav() {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  // The open menu covers the top of the page, so it closes whenever the
  // reader turns to the page: a tap outside the header, Escape from anywhere.
  // The listeners stay on the document for the page's life and read the open
  // state from the button, so they never see a stale render.
  useMountEffect(() => {
    const isOpen = () =>
      toggleRef.current?.getAttribute("aria-expanded") === "true";
    const onPointerDown = (event: Event) => {
      if (!isOpen()) return;
      if (event.target instanceof Node) {
        if (headerRef.current?.contains(event.target)) return;
      }
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !isOpen()) return;
      const active = document.activeElement;
      setOpen(false);
      // The menu turns inert as it closes, which would drop focus to <body>;
      // hand it back to the button that opened it. Focus elsewhere on the
      // page stays where it is.
      if (
        !active ||
        active === document.body ||
        menuRef.current?.contains(active)
      ) {
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  });

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-50 border-b bg-background/85 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70"
      onBlur={(event) => {
        // Tabbing past the menu's last link would leave the focused element
        // under the open menu (WCAG 2.4.11): close it as focus leaves the
        // header. A null relatedTarget (the window losing focus, a tap on
        // nothing focusable) is left to the pointer listener.
        const next = event.relatedTarget;
        if (!open || !(next instanceof Node)) return;
        if (!event.currentTarget.contains(next)) setOpen(false);
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          aria-label="CalibraFácil, início"
          className="-mx-1 flex min-h-11 items-center rounded-md px-1"
        >
          <BrandLockup />
        </a>

        <nav aria-label="Principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="inline-flex min-h-10 items-center rounded-md px-3 text-sm pointer-coarse:min-h-11 text-muted-foreground transition-colors duration-150 ease-out hover:bg-accent hover:text-foreground"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Button
            variant="outline"
            className="pointer-coarse:min-h-11"
            render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
          >
            <HugeiconsIcon icon={GithubIcon} strokeWidth={1.75} />
            GitHub
          </Button>
          <Button
            className="pointer-coarse:min-h-11"
            render={<a href={RUN_LOCALLY_URL} />}
          >
            {RUN_LOCALLY_LABEL}
          </Button>
        </div>

        <Button
          ref={toggleRef}
          variant="ghost"
          size="icon-xl"
          className="-mr-2 lg:hidden"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Fechar menu" : "Abrir menu"}
          aria-expanded={open}
          aria-controls="menu-movel"
        >
          <HugeiconsIcon icon={open ? Cancel01Icon : Menu01Icon} />
        </Button>
      </div>

      {/* An overlay under the sticky header, out of the page flow: opening it
          moves nothing, so a link followed from it lands its section where
          scroll-padding-top puts it, not one menu-height too far. */}
      <div
        id="menu-movel"
        ref={menuRef}
        inert={open ? undefined : true}
        className={cn(
          "absolute inset-x-0 top-full grid border-b bg-background transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none lg:hidden",
          open
            ? "grid-rows-[1fr] opacity-100 shadow-lg"
            : "pointer-events-none grid-rows-[0fr] border-transparent opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <nav
            aria-label="Principal, celular"
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain px-4 pt-2 pb-4 sm:px-6"
          >
            <ul className="flex flex-col">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center rounded-md px-2 text-base text-foreground transition-colors duration-150 ease-out hover:bg-accent"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-3 grid gap-2 border-t pt-4">
              <Button
                size="xl"
                render={
                  <a href={RUN_LOCALLY_URL} onClick={() => setOpen(false)} />
                }
              >
                {RUN_LOCALLY_LABEL}
              </Button>
              <Button
                size="xl"
                variant="outline"
                render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
              >
                <HugeiconsIcon icon={GithubIcon} strokeWidth={1.75} />
                Ver no GitHub
              </Button>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
