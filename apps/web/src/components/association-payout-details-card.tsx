"use client";

import { useEffect, useState } from "react";
import { Landmark, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useLocale } from "@/i18n/locale-context";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { associationFinance } from "@/i18n/dictionaries/association-finance";
import { tFill } from "@/i18n/format";

export type PayoutMethod = "BANKGIRO" | "PLUSGIRO" | "BANK_ACCOUNT";

export interface PayoutDetails {
  method: PayoutMethod;
  accountNumber: string;
  clearingNumber: string | null;
  accountHolder: string;
  /** Numret som det skrivs på en betalning. */
  formatted: string;
  updatedAt: string;
}

interface PayoutDetailsResponse {
  payoutDetails?: PayoutDetails | null;
  approved?: boolean;
  locked?: boolean;
  /** En avvisad förening som rättat uppgifterna ligger i granskningen igen. */
  backInReview?: boolean;
  error?: string;
}

const METHODS: PayoutMethod[] = ["BANKGIRO", "PLUSGIRO", "BANK_ACCOUNT"];

/** Fälten för bankuppgifter. Delas av föreningens kort och adminens dialog. */
export function PayoutDetailsFields({
  idPrefix,
  method,
  number,
  clearingNumber,
  accountHolder,
  disabled,
  onChange,
}: {
  idPrefix: string;
  method: PayoutMethod;
  number: string;
  clearingNumber: string;
  accountHolder: string;
  disabled?: boolean;
  onChange: (patch: {
    method?: PayoutMethod;
    number?: string;
    clearingNumber?: string;
    accountHolder?: string;
  }) => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.payoutDetails[locale];
  const methods = associationFinance.payoutMethods[locale];

  return (
    <div className="space-y-4">
      <fieldset disabled={disabled}>
        <legend className="mb-2 text-sm font-medium">{t.method}</legend>
        <div className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <label
              key={m}
              className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors",
                method === m ? "border-brand-600 bg-brand-50 font-medium" : "border-border"
              )}
            >
              <input
                type="radio"
                name={`${idPrefix}-method`}
                value={m}
                checked={method === m}
                // Ett nytt sätt har ett annat nummer: det gamla följer inte med.
                onChange={() => onChange({ method: m, number: "", clearingNumber: "" })}
                className="h-4 w-4"
              />
              {methods[m]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {method === "BANK_ACCOUNT" ? (
          <>
            <div>
              <Label htmlFor={`${idPrefix}-clearing`}>{t.clearingNumber}</Label>
              <Input
                id={`${idPrefix}-clearing`}
                value={clearingNumber}
                onChange={(e) => onChange({ clearingNumber: e.target.value })}
                placeholder="1234"
                inputMode="numeric"
                autoComplete="off"
                maxLength={8}
                disabled={disabled}
              />
            </div>
            <div>
              <Label htmlFor={`${idPrefix}-number`}>{t.accountNumber}</Label>
              <Input
                id={`${idPrefix}-number`}
                value={number}
                onChange={(e) => onChange({ number: e.target.value })}
                placeholder="1234567"
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                disabled={disabled}
              />
            </div>
          </>
        ) : (
          <div className="sm:col-span-2">
            <Label htmlFor={`${idPrefix}-number`}>
              {method === "BANKGIRO" ? t.bankgiroNumber : t.plusgiroNumber}
            </Label>
            <Input
              id={`${idPrefix}-number`}
              value={number}
              onChange={(e) => onChange({ number: e.target.value })}
              placeholder={method === "BANKGIRO" ? "123-4567" : "123456-7"}
              inputMode="numeric"
              autoComplete="off"
              maxLength={20}
              disabled={disabled}
            />
          </div>
        )}
        <div className="sm:col-span-2">
          <Label htmlFor={`${idPrefix}-holder`}>{t.accountHolder}</Label>
          <Input
            id={`${idPrefix}-holder`}
            value={accountHolder}
            onChange={(e) => onChange({ accountHolder: e.target.value })}
            placeholder={t.holderPlaceholder}
            autoComplete="off"
            maxLength={120}
            disabled={disabled}
          />
          <p className="mt-1 text-xs text-muted-foreground">{t.holderHint}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Föreningens bankuppgifter under Inställningar. Före godkännandet går de
 * att rätta; när föreningen är godkänd och uppgifterna är sparade visas de
 * bara, och ett byte går via Roots.
 */
export function AssociationPayoutDetailsCard({
  orgName,
  onBackInReview,
}: {
  orgName?: string;
  onBackInReview?: () => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.payoutDetails[locale];
  const methods = associationFinance.payoutMethods[locale];
  const dateLocale = appCommon[locale].dateLocale;
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saved, setSaved] = useState<PayoutDetails | null>(null);
  const [approved, setApproved] = useState(false);
  const [locked, setLocked] = useState(false);
  const [saving, setSaving] = useState(false);
  // I kortet, inte som notis: notiser staplas och täcker det sparade numret.
  const [saveError, setSaveError] = useState<string | null>(null);

  const [method, setMethod] = useState<PayoutMethod>("BANKGIRO");
  const [number, setNumber] = useState("");
  const [clearingNumber, setClearingNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState(orgName ?? "");

  function apply(res: PayoutDetailsResponse) {
    const details = res.payoutDetails ?? null;
    setSaved(details);
    setApproved(Boolean(res.approved));
    setLocked(Boolean(res.locked));
    if (details) {
      setMethod(details.method);
      setNumber(details.method === "BANK_ACCOUNT" ? details.accountNumber : details.formatted);
      setClearingNumber(details.clearingNumber ?? "");
      setAccountHolder(details.accountHolder);
    }
  }

  useEffect(() => {
    let cancelled = false;
    apiFetch<PayoutDetailsResponse>("/v1/association/payout-details")
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (ok) apply(data);
        else setLoadFailed(true);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || locked) return;
    const body = { method, number, clearingNumber, accountHolder, locale };
    setSaving(true);
    setSaveError(null);
    try {
      // I en godkänd förening låses uppgifterna av den här sparningen. Numret
      // kontrolleras först, så att frågan bara ställs om ett nummer som går
      // att spara.
      if (approved) {
        const check = await apiFetch<{ error?: string }>("/v1/association/payout-details", {
          method: "PUT",
          body: { ...body, validateOnly: true },
        });
        if (!check.ok) {
          setSaveError(check.data?.error || t.saveFailed);
          return;
        }
        if (!window.confirm(t.confirmLock)) return;
      }
      const res = await apiFetch<PayoutDetailsResponse>("/v1/association/payout-details", {
        method: "PUT",
        body,
      });
      if (!res.ok) {
        setSaveError(res.data?.error || t.saveFailed);
        return;
      }
      apply(res.data);
      if (res.data.backInReview) onBackInReview?.();
      toast(res.data.backInReview ? t.backInReview : t.saved, "success");
    } catch {
      setSaveError(t.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card id="utbetalning" className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Landmark className="h-4 w-4" />
          {t.title}
        </CardTitle>
        <CardDescription>{t.desc}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-brand-400" />
          </div>
        ) : loadFailed ? (
          <p className="text-sm text-destructive" role="alert">
            {t.loadFailed}
          </p>
        ) : locked && saved ? (
          <div className="space-y-4">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  {methods[saved.method]}
                </dt>
                <dd className="mt-1 font-mono text-sm font-medium tabular-nums">
                  {saved.formatted}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                  {t.accountHolder}
                </dt>
                <dd className="mt-1 text-sm font-medium">{saved.accountHolder}</dd>
              </div>
            </dl>
            <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-4">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="text-sm">
                <p className="font-medium">{t.lockedTitle}</p>
                <p className="mt-1 text-pretty text-muted-foreground">{t.lockedBody}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {tFill(t.savedOn, {
                    date: new Date(saved.updatedAt).toLocaleDateString(dateLocale),
                  })}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            <PayoutDetailsFields
              idPrefix="payout"
              method={method}
              number={number}
              clearingNumber={clearingNumber}
              accountHolder={accountHolder}
              disabled={saving}
              onChange={(patch) => {
                if (patch.method !== undefined) setMethod(patch.method);
                if (patch.number !== undefined) setNumber(patch.number);
                if (patch.clearingNumber !== undefined) setClearingNumber(patch.clearingNumber);
                if (patch.accountHolder !== undefined) setAccountHolder(patch.accountHolder);
              }}
            />
            <p className="text-pretty text-xs text-muted-foreground">
              {approved ? t.firstSaveHint : t.beforeApprovalHint}
            </p>
            {saveError ? (
              <p className="text-sm text-destructive" role="alert">
                {saveError}
              </p>
            ) : null}
            <div className="flex justify-end">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t.save}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
