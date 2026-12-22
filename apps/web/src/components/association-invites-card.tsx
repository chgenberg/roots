"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, Info, Loader2, Mail, Send, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { LocaleLink } from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

type InviteStatus = "SENT" | "WAITING_APPROVAL" | "USED" | "EXPIRED" | "NOT_SENT" | "LINK_ONLY";

interface Invite {
  id: string;
  teamName: string;
  invitedEmail: string | null;
  campaignName: string | null;
  status: InviteStatus;
  createdAt: string;
  expiresAt: string;
  emailSentAt: string | null;
  usedAt: string | null;
  inviteUrl: string | null;
  canResend: boolean;
}

function badgeVariant(status: InviteStatus): "success" | "warning" | "secondary" | "destructive" {
  switch (status) {
    case "USED":
      return "success";
    case "SENT":
      return "secondary";
    case "NOT_SENT":
      return "destructive";
    default:
      return "warning";
  }
}

/** Öppna inbjudningar först, sedan utgångna och sist de som redan är använda. */
const ORDER: Record<InviteStatus, number> = {
  NOT_SENT: 0,
  WAITING_APPROVAL: 1,
  SENT: 2,
  LINK_ONLY: 3,
  EXPIRED: 4,
  USED: 5,
};

/** Öppen inbjudan: laget väntar på att lagledaren skapar sitt konto. */
export function isOpenInvite(invite: { status: InviteStatus }): boolean {
  return invite.status !== "USED" && invite.status !== "EXPIRED";
}

/**
 * Föreningens inbjudningar till lagledare, med läge och "Skicka igen".
 * Visas inte alls när föreningen inte har lagt upp några inbjudningar.
 */
