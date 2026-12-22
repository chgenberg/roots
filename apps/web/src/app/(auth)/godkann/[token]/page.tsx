"use client";

/**
 * Vårdnadshavarens godkännande av ett säljarkonto för någon under 18 år.
 * Länken kommer i ett mejl. Sidan gör ingenting förrän vårdnadshavaren
 * trycker på en knapp: mejlprogram och länkförhandsvisningar hämtar
 * länken av sig själva.
 */

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Clock, Loader2, ShieldAlert, XCircle } from "lucide-react";
import { LOCKED_MARGIN_PERCENT } from "@roots/contracts";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { LocaleLink } from "@/components/locale-link";
import { GATE_CARD, GATE_PRIMARY_BTN, GateWordmark } from "@/components/gate-room";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { guardianApproval } from "@/i18n/dictionaries/guardian-approval";
import { tFill } from "@/i18n/format";
import { useLocale } from "@/i18n/locale-context";

type ApprovalStatus = "PENDING" | "APPROVED" | "DECLINED" | "EXPIRED" | "SUPERSEDED";

interface Approval {
  status: ApprovalStatus;
  sellerName: string;
  birthYear: number | null;
  teamName: string | null;
  associationName: string | null;
  guardianName: string;
  expiresAt: string | null;
}

type View =
  | { kind: "loading" }
  | { kind: "loadFailed" }
  | { kind: "notFound" }
  // alreadyDecided: svaret kom för sent, kontot var redan godkänt eller nekat.
  | { kind: "loaded"; approval: Approval; alreadyDecided?: boolean };

const STATUSES: readonly ApprovalStatus[] = [
  "PENDING",
  "APPROVED",
  "DECLINED",
  "EXPIRED",
  "SUPERSEDED",
];

function isStatus(value: unknown): value is ApprovalStatus {
  return typeof value === "string" && (STATUSES as readonly string[]).includes(value);
}

const WANTED = { APPROVE: "APPROVED", DECLINE: "DECLINED" } as const;

/** Svaret på ett beslut, översatt till det läge sidan ska visa. */
function decisionOutcome(res: {
  ok: boolean;
  status: number;
  data: { status?: unknown; error?: unknown };
}): ApprovalStatus | "notFound" | null {
  if (res.ok && isStatus(res.data.status)) return res.data.status;
  // Redan besvarad, t.ex. i en annan flik: visa det som gäller.
  if (res.status === 409 && isStatus(res.data.status)) return res.data.status;
  if (res.status === 410) {
    return res.data.error === "superseded" ? "SUPERSEDED" : "EXPIRED";
  }
  if (res.status === 404) return "notFound";
  return null;
}

