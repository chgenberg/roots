"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormField } from "@/components/ui/form-field";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Loader2, ShieldAlert, ShoppingBag } from "lucide-react";

import { apiFetch } from "@/lib/api";
import {
  fieldErrorTexts,
  focusField,
  INVALID_FIELD,
  isBirthYear,
  MIN_PASSWORD_LENGTH,
  sellerErrors,
} from "@/lib/account-form";
import {
  GUARDIAN_CONSENT_AGE,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  needsGuardianApproval,
} from "@roots/contracts";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN } from "@/components/gate-room";
import { cn } from "@/lib/utils";
import { auth } from "@/i18n/dictionaries/auth";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { clubThemeVars, type OrgBrand } from "@/lib/club-brand/theme";
import { ClubMark } from "@/components/club-brand/club-mark";
import { keepOnLanguageSwitch } from "@/lib/keep-form";

const CURRENT_YEAR = new Date().getFullYear();

export default function SellerRegistrationPage() {
  const params = useParams();
  const inviteToken = params.token as string;
  const { locale, href } = useLocale();
  const router = useRouter();
  const t = auth.registerSeller[locale];

  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [club, setClub] = useState<{
    teamName: string;
    orgName: string | null;
    orgBrand: OrgBrand | null;
  } | null>(null);
  // "unknown" när förhandsvisningen inte gick att hämta av annat skäl än att
  // länken saknas. Då visas formuläret ändå, och registreringen prövar länken.
  const [invite, setInvite] = useState<"loading" | "valid" | "invalid" | "unknown">(
    "loading"
  );

  useEffect(() => {
    let cancelled = false;
    apiFetch<{ teamName: string; orgName: string | null; orgBrand: OrgBrand | null }>(
      `/v1/auth/seller-invite/${encodeURIComponent(inviteToken)}`
    )
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setClub(res.data);
          setInvite("valid");
        } else {
          setInvite(res.status === 404 ? "invalid" : "unknown");
        }
      })
      .catch(() => {
        if (!cancelled) setInvite("unknown");
      });
    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  const parsedBirthYear = Number(birthYear);
  // Inloggningen får vara vårdnadshavarens adress: yngre barn har ofta
  // ingen egen e-post.
  const needsGuardian =
    isBirthYear(birthYear, CURRENT_YEAR) &&
    needsGuardianApproval(parsedBirthYear, CURRENT_YEAR);

  function clearFieldError(field: string) {
    setFieldErrors(({ [field]: _removed, ...rest }) => rest);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError("");
    const errors = sellerErrors(
      { displayName, email, password, birthYear, guardianName, guardianEmail },
      CURRENT_YEAR
    );
    setFieldErrors(fieldErrorTexts(errors, auth.fieldErrors[locale]));
    const [first] = Object.keys(errors);
    if (first) {
      focusField(first);
      return;
    }
    setLoading(true);

    try {
      // apiFetch attaches CSRF + cookies so the POST passes the API's
      // CSRF middleware in production.
      const res = await apiFetch<{ shopSlug?: string; error?: string; field?: string }>(
        "/v1/auth/register/seller",
        {
          method: "POST",
          body: {
            inviteToken,
            email,
            password,
            displayName,
            phone: phone || undefined,
            birthYear: parsedBirthYear,
            guardianName: needsGuardian ? guardianName.trim() : undefined,
            guardianEmail: needsGuardian ? guardianEmail.trim() : undefined,
          },
        }
      );

      if (!res.ok) {
        const message = res.data?.error || t.errorGeneric;
        const field = res.data?.field;
        if (field && focusField(field)) setFieldErrors({ [field]: message });
        else setError(message);
        return;
      }

      // Registreringen loggar in säljaren. Första skärmen ska vara dela-rutan,
      // inte en mellanskärm med en länk som inte går att dela. Väntar kontot
      // på vårdnadshavaren visar /min-shop det i stället.
      setSuccess(true);
      router.replace(href("/min-shop?valkommen=1"));
    } catch {
      setError(t.errorServer);
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-4 py-10">
          <Loader2 className="h-8 w-8 animate-spin text-brand-400" />
          <p className="text-sm text-muted-foreground text-center">
            {tFill(t.welcome, { firstName: displayName.trim().split(" ")[0] })}
          </p>
        </CardContent>
      </Card>
    );
  }

  if (invite === "loading") {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
        </CardContent>
      </Card>
    );
  }

  if (invite === "invalid") {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h1 className="text-xl font-semibold">{t.inviteInvalidTitle}</h1>
          <p className="text-sm text-muted-foreground">{t.inviteInvalidBody}</p>
          <Button variant="outline" asChild className="mt-2">
            <LocaleLink href="/login">{t.inviteInvalidLogin}</LocaleLink>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const brand = club?.orgBrand ?? null;
  const branded = Boolean(club?.orgName && brand && (brand.color || brand.logoPath));
  const clubLine = club
    ? [club.teamName, club.orgName].filter(Boolean).join(" · ")
    : "";

  return (
    <Card
      className={cn(GATE_CARD, "mx-auto max-w-md overflow-hidden")}
      style={clubThemeVars(brand)}
    >
      {branded && <div className="club-stripe h-1.5" />}
      <CardHeader className="text-center">
        {branded && club?.orgName ? (
          <div className="mx-auto mb-3 flex flex-col items-center gap-2">
            <ClubMark brand={brand} name={club.orgName} className="h-16 w-16" />
            <span className="club-ink text-sm font-semibold">{clubLine}</span>
          </div>
        ) : (
          <div className="mx-auto mb-3 flex flex-col items-center gap-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100">
              <ShoppingBag className="h-6 w-6 text-brand-700" />
            </div>
            {clubLine ? (
              <span className="text-sm font-semibold text-foreground">{clubLine}</span>
            ) : null}
          </div>
        )}
        <CardTitle role="heading" aria-level={1} className="text-2xl">{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={keepOnLanguageSwitch} onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* MASTERPLAN_01 KC6.6: FormField sköter id↔htmlFor + aria-
              describedby + aria-invalid + aria-required åt oss. Tidigare
              handcraftade <div><Label/><Input/></div>-block saknade
              describedby vilket gjorde att skärmläsaren aldrig hörde
              hjälptexterna. */}
          <FormField
            id="displayName"
            error={fieldErrors.displayName}
            label={t.displayName}
            description={t.displayNameDescription}
            required
          >
            <Input
              placeholder={t.displayNamePlaceholder}
              maxLength={MAX_NAME_LENGTH}
              autoComplete="name"
              className={cn(fieldErrors.displayName && INVALID_FIELD)}
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                clearFieldError("displayName");
              }}
            />
          </FormField>
          <FormField
            id="email"
            error={fieldErrors.email}
            label={t.email}
            description={t.emailDescription}
            required
          >
            <Input
              type="email"
              placeholder={t.emailPlaceholder}
              maxLength={MAX_EMAIL_LENGTH}
              autoComplete="email"
              className={cn(fieldErrors.email && INVALID_FIELD)}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
            />
          </FormField>
          <FormField
            id="password"
            error={fieldErrors.password}
            label={t.password}
            description={tFill(t.passwordDescription, {
              minLength: MIN_PASSWORD_LENGTH,
            })}
            required
          >
            <PasswordInput
              placeholder={tFill(t.passwordPlaceholder, {
                minLength: MIN_PASSWORD_LENGTH,
              })}
              autoComplete="new-password"
              className={cn(fieldErrors.password && INVALID_FIELD)}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
            />
          </FormField>
          <FormField
            id="birthYear"
            error={fieldErrors.birthYear}
            label={t.birthYear}
            description={tFill(t.birthYearDescription, {
              age: GUARDIAN_CONSENT_AGE,
            })}
            required
          >
            <Input
              type="text"
              inputMode="numeric"
              placeholder={t.birthYearPlaceholder}
              maxLength={4}
              autoComplete="bday-year"
              className={cn(fieldErrors.birthYear && INVALID_FIELD)}
              value={birthYear}
              onChange={(e) => {
                setBirthYear(e.target.value.replace(/\D/g, "").slice(0, 4));
                clearFieldError("birthYear");
              }}
            />
          </FormField>

          {needsGuardian && (
            <div className="space-y-4 rounded-lg border border-brand-200 bg-brand-50/60 p-4">
              <p className="text-sm font-medium text-foreground">
                {t.guardianTitle}
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t.guardianBody}
              </p>
              <FormField
                id="guardianName"
                error={fieldErrors.guardianName}
                label={t.guardianName}
                required
              >
                <Input
                  placeholder={t.guardianNamePlaceholder}
                  maxLength={MAX_NAME_LENGTH}
                  className={cn(fieldErrors.guardianName && INVALID_FIELD)}
                  value={guardianName}
                  onChange={(e) => {
                    setGuardianName(e.target.value);
                    clearFieldError("guardianName");
                  }}
                />
              </FormField>
              <FormField
                id="guardianEmail"
                error={fieldErrors.guardianEmail}
                label={t.guardianEmail}
                required
              >
                <Input
                  type="email"
                  placeholder={t.guardianEmailPlaceholder}
                  maxLength={MAX_EMAIL_LENGTH}
                  className={cn(fieldErrors.guardianEmail && INVALID_FIELD)}
                  value={guardianEmail}
                  onChange={(e) => {
                    setGuardianEmail(e.target.value);
                    clearFieldError("guardianEmail");
                  }}
                />
              </FormField>
            </div>
          )}
          <FormField
            id="phone"
            error={fieldErrors.phone}
            label={t.phone}
            description={t.phoneDescription}
          >
            <Input
              type="tel"
              placeholder={t.phonePlaceholder}
              autoComplete="tel"
              inputMode="tel"
              maxLength={50}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </FormField>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            className={GATE_PRIMARY_BTN}
            disabled={loading}
          >
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.submitting}
              </>
            ) : (
              t.submit
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
