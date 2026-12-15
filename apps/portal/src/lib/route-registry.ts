import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { FileRouteTypes } from "@/routeTree.gen";

export type PortalRouteId = FileRouteTypes["to"];

export type PortalIconId =
  | "add"
  | "appearance"
  | "assets"
  | "calendar"
  | "certificates"
  | "home"
  | "notifications"
  | "outOfTolerance"
  | "profile"
  | "reliability"
  | "requests"
  | "serviceOrders";

const portalNavSectionLabels = {
  home: undefined,
} as const;

export type PortalNavSectionId = keyof typeof portalNavSectionLabels;

export type PortalNavBadge = "overdue" | "awaitingQuote";

type RouteDef = {
  title: MessageDescriptor;
  nav?: {
    section: PortalNavSectionId;
    order: number;
    icon: PortalIconId;
    badge?: PortalNavBadge;
    activeOn?: ReadonlyArray<string>;
  };
  command?: { icon: PortalIconId; action?: MessageDescriptor };
  settingsNav?: { icon: PortalIconId };
  afterSignIn: boolean;
};

const portalRoutes = {
  "/": {
    title: msg`Início`,
    nav: { section: "home", order: 1, icon: "home" },
    command: { icon: "home" },
    afterSignIn: true,
  },
  "/assets": {
    title: msg`Instrumentos`,
    nav: {
      section: "home",
      order: 2,
      icon: "assets",
      badge: "overdue",
      activeOn: ["/calendar", "/reliability", "/out-of-tolerance"],
    },
    command: { icon: "assets" },
    afterSignIn: true,
  },
  "/assets/$id": { title: msg`Instrumento`, afterSignIn: true },
  "/calendar": { title: msg`Calendário`, afterSignIn: true },
  "/certificates": {
    title: msg`Documentos`,
    nav: { section: "home", order: 4, icon: "certificates" },
    command: { icon: "certificates" },
    afterSignIn: true,
  },
  "/certificates/$id": { title: msg`Certificado`, afterSignIn: true },
  "/requests": {
    title: msg`Pedidos`,
    nav: {
      section: "home",
      order: 3,
      icon: "requests",
      badge: "awaitingQuote",
      activeOn: ["/service-orders"],
    },
    command: { icon: "requests" },
    afterSignIn: true,
  },
  "/requests/new": {
    title: msg`Nova solicitação`,
    command: { icon: "add", action: msg`Nova solicitação de calibração` },
    afterSignIn: true,
  },
  "/requests/$id": { title: msg`Solicitação`, afterSignIn: true },
  "/reliability": { title: msg`Confiabilidade`, afterSignIn: true },
  "/service-orders": { title: msg`Pedidos`, afterSignIn: true },
  "/service-orders/$id": { title: msg`Ordem de serviço`, afterSignIn: true },
  "/service-orders/$id/quote": { title: msg`Orçamento`, afterSignIn: true },
  "/out-of-tolerance": {
    title: msg`Fora de tolerância`,
    command: { icon: "outOfTolerance" },
    afterSignIn: true,
  },
  "/notifications": { title: msg`Notificações`, afterSignIn: true },
  "/settings": { title: msg`Configurações`, afterSignIn: true },
  "/settings/profile": {
    title: msg`Perfil`,
    settingsNav: { icon: "profile" },
    afterSignIn: true,
  },
  "/settings/appearance": {
    title: msg`Aparência`,
    settingsNav: { icon: "appearance" },
    afterSignIn: true,
  },
  "/settings/notifications": {
    title: msg`Notificações`,
    settingsNav: { icon: "notifications" },
    afterSignIn: true,
  },
  "/sign-in": { title: msg`Entrar`, afterSignIn: false },
  "/privacy": { title: msg`Privacidade`, afterSignIn: false },
  "/magic-link": { title: msg`Link de acesso`, afterSignIn: false },
  "/accept-invite": { title: msg`Convite`, afterSignIn: true },
  "/access-code": { title: msg`Acesso ao orçamento`, afterSignIn: false },
  "/service-order-access/$token": { title: msg`Orçamento`, afterSignIn: false },
  "/v/$token": { title: msg`Verificação de certificado`, afterSignIn: false },
} as const satisfies Record<PortalRouteId, RouteDef>;