export default function GuardianApprovalPage() {
  const params = useParams();
  const token = params.token as string;
  const { locale } = useLocale();
  const t = guardianApproval[locale];
  const dateLocale = appCommon[locale].dateLocale;

  const [view, setView] = useState<View>({ kind: "loading" });
  const [busy, setBusy] = useState<"APPROVE" | "DECLINE" | null>(null);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setView({ kind: "loading" });
    try {
      const res = await apiFetch<Partial<Approval> & { error?: string }>(
        `/v1/auth/guardian-approval/${encodeURIComponent(token)}`
      );
      if (res.status === 404) {
        setView({ kind: "notFound" });
        return;
      }
      if (!res.ok || !isStatus(res.data.status)) {
        setView({ kind: "loadFailed" });
        return;
      }
      setView({ kind: "loaded", approval: res.data as Approval });
    } catch {
      setView({ kind: "loadFailed" });
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decide(decision: "APPROVE" | "DECLINE") {
    if (view.kind !== "loaded" || busy) return;
    const approval = view.approval;
    setBusy(decision);
    setError("");
    try {
      const res = await apiFetch<{ status?: string; error?: string }>(
        `/v1/auth/guardian-approval/${encodeURIComponent(token)}`,
        { method: "POST", body: { decision } }
      );
      const next = decisionOutcome(res);
      if (next === "notFound") {
        setView({ kind: "notFound" });
      } else if (next) {
        setView({
          kind: "loaded",
          approval: { ...approval, status: next },
          alreadyDecided: res.status === 409 && next !== WANTED[decision],
        });
      } else {
        setError(t.errorGeneric);
      }
    } catch {
      setError(t.errorGeneric);
    } finally {
      setBusy(null);
      setDeclineOpen(false);
    }
  }

  if (view.kind === "loading") {
    return (
      <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-brand-400" />
        </CardContent>
      </Card>
    );
  }

  if (view.kind === "loadFailed") {
    return (
      <EndState
        icon={<ShieldAlert className="h-8 w-8 text-muted-foreground" aria-hidden />}
        title={t.loadFailedTitle}
        body={t.loadFailedBody}
        ariaHome={t.ariaHome}
        footer={
          <Button variant="outline" onClick={() => void load()}>
            {t.retry}
          </Button>
        }
      />
    );
  }

  if (view.kind === "notFound") {
    return (
      <EndState
        icon={<ShieldAlert className="h-8 w-8 text-muted-foreground" aria-hidden />}
        title={t.notFoundTitle}
        body={t.notFoundBody}
        ariaHome={t.ariaHome}
        footer={<p className="text-xs text-muted-foreground">{t.questions}</p>}
      />
    );
  }

  const approval = view.approval;

  if (approval.status === "APPROVED") {
    const firstName = approval.sellerName?.trim().split(/\s+/)[0] ?? "";
    return (
      <EndState
        icon={<CheckCircle2 className="h-8 w-8 text-success" aria-hidden />}
        title={view.alreadyDecided ? t.alreadyApprovedTitle : t.approvedTitle}
        body={
          view.alreadyDecided
            ? t.alreadyApproved
            : firstName
              ? tFill(t.approvedBody, { name: firstName })
              : t.approvedBodyNoName
        }
        ariaHome={t.ariaHome}
        footer={
          view.alreadyDecided ? null : (
            <p className="text-xs text-muted-foreground">{t.approvedChangeMind}</p>
          )
        }
      />
    );
  }

  if (approval.status === "DECLINED") {
    return (
      <EndState
        icon={<XCircle className="h-8 w-8 text-muted-foreground" aria-hidden />}
        title={t.declinedTitle}
        body={view.alreadyDecided ? t.alreadyDeclined : t.declinedBody}
        ariaHome={t.ariaHome}
        footer={<p className="text-xs text-muted-foreground">{t.questions}</p>}
      />
    );
  }

  if (approval.status === "EXPIRED" || approval.status === "SUPERSEDED") {
    const expired = approval.status === "EXPIRED";
    return (
      <EndState
        icon={<Clock className="h-8 w-8 text-muted-foreground" aria-hidden />}
        title={expired ? t.expiredTitle : t.supersededTitle}
        body={expired ? t.expiredBody : t.supersededBody}
        ariaHome={t.ariaHome}
        footer={<p className="text-xs text-muted-foreground">{t.questions}</p>}
      />
    );
  }

  const seller = approval.birthYear
    ? tFill(t.sellerWithYear, { name: approval.sellerName, year: approval.birthYear })
    : approval.sellerName;
  const club = [approval.teamName, approval.associationName]
    .filter(Boolean)
    .join(", ");
  const intro = club
    ? tFill(t.intro, { seller, club })
    : tFill(t.introNoClub, { seller });
  const expiresAt = approval.expiresAt ? new Date(approval.expiresAt) : null;
  const validUntil =
    expiresAt && !Number.isNaN(expiresAt.getTime())
      ? expiresAt.toLocaleDateString(dateLocale, {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;
  const linkClass =
    "font-medium text-foreground underline underline-offset-2 hover:text-brand-700";

  return (
    <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
      <CardHeader className="text-center">
        <GateWordmark href="/" ariaLabel={t.ariaHome} />
        <CardTitle role="heading" aria-level={1} className="mt-6 text-2xl">
          {t.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2 text-sm leading-relaxed text-foreground">
          {approval.guardianName ? (
            <p className="font-medium">
              {tFill(t.greeting, { name: approval.guardianName.trim().split(/\s+/)[0] })}
            </p>
          ) : null}
          <p>{intro}</p>
        </div>

        <div className="rounded-lg border border-brand-200 bg-brand-50/60 p-4">
          <p className="text-sm font-medium text-foreground">{t.factsHeading}</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>{tFill(t.factShare, { percent: LOCKED_MARGIN_PERCENT })}</li>
            <li>{t.factData}</li>
            <li>{t.factShopName}</li>
            <li>
              {t.factDeleteBefore}
              <a href="mailto:hej@roots.nu" className={linkClass}>
                hej@roots.nu
              </a>
              {t.factDeleteAfter}
            </li>
            <li>
              {t.factPrivacyBefore}
              <LocaleLink
                href="/integritet"
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {t.factPrivacyLink}
              </LocaleLink>
              {t.factPrivacyAfter}
            </li>
          </ul>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="space-y-3">
          <Button
            type="button"
            className={GATE_PRIMARY_BTN}
            onClick={() => void decide("APPROVE")}
            disabled={busy !== null}
          >
            {busy === "APPROVE" ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {t.approving}
              </>
            ) : (
              t.approve
            )}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-12 w-full rounded-full"
            onClick={() => setDeclineOpen(true)}
            disabled={busy !== null}
          >
            {t.decline}
          </Button>
        </div>

        {validUntil && (
          <p className="text-center text-xs text-muted-foreground">
            {tFill(t.validUntil, { date: validUntil })}
          </p>
        )}
      </CardContent>

      <Dialog
        open={declineOpen}
        onOpenChange={(next) => busy === null && setDeclineOpen(next)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.declineTitle}</DialogTitle>
            <DialogDescription className="pt-2 leading-relaxed">
              {t.declineBody}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeclineOpen(false)}
              disabled={busy !== null}
            >
              {t.cancel}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void decide("DECLINE")}
              disabled={busy !== null}
            >
              {busy === "DECLINE" ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  {t.declining}
                </>
              ) : (
                t.declineConfirm
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function EndState({
  icon,
  title,
  body,
  ariaHome,
  footer,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  ariaHome: string;
  footer?: React.ReactNode;
}) {
  return (
    <Card className={cn(GATE_CARD, "mx-auto max-w-md")}>
      <CardHeader className="text-center">
        <GateWordmark href="/" ariaLabel={ariaHome} />
        <div className="mx-auto mb-2 mt-6">{icon}</div>
        <CardTitle role="heading" aria-level={1} className="text-2xl">
          {title}
        </CardTitle>
        <CardDescription className="leading-relaxed">{body}</CardDescription>
      </CardHeader>
      {footer ? (
        <CardContent className="flex justify-center pb-8 text-center">
          {footer}
        </CardContent>
      ) : null}
    </Card>
  );
}
