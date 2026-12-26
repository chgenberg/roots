import { LocaleProvider } from "@/i18n/locale-context";
import { getRequestLocale } from "@/i18n/request-locale";
import { textPackSrc } from "@/i18n/text-pack";
import { TextPackGate } from "@/components/text-pack-gate";
import { FundraisingShell } from "./fundraising-shell";

export default async function FundraisingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getRequestLocale();

  return (
    <LocaleProvider key={locale} locale={locale}>
      <TextPackGate src={textPackSrc(locale, "inloggad")}>
        <FundraisingShell>{children}</FundraisingShell>
      </TextPackGate>
    </LocaleProvider>
  );
}
