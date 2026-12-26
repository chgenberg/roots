"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/ui/form-field";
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
import {
  associationErrors,
  fieldErrorTexts,
  focusField,
  INVALID_FIELD,
} from "@/lib/account-form";
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH } from "@roots/contracts";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN, GateWordmark } from "@/components/gate-room";
import { auth } from "@/i18n/dictionaries/auth";
import { cn } from "@/lib/utils";
import { InterestFlow } from "@/components/interest-flow";
import { useLocale } from "@/i18n/locale-context";
import { clubBrand } from "@/i18n/dictionaries/club-brand";
import {
  ClubBrandPicker,
  type BrandDraft,
} from "@/components/club-brand/club-brand-picker";
import { keepOnLanguageSwitch } from "@/lib/keep-form";

type RegistrationType = "association" | "team" | null;

export default function RegisterPage() {
  const router = useRouter();
  const { locale, href } = useLocale();
  const t = auth.register[locale];
  const [type, setTypeState] = useState<RegistrationType>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  // Valet står i ankaret, så att det finns kvar när språkbytet laddar om sidan.
  useEffect(() => {
    const chosen = window.location.hash.slice(1);
    if (chosen === "association" || chosen === "team") setTypeState(chosen);
  }, []);
  function setType(next: RegistrationType) {
    setTypeState(next);
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", next ? `#${next}` : `${pathname}${search}`);
  }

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

  function clearFieldError(field: string) {
    setFieldErrors(({ [field]: _removed, ...rest }) => rest);
  }

  /** Servern pekar ut fältet när den kan; annars visas felet vid knappen. */
  function showServerError(message: string, field: string | undefined) {
    if (field && ["orgName", "contactName", "email", "password"].includes(field)) {
      setFieldErrors({ [field]: message });
      focusField(field);
      return;
    }
    setError(message);
  }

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

      const { ok: resOk, data } = await apiFetch<{ error?: string; field?: string }>(
        "/v1/auth/register/association",
        { method: "POST", body }
      );

      if (!resOk) {
        showServerError(data.error || t.errorGeneric, data.field);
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
            className="flex w-full items-start gap-3 rounded-2xl border-2 border-brand-700/20 bg-brand-50 p-4 sm:gap-4 sm:p-6 text-left transition-all hover:border-brand-700/40 hover:shadow-sm"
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
  function submit() {
    const errors = associationErrors({ orgName, contactName, email, password });
    setFieldErrors(fieldErrorTexts(errors, auth.fieldErrors[locale]));
    const [first] = Object.keys(errors);
    if (first) {
      setError("");
      focusField(first);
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
        <form
          ref={keepOnLanguageSwitch}
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <FormField id="orgName" label={t.orgName} error={fieldErrors.orgName}>
            <Input
              placeholder={t.orgNamePlaceholder}
              required
              autoComplete="organization"
              maxLength={MAX_NAME_LENGTH}
              className={cn(fieldErrors.orgName && INVALID_FIELD)}
              value={orgName}
              onChange={(e) => {
                setOrgName(e.target.value);
                clearFieldError("orgName");
              }}
            />
          </FormField>
          <div className="space-y-2">
            <Label htmlFor="orgNumber">{t.orgNumberOptional}</Label>
            <Input
              id="orgNumber"
              placeholder={t.orgNumberPlaceholder}
              inputMode="numeric"
              maxLength={20}
              value={orgNumber}
              onChange={(e) => setOrgNumber(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t.orgNumberHint}</p>
          </div>
          <FormField id="contactName" label={t.contactName} error={fieldErrors.contactName}>
            <Input
              placeholder={t.contactNamePlaceholder}
              required
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              className={cn(fieldErrors.contactName && INVALID_FIELD)}
              value={contactName}
              onChange={(e) => {
                setContactName(e.target.value);
                clearFieldError("contactName");
              }}
            />
          </FormField>
          <FormField id="email" label={t.email} error={fieldErrors.email}>
            <Input
              type="email"
              placeholder={t.emailPlaceholder}
              autoComplete="email"
              required
              maxLength={MAX_EMAIL_LENGTH}
              className={cn(fieldErrors.email && INVALID_FIELD)}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
            />
          </FormField>
          <div className="space-y-2">
            <Label htmlFor="phone">{t.phoneOptional}</Label>
            <Input
              id="phone"
              type="tel"
              placeholder={t.phonePlaceholder}
              autoComplete="tel"
              inputMode="tel"
              maxLength={50}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <FormField
            id="password"
            label={t.password}
            description={t.passwordHint}
            error={fieldErrors.password}
          >
            <PasswordInput
              placeholder={t.passwordPlaceholder}
              autoComplete="new-password"
              required
              className={cn(fieldErrors.password && INVALID_FIELD)}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
            />
          </FormField>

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
                  maxLength={100}
                  value={sportType}
                  onChange={(e) => setSportType(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nationalFederation">{t.nationalFederation}</Label>
                <Input
                  id="nationalFederation"
                  placeholder={t.nationalFederationPlaceholder}
                  maxLength={255}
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
                  maxLength={255}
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
                    maxLength={20}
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
                    maxLength={100}
                    autoComplete="address-level2"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </details>

          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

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
