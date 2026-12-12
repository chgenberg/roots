"use client";

import { useState } from "react";
import { CheckCircle2, Copy, Loader2, Plus, Rocket, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

type Row = { key: number; name: string; email: string };

type InviteResult = {
  id: string;
  teamName: string;
  invitedEmail: string | null;
  inviteUrl: string;
  emailSent: boolean;
  emailQueued: boolean;
  alreadyInvited?: boolean;
};

type QuickStartResponse = {
  awaitingApproval: boolean;
  invites: InviteResult[];
  error?: string;
};

const DEFAULT_DAYS = 14;

function isoDateInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Samma standardnamn som API:t ger en kampanj utan ändamål. */
function defaultPurpose(p: (typeof associationFinance.quickStartPurpose)["sv"]): string {
  const now = new Date();
  return tFill(p.defaultName, {
    season: now.getMonth() < 6 ? p.spring : p.autumn,
    year: now.getFullYear(),
  });
}

/**
 * Föreningens kortaste väg till en försäljning: lagnamn och lagledare på
 * en skärm. Kampanjen får standardval och kan ändras senare.
 */
export function AssociationQuickStart({
  approved,
  hasCampaign = false,
  onDone,
}: {
  approved: boolean;
  /** Finns redan en kampanj läggs lagen i den, och dess datum gäller. */
  hasCampaign?: boolean;
  onDone?: () => void;
}) {
  const { locale } = useLocale();
  const t = fundraisingPages.quickStart[locale];
  const p = associationFinance.quickStartPurpose[locale];
  const dateLocale = appCommon[locale].dateLocale;

  const [rows, setRows] = useState<Row[]>([
    { key: 1, name: "", email: "" },
    { key: 2, name: "", email: "" },
  ]);
  const [nextKey, setNextKey] = useState(3);
  const [endDate, setEndDate] = useState(() => isoDateInDays(DEFAULT_DAYS));
  const [purpose, setPurpose] = useState(() => defaultPurpose(p));
  const [editEnd, setEditEnd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QuickStartResponse | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function update(key: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    // Ett fel gäller det som skickades, inte det som rättas nu.
    setError(null);
  }

  function addRow() {
    setRows((rs) => [...rs, { key: nextKey, name: "", email: "" }]);
    setNextKey((k) => k + 1);
  }

  function removeRow(key: number) {
    setRows((rs) => (rs.length > 1 ? rs.filter((r) => r.key !== key) : rs));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const teams = rows
      .map((r) => ({ name: r.name.trim(), leaderEmail: r.email.trim() }))
      .filter((r) => r.name || r.leaderEmail);
    if (teams.length === 0 || teams.some((r) => !r.name)) {
      setError(t.needOneTeam);
      return;
    }
    setBusy(true);
    try {
      const { ok, data } = await apiFetch<QuickStartResponse>(
        "/v1/association/quick-start",
        {
          method: "POST",
          body: {
            teams: teams.map((r) => ({
              name: r.name,
              leaderEmail: r.leaderEmail || undefined,
            })),
            ...(hasCampaign
              ? {}
              : { endDate, ...(purpose.trim() ? { campaignName: purpose.trim() } : {}) }),
            locale,
          },
        },
      );
      if (!ok) {
        setError(data?.error ?? t.failed);
        return;
      }
      setResult(data);
      onDone?.();
    } catch {
      setError(t.failed);
    } finally {
      setBusy(false);
    }
  }

  async function copy(invite: InviteResult) {
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopiedId(invite.id);
      setTimeout(
        () => setCopiedId((cur) => (cur === invite.id ? null : cur)),
        2000,
      );
    } catch {
      /* urklipp nekat: länken syns ändå i rutan */
    }
  }

  if (result) {
    return (
      <Card className="border-brand-300">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            {t.doneTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            {result.awaitingApproval
              ? t.donePending
              : result.invites.every((i) => i.emailSent || i.alreadyInvited)
                ? t.doneActive
                : t.doneActivePartial}
          </p>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="divide-y divide-border rounded-xl border">
            {result.invites.map((inv) => (
              <li
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{inv.teamName}</p>
                  <p className="text-xs text-muted-foreground">
                    {inv.alreadyInvited
                      ? `${t.inviteAlready} · ${inv.invitedEmail}`
                      : inv.emailSent
                        ? `${t.inviteSent} · ${inv.invitedEmail}`
                        : inv.emailQueued
                          ? `${t.inviteQueued} · ${inv.invitedEmail}`
                          : inv.invitedEmail
                            ? `${t.inviteFailed} · ${inv.invitedEmail}`
                            : t.inviteNoEmail}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void copy(inv)}
                >
                  {copiedId === inv.id ? (
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-success" />
                  ) : (
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {copiedId === inv.id ? t.copied : t.copyLink}
                </Button>
              </li>
            ))}
          </ul>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setResult(null);
              setRows([{ key: nextKey, name: "", email: "" }]);
              setNextKey((k) => k + 1);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {t.addMore}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const endLabel = new Date(`${endDate}T12:00:00`).toLocaleDateString(
    dateLocale,
    {
      day: "numeric",
      month: "long",
    },
  );

  return (
    <Card className="border-brand-300">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Rocket className="h-5 w-5 text-brand-700" />
          {t.title}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {approved ? t.intro : t.introPending}
        </p>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <div className="space-y-3">
            {rows.map((row, i) => (
              <div
                key={row.key}
                className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              >
                <div className="space-y-1">
                  <Label
                    htmlFor={`qs-name-${row.key}`}
                    className={i > 0 ? "sm:sr-only" : undefined}
                  >
                    {t.teamName}
                  </Label>
                  <Input
                    id={`qs-name-${row.key}`}
                    placeholder={t.teamNamePlaceholder}
                    value={row.name}
                    onChange={(e) => update(row.key, { name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label
                    htmlFor={`qs-email-${row.key}`}
                    className={i > 0 ? "sm:sr-only" : undefined}
                  >
                    {t.leaderEmail}
                  </Label>
                  <Input
                    id={`qs-email-${row.key}`}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    placeholder={t.leaderEmailPlaceholder}
                    value={row.email}
                    onChange={(e) => update(row.key, { email: e.target.value })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-11 w-11 justify-self-end p-0"
                  onClick={() => removeRow(row.key)}
                  disabled={rows.length === 1}
                  aria-label={tFill(t.removeTeam, {
                    team: row.name || `${i + 1}`,
                  })}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>

          <Button type="button" variant="outline" size="sm" onClick={addRow}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {t.addTeam}
          </Button>

          {hasCampaign ? null : (
            <div className="space-y-1">
              <Label htmlFor="qs-purpose">{p.label}</Label>
              <Input
                id="qs-purpose"
                value={purpose}
                maxLength={255}
                onChange={(e) => {
                  setPurpose(e.target.value);
                  setError(null);
                }}
              />
              <p className="text-xs text-muted-foreground">{p.hint}</p>
            </div>
          )}

          {hasCampaign ? null : (
            <div className="rounded-xl bg-brand-50/70 px-4 py-3 text-sm">
              {editEnd ? (
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="qs-end">{t.endDate}</Label>
                    <Input
                      id="qs-end"
                      type="date"
                      min={isoDateInDays(1)}
                      value={endDate}
                      onChange={(e) => {
                        if (e.target.value) setEndDate(e.target.value);
                        setError(null);
                      }}
                    />
                  </div>
                </div>
              ) : (
                <p>
                  {tFill(t.endsOn, { date: endLabel })}{" "}
                  <button
                    type="button"
                    className="font-medium text-brand-700 underline-offset-4 hover:underline"
                    onClick={() => setEditEnd(true)}
                  >
                    {t.changeEnd}
                  </button>
                </p>
              )}
            </div>
          )}

          {error ? (
            <p
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          <Button type="submit" disabled={busy} className="w-full sm:w-auto">
            {busy ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.submitting}
              </>
            ) : approved ? (
              t.submit
            ) : (
              t.submitPending
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