const routeEntries = Object.entries<RouteDef>(portalRoutes);

function splitPath(path: string) {
  return path.split("/").filter(Boolean);
}

export function matchPortalRoute(pathname: string): PortalRouteId | undefined {
  const actual = splitPath(pathname);
  let best: { id: string; statics: number } | undefined;
  for (const [id] of routeEntries) {
    const expected = splitPath(id);
    if (expected.length !== actual.length) continue;
    let statics = 0;
    const matches = expected.every((part, index) => {
      if (part.startsWith("$")) return actual[index] !== undefined;
      const same = part === actual[index];
      if (same) statics += 1;
      return same;
    });
    if (matches && (!best || statics > best.statics)) best = { id, statics };
  }
  return best && isPortalRouteId(best.id) ? best.id : undefined;
}

function isPortalRouteId(id: string): id is PortalRouteId {
  return id in portalRoutes;
}

export function routeTitle(pathname: string): string | undefined {
  const id = matchPortalRoute(pathname);
  return id === undefined ? undefined : i18n._(portalRoutes[id].title);
}

export function routeCrumbs(
  pathname: string,
): Array<{ title: string; path: string }> {
  const crumbs: Array<{ title: string; path: string }> = [
    { title: i18n._(portalRoutes["/"].title), path: "/" },
  ];
  let path = "";
  for (const segment of splitPath(pathname)) {
    path += `/${segment}`;
    const title = routeTitle(path);
    if (title !== undefined) crumbs.push({ title, path });
  }
  return crumbs;
}

export type PortalNavItem = {
  to: PortalRouteId;
  title: string;
  icon: PortalIconId;
  badge?: PortalNavBadge;
  activeOn: ReadonlyArray<string>;
};

export function isNavItemActive(item: PortalNavItem, pathname: string) {
  return item.activeOn.some((prefix) =>
    prefix === "/"
      ? pathname === "/"
      : pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function portalNavSections(): Array<{
  id: PortalNavSectionId;
  label: string | undefined;
  items: Array<PortalNavItem>;
}> {
  const sectionIds = Object.keys(portalNavSectionLabels).filter(
    (id): id is PortalNavSectionId => id in portalNavSectionLabels,
  );
  return sectionIds.map((id) => ({
    id,
    label: portalNavSectionLabels[id],
    items: routeEntries
      .flatMap(([to, def]) =>
        def.nav?.section === id && isPortalRouteId(to)
          ? [
              {
                order: def.nav.order,
                item: {
                  to,
                  title: i18n._(def.title),
                  icon: def.nav.icon,
                  badge: def.nav.badge,
                  activeOn: [to, ...(def.nav.activeOn ?? [])],
                },
              },
            ]
          : [],
      )
      .sort((a, b) => a.order - b.order)
      .map(({ item }) => item),
  }));
}

export type PortalCommandRoute = {
  to: PortalRouteId;
  label: string;
  icon: PortalIconId;
  kind: "page" | "action";
};

export function portalCommandRoutes(): Array<PortalCommandRoute> {
  return routeEntries.flatMap(([to, def]) =>
    def.command && isPortalRouteId(to)
      ? [
          {
            to,
            label: i18n._(def.command.action ?? def.title),
            icon: def.command.icon,
            kind: def.command.action ? ("action" as const) : ("page" as const),
          },
        ]
      : [],
  );
}

export function settingsNavRoutes(): Array<{
  to: PortalRouteId;
  title: string;
  icon: PortalIconId;
}> {
  return routeEntries.flatMap(([to, def]) =>
    def.settingsNav && isPortalRouteId(to)
      ? [{ to, title: i18n._(def.title), icon: def.settingsNav.icon }]
      : [],
  );
}

export function portalRedirectPrefixes(): Array<string> {
  const prefixes = new Set(["/"]);
  for (const [id, def] of routeEntries) {
    const [first] = splitPath(id);
    if (def.afterSignIn && first) prefixes.add(`/${first}`);
  }
  return [...prefixes].sort();
}
