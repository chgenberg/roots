import type { Metadata } from "next";
import { guardianApproval } from "@/i18n/dictionaries/guardian-approval";
import { getRequestLocale } from "@/i18n/request-locale";

// Sidan visar ett barns namn och födelseår. Ingen canonical eller
// delningskort: länken bär en token och ska bara öppnas från mejlet.
export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const t = guardianApproval[locale];
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    robots: { index: false, follow: false },
  };
}

export default function GodkannLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
