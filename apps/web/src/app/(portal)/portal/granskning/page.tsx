"use client";

/**
 * INTERNAL_ADMIN — granska självregistrerade föreningar innan de får ta
 * emot publika betalningar. Backas av:
 *   GET  /v1/admin/organizations/pending          (väntar, och avvisade för sig)
 *   POST /v1/admin/organizations/:orgId/approve
 *   POST /v1/admin/organizations/:orgId/reject   { reason }
 *
 * Idag länkar hit med #org-<id>, så att granskaren hamnar på rätt kort.
 */

import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import {
  Loader2,
  Building2,
  CheckCircle2,
  RefreshCw,
  Mail,
  Phone,
  ShieldAlert,
  AlertTriangle,
  XCircle,
  Truck,
} from "lucide-react";
import { OrgFinanceDialog } from "@/components/org-finance-dialog";
import type { PayoutDetails } from "@/components/association-payout-details-card";
import { useLocale } from "@/i18n/locale-context";
import { portalPages, portalShared } from "@/i18n/dictionaries/portal-pages";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";
import { localeTag } from "@/i18n/config";

interface Contact {
  email: string;
  name: string | null;
  phone: string | null;
}

interface Duplicate {
  id: string;
  name: string;
  orgNumber: string | null;
  match: Array<"ORG_NUMBER" | "NAME">;
  state: "APPROVED" | "PENDING" | "REJECTED" | "LEAD";
}

interface DeliveryAddress {
  recipient: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  contactName: string | null;
  complete: boolean;
}

interface PendingOrg {
  id: string;
  name: string;
  orgNumber: string | null;
  /** Null när numret saknas. False när kontrollsiffran inte stämmer. */
  orgNumberValid?: boolean | null;
  nationalFederation: string | null;
  sportType: string | null;
  createdAt: string;
  contacts: Contact[];
  /** Sant för demokontot, som inte får kontaktpersonerna. */
  contactsHidden?: boolean;
  duplicates?: Duplicate[];
  /** Null för demokontot, och när inga uppgifter är inlagda. */
  payoutDetails?: PayoutDetails | null;
  payoutDetailsStatus?: { state: "MISSING" | "NEW" | "CHANGED" | "OK" };
  /** Null för demokontot. */
  deliveryAddress?: DeliveryAddress | null;
  deliveryAddressComplete?: boolean;
  /** Bara för avvisade föreningar. */
  rejection?: { reason: string; rejectedAt: string } | null;
}

/** Vad som hände med mejlen när föreningen godkändes. */
interface Onboarding {
  invitesFailed?: number;
  adminsNotNotified?: number;
}

