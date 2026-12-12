"use client";

import { useEffect, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import {
  PayoutDetailsFields,
  type PayoutDetails,
  type PayoutMethod,
} from "@/components/association-payout-details-card";
import {
  DeliveryAddressFields,
  deliveryAddressValid,
  deliveryAddressValues,
  type DeliveryAddress,
  type DeliveryAddressValues,
} from "@/components/association-delivery-address-card";
import { useLocale } from "@/i18n/locale-context";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

interface FinanceResponse {
  organization?: {
    id: string;
    name: string;
    orgNumber: string | null;
    orgNumberValid: boolean | null;
    verified: boolean;
  };
  payoutDetails?: PayoutDetails | null;
  redacted?: boolean;
  error?: string;
}

/**
 * Intern admin ändrar en förenings organisationsnummer eller bankuppgifter.
 * De är låsta för föreningen själv, så ett byte görs här efter kontroll med
 * föreningen. Varje ändring kräver ett skäl, som hamnar i audit-loggen.
 *
 * Här fyller intern admin också i eller rättar föreningens leveransadress
 * för samlad leverans. Den är inte låst; föreningen kan ändra den själv.
 */
export function OrgFinanceDialog({
  orgId,
  orgName,
  onOpenChange,
  onSaved,
}: {
  /** Null stänger dialogen. */
  orgId: string | null;
  orgName: string;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.finance[locale];
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redacted, setRedacted] = useState(false);
  const [hasDetails, setHasDetails] = useState(false);
  const [orgNumberValid, setOrgNumberValid] = useState<boolean | null>(null);

  const [orgNumber, setOrgNumber] = useState("");
  const [orgReason, setOrgReason] = useState("");
  const [method, setMethod] = useState<PayoutMethod>("BANKGIRO");
  const [number, setNumber] = useState("");
  const [clearingNumber, setClearingNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [bankReason, setBankReason] = useState("");
  const [saving, setSaving] = useState<"org" | "bank" | "delivery" | null>(null);
  const [delivery, setDelivery] = useState<DeliveryAddressValues>(deliveryAddressValues(null));
  const [deliveryHasAdmin, setDeliveryHasAdmin] = useState(true);
  const deliveryCopy = associationFinance.deliveryAddress[locale];

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOrgReason("");
    setBankReason("");
    setDelivery(deliveryAddressValues(null));
    setDeliveryHasAdmin(true);
    apiFetch<{ deliveryAddress?: DeliveryAddress | null; hasAdmin?: boolean }>(
      `/v1/admin/organizations/${orgId}/delivery-address`
    )
      .then(({ ok, data }) => {
        if (cancelled || !ok) return;
        setDelivery(deliveryAddressValues(data.deliveryAddress ?? null));
        setDeliveryHasAdmin(data.hasAdmin !== false);
      })
      .catch(() => {
        /* adressen visas tom; sparandet säger till om något är fel */
      });
    apiFetch<FinanceResponse>(`/v1/admin/organizations/${orgId}/finance`)
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok || !data.organization) {
          setError(data?.error || t.loadFailed);
          return;
        }
        setRedacted(Boolean(data.redacted));
        setOrgNumber(data.organization.orgNumber ?? "");
        setOrgNumberValid(data.organization.orgNumberValid);
        const details = data.payoutDetails ?? null;
        setHasDetails(Boolean(details));
        setMethod(details?.method ?? "BANKGIRO");
        setNumber(
          details ? (details.method === "BANK_ACCOUNT" ? details.accountNumber : details.formatted) : ""
        );
        setClearingNumber(details?.clearingNumber ?? "");
        setAccountHolder(details?.accountHolder ?? "");
      })
      .catch(() => {
        if (!cancelled) setError(t.loadFailed);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orgId, t.loadFailed]);

  async function saveOrgNumber(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId || saving) return;
    setSaving("org");
    try {
      const res = await apiFetch<{ orgNumber?: string; error?: string }>(
        `/v1/admin/organizations/${orgId}/org-number`,
        { method: "PATCH", body: { orgNumber, reason: orgReason, locale } }
      );
      if (!res.ok) {
        toast(res.data?.error || t.saveFailed, "error");
        return;
      }
      setOrgNumber(res.data.orgNumber ?? orgNumber);
      setOrgNumberValid(true);
      setOrgReason("");
      toast(t.saved, "success");
      onSaved?.();
    } catch {
      toast(t.saveFailed, "error");
    } finally {
      setSaving(null);
    }
  }

  async function saveBank(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId || saving) return;
    setSaving("bank");
    try {
      const res = await apiFetch<{ payoutDetails?: PayoutDetails; error?: string }>(
        `/v1/admin/organizations/${orgId}/payout-details`,
        {
          method: "PUT",
          body: { method, number, clearingNumber, accountHolder, reason: bankReason, locale },
        }
      );
      if (!res.ok) {
        toast(res.data?.error || t.saveFailed, "error");
        return;
      }
      setHasDetails(true);
      setBankReason("");
      toast(t.saved, "success");
      onSaved?.();
    } catch {
      toast(t.saveFailed, "error");
    } finally {
      setSaving(null);
    }
  }

  async function saveDelivery(e: React.FormEvent) {
    e.preventDefault();
    if (!orgId || saving) return;
    if (!deliveryAddressValid(delivery)) {
      toast(deliveryCopy.incomplete, "error");
      return;
    }
    setSaving("delivery");
    try {
      const res = await apiFetch<{ deliveryAddress?: DeliveryAddress; error?: string }>(
        `/v1/admin/organizations/${orgId}/delivery-address`,
        { method: "PUT", body: { ...delivery, locale } }
      );
      if (!res.ok) {
        toast(res.data?.error || t.saveFailed, "error");
        return;
      }
      setDelivery(deliveryAddressValues(res.data.deliveryAddress ?? null));
      toast(t.deliverySaved, "success");
      onSaved?.();
    } catch {
      toast(t.saveFailed, "error");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Dialog open={orgId !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{tFill(t.title, { name: orgName })}</DialogTitle>
          <DialogDescription>{t.desc}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t.loading}
            </div>
          ) : error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : redacted ? (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-4 text-sm">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <p className="text-pretty">{t.demo}</p>
            </div>
          ) : (
            <>
              <form onSubmit={saveOrgNumber} className="space-y-3">
                <div>
                  <Label htmlFor="finance-org-number">{t.orgNumber}</Label>
                  <Input
                    id="finance-org-number"
                    value={orgNumber}
                    onChange={(e) => setOrgNumber(e.target.value)}
                    placeholder="NNNNNN-NNNN"
                    autoComplete="off"
                    className="font-mono"
                  />
                  {orgNumberValid === false && (
                    <p className="mt-1 text-xs text-destructive">{t.orgNumberInvalid}</p>
                  )}
                </div>
                <div>
                  <Label htmlFor="finance-org-reason">{t.reason}</Label>
                  <Input
                    id="finance-org-reason"
                    value={orgReason}
                    onChange={(e) => setOrgReason(e.target.value)}
                    placeholder={t.reasonPlaceholder}
                    maxLength={500}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={saving !== null || orgReason.trim().length < 3 || !orgNumber.trim()}
                  >
                    {saving === "org" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t.saveOrgNumber}
                  </Button>
                </div>
              </form>

              <form onSubmit={saveBank} className="space-y-3 border-t border-border pt-5">
                <p className="text-sm font-semibold">{t.bank}</p>
                {!hasDetails && <p className="text-sm text-muted-foreground">{t.bankMissing}</p>}
                <PayoutDetailsFields
                  idPrefix="finance"
                  method={method}
                  number={number}
                  clearingNumber={clearingNumber}
                  accountHolder={accountHolder}
                  disabled={saving !== null}
                  onChange={(patch) => {
                    if (patch.method !== undefined) setMethod(patch.method);
                    if (patch.number !== undefined) setNumber(patch.number);
                    if (patch.clearingNumber !== undefined) setClearingNumber(patch.clearingNumber);
                    if (patch.accountHolder !== undefined) setAccountHolder(patch.accountHolder);
                  }}
                />
                <div>
                  <Label htmlFor="finance-bank-reason">{t.reason}</Label>
                  <Input
                    id="finance-bank-reason"
                    value={bankReason}
                    onChange={(e) => setBankReason(e.target.value)}
                    placeholder={t.reasonPlaceholder}
                    maxLength={500}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={saving !== null || bankReason.trim().length < 3 || !number.trim()}
                  >
                    {saving === "bank" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t.saveBank}
                  </Button>
                </div>
              </form>

              <form onSubmit={saveDelivery} className="space-y-3 border-t border-border pt-5">
                <div>
                  <p className="text-sm font-semibold">{t.delivery}</p>
                  <p className="mt-0.5 text-pretty text-xs text-muted-foreground">
                    {deliveryHasAdmin ? t.deliveryHint : t.deliveryNoAdmin}
                  </p>
                </div>
                <DeliveryAddressFields
                  idPrefix="finance-delivery"
                  values={delivery}
                  disabled={saving !== null || !deliveryHasAdmin}
                  onChange={(patch) => setDelivery((v) => ({ ...v, ...patch }))}
                />
                <div className="flex justify-end">
                  <Button type="submit" disabled={saving !== null || !deliveryHasAdmin}>
                    {saving === "delivery" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {t.saveDelivery}
                  </Button>
                </div>
              </form>
            </>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
