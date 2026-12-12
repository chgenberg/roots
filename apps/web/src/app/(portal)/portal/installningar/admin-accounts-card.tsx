"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, UserCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/components/ui/toast";
import { CopyTextButton } from "@/components/copy-text-button";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { tFill } from "@/i18n/format";

/**
 * Personliga adminkonton: lista, bjud in en kollega, stäng av ett konto.
 * API:t släpper bara in en intern admin med eget konto och tvåfaktor, och
 * skriver varje ändring i audit-loggen.
 */

interface AdminAccount {
  id: string;
  email: string;
  name: string;
  status: "invited" | "active" | "disabled";
  mfaEnabled: boolean;
  isDemo: boolean;
  isSelf: boolean;
  inviteExpiresAt: string | null;
}

interface ListResponse {
  accounts?: AdminAccount[];
  inviteTtlHours?: number;
  error?: string;
}

interface ChangeResponse {
  account?: AdminAccount;
  emailSent?: boolean;
  inviteUrl?: string;
  error?: string;
}

export function AdminAccountsCard() {
  const { locale } = useLocale();
  const t = portalPages.adminkonton[locale];
  const dateLocale = portalShared[locale].dateLocale;
  const { toast } = useToast();

  const [accounts, setAccounts] = useState<AdminAccount[] | null>(null);
  const [ttlHours, setTtlHours] = useState(48);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inviting, setInviting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [manualLink, setManualLink] = useState<{ email: string; url: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<ListResponse>("/v1/admin/accounts");
      if (!res.ok || !res.data?.accounts) {
        setLoadError(res.data?.error || t.loadFail);
        return;
      }
      setLoadError(null);
      setAccounts(res.data.accounts);
      if (res.data.inviteTtlHours) setTtlHours(res.data.inviteTtlHours);
    } catch {
      setLoadError(t.loadFail);
    }
  }, [t.loadFail]);

  useEffect(() => {
    void load();
  }, [load]);

  /**
   * Visar utfallet av en inbjudan. Gick mejlet inte iväg lämnar API:t ut
   * länken vid en första inbjudan, men aldrig vid en ny inbjudan till ett
   * konto som redan finns.
   */
  function showInviteResult(data: ChangeResponse, to: string) {
    if (data.emailSent) {
      setManualLink(null);
      toast(tFill(t.inviteSent, { email: to }), "success");
    } else if (data.inviteUrl) {
      setManualLink({ email: to, url: data.inviteUrl });
    } else {
      setManualLink(null);
      toast(t.resendNotSent, "error");
    }
  }

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail) {
      setFormError(t.fieldsRequired);
      return;
    }
    if (!window.confirm(tFill(t.confirmInvite, { name: cleanName, email: cleanEmail }))) return;

    setInviting(true);
    try {
      const res = await apiFetch<ChangeResponse>("/v1/admin/accounts/invite", {
        method: "POST",
        body: { name: cleanName, email: cleanEmail, locale },
      });
      if (!res.ok || !res.data?.account) {
        setFormError(res.data?.error || t.inviteFail);
        return;
      }
      setName("");
      setEmail("");
      showInviteResult(res.data, cleanEmail);
      await load();
    } catch {
      setFormError(t.inviteFail);
    } finally {
      setInviting(false);
    }
  }

  async function change(account: AdminAccount, action: "invite" | "disable", question: string) {
    if (!window.confirm(tFill(question, { name: account.name }))) return;
    setBusyId(account.id);
    try {
      const res = await apiFetch<ChangeResponse>(`/v1/admin/accounts/${account.id}/${action}`, {
        method: "POST",
        body: { locale },
      });
      if (!res.ok || !res.data?.account) {
        toast(res.data?.error || t.actionFail, "error");
        return;
      }
      if (action === "disable") toast(t.disabled, "success");
      else showInviteResult(res.data, account.email);
      await load();
    } catch {
      toast(t.actionFail, "error");
    } finally {
      setBusyId(null);
    }
  }

  function hint(account: AdminAccount): string | null {
    if (account.status === "invited" && account.inviteExpiresAt) {
      const expires = new Date(account.inviteExpiresAt);
      if (expires.getTime() < Date.now()) return t.inviteExpired;
      return tFill(t.inviteValidUntil, {
        date: expires.toLocaleString(dateLocale, {
          day: "numeric",
          month: "long",
          hour: "2-digit",
          minute: "2-digit",
        }),
      });
    }
    if (account.status === "active" && !account.mfaEnabled && !account.isDemo) {
      return t.waitingForMfa;
    }
    return null;
  }

  return (
    <Card>
      <CardContent className="space-y-6 p-6">
        <div className="flex items-center gap-2">
          <UserCog className="h-4 w-4 text-muted-foreground" />
          <h2 className="font-semibold">{t.title}</h2>
        </div>
        <Separator />
        <p className="text-pretty text-sm leading-relaxed text-muted-foreground">{t.intro}</p>

        {loadError ? (
          <p className="text-sm text-muted-foreground" role="alert">
            {loadError}
          </p>
        ) : accounts === null ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label={t.loading} />
        ) : (
          <>
            <ul className="divide-y divide-border">
              {accounts.map((account) => {
                const note = hint(account);
                const busy = busyId === account.id;
                const canChange = !account.isSelf && !account.isDemo;
                return (
                  <li
                    key={account.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div>
                        <p className="truncate text-sm font-medium">{account.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{account.email}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {account.isSelf && <Badge variant="outline">{t.you}</Badge>}
                        {account.isDemo && <Badge variant="outline">{t.statusDemo}</Badge>}
                        {account.status === "invited" && (
                          <Badge variant="warning">{t.statusInvited}</Badge>
                        )}
                        {account.status === "disabled" && (
                          <Badge variant="outline">{t.statusDisabled}</Badge>
                        )}
                        {account.status === "active" && (
                          <>
                            <Badge variant="success">{t.statusActive}</Badge>
                            <Badge variant={account.mfaEnabled ? "success" : "destructive"}>
                              {account.mfaEnabled ? t.mfaOn : t.mfaOff}
                            </Badge>
                          </>
                        )}
                      </div>
                      {note && <p className="text-xs text-muted-foreground">{note}</p>}
                    </div>
                    {canChange && (
                      <div className="flex flex-wrap gap-2">
                        {account.status !== "active" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() =>
                              void change(
                                account,
                                "invite",
                                account.status === "disabled" ? t.confirmReenable : t.confirmResend
                              )
                            }
                          >
                            {account.status === "disabled" ? t.reenable : t.resend}
                          </Button>
                        )}
                        {account.status !== "disabled" && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:bg-destructive/5 hover:text-destructive"
                            disabled={busy}
                            onClick={() => void change(account, "disable", t.confirmDisable)}
                          >
                            {t.disable}
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            {manualLink && (
              <div
                role="status"
                className="space-y-3 rounded-lg border border-warning-edge bg-warning-surface p-4"
              >
                <div>
                  <p className="text-sm font-medium text-warning-strong">{t.manualTitle}</p>
                  <p className="mt-1 text-pretty text-sm text-muted-foreground">
                    {tFill(t.manualBody, { email: manualLink.email, hours: ttlHours })}
                  </p>
                </div>
                <code className="block break-all rounded bg-background px-2 py-1 font-mono text-xs">
                  {manualLink.url}
                </code>
                <div className="flex flex-wrap gap-2">
                  <CopyTextButton text={manualLink.url} label={t.copyLink} copiedLabel={t.copied} />
                  <Button type="button" variant="ghost" size="sm" onClick={() => setManualLink(null)}>
                    {t.manualDone}
                  </Button>
                </div>
              </div>
            )}

            <Separator />

            <form onSubmit={invite} className="space-y-4" noValidate>
              <div>
                <h3 className="text-sm font-medium">{t.inviteTitle}</h3>
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  {tFill(t.inviteIntro, { hours: ttlHours })}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="admin-invite-name">{t.nameLabel}</Label>
                  <Input
                    id="admin-invite-name"
                    autoComplete="off"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-invite-email">{t.emailLabel}</Label>
                  <Input
                    id="admin-invite-email"
                    type="email"
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
              {formError && (
                <p className="text-sm text-destructive" role="alert">
                  {formError}
                </p>
              )}
              <Button type="submit" disabled={inviting}>
                {inviting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {t.inviting}
                  </>
                ) : (
                  t.invite
                )}
              </Button>
            </form>
          </>
        )}
      </CardContent>
    </Card>
  );
}
