import { RootsLoader } from "@/components/brand";
import { getRequestLocale } from "@/i18n/request-locale";
import { ui } from "@/i18n/dictionaries/ui";

export default async function MarketingLoading() {
  const locale = await getRequestLocale();
  return (
    <RootsLoader
      className="min-h-[60vh]"
      label={ui[locale].loading}
    />
  );
}
