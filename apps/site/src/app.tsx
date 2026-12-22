import { useState, type ReactNode } from "react";
import { Trans } from "@lingui/react/macro";

import { ClosingSection } from "@/components/landing/closing-section";
import { CertificateSection } from "@/components/landing/certificate-section";
import { DailySection } from "@/components/landing/daily-section";
import { FieldSection } from "@/components/landing/field-section";
import { Hero } from "@/components/landing/hero";
import { LabSection } from "@/components/landing/lab-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingNav } from "@/components/landing/landing-nav";
import { NotFound } from "@/components/landing/not-found";
import { RunSection } from "@/components/landing/run-section";
import { StatementSection } from "@/components/landing/statement-section";
import { UncertaintySection } from "@/components/landing/uncertainty-section";

function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-tx focus:px-4 focus:py-3 focus:text-sm focus:text-bg"
      >
        <Trans>Ir para o conteúdo</Trans>
      </a>
      <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-tx">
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
  const [pointIndex, setPointIndex] = useState(0);
  return (
    <Layout>
      <Hero onChoose={setPointIndex} />
      <StatementSection />
      <UncertaintySection pointIndex={pointIndex} onChoose={setPointIndex} />
      <CertificateSection />
      <DailySection />
      <FieldSection />
      <LabSection />
      <RunSection />
      <ClosingSection />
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