export function AssociationInvitesCard({
  reloadKey = 0,
  onLoaded,
}: {
  reloadKey?: number;
  /** Antal öppna inbjudningar, alltså lag som väntar på sin lagledare. */
  onLoaded?: (openInvites: number) => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.invites[locale];
  const dateLocale = appCommon[locale].dateLocale;
  const { toast } = useToast();

  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [approved, setApproved] = useState(true);
  const [rejected, setRejected] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Besked som står kvar på raden efter ett försök att skicka igen.
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const { ok, data } = await apiFetch<{
        approved?: boolean;
        rejected?: boolean;
        invites?: Invite[];
      }>("/v1/association/team-invites");
      if (!ok) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setApproved(data.approved !== false);
      setRejected(data.rejected === true);
      const list = data.invites ?? [];
      setInvites(list);
      onLoaded?.(list.filter(isOpenInvite).length);
    } catch {
      setFailed(true);
    }
  }, [onLoaded]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, { day: "numeric", month: "short" });

  async function resend(invite: Invite) {
    setSendingId(invite.id);
    try {
      const res = await apiFetch<{ emailSent?: boolean; sentTo?: string; error?: string }>(
        `/v1/association/team-invites/${invite.id}/resend`,
        { method: "POST", body: { locale } }
      );
      if (res.status === 409) {
        // Föreningen är inte godkänd än: inbjudan väntar, den är inte borta.
        setNotes((prev) => ({ ...prev, [invite.id]: t.waitingHint }));
        await load();
        return;
      }
      if (!res.ok) {
        toast(res.data?.error || t.resendFailed, "error");
        await load();
        return;
      }
      if (res.data.emailSent === false) {
        setNotes((prev) => ({ ...prev, [invite.id]: t.resendNotSent }));
        toast(t.resendNotSent, "error");
      } else {
        setNotes((prev) => {
          const next = { ...prev };
          delete next[invite.id];
          return next;
        });
        toast(tFill(t.resent, { email: res.data.sentTo ?? invite.invitedEmail ?? "" }), "success");
      }
      await load();
    } catch {
      toast(t.resendFailed, "error");
    } finally {
      setSendingId(null);
    }
  }

  async function remove(invite: Invite) {
    if (!window.confirm(tFill(t.confirmRemove, { team: invite.teamName }))) return;
    setSendingId(invite.id);
    try {
      const res = await apiFetch<{ error?: string }>(
        `/v1/association/team-invites/${invite.id}`,
        { method: "DELETE" }
      );
      if (!res.ok) toast(res.data?.error || t.removeFailed, "error");
      else toast(t.removed, "success");
      await load();
    } catch {
      toast(t.removeFailed, "error");
    } finally {
      setSendingId(null);
    }
  }

  async function copy(invite: Invite) {
    if (!invite.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopiedId(invite.id);
      setTimeout(() => setCopiedId((cur) => (cur === invite.id ? null : cur)), 2000);
    } catch {
      /* urklipp nekat */
    }
  }

  function hint(invite: Invite): string {
    if (notes[invite.id]) return notes[invite.id]!;
    switch (invite.status) {
      case "USED":
        return invite.usedAt ? tFill(t.usedOn, { date: day(invite.usedAt) }) : "";
      case "EXPIRED":
        return tFill(t.expiredOn, { date: day(invite.expiresAt) });
      case "WAITING_APPROVAL":
        return t.waitingHint;
      case "NOT_SENT":
        return t.notSentHint;
      case "LINK_ONLY":
        return `${t.linkOnlyHint} ${tFill(t.validUntil, { date: day(invite.expiresAt) })}`;
      case "SENT":
        return [
          invite.emailSentAt ? tFill(t.sentOn, { date: day(invite.emailSentAt) }) : null,
          tFill(t.validUntil, { date: day(invite.expiresAt) }),
        ]
          .filter(Boolean)
          .join(" · ");
    }
  }

  if (failed && !invites) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-destructive" role="alert">
          {t.loadFailed}
        </CardContent>
      </Card>
    );
  }
  if (!invites || invites.length === 0) return null;


  const sorted = [...invites].sort(
    (a, b) => ORDER[a.status] - ORDER[b.status] || b.createdAt.localeCompare(a.createdAt)
  );
  const anyWaiting = invites.some((i) => i.status === "WAITING_APPROVAL");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Mail className="h-4 w-4" />
          {t.title}
        </CardTitle>
        <CardDescription>{t.desc}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!approved && anyWaiting && rejected ? (
          <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-warning-edge bg-warning-surface/40 p-3 text-sm">
            <div className="flex min-w-0 flex-1 items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong" />
              <p className="text-pretty">{t.rejectedBanner}</p>
            </div>
            <Button size="sm" variant="outline" asChild>
              <LocaleLink href="/installningar">{t.rejectedCta}</LocaleLink>
            </Button>
          </div>
        ) : !approved && anyWaiting ? (
          <div className="flex items-start gap-2 rounded-lg border border-brand-200 bg-brand-50/70 p-3 text-sm">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
            <p className="text-pretty">{t.waitingBanner}</p>
          </div>
        ) : null}
        <ul className="divide-y divide-border rounded-xl border">
          {sorted.map((invite) => (
            <li
              key={invite.id}
              className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 sm:flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium">{invite.teamName}</p>
                  <Badge variant={badgeVariant(invite.status)}>{t[invite.status]}</Badge>
                </div>
                {invite.invitedEmail ? (
                  <p className="truncate text-xs text-muted-foreground">{invite.invitedEmail}</p>
                ) : null}
                <p className="mt-0.5 text-pretty text-xs text-muted-foreground">{hint(invite)}</p>
              </div>
              <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end">
                {invite.inviteUrl ? (
                  <Button size="sm" variant="outline" onClick={() => void copy(invite)}>
                    {copiedId === invite.id ? (
                      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {copiedId === invite.id ? t.copied : t.copyLink}
                  </Button>
                ) : null}
                {invite.canResend ? (
                  <Button
                    size="sm"
                    disabled={sendingId === invite.id}
                    onClick={() => void resend(invite)}
                  >
                    {sendingId === invite.id ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {t.resend}
                  </Button>
                ) : null}
                {invite.status !== "USED" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={sendingId === invite.id}
                    onClick={() => void remove(invite)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    {t.remove}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
