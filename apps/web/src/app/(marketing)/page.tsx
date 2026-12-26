import { HeroSection } from "@/components/sections/hero";
import { ClubLogos } from "@/components/sections/club-logos";
import { ForForeningar } from "@/components/sections/for-foreningar";
import { DemoTeaser } from "@/components/sections/demo-teaser";
import { WelcomeBack } from "@/components/welcome-back";
import { FilmLauncher } from "@/components/film-launcher";
import { ProductsPreview } from "@/components/sections/products-preview";
import { PackageShowcase } from "@/components/sections/package-showcase";
import { Gamification } from "@/components/sections/gamification";
import { WebPageJsonLd } from "@/components/json-ld";
import { site } from "@/i18n/dictionaries/site";
import { pageMetadata } from "@/lib/seo";
import { withLocale } from "@/i18n/paths";
import { getRequestLocale } from "@/i18n/request-locale";
import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  const { homeTitle: title, homeDescription: description } = site[locale];
  return pageMetadata({ title, description, path: "/", locale });
}

export default async function Home() {
  const locale = await getRequestLocale();
  const { homeTitle: title, homeDescription: description } = site[locale];

  return (
    <>
      <WebPageJsonLd
        name={title}
        description={description}
        url={withLocale("/", locale)}
        locale={locale}
      />
      <HeroSection />
      <ClubLogos />
      <ForForeningar />
      <DemoTeaser />
      <ProductsPreview />
      <PackageShowcase id="paket" className="bg-brand-50/40" />
      <Gamification />
      <WelcomeBack />
      <FilmLauncher />
    </>
  );
}
