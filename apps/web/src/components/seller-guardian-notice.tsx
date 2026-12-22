"use client";

/**
 * Rutan överst på /min-shop när säljaren är under 18 och vårdnadshavaren
 * inte har godkänt än. Butiken är stängd tills dess, så rutan ersätter
 * dela-rutan. Säljaren kan skicka mejlet igen eller rätta adressen.
 */

import { useState } from "react";
import { Clock, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";
import { apiFetch } from "@/lib/api";
import { isValidEmail, nameProblem } from "@roots/contracts";
import type { SellerGuardianApproval } from "@/types/fundraising";

/** API:ts felmeningar visas; rena felkoder ersätts av vår egen text. */
function readableError(error: unknown): string | null {
  return typeof error === "string" && /\s/.test(error.trim()) ? error : null;
}

export function SellerGuardianNotice({
  approval,
  welcomeTitle,
  onChanged,
}: {
  approval: SellerGuardianApproval;
  /** Satt när säljaren kommer direkt från registreringen. */
  welcomeTitle: string | null;
  /** Läget har ändrats på servern; sidan hämtar det igen. */
  onChanged: () => void;
}) {
  const { locale } = useLocale();
  const t = fundraisingPages.myShopGuardian[locale];
  const c = fundraisingPages.common[locale];
  const dateLocale = appCommon[locale].dateLocale;

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState<{ name?: string; email?: string }>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(
    null
  );

  const waiting = approval.waitingForOrgApproval;
  const masked = approval.guardianEmailMasked;
  const guardian = approval.guardianName?.trim() || t.guardianFallback;
  const sentAt = approval.lastSentAt ? new Date(approval.lastSentAt) : null;
  const lastSent =
    sentAt && !Number.isNaN(sentAt.getTime())
      ? sentAt.toLocaleString(dateLocale, {
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;

  function startEdit() {
    setName(approval.guardianName ?? "");
    setEmail("");
    setFieldError({});
    setMessage(null);
    setEditing(true);
  }

  async function resend(details?: { guardianName: string; guardianEmail?: string }) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await apiFetch<{ ok?: boolean; sent?: boolean; error?: string }>(
        "/v1/dashboard/seller/guardian-approval/resend",
        { method: "POST", body: details ?? {} }
      );
      if (res.ok) {
        setEditing(false);
        if (res.data?.sent !== false) setMessage({ tone: "ok", text: t.resent });
        else if (waiting) setMessage({ tone: "ok", text: t.savedWaiting });
        else setMessage({ tone: "error", text: t.failed });
        onChanged();
      } else if (res.status === 429) {
        setMessage({
          tone: "error",
          text: res.data?.error === "tooManyAddressChanges" ? t.tooManyChanges : t.tooMany,
        });
      } else if (res.status === 409) {
        setEditing(false);
        setMessage({ tone: "ok", text: t.notPending });
        onChanged();
      } else {
        setMessage({ tone: "error", text: readableError(res.data?.error) ?? t.failed });
      }
    } catch {
      setMessage({ tone: "error", text: c.networkError });
    } finally {
      setBusy(false);
    }
  }

  function submitEdit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const nextName = name.trim();
    const nextEmail = email.trim();
    const errors: { name?: string; email?: string } = {};
    if (nameProblem(nextName)) errors.name = t.nameInvalid;
    // Utan ny adress gäller den gamla. Saknas den helt måste en anges.
    if (nextEmail ? !isValidEmail(nextEmail) : !masked) {
      errors.email = t.emailInvalid;
    }
    setFieldError(errors);
    if (errors.name || errors.email) return;
    void resend({ guardianName: nextName, guardianEmail: nextEmail || undefined });
  }

  return (
    <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 sm:p-8 dark:border-amber-400/40 dark:bg-amber-400/10">
      {welcomeTitle ? (
        <p className="mb-4 text-xl font-bold text-foreground">{welcomeTitle}</p>
      ) : null}
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-200" aria-hidden />
        <div className="min-w-0 space-y-1 text-sm">
          <p className="text-base font-semibold text-foreground">
            {tFill(t.pendingTitle, { name: guardian })}
          </p>
          <p className="text-muted-foreground">
            {waiting
              ? t.waitingForOrg
              : !lastSent
                ? t.notSentYet
                : approval.linkExpired
                  ? tFill(t.linkExpired, { email: masked ?? guardian })
                  : masked
                    ? tFill(t.mailedTo, { email: masked })
                    : t.mailedFallback}
          </p>
          {!waiting && lastSent ? (
            <p className="text-xs text-muted-foreground">
              {tFill(t.lastSent, { date: lastSent })}
            </p>
          ) : null}
          <p className="pt-1 text-muted-foreground">{t.shareLocked}</p>
        </div>
      </div>

      {message ? (
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error"
              ? "mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700"
              : "mt-4 rounded-lg bg-background/70 p-3 text-sm text-foreground"
          }
        >
          {message.text}
        </p>
      ) : null}

      {editing ? (
        <form
          onSubmit={submitEdit}
          noValidate
          className="mt-5 space-y-4 rounded-xl border border-amber-200 bg-background p-4 dark:border-amber-400/40"
        >
          <p className="text-sm font-medium text-foreground">{t.editTitle}</p>
          <FormField label={t.nameLabel} error={fieldError.name} required>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="off"
            />
          </FormField>
          <FormField
            label={t.emailLabel}
            description={masked ? tFill(t.emailKeepHint, { email: masked }) : undefined}
            error={fieldError.email}
            required={!masked}
          >
            <Input
              type="email"
              placeholder={t.emailPlaceholder}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="off"
            />
          </FormField>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {waiting ? c.save : t.saveAndSend}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setEditing(false)}
              disabled={busy}
            >
              {c.cancel}
            </Button>
          </div>
        </form>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2">
          {!waiting ? (
            <Button size="sm" onClick={() => void resend()} disabled={busy}>
              {busy ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Send className="mr-2 h-4 w-4" />
              )}
              {t.resend}
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={startEdit} disabled={busy}>
            {t.edit}
          </Button>
        </div>
      )}
    </section>
  );
}
