/** @jsxRuntime automatic */
/** @jsxImportSource react */
import type { ReactNode } from "react";
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from "@react-email/components";
import { emailTailwindConfig, emailTheme } from "./theme";
import { emailText, type EmailLocale } from "../../src/i18n";

export const theme = emailTheme;

export const styles = {
  body: "rounded-[8px] bg-bg-2 px-[40px] py-[52px] text-center",
  eyebrow:
    "m-0 mb-3 font-sans text-[12px] font-bold uppercase leading-[1.35] tracking-[0.08em] text-brand",
  title:
    "m-0 mb-4 font-sans text-[28px] font-semibold leading-[1.3] tracking-[-0.084px] text-fg [text-wrap:balance]",
  paragraph:
    "mx-auto mt-0 mb-6 max-w-[420px] font-sans text-[15px] font-[420] leading-[1.6] tracking-[-0.045px] text-fg-2 [text-wrap:pretty]",
  highlightBox: "mb-6 rounded-[10px] bg-bg px-5 py-5 text-left shadow-sm",
  highlightLabel:
    "m-0 mb-2 block font-sans text-[11px] font-bold uppercase leading-[1.5] tracking-[0.08em] text-fg-3",
  highlightValue:
    "m-0 font-mono text-[21px] font-bold leading-[1.2] tracking-[0.02em] text-brand tabular-nums",
} as const;

export interface EmailBrandSender {
  organizationId: string;
  fromAddress: string;
}

export interface EmailBrandLegal {
  cnpj?: string;
  accreditation?: string;
  address?: string;
  phone?: string;
}

export interface EmailBrand {
  name: string;
  logoSrc?: string;
  legal?: EmailBrandLegal;
  supportEmail?: string;
  website?: string;
  isWhiteLabel?: boolean;
  sender?: EmailBrandSender;
  timeZone?: string;
}

const DEFAULT_BRAND_NAME = "CalibraFácil";

export function emailBrandName(brand?: EmailBrand): string {
  return brand?.name ?? DEFAULT_BRAND_NAME;
}

