"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { safeInternalPath } from "@/lib/safe-next";
import { SIGNED_OUT_PARAM } from "@/lib/signed-out";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN, GateWordmark } from "@/components/gate-room";
import { auth } from "@/i18n/dictionaries/auth";
import { cn } from "@/lib/utils";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { isReviewerEmail, REVIEWER_HOME } from "@roots/contracts";

function roleHome(role: string | undefined, email?: string): string {
  if (isReviewerEmail(email)) return REVIEWER_HOME;
  switch (role) {
    case "ASSOCIATION_ADMIN":
      return "/forening";
    case "TEAM_LEADER":
      return "/lag";
    case "SELLER":
      return "/min-shop";
    default:
      return "/portal";
  }
}

// P2.28 (audit 2026-05-26): Next 15 kräver att useSearchParams ligger
// bakom <Suspense> så builden inte fallerar. Wrappa innehållet i en
// inre komponent och låt page-default rendera Suspense + skeleton.
export default function LoginPage() {
  return (
    <Suspense fallback={<LoginPageSkeleton />}>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageSkeleton() {
  const { locale } = useLocale();
  const t = auth.login[locale];
  return (
    <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
      <CardHeader className="text-center">
        <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
        <CardTitle role="heading" aria-level={1} className="mt-6 text-2xl">{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="h-40 animate-pulse rounded-md bg-muted" aria-hidden="true" />
      </CardContent>
    </Card>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const signedOut = searchParams.get(SIGNED_OUT_PARAM) === "1";
  const { locale, href } = useLocale();
  const t = auth.login[locale];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Andra faktorn. Utmaningen är en kortlivad signerad token från servern
  // och ger ingen behörighet i sig — den bär bara vilket konto som väntar.
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [backupCodesLeft, setBackupCodesLeft] = useState(0);

  /** Sidan personen var på väg till (`?next=`), annars rollens startsida. */
  function goOn(user: { role: string; email?: string } | undefined) {
    const { origin } = window.location;
    const wanted = safeInternalPath(searchParams.get("next"), origin);
    // Kontrolleras igen: språkbytet i `href` skriver om sökvägen.
    const next = wanted && safeInternalPath(href(wanted), origin);
    router.push(
      isReviewerEmail(user?.email)
        ? href(REVIEWER_HOME)
        : (next ?? href(roleHome(user?.role, user?.email)))
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);
    // Lösenordshanterare kan fylla fälten innan React har hydrerat, och då
    // når värdet aldrig state. Läs därför det som faktiskt står i fälten.
    const form = new FormData(e.currentTarget);
    const emailValue = String(form.get("email") ?? email).trim();
    const passwordValue = String(form.get("password") ?? password);
    if (emailValue !== email) setEmail(emailValue);
    if (passwordValue !== password) setPassword(passwordValue);

    try {
      const { ok, data } = await apiFetch<{
        error?: string;
        user?: { role: string; email?: string };
        mfaRequired?: boolean;
        challenge?: string;
        backupCodesRemaining?: number;
      }>("/v1/auth/login", {
        method: "POST",
        body: { email: emailValue, password: passwordValue, locale },
      });

      // Lösenordet stämde men kontot har tvåfaktor. Ingen session har
      // skapats ännu, så vi visar kodsteget istället för att navigera.
      if (data.mfaRequired && data.challenge) {
        setChallenge(data.challenge);
        setBackupCodesLeft(data.backupCodesRemaining ?? 0);
        return;
      }

      if (!ok) {
        setError(data.error || t.errorGeneric);
        return;
      }

      goOn(data.user);
    } catch {
      setError(t.errorServer);
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { ok, data } = await apiFetch<{
        error?: string;
        user?: { role: string; email?: string };
      }>("/v1/auth/login/mfa", {
        method: "POST",
        body: { challenge, code, locale },
      });

      if (!ok) {
        setError(data.error || t.errorMfa);
        setCode("");
        return;
      }
      goOn(data.user);
    } catch {
      setError(t.errorServer);
    } finally {
      setLoading(false);
    }
  }

  if (challenge) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardHeader className="text-center">
          <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
          <CardTitle role="heading" aria-level={1} className="mt-6 text-2xl">{t.mfaTitle}</CardTitle>
          <CardDescription>
            {useBackup ? t.mfaBackupDescription : t.mfaDescription}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleMfaSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="mfa-code">
                {useBackup ? t.mfaBackupLabel : t.mfaCodeLabel}
              </Label>
              <Input
                key={useBackup ? "backup" : "app"}
                id="mfa-code"
                // Sifferblock på mobil för appens kod. Reservkoderna har
                // bokstäver och behöver det vanliga tangentbordet.
                inputMode={useBackup ? "text" : "numeric"}
                autoCapitalize={useBackup ? "characters" : "none"}
                autoComplete={useBackup ? "off" : "one-time-code"}
                autoCorrect="off"
                spellCheck={false}
                autoFocus
                placeholder={useBackup ? "ABCD-2345" : "123456"}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              {useBackup && backupCodesLeft > 0 && (
                <p className="text-xs text-muted-foreground">
                  {tFill(backupCodesLeft === 1 ? t.mfaBackupRemainingOne : t.mfaBackupRemaining, { count: backupCodesLeft })}
                </p>
              )}
              <button
                type="button"
                className="py-2 text-left text-sm font-medium text-foreground underline underline-offset-4"
                onClick={() => {
                  setUseBackup((v) => !v);
                  setCode("");
                  setError("");
                }}
              >
                {useBackup ? t.mfaUseApp : t.mfaUseBackup}
              </button>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <Button type="submit" className={GATE_PRIMARY_BTN} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t.mfaSubmitting}
                </>
              ) : (
                t.mfaSubmit
              )}
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setChallenge(null);
                setUseBackup(false);
                setCode("");
                setError("");
                setPassword("");
              }}
            >
              {t.mfaCancel}
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
      <CardHeader className="text-center">
        <GateWordmark href="/" ariaLabel={auth.layout[locale].ariaHome} />
        <CardTitle role="heading" aria-level={1} className="mt-6 text-2xl">{t.title}</CardTitle>
        <CardDescription>{t.description}</CardDescription>
      </CardHeader>
      <CardContent>
        {signedOut && (
          <p role="status" className="mb-4 rounded-lg bg-brand-50 p-3 text-sm text-foreground">
            {t.signedOut}
          </p>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">{t.emailLabel}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder={t.emailPlaceholder}
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="password">{t.passwordLabel}</Label>
              <LocaleLink
                href="/glomt-losenord"
                className="text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                {t.forgotPassword}
              </LocaleLink>
            </div>
            <Input
              id="password"
              name="password"
              type="password"
              placeholder={t.passwordPlaceholder}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          )}

          <Button type="submit" className={GATE_PRIMARY_BTN} disabled={loading}>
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
      <Separator />
      <CardFooter className="flex flex-col gap-2 pt-6 text-center text-sm">
        <p className="text-muted-foreground">
          {t.newClubPrompt}{" "}
          <LocaleLink
            href="/registrera"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            {t.registerLink}
          </LocaleLink>
        </p>
      </CardFooter>
    </Card>
  );
}
