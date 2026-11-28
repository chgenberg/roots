"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Loader2,
  Building2,
  Users,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN, GateWordmark } from "@/components/gate-room";
import { auth } from "@/i18n/dictionaries/auth";
import { cn } from "@/lib/utils";
import { tFill } from "@/i18n/format";
import { InterestFlow } from "@/components/interest-flow";
import { useLocale } from "@/i18n/locale-context";
import { clubBrand } from "@/i18n/dictionaries/club-brand";
import {
  ClubBrandPicker,
  type BrandDraft,
} from "@/components/club-brand/club-brand-picker";

const MIN_PASSWORD_LENGTH = 12;

type RegistrationType = "association" | "team" | null;

export default function RegisterPage() {
  const router = useRouter();
  const { locale, href } = useLocale();
  const t = auth.register[locale];
  const [type, setType] = useState<RegistrationType>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Shared fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");

  // Association fields
  const [orgName, setOrgName] = useState("");
  const [orgNumber, setOrgNumber] = useState("");
  const [nationalFederation, setNationalFederation] = useState("");
  const [sportType, setSportType] = useState("");
  const [website, setWebsite] = useState("");
  const [brand, setBrand] = useState<BrandDraft | null>(null);

  async function handleSubmit() {
    setError("");
    setLoading(true);

    try {
      const body = {
        orgName,
        orgNumber: orgNumber || undefined,
        nationalFederation: nationalFederation || undefined,
        sportType: sportType || undefined,
        website: website.trim() || undefined,
        brand: website.trim() && brand ? brand : undefined,
        email,
        password,
        contactName,
        phone: phone || undefined,
        addressLine1: addressLine1 || undefined,
        city: city || undefined,
        postalCode: postalCode || undefined,
      };

      const { ok: resOk, data } = await apiFetch<{ error?: string }>(
        "/v1/auth/register/association",
        { method: "POST", body }
      );

      if (!resOk) {
        setError(data.error || t.errorGeneric);
        return;
      }

      setSuccess(true);
      // Kom igång-sidan visar snabbstarten för nya föreningar.
      router.push(href("/forening/kom-igang?onboarding=1"));
    } catch {
      setError(t.errorServer);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-4 py-12">
          <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
          <CheckCircle2 className="h-12 w-12 text-success" />
          <h2 className="text-xl font-semibold">{t.successTitle}</h2>
          <p className="text-sm text-muted-foreground text-center">
            {t.successBody}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (!type) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-lg")}>
        <CardHeader className="text-center">
          <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
          <CardTitle role="heading" aria-level={1} className="mt-6 text-2xl">{t.chooserTitle}</CardTitle>
          <CardDescription>{t.chooserDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <button
            onClick={() => {
              setType("association");
            }}
            className="flex w-full items-start gap-4 rounded-2xl border-2 border-brand-700/20 bg-brand-50 p-6 text-left transition-all hover:border-brand-700/40 hover:shadow-sm"
          >
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-700 text-white">
              <Building2 className="h-7 w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-brand-700">
                {t.clubRecommended}
              </p>
              <p className="mt-1 text-lg font-semibold">{t.clubTitle}</p>
              <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">
                {t.clubDescription}
              </p>
            </div>
            <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-brand-700" />
          </button>

          <button
            onClick={() => {
              setType("team");
            }}
            className="flex w-full items-center gap-3 rounded-xl border border-border px-4 py-3.5 text-left transition-all hover:border-brand-400 hover:bg-brand-50/40"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100">
              <Users className="h-4 w-4 text-brand-700" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{t.teamTitle}</p>
              <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
                {t.teamDescription}
              </p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>

          <p className="text-pretty text-center text-xs leading-relaxed text-muted-foreground">
            {t.chooserHint}
          </p>
        </CardContent>
        <Separator />
        <CardFooter className="justify-center pt-6 text-sm text-muted-foreground">
          {t.alreadyHaveAccount}{" "}
          <LocaleLink
            href="/login"
            className="ml-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t.loginLink}
          </LocaleLink>
        </CardFooter>
      </Card>
    );
  }

  // Ett lag eller en klass startar aldrig en försäljning på egen hand. Valet
  // leder därför till en förklaring och en intresseanmälan, inte till ett konto.
  if (type === "team") {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-lg")}>
        <CardHeader>
          <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
          <button
            onClick={() => {
              setType(null);
            }}
            className="mt-6 flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t.back}
          </button>
          <CardTitle role="heading" aria-level={1} className="mt-4 text-xl">
            {t.teamInfoTitle}
          </CardTitle>
          <CardDescription className="text-pretty leading-relaxed">
            {t.teamInfoBody}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="text-pretty rounded-xl bg-brand-50 p-4 text-sm leading-relaxed text-foreground">
            {t.teamInfoInvite}
          </p>
          <div>
            <h2 className="text-lg font-semibold tracking-tight">
              {t.teamInfoContactHeading}
            </h2>
            <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">
              {t.teamInfoContactBody}
            </p>
          </div>
          <InterestFlow defaultCustomerType="lag" />
        </CardContent>
        <Separator />
        <CardFooter className="justify-center pt-6 text-sm text-muted-foreground">
          {t.alreadyHaveAccount}{" "}
          <LocaleLink
            href="/login"
            className="ml-1 font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t.loginLink}
          </LocaleLink>
        </CardFooter>
      </Card>
    );
  }

  // En skärm: det som behövs för att komma in. Adress, förbund och
  // webbplats går att fylla i nu eller senare under Inställningar.
  const requiredMissing =
    !orgName.trim() ||
    !contactName.trim() ||
    !email.trim() ||
    password.length < MIN_PASSWORD_LENGTH;

  function submit() {
    if (requiredMissing) {
      setError(tFill(t.missingRequired, { minLength: MIN_PASSWORD_LENGTH }));
      return;
    }
    void handleSubmit();
  }

  return (
    <Card className={cn(GATE_CARD, "mx-auto max-w-lg")}>
      <CardHeader>
        <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
        <button
          onClick={() => {
            setType(null);
          }}
          className="mt-6 flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t.back}
        </button>
        <CardTitle role="heading" aria-level={1} className="mt-4 text-xl">
          {t.singleTitle}
        </CardTitle>
        <CardDescription className="text-pretty">{t.singleIntro}</CardDescription>
      </CardHeader>

      <CardContent>
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
            {error}
          </p>
        )}

        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="orgName">{t.orgName}</Label>
            <Input
              id="orgName"
              placeholder={t.orgNamePlaceholder}
              required
              autoComplete="organization"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="orgNumber">{t.orgNumberOptional}</Label>
            <Input
              id="orgNumber"
              placeholder={t.orgNumberPlaceholder}
              inputMode="numeric"
              value={orgNumber}
              onChange={(e) => setOrgNumber(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t.orgNumberHint}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="contactName">{t.contactName}</Label>
            <Input
              id="contactName"
              placeholder={t.contactNamePlaceholder}
              required
              autoComplete="name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="email">{t.email}</Label>
            <Input
              id="email"
              type="email"
              placeholder={t.emailPlaceholder}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">{t.phoneOptional}</Label>
            <Input
              id="phone"
              type="tel"
              placeholder={t.phonePlaceholder}
              autoComplete="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">{t.password}</Label>
            <PasswordInput
              id="password"
              placeholder={t.passwordPlaceholder}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t.passwordHint}</p>
          </div>

          <details className="group rounded-xl border border-border px-4 py-3">
            <summary className="cursor-pointer select-none text-sm font-medium text-foreground">
              {t.moreDetails}
            </summary>
            <div className="mt-4 space-y-4">
              <div className="space-y-2">
                <Label htmlFor="sportType">{t.sportType}</Label>
                <Input
                  id="sportType"
                  placeholder={t.sportTypePlaceholder}
                  value={sportType}
                  onChange={(e) => setSportType(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nationalFederation">{t.nationalFederation}</Label>
                <Input
                  id="nationalFederation"
                  placeholder={t.nationalFederationPlaceholder}
                  value={nationalFederation}
                  onChange={(e) => setNationalFederation(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="website">{clubBrand[locale].websiteLabel}</Label>
                <Input
                  id="website"
                  inputMode="url"
                  autoComplete="url"
                  placeholder="www.foreningen.se"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
                <p className="text-pretty text-xs text-muted-foreground">
                  {clubBrand[locale].websiteHint}
                </p>
                <ClubBrandPicker
                  website={website}
                  clubName={orgName.trim()}
                  value={brand}
                  onChange={setBrand}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">{t.address}</Label>
                <Input
                  id="address"
                  placeholder={t.addressPlaceholder}
                  autoComplete="street-address"
                  value={addressLine1}
                  onChange={(e) => setAddressLine1(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="postalCode">{t.postalCode}</Label>
                  <Input
                    id="postalCode"
                    placeholder={t.postalCodePlaceholder}
                    autoComplete="postal-code"
                    inputMode="numeric"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">{t.city}</Label>
                  <Input
                    id="city"
                    placeholder={t.cityPlaceholder}
                    autoComplete="address-level2"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </details>

          <Button type="submit" className={GATE_PRIMARY_BTN} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.registering}
              </>
            ) : (
              <>
                {t.createAccount}
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>
        </form>
      </CardContent>
      <Separator />
      <CardFooter className="justify-center pt-6 text-sm text-muted-foreground">
        {t.alreadyHaveAccount}{" "}
        <LocaleLink
          href="/login"
          className="ml-1 font-medium text-foreground underline-offset-4 hover:underline"
        >
          {t.loginLink}
        </LocaleLink>
      </CardFooter>
    </Card>
  );
}
