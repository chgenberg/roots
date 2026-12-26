"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  MessageCircle,
  RefreshCw,
  Share2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { shareHref } from "@/components/share-templates";
import { useLocale } from "@/i18n/locale-context";
import { fundraisingPages } from "@/i18n/dictionaries/fundraising-pages";
import { tFill } from "@/i18n/format";
import { absoluteLocaleUrl } from "@/i18n/paths";
import { apiFetch } from "@/lib/api";
import { getPublicSiteUrl } from "@/lib/site-url";
import type { Seller } from "@/types/fundraising";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Telefonens delning, annars kopieras texten. */
export async function shareInvite(message: string, onCopied: () => void, onFailed: () => void) {
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return;
    } catch (err) {
      // Avbruten delning är ett val; annat fel faller tillbaka till kopiering.
      if (err instanceof DOMException && err.name === "AbortError") return;
    }
  }
  if (await copyText(message)) onCopied();
  else onFailed();
}

export function TeamInviteCard({
  teamId,
  inviteUrl,
  campaignName,
  collapsed = false,
  onRotated,
}: {
  teamId: string;
  inviteUrl: string;
  campaignName: string;
  /** När laget redan är igång räcker en rad; QR och länk fälls ut vid behov. */
  collapsed?: boolean;
  /** Laget har fått en ny inbjudningslänk; den gamla gäller inte längre. */
  onRotated: (inviteToken: string) => void;
}) {
  const { locale } = useLocale();
  const t = fundraisingPages.teamDashboard[locale];
  const c = fundraisingPages.common[locale];
  const { toast } = useToast();
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(!collapsed);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [rotating, setRotating] = useState(false);
  const message = tFill(t.inviteMessage, { campaign: campaignName, url: inviteUrl });

  useEffect(() => {
    QRCode.toDataURL(inviteUrl, {
      width: 200,
      margin: 2,
      color: { dark: "#4A4134", light: "#FFFFFF" },
    })
      .then(setQr)
      .catch(() => setQr(""));
  }, [inviteUrl]);

  async function copyLink() {
    if (await copyText(inviteUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      toast(c.copyLinkFailed, "error");
    }
  }

  async function share() {
    await shareInvite(
      message,
      () => toast(t.reminderCopied, "success"),
      () => toast(c.copyLinkFailed, "error")
    );
  }

  async function rotate() {
    setRotating(true);
    try {
      // Utan utgångsdatum, som lagets första länk: den nya gäller tills den
      // byts igen.
      const res = await apiFetch<{ ok?: boolean; inviteToken?: string; error?: string }>(
        `/v1/dashboard/team/${teamId}/rotate-invite-token`,
        { method: "POST", body: { expiresInDays: 0 } }
      );
      if (res.ok && res.data?.inviteToken) {
        onRotated(res.data.inviteToken);
        setCopied(false);
        setRotateOpen(false);
        toast(t.inviteRotateDone, "success");
      } else {
        toast(res.data?.error || t.inviteRotateFailed, "error");
      }
    } catch {
      toast(c.networkError, "error");
    } finally {
      setRotating(false);
    }
  }

  if (!open) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 px-5 py-4">
        <p className="text-sm font-medium text-foreground">{t.inviteMoreTitle}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <a href={shareHref("WHATSAPP", message) ?? "#"} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="mr-1.5 h-3.5 w-3.5" />
              WhatsApp
            </a>
          </Button>
          <Button size="sm" variant="outline" onClick={() => setOpen(true)} aria-expanded={false}>
            <ChevronDown className="mr-1.5 h-3.5 w-3.5" />
            {t.inviteShow}
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-brand-200 bg-brand-50/70 p-6 sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">
        {t.inviteTitle}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{t.inviteHint}</p>
      <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-start">
        {qr ? (
          <div className="rounded-2xl border border-brand-100 bg-white p-4">
            {/* Data-URL från qrcode; next/image kan inte optimera den. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={t.inviteQrAlt} className="h-36 w-36" />
          </div>
        ) : null}
        <div className="flex w-full min-w-0 flex-1 flex-col gap-3">
          <div className="flex gap-2">
            <Input readOnly value={inviteUrl} aria-label={t.invitePlayers} className="text-xs" />
            <Button size="sm" variant="outline" onClick={() => void copyLink()} aria-label={t.copyLink}>
              {copied ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Button onClick={() => void share()}>
              <Share2 className="mr-2 h-4 w-4" />
              {t.nextInvite}
            </Button>
            <Button variant="outline" asChild>
              <a href={shareHref("WHATSAPP", message) ?? "#"} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="mr-2 h-4 w-4" />
                WhatsApp
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={shareHref("SMS", message) ?? "#"}>
                <MessageCircle className="mr-2 h-4 w-4" />
                SMS
              </a>
            </Button>
          </div>
          <div>
            <Button
              variant="ghost"
              size="sm"
              className="h-auto px-0 text-xs text-muted-foreground underline underline-offset-2 hover:bg-transparent hover:text-foreground"
              onClick={() => setRotateOpen(true)}
            >
              <RefreshCw className="mr-1.5 h-3 w-3" />
              {t.inviteRotate}
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={rotateOpen} onOpenChange={(next) => !rotating && setRotateOpen(next)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t.inviteRotateTitle}</DialogTitle>
            <DialogDescription className="pt-2 leading-relaxed">
              {t.inviteRotateBody}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRotateOpen(false)} disabled={rotating}>
              {c.cancel}
            </Button>
            <Button onClick={() => void rotate()} disabled={rotating}>
              {rotating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="mr-2 h-4 w-4" />
              )}
              {t.inviteRotateConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function NotStartedCard({ sellers }: { sellers: Seller[] }) {
  const { locale } = useLocale();
  const t = fundraisingPages.teamDashboard[locale];
  const c = fundraisingPages.common[locale];
  const { toast } = useToast();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Den som väntar på vårdnadshavaren har ingen öppen butik att dela än.
  const idle = sellers.filter(
    (s) =>
      s.status !== "INACTIVE" && s.orderCount === 0 && s.guardianApproval !== "PENDING"
  );
  if (idle.length === 0) return null;

  function reminderFor(seller: Seller): string {
    const url = absoluteLocaleUrl(getPublicSiteUrl(), `/shop/${seller.shopSlug}`, locale);
    const firstName = seller.displayName.split(/\s+/)[0] || seller.displayName;
    return tFill(t.reminderMessage, { name: firstName, url });
  }

  async function copyReminder(seller: Seller) {
    if (await copyText(reminderFor(seller))) {
      setCopiedId(seller.id);
      setTimeout(() => setCopiedId((cur) => (cur === seller.id ? null : cur)), 2000);
    } else {
      toast(c.copyLinkFailed, "error");
    }
  }

  // Lagets gemensamma påminnelse namnger ingen: den går ofta till hela
  // föräldragruppen.
  const allMessage = tFill(t.remindAllMessage, {
    url: absoluteLocaleUrl(getPublicSiteUrl(), "/min-shop", locale),
  });

  async function remindAll() {
    if (navigator.share) {
      try {
        await navigator.share({ text: allMessage });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    window.open(shareHref("WHATSAPP", allMessage) ?? "#", "_blank", "noopener,noreferrer");
  }

  return (
    <Card className="border-brand-300">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0">
        <div className="min-w-0">
          <CardTitle className="text-base">
            {t.notStartedTitle} ({idle.length})
          </CardTitle>
          <p className="mt-1 text-xs text-muted-foreground">{t.notStartedHint}</p>
        </div>
        <Button size="sm" onClick={() => void remindAll()} className="shrink-0">
          <BellRing className="mr-1.5 h-3.5 w-3.5" />
          {t.remindAll}
        </Button>
      </CardHeader>
      <CardContent>
        <ul className="divide-y divide-border">
          {(showAll ? idle : idle.slice(0, 5)).map((s) => {
            const message = reminderFor(s);
            return (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <p className="min-w-0 break-words text-sm font-medium">{s.displayName}</p>
                <div className="flex shrink-0 gap-1.5">
                  <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" asChild>
                    <a
                      href={shareHref("WHATSAPP", message) ?? "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={tFill(t.remindVia, { name: s.displayName, channel: "WhatsApp" })}
                    >
                      WhatsApp
                    </a>
                  </Button>
                  <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" asChild>
                    <a
                      href={shareHref("SMS", message) ?? "#"}
                      aria-label={tFill(t.remindVia, { name: s.displayName, channel: "SMS" })}
                    >
                      SMS
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    onClick={() => void copyReminder(s)}
                    aria-label={copiedId === s.id ? t.reminderCopied : t.copyReminder}
                  >
                    {copiedId === s.id ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        {!showAll && idle.length > 5 && (
          <Button variant="ghost" size="sm" className="mt-1" onClick={() => setShowAll(true)}>
            {tFill(t.showAllIdle, { n: idle.length })}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