function formatDate(iso: string, dateLocale: string): string {
  try {
    return new Date(iso).toLocaleString(dateLocale, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function GranskningPage() {
  const { locale } = useLocale();
  const t = portalPages.granskning[locale];
  const r = associationFinance.review[locale];
  const methods = associationFinance.payoutMethods[locale];
  const editLabel = associationFinance.payoutsAdmin[locale].edit;
  const shared = portalShared[locale];
  const { toast } = useToast();
  const [orgs, setOrgs] = useState<PendingOrg[]>([]);
  const [rejectedOrgs, setRejectedOrgs] = useState<PendingOrg[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PendingOrg | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [editing, setEditing] = useState<PendingOrg | null>(null);
  const [approving, setApproving] = useState<PendingOrg | null>(null);
  /** Mejl som inte gick iväg vid godkännandet. Ligger kvar tills den stängs. */
  const [mailWarning, setMailWarning] = useState<{ title: string; lines: string[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        organizations?: PendingOrg[];
        rejected?: PendingOrg[];
        error?: string;
      }>("/v1/admin/organizations/pending");
      if (!res.ok) {
        setError(
          res.status === 403
            ? shared.permissionDenied
            : res.data?.error || t.loadError
        );
        setOrgs([]);
        setRejectedOrgs([]);
        return;
      }
      setOrgs(res.data.organizations ?? []);
      setRejectedOrgs(res.data.rejected ?? []);
    } catch {
      setError(shared.networkServer);
      setOrgs([]);
      setRejectedOrgs([]);
    } finally {
      setLoading(false);
    }
  }, [shared.networkServer, shared.permissionDenied, t.loadError]);

  useEffect(() => {
    void load();
  }, [load]);

  // Från Idag: rulla till föreningens kort när listan har laddats.
  const [scrolledTo, setScrolledTo] = useState<string | null>(null);
  useEffect(() => {
    if (loading) return;
    const hash = window.location.hash.slice(1);
    if (!hash.startsWith("org-") || hash === scrolledTo) return;
    const el = document.getElementById(hash);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setScrolledTo(hash);
    }
  }, [loading, orgs, rejectedOrgs, scrolledTo]);

  async function approve(org: PendingOrg) {
    setActingId(org.id);
    setMailWarning(null);
    try {
      const res = await apiFetch<{ error?: string; onboarding?: Onboarding | null }>(
        `/v1/admin/organizations/${org.id}/approve`,
        { method: "POST", body: { approved: true } }
      );
      if (!res.ok) {
        toast(res.data?.error || t.updateFail, "error");
        return;
      }
      toast(t.approvedToast, "success");
      const lines = unsentMail(org, res.data.onboarding);
      if (lines.length > 0) {
        setMailWarning({ title: tFill(t.mailWarning, { name: org.name }), lines });
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      setOrgs((prev) => prev.filter((o) => o.id !== org.id));
      setRejectedOrgs((prev) => prev.filter((o) => o.id !== org.id));
      // Varningarna på andra föreningar kan gälla den som nyss godkändes.
      void load();
    } catch {
      toast(shared.networkError, "error");
      void load();
    } finally {
      setApproving(null);
      setActingId(null);
    }
  }

  function unsentMail(org: PendingOrg, onboarding: Onboarding | null | undefined): string[] {
    const contact =
      (org.contacts ?? []).map((c) => [c.email, c.phone].filter(Boolean).join(", ")).join("; ") ||
      t.noContactKnown;
    if (!onboarding) return [tFill(t.mailUnknown, { contact })];
    return [
      (onboarding.invitesFailed ?? 0) > 0
        ? tFill(t.mailInvites, { count: onboarding.invitesFailed ?? 0 })
        : null,
      (onboarding.adminsNotNotified ?? 0) > 0 ? tFill(t.mailClub, { contact }) : null,
    ].filter((line): line is string => line !== null);
  }

  /** Det som talar emot ett godkännande, i klartext. */
  function approvalWarnings(org: PendingOrg): string[] {
    return [
      ...(org.duplicates ?? []).map(duplicateText),
      !org.orgNumber ? t.approveNoNumber : org.orgNumberValid === false ? r.orgNumberInvalid : null,
    ].filter((line): line is string => line !== null);
  }

  async function reject() {
    if (!rejecting) return;
    const org = rejecting;
    setActingId(org.id);
    try {
      const res = await apiFetch<{ error?: string; adminsNotified?: number }>(
        `/v1/admin/organizations/${org.id}/reject`,
        { method: "POST", body: { reason: rejectReason.trim(), locale } }
      );
      if (!res.ok) {
        toast(res.data?.error || r.rejectFail, "error");
        // Någon annan hann före: listan stämmer inte längre.
        if (res.status === 409) {
          setRejecting(null);
          await load();
        }
        return;
      }
      toast(
        (res.data.adminsNotified ?? 0) > 0 ? r.rejectedToast : r.rejectedNoMailToast,
        (res.data.adminsNotified ?? 0) > 0 ? "success" : "error"
      );
      setOrgs((prev) => prev.filter((o) => o.id !== org.id));
      setRejecting(null);
      setRejectReason("");
      // Den avvisade föreningen hamnar under Avvisade.
      void load();
    } catch {
      toast(shared.networkError, "error");
    } finally {
      setActingId(null);
    }
  }

  function duplicateText(dup: Duplicate): string {
    const state =
      dup.state === "APPROVED"
        ? r.stateAPPROVED
        : dup.state === "LEAD"
          ? r.stateLEAD
          : dup.state === "REJECTED"
            ? r.stateREJECTED
            : r.statePENDING;
    const template =
      dup.match.length > 1
        ? r.duplicateBoth
        : dup.match[0] === "ORG_NUMBER"
          ? r.duplicateNumber
          : r.duplicateName;
    return tFill(template, { name: dup.name, state });
  }

  function renderOrg(org: PendingOrg, mode: "pending" | "rejected") {
    const busy = actingId === org.id;
    const duplicates = org.duplicates ?? [];
    const bankState = org.payoutDetailsStatus?.state ?? "MISSING";
    return (
      <Card key={org.id} id={`org-${org.id}`} className="scroll-mt-24">
        <CardContent className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50">
                <Building2 className="h-5 w-5 text-brand-700" />
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold [overflow-wrap:anywhere]">{org.name}</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {tFill(t.registered, {
                    date: formatDate(org.createdAt, localeTag(locale)),
                  })}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {org.sportType ? (
                    <Badge variant="outline">{org.sportType}</Badge>
                  ) : null}
                  {org.nationalFederation ? (
                    <Badge variant="outline">{org.nationalFederation}</Badge>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {mode === "pending" ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setRejectReason("");
                    setRejecting(org);
                  }}
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  {r.reject}
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => setApproving(org)}
              >
                {busy ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                )}
                {t.approve}
              </Button>
            </div>
          </div>

          {org.rejection ? (
            <div className="rounded-lg border border-warning-edge bg-warning-surface/40 px-4 py-3 text-sm">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {r.rejectedReason} ·{" "}
                {tFill(r.rejectedOn, {
                  date: formatDate(org.rejection.rejectedAt, localeTag(locale)),
                })}
              </p>
              <p className="mt-1 whitespace-pre-line text-pretty">{org.rejection.reason}</p>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {r.orgNumberLabel}
              </p>
              {org.orgNumber ? (
                <p className="mt-1 font-mono text-lg font-semibold tabular-nums">
                  {org.orgNumber}
                </p>
              ) : (
                <p className="mt-1 text-lg font-semibold text-warning-strong">
                  {r.orgNumberMissing}
                </p>
              )}
              {org.orgNumber && org.orgNumberValid === false ? (
                <p className="mt-1 flex items-start gap-1.5 text-pretty text-xs text-destructive">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {r.orgNumberInvalid}
                </p>
              ) : null}
            </div>
            <div className="rounded-lg border border-border px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {r.bankTitle}
                </p>
                <button
                  type="button"
                  className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                  onClick={() => setEditing(org)}
                >
                  {editLabel}
                </button>
              </div>
              {org.payoutDetails ? (
                <>
                  <p className="mt-1 text-sm">
                    {methods[org.payoutDetails.method]}{" "}
                    <span className="font-mono font-semibold tabular-nums">
                      {org.payoutDetails.formatted}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {tFill(r.bankHolder, { name: org.payoutDetails.accountHolder })}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  {bankState === "MISSING" ? r.bankMissing : r.bankHidden}
                </p>
              )}
            </div>
            <div className="rounded-lg border border-border px-4 py-3 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <Truck className="h-3.5 w-3.5" />
                  {r.deliveryTitle}
                </p>
                <button
                  type="button"
                  className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                  onClick={() => setEditing(org)}
                >
                  {editLabel}
                </button>
              </div>
              {org.deliveryAddress?.complete ? (
                <p className="mt-1 text-sm">
                  {[
                    org.deliveryAddress.recipient,
                    org.deliveryAddress.street,
                    [org.deliveryAddress.postalCode, org.deliveryAddress.city]
                      .filter(Boolean)
                      .join(" "),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              ) : (
                <p className="mt-1 text-pretty text-sm text-muted-foreground">
                  {org.deliveryAddress === null && org.deliveryAddressComplete
                    ? r.deliveryHidden
                    : org.deliveryAddress === null
                      ? r.deliveryHiddenMissing
                      : r.deliveryMissing}
                </p>
              )}
            </div>
          </div>

          {duplicates.length > 0 ? (
            <div
              role="alert"
              className="rounded-lg border border-warning-edge bg-warning-surface/40 px-4 py-3 text-sm"
            >
              <p className="flex items-center gap-2 font-semibold text-warning-strong">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {r.duplicateTitle}
              </p>
              <ul className="mt-1 space-y-0.5">
                {duplicates.map((dup) => (
                  <li key={dup.id} className="text-pretty">
                    {duplicateText(dup)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {(org.contacts ?? []).length > 0 ? (
            <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {t.contacts}
              </p>
              <ul className="mt-2 space-y-2">
                {(org.contacts ?? []).map((c) => (
                  <li
                    key={`${c.email}-${c.name ?? ""}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
                  >
                    <span className="font-medium">
                      {c.name || t.nameMissing}
                    </span>
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Mail className="h-3.5 w-3.5" />
                      {c.email}
                    </span>
                    {c.phone ? (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Phone className="h-3.5 w-3.5" />
                        {c.phone}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {org.contactsHidden ? t.contactsHidden : t.noContacts}
            </p>
          )}
        </CardContent>
      </Card>
    );
  }

  const approveWarnings = approving ? approvalWarnings(approving) : [];

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          {shared.refresh}
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {mailWarning && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-warning-edge bg-warning-surface/40 p-4 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-strong" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-warning-strong">{mailWarning.title}</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {mailWarning.lines.map((line) => (
                <li key={line} className="text-pretty break-words">
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <Button type="button" size="sm" variant="ghost" onClick={() => setMailWarning(null)}>
            {t.mailWarningClose}
          </Button>
        </div>
      )}

      {loading && !orgs.length ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
          {t.loading}
        </div>
      ) : null}

      {!loading && !error && orgs.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <CheckCircle2 className="h-8 w-8 text-brand-500" />
            <div>
              <p className="font-medium">{t.emptyTitle}</p>
              {rejectedOrgs.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">{t.emptyBody}</p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-4">{orgs.map((org) => renderOrg(org, "pending"))}</div>

      {rejectedOrgs.length > 0 ? (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">
              {tFill(r.rejectedTitle, { count: rejectedOrgs.length })}
            </h2>
            <p className="mt-0.5 text-pretty text-sm text-muted-foreground">{r.rejectedHint}</p>
          </div>
          <div className="space-y-4">
            {rejectedOrgs.map((org) => renderOrg(org, "rejected"))}
          </div>
        </section>
      ) : null}

      <Dialog
        open={approving !== null}
        onOpenChange={(open) => {
          if (!open && actingId === null) setApproving(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="pr-6 leading-snug">
              {tFill(t.approveTitle, { name: approving?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>{t.approveBody}</DialogDescription>
          </DialogHeader>
          {approveWarnings.length > 0 ? (
            <DialogBody>
              <div
                role="alert"
                className="rounded-lg border border-warning-edge bg-warning-surface/40 px-4 py-3 text-sm"
              >
                <p className="flex items-center gap-2 font-semibold text-warning-strong">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {t.approveWarnings}
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {approveWarnings.map((line) => (
                    <li key={line} className="text-pretty">
                      {line}
                    </li>
                  ))}
                </ul>
                {(approving?.duplicates ?? []).length > 0 ? (
                  <p className="mt-2 text-pretty">{t.approveDuplicate}</p>
                ) : null}
              </div>
            </DialogBody>
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actingId !== null}
              onClick={() => setApproving(null)}
            >
              {r.cancel}
            </Button>
            <Button
              type="button"
              variant={approveWarnings.length > 0 ? "destructive" : "default"}
              disabled={actingId !== null}
              onClick={() => approving && void approve(approving)}
            >
              {actingId !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {approveWarnings.length > 0 ? t.approveAnyway : t.approveConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rejecting !== null}
        onOpenChange={(open) => {
          if (!open && actingId === null) setRejecting(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tFill(r.rejectTitle, { name: rejecting?.name ?? "" })}</DialogTitle>
            <DialogDescription>{r.rejectBody}</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Label htmlFor="reject-reason">{r.rejectReasonLabel}</Label>
            <textarea
              id="reject-reason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={r.rejectReasonPlaceholder}
              maxLength={500}
              rows={4}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
            />
            <p className="mt-1 text-right text-xs tabular-nums text-muted-foreground">
              {rejectReason.trim().length}/500
            </p>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={actingId !== null}
              onClick={() => setRejecting(null)}
            >
              {r.cancel}
            </Button>
            <Button
              type="button"
              disabled={actingId !== null || rejectReason.trim().length < 5}
              onClick={() => void reject()}
            >
              {actingId !== null && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {r.rejectConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrgFinanceDialog
        orgId={editing?.id ?? null}
        orgName={editing?.name ?? ""}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSaved={() => void load()}
      />
    </div>
  );
}
