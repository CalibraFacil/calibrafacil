import type { ReactNode } from "react";

import { Hero } from "@/components/landing/hero";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingNav } from "@/components/landing/landing-nav";
import { MethodsSection } from "@/components/landing/methods-section";
import { NotFound } from "@/components/landing/not-found";
import { ProductTour } from "@/components/landing/product-tour";
import { RunSection } from "@/components/landing/run-section";
import { TrustSection } from "@/components/landing/trust-section";

function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-foreground focus:px-4 focus:py-3 focus:text-sm focus:text-background"
      >
        Ir para o conteúdo
      </a>
      <div className="flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
        <LandingNav />
        <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <LandingFooter />
      </div>
    </>
  );
}

export function HomePage() {
  return (
    <Layout>
      <Hero />
      <ProductTour />
      <MethodsSection />
      <TrustSection />
      <RunSection />
    </Layout>
  );
}

export function NotFoundPage() {
  return (
    <Layout>
      <NotFound />
    </Layout>
  );
}
