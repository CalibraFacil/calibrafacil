import { useRef, useState } from "react";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { MenuIcon, XIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { cn } from "@calibra-facil/ui/utils";

import { homePath } from "@/i18n";
import {
  DOCS_LANGUAGE,
  DOCS_URL,
  REPOSITORY_URL,
  runLocallyUrl,
} from "@/lib/site";

import { BrandLockup } from "./brand";
import { LanguageLink } from "./language-link";
import { EXTERNAL } from "./section";
import { GithubIcon } from "./github-icon";

type NavLink = {
  label: MessageDescriptor;
  /** An anchor on the home page, or a path of its own. */
  anchor?: string;
  href?: string;
  hrefLang?: string;
};

const NAV_LINKS: NavLink[] = [
  { label: msg`Incerteza`, anchor: "incerteza" },
  { label: msg`Certificado`, anchor: "certificado" },
  { label: msg`Portal`, anchor: "portal" },
  {
    label: msg({ message: "Documentação", context: "nav" }),
    href: DOCS_URL,
    hrefLang: DOCS_LANGUAGE,
  },
];

/** The nav's links in the page's language, anchors on its own home page. */
function navLinks() {
  return NAV_LINKS.map((link) => ({
    label: i18n._(link.label),
    href: link.anchor ? `${homePath()}#${link.anchor}` : (link.href ?? "/"),
    hrefLang: link.hrefLang,
  }));
}

export function LandingNav() {
  const links = navLinks();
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
      className="sticky top-0 z-50 border-b border-line bg-[color-mix(in_srgb,var(--c-bg)_92%,transparent)] backdrop-blur-md"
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
          href={homePath()}
          aria-label={t`CalibraFácil, início`}
          className="-mx-1 flex min-h-11 items-center rounded-md px-1"
        >
          <BrandLockup />
        </a>

        <nav aria-label={t`Principal`} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  hrefLang={link.hrefLang}
                  className="inline-flex min-h-10 items-center rounded-md px-3 text-sm text-tx-2 transition-colors duration-150 ease-out hover:text-tx pointer-coarse:min-h-11"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        {/* The bar's one action goes where the hero's does. */}
        <div className="flex items-center gap-1.5">
          <LanguageLink className="min-h-10 rounded-md px-2 text-sm text-tx-2 transition-colors duration-150 ease-out hover:text-tx max-lg:hidden" />
          <a
            href={REPOSITORY_URL}
            {...EXTERNAL}
            aria-label={t`CalibraFácil no GitHub`}
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-2 text-sm text-tx-2 transition-colors duration-150 ease-out hover:text-tx lg:min-h-10 pointer-coarse:min-h-11"
          >
            <GithubIcon aria-hidden className="size-4" />
            <span className="max-lg:hidden">GitHub</span>
          </a>
          <Button
            size="sm"
            className="h-8 rounded-full px-3.5 text-[0.8125rem] transition-[background-color,transform] duration-150 ease-out active:scale-[0.97] pointer-coarse:h-9"
            render={<a href={runLocallyUrl()} />}
          >
            <Trans>Instalar</Trans>
          </Button>
          <Button
            ref={toggleRef}
            variant="ghost"
            size="icon-xl"
            className="-mr-2 lg:hidden"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? t`Fechar menu` : t`Abrir menu`}
            aria-expanded={open}
            aria-controls="menu-movel"
          >
            {open ? <XIcon /> : <MenuIcon />}
          </Button>
        </div>
      </div>

      {/* An overlay under the sticky header, out of the page flow: opening it
          moves nothing, so a link followed from it lands its section where
          scroll-padding-top puts it, not one menu-height too far. */}
      <div
        id="menu-movel"
        ref={menuRef}
        inert={open ? undefined : true}
        className={cn(
          "absolute inset-x-0 top-full grid border-b border-line bg-bg transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none lg:hidden",
          open
            ? "grid-rows-[1fr] opacity-100"
            : "pointer-events-none grid-rows-[0fr] border-transparent opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <nav
            aria-label={t`Principal, celular`}
            className="max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain px-4 pt-2 pb-4 sm:px-6"
          >
            <ul className="flex flex-col">
              {links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    hrefLang={link.hrefLang}
                    onClick={() => setOpen(false)}
                    className="flex min-h-12 items-center rounded-md px-2 text-base text-tx transition-colors duration-150 ease-out hover:bg-s2"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <LanguageLink
                  onClick={() => setOpen(false)}
                  className="flex min-h-12 w-full rounded-md px-2 text-base text-tx transition-colors duration-150 ease-out hover:bg-s2 [&_svg]:text-tx-2"
                />
              </li>
            </ul>
            <div className="mt-3 border-t border-line pt-4">
              <Button
                size="xl"
                variant="outline"
                className="w-full"
                render={<a href={REPOSITORY_URL} {...EXTERNAL} />}
              >
                <GithubIcon />
                <Trans>Ver no GitHub</Trans>
              </Button>
            </div>
          </nav>
        </div>
      </div>
    </header>
  );
}
