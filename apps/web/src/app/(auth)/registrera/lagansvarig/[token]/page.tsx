"use client";

/**
 * Team-leader claim page — Sprint E9.
 *
 * The ASSOCIATION_ADMIN creates a `team_invites` row from inside the
 * portal and shares the resulting URL (`/registrera/lagansvarig/[token]`)
 * with the coach. This page:
 *
 *  1. GETs `/v1/association/team-invites/:token` to render the org +
 *     team name as confirmation that the link is for them.
 *  2. POSTs `/v1/association/team-invites/claim` with the leader's
 *     email + password + name once the form is submitted.
 *
 * On success the API sets the session cookie and we navigate to `/lag`.
 */

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormField } from "@/components/ui/form-field";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Loader2, CheckCircle2, ShieldAlert, Users } from "lucide-react";
import { apiFetch, rootsFetch } from "@/lib/api";
import { getBrowserApiBase } from "@/lib/api-base";
import {
  fieldErrorTexts,
  focusField,
  INVALID_FIELD,
  teamLeaderErrors,
} from "@/lib/account-form";
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH } from "@roots/contracts";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN } from "@/components/gate-room";
import { cn } from "@/lib/utils";
import { auth } from "@/i18n/dictionaries/auth";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { clubThemeVars, type OrgBrand } from "@/lib/club-brand/theme";
import { ClubMark } from "@/components/club-brand/club-mark";
import { keepOnLanguageSwitch } from "@/lib/keep-form";

const API_URL = getBrowserApiBase();

interface InvitePreview {
  teamName: string;
  invitedEmail: string | null;
  orgName: string;
  campaignName: string;
  expiresAt: string;
  orgBrand?: OrgBrand | null;
}