interface EmailLayoutProps {
  locale: EmailLocale;
  previewText: string;
  children: ReactNode;
  footerNote?: string;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function EmailLayout({
  locale,
  previewText,
  children,
  footerNote,
  logoSrc = "/static/calibrafacil-logo.png",
  brand,
}: EmailLayoutProps) {
  const { t } = emailText(locale);
  const brandName = emailBrandName(brand);
  const brandLogoSrc = brand?.logoSrc ?? logoSrc;
  const isWordmarkLogo = Boolean(brand?.isWhiteLabel);
  const headerLogoWidth = isWordmarkLogo ? 112 : 24;
  const headerLabel = brand?.isWhiteLabel
    ? brand.sender
      ? ""
      : t("via CalibraFácil")
    : brandName;
  const legal = brand?.legal;
  const legalLines = [
    legal?.cnpj ? `CNPJ ${legal.cnpj}` : undefined,
    legal?.accreditation
      ? t("Acreditação {accreditation}", {
          accreditation: legal.accreditation,
        })
      : undefined,
    legal?.address,
    legal?.phone ? t("Telefone: {phone}", { phone: legal.phone }) : undefined,
  ].filter(Boolean);
  const contactLines = [
    brand?.supportEmail
      ? t("E-mail: {address}", { address: brand.supportEmail })
      : undefined,
    brand?.website ? t("Site: {url}", { url: brand.website }) : undefined,
  ].filter(Boolean);
  const footerLines = [...legalLines, ...contactLines];

  return (
    <Tailwind config={emailTailwindConfig}>
      <Html lang={locale}>
        <Head />
        <Preview>{previewText}</Preview>
        <Body className="m-0 bg-bg-2 text-center font-sans antialiased">
          <Container className="mx-auto mt-8 w-full max-w-[640px] bg-bg">
            <Section className="bg-bg px-6 py-4">
              <Section className="mb-3 px-6">
                <Row>
                  <Column className="w-1/2 py-[7px] align-middle">
                    <Img
                      src={brandLogoSrc}
                      alt={brandName}
                      width={headerLogoWidth}
                      height={isWordmarkLogo ? undefined : 24}
                      className={
                        isWordmarkLogo
                          ? "block max-w-[112px]"
                          : "block rounded-[7px] outline outline-1 outline-[rgba(0,0,0,0.1)]"
                      }
                    />
                  </Column>
                  <Column align="right" className="w-1/2 py-[7px] align-middle">
                    <Text className="m-0 text-right font-sans text-[13px] font-[420] leading-[1.5] tracking-[-0.039px] text-fg-3">
                      {headerLabel}
                    </Text>
                  </Column>
                </Row>
              </Section>

              {children}

              <Section className="bg-bg px-6 py-10 text-center">
                <Text className="mx-auto mt-0 mb-8 max-w-[320px] font-sans text-[13px] font-[420] leading-[1.5] tracking-[-0.039px] text-fg-3">
                  {brand?.isWhiteLabel
                    ? t("Esta mensagem foi enviada por {brandName}.", {
                        brandName,
                      })
                    : t(
                        "CalibraFácil organiza calibrações, documentos e atendimento em um único ambiente operacional.",
                      )}
                </Text>
                {footerLines.length > 0 && (
                  <Text className="mx-auto mt-0 mb-5 max-w-[420px] text-center font-sans text-[11px] font-[420] leading-[1.55] tracking-[-0.033px] text-fg-3">
                    {footerLines.join(" · ")}
                  </Text>
                )}
                {brand?.isWhiteLabel ? (
                  <Text className="m-0 text-center font-sans text-[11px] font-[420] leading-[1.5] tracking-[-0.033px] text-fg-3">
                    {brand.sender
                      ? t(
                          "© {year} {brandName}. Todos os direitos reservados.",
                          {
                            year: String(new Date().getFullYear()),
                            brandName,
                          },
                        )
                      : t(
                          "© {year} {brandName}. Todos os direitos reservados. Enviado via CalibraFácil.",
                          { year: String(new Date().getFullYear()), brandName },
                        )}
                  </Text>
                ) : null}
              </Section>
            </Section>

            {footerNote && (
              <Text className="mx-auto mt-4 mb-0 max-w-[520px] px-6 text-center font-sans text-[12px] font-[420] leading-[1.5] text-fg-3">
                {footerNote}
              </Text>
            )}
          </Container>
        </Body>
      </Html>
    </Tailwind>
  );
}

interface EmailCardProps {
  children: ReactNode;
  logoSrc?: string;
  brand?: EmailBrand;
}

export function EmailCard({
  children,
  logoSrc = "/static/calibrafacil-logo.png",
  brand,
}: EmailCardProps) {
  const brandName = emailBrandName(brand);
  const brandLogoSrc = brand?.logoSrc ?? logoSrc;
  const isWordmarkLogo = Boolean(brand?.isWhiteLabel);
  const cardLogoWidth = isWordmarkLogo ? 132 : 48;

  return (
    <Section className={styles.body}>
      {brandLogoSrc && !brand?.isWhiteLabel && (
        <Img
          src={brandLogoSrc}
          alt={brandName}
          width={cardLogoWidth}
          height={isWordmarkLogo ? undefined : 48}
          className={
            isWordmarkLogo
              ? "mx-auto mb-6 block max-w-[132px]"
              : "mx-auto mb-5 block rounded-[12px] outline outline-1 outline-[rgba(0,0,0,0.1)]"
          }
        />
      )}
      {children}
    </Section>
  );
}

interface TextProps {
  children: ReactNode;
}

export function Eyebrow({ children }: TextProps) {
  return <Text className={styles.eyebrow}>{children}</Text>;
}

export function Title({ children }: TextProps) {
  return (
    <Heading as="h1" className={styles.title}>
      {children}
    </Heading>
  );
}

export function Paragraph({ children }: TextProps) {
  return <Text className={styles.paragraph}>{children}</Text>;
}

type Tone = "default" | "success" | "warning" | "error" | "info";

const toneClasses: Record<Tone, string> = {
  default: "bg-bg text-fg-2 shadow-sm",
  success: "bg-success-bg text-success-text shadow-[inset_0_0_0_1px_#9fe3bd]",
  warning: "bg-warning-bg text-warning-text shadow-[inset_0_0_0_1px_#f4c95d]",
  error: "bg-error-bg text-error-text shadow-[inset_0_0_0_1px_#f3aaa4]",
  info: "bg-info-bg text-info-text shadow-[inset_0_0_0_1px_#9fc6ff]",
};

interface StatusBoxProps {
  variant: Exclude<Tone, "default">;
  children: ReactNode;
}

export function StatusBox({ variant, children }: StatusBoxProps) {
  return (
    <Section
      className={`mb-6 rounded-[10px] px-4 py-4 ${toneClasses[variant]}`}
    >
      <Text className="m-0 font-sans text-[14px] font-[420] leading-[1.55]">
        {children}
      </Text>
    </Section>
  );
}

interface DetailBoxProps {
  children: ReactNode;
  tone?: Tone;
}

export function DetailBox({ children, tone = "default" }: DetailBoxProps) {
  return (
    <Section
      className={`mb-6 rounded-[10px] px-5 py-5 text-left ${toneClasses[tone]}`}
    >
      {children}
    </Section>
  );
}

interface DetailRowProps {
  label: string;
  value: ReactNode;
}

export function DetailRow({ label, value }: DetailRowProps) {
  return (
    <Section className="mb-[15px] text-left">
      <Text className={styles.highlightLabel}>{label}</Text>
      <Text className="m-0 font-sans text-[15px] font-bold leading-[1.45] text-fg">
        {value}
      </Text>
    </Section>
  );
}

interface HighlightValueProps {
  children: ReactNode;
  tone?: Exclude<Tone, "default">;
}

export function HighlightValue({
  children,
  tone = "info",
}: HighlightValueProps) {
  const textClass =
    tone === "success"
      ? "text-success-text"
      : tone === "warning"
        ? "text-warning-text"
        : tone === "error"
          ? "text-error-text"
          : "text-brand";

  return (
    <span className={`${styles.highlightValue} ${textClass}`}>{children}</span>
  );
}

interface BadgeProps {
  children: ReactNode;
  variant: Exclude<Tone, "default">;
}

export function Badge({ children, variant }: BadgeProps) {
  return (
    <Text
      className={`mx-auto mt-0 mb-4 inline-block rounded-full px-4 py-2 font-sans text-[12px] font-bold uppercase leading-[1.2] tracking-[0.05em] ${toneClasses[variant]}`}
    >
      {children}
    </Text>
  );
}

interface ActionButtonProps {
  href: string;
  children: ReactNode;
  secondary?: boolean;
}

export function ActionButton({ href, children, secondary }: ActionButtonProps) {
  return (
    <Button
      href={href}
      className={
        secondary
          ? "inline-block rounded-[8px] border border-button-border bg-bg px-[20px] py-[12px] text-center font-sans text-[15px] font-bold leading-[1.5] text-fg"
          : "inline-block rounded-[8px] border border-button-border bg-bg px-[20px] py-[12px] text-center font-sans text-[15px] font-bold leading-[1.5] text-brand"
      }
    >
      {children}
    </Button>
  );
}

interface LinkFallbackProps {
  locale: EmailLocale;
  url: string;
}

export function LinkFallback({ locale, url }: LinkFallbackProps) {
  const { t } = emailText(locale);
  return (
    <>
      <Text className="mx-auto mt-5 mb-0 max-w-[400px] font-sans text-[12px] font-[420] leading-[1.55] text-fg-3">
        {t(
          "Se o botão não funcionar, copie e cole o link abaixo no navegador:",
        )}
      </Text>
      <Text className="mx-auto mt-2 mb-0 max-w-[400px] break-all font-sans text-[11px] font-[420] leading-[1.5] text-fg-3">
        {url}
      </Text>
    </>
  );
}

interface TextLinkProps {
  href: string;
  children: ReactNode;
}

export function TextLink({ href, children }: TextLinkProps) {
  return (
    <Link href={href} className="font-bold text-brand no-underline">
      {children}
    </Link>
  );
}
