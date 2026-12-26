import { RootsLoader } from "@/components/brand";
import { getRequestLocale } from "@/i18n/request-locale";
import { ui } from "@/i18n/dictionaries/ui";

export default async function ShopLoading() {
  const locale = await getRequestLocale();
  return (
    <RootsLoader label={ui[locale].loading} />
  );
}