export default function TeamLeaderClaimPage() {
  const router = useRouter();
  const params = useParams();
  const token = params.token as string;
  const { locale, href } = useLocale();
  const t = auth.registerTeamLeader[locale];

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  // Länken är förbrukad eller för gammal. Den som redan skapat sitt konto
  // ska hitta vidare: till laget om hen är inloggad, annars till inloggningen.
  const [linkSpent, setLinkSpent] = useState<"signedIn" | "signedOut" | null>(null);

  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await rootsFetch(`${API_URL}/v1/association/team-invites/${token}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (res.status === 410) {
            const me = await apiFetch<{ user?: { role?: string } | null }>("/v1/auth/me");
            if (!cancelled) {
              setLinkSpent(
                me.data?.user?.role === "TEAM_LEADER" ? "signedIn" : "signedOut"
              );
            }
          } else if (!cancelled) {
            setPreviewError(data?.error || t.inviteNotFound);
          }
        } else {
          const data = (await res.json()) as InvitePreview;
          if (!cancelled) {
            setPreview(data);
            if (data.invitedEmail) setEmail(data.invitedEmail);
          }
        }
      } catch {
        if (!cancelled) setPreviewError(t.inviteFetchFailed);
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token, t.inviteNotFound, t.inviteFetchFailed]);

  function clearFieldError(field: string) {
    setFieldErrors(({ [field]: _removed, ...rest }) => rest);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const errors = teamLeaderErrors({ contactName, email, password });
    setFieldErrors(fieldErrorTexts(errors, auth.fieldErrors[locale]));
    const [first] = Object.keys(errors);
    if (first) {
      focusField(first);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{
        ok?: boolean;
        teamId?: string;
        redirect?: string;
        error?: string;
      }>("/v1/association/team-invites/claim", {
        method: "POST",
        body: {
          token,
          email: email.trim(),
          password,
          contactName: contactName.trim(),
          phone: phone.trim() || undefined,
        },
      });

      if (res.ok && res.data?.ok) {
        setSuccess(true);
        setTimeout(
          () => router.push(href(res.data?.redirect || "/lag")),
          1500
        );
      } else {
        setFormError(res.data?.error || t.errorGeneric);
      }
    } catch {
      setFormError(t.errorServer);
    } finally {
      setSubmitting(false);
    }
  }

  if (previewLoading) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
        </CardContent>
      </Card>
    );
  }

  if (linkSpent) {
    const signedIn = linkSpent === "signedIn";
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-brand-600" />
          <h1 className="text-xl font-semibold">
            {signedIn ? t.usedSignedInTitle : t.usedTitle}
          </h1>
          <p className="text-pretty text-sm text-muted-foreground">
            {signedIn ? t.usedSignedInBody : t.usedBody}
          </p>
          <Button asChild className="mt-2">
            <LocaleLink href={signedIn ? "/lag" : "/login"}>
              {signedIn ? t.goToTeam : t.goToLogin}
            </LocaleLink>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (previewError || !preview) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-3 py-10">
          <ShieldAlert className="h-10 w-10 text-destructive" />
          <h2 className="text-xl font-semibold">{t.inviteErrorTitle}</h2>
          <p className="text-center text-sm text-muted-foreground">
            {previewError || t.inviteFallback}
          </p>
          <Button variant="outline" asChild>
            <LocaleLink href="/login">{t.goToLogin}</LocaleLink>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (success) {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex flex-col items-center gap-4 py-12">
          <CheckCircle2 className="h-12 w-12 text-success" />
          <h2 className="text-xl font-semibold">
            {tFill(t.welcome, { name: contactName })}
          </h2>
          <p className="text-center text-sm text-muted-foreground">
            {tFill(t.successBody, { teamName: preview.teamName })}
          </p>
        </CardContent>
      </Card>
    );
  }

  const brand = preview.orgBrand ?? null;
  const branded = Boolean(brand && (brand.color || brand.logoPath));

  return (
    <Card
      className={cn(GATE_CARD, "mx-auto max-w-md overflow-hidden")}
      style={clubThemeVars(brand)}
    >
      {branded && <div className="club-stripe h-1.5" />}
      <CardHeader>
        {branded && (
          <div className="mb-3 flex items-center gap-3">
            <ClubMark brand={brand} name={preview.orgName} className="h-12 w-12" />
            <span className="club-ink text-sm font-semibold">{preview.orgName}</span>
          </div>
        )}
        <div className="mb-2 flex items-center gap-2">
          <Users className="h-5 w-5 text-brand-600" />
          <span className="text-xs font-medium uppercase tracking-wide text-brand-600">
            {t.badge}
          </span>
        </div>
        <CardTitle role="heading" aria-level={1} className="text-2xl">
          {tFill(t.title, { teamName: preview.teamName })}
        </CardTitle>
        <CardDescription>
          {tFill(t.description, {
            orgName: preview.orgName,
            campaignName: preview.campaignName,
          })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={keepOnLanguageSwitch} onSubmit={handleSubmit} className="space-y-4" noValidate>
          <FormField id="contactName" label={t.contactName} error={fieldErrors.contactName}>
            <Input
              value={contactName}
              onChange={(e) => {
                setContactName(e.target.value);
                clearFieldError("contactName");
              }}
              placeholder={t.contactNamePlaceholder}
              required
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              className={cn(fieldErrors.contactName && INVALID_FIELD)}
            />
          </FormField>
          <FormField id="email" label={t.email} error={fieldErrors.email}>
            <Input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
              required
              autoComplete="email"
              maxLength={MAX_EMAIL_LENGTH}
              className={cn(fieldErrors.email && INVALID_FIELD)}
            />
          </FormField>
          <div className="space-y-2">
            <Label htmlFor="phone">{t.phone}</Label>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoComplete="tel"
              maxLength={50}
              placeholder={t.phonePlaceholder}
            />
          </div>
          <FormField id="password" label={t.password} error={fieldErrors.password}>
            <PasswordInput
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError("password");
              }}
              required
              autoComplete="new-password"
              placeholder={t.passwordPlaceholder}
              className={cn(fieldErrors.password && INVALID_FIELD)}
            />
          </FormField>

          {formError && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {formError}
            </p>
          )}

          <Button type="submit" className={GATE_PRIMARY_BTN} disabled={submitting}>
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {t.submit}
          </Button>

          <p className="text-center text-xs text-muted-foreground">
            {t.legalNoteBefore}
            <LocaleLink
              href="/villkor"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {t.termsLink}
            </LocaleLink>
            {t.legalNoteMiddle}
            <LocaleLink
              href="/integritet"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              {t.privacyLink}
            </LocaleLink>
            {t.legalNoteAfter}
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
