import { t } from "@lingui/core/macro";
import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";

import { useMountEffect } from "@calibra-facil/ui/use-mount-effect";
import { brandingQueryOptions, type PortalBranding } from "./queries";

const DEFAULT_BRAND_NAME = "CalibraFácil";

export interface ResolvedBranding {
  name: string;
  logo: string | null;
  isCustom: boolean;
}

const DEFAULT_RESOLVED: ResolvedBranding = {
  name: DEFAULT_BRAND_NAME,
  logo: null,
  isCustom: false,
};

const BrandingContext = createContext<ResolvedBranding>(DEFAULT_RESOLVED);

export function useBranding(): ResolvedBranding {
  return useContext(BrandingContext);
}

function resolveBranding(data: PortalBranding | undefined): ResolvedBranding {
  if (!data) return DEFAULT_RESOLVED;
  const logo = data.logo ?? null;
  return {
    name: data.name ?? DEFAULT_BRAND_NAME,
    logo,
    isCustom: Boolean(data.name) || Boolean(logo),
  };
}

function BrandedDocument({
  branding,
  pageTitle,
}: {
  branding: ResolvedBranding;
  pageTitle: string | undefined;
}) {
  useMountEffect(() => {
    document.title = pageTitle
      ? `${pageTitle} | ${branding.name}`
      : t`${{ name: branding.name }} | Portal do Cliente`;

    if (!branding.logo) return;
    const iconLink =
      document.querySelector<HTMLLinkElement>("link[rel='icon']");
    if (!iconLink) return;
    iconLink.href = branding.logo;
    iconLink.removeAttribute("type");
  });

  return null;
}

export function BrandingProvider({
  children,
  pageTitle,
}: {
  children: React.ReactNode;
  pageTitle?: string;
}) {
  const { data } = useQuery(brandingQueryOptions());
  const branding = resolveBranding(data);

  return (
    <BrandingContext.Provider value={branding}>
      <BrandedDocument
        key={`${branding.name}|${branding.logo ?? ""}|${pageTitle ?? ""}`}
        branding={branding}
        pageTitle={pageTitle}
      />
      {children}
    </BrandingContext.Provider>
  );
}
