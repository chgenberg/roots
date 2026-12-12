"use client";

import { useEffect, useState } from "react";
import { Loader2, Truck } from "lucide-react";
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
import { useLocale } from "@/i18n/locale-context";
import { associationFinance } from "@/i18n/dictionaries/association-finance";

export interface DeliveryAddress {
  recipient: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  contactName: string | null;
  complete: boolean;
}

export interface DeliveryAddressValues {
  street: string;
  postalCode: string;
  city: string;
  recipient: string;
}

/** Samma regel som API:t: gatuadress, fem siffror i postnumret och ort. */
export function deliveryAddressValid(v: DeliveryAddressValues): boolean {
  return (
    v.street.trim().length >= 2 &&
    /^\d{5}$/.test(v.postalCode.replace(/\s+/g, "")) &&
    v.city.trim().length >= 2
  );
}

/** Fälten för leveransadressen. Delas av föreningens kort och adminens dialog. */
export function DeliveryAddressFields({
  idPrefix,
  values,
  disabled,
  onChange,
}: {
  idPrefix: string;
  values: DeliveryAddressValues;
  disabled?: boolean;
  onChange: (patch: Partial<DeliveryAddressValues>) => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.deliveryAddress[locale];
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="sm:col-span-3">
        <Label htmlFor={`${idPrefix}-street`}>{t.street}</Label>
        <Input
          id={`${idPrefix}-street`}
          value={values.street}
          onChange={(e) => onChange({ street: e.target.value })}
          placeholder={t.streetPlaceholder}
          autoComplete="street-address"
          maxLength={255}
          disabled={disabled}
        />
      </div>
      <div>
        <Label htmlFor={`${idPrefix}-postal`}>{t.postalCode}</Label>
        <Input
          id={`${idPrefix}-postal`}
          value={values.postalCode}
          onChange={(e) => onChange({ postalCode: e.target.value })}
          placeholder="123 45"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={8}
          disabled={disabled}
        />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`${idPrefix}-city`}>{t.city}</Label>
        <Input
          id={`${idPrefix}-city`}
          value={values.city}
          onChange={(e) => onChange({ city: e.target.value })}
          autoComplete="address-level2"
          maxLength={100}
          disabled={disabled}
        />
      </div>
      <div className="sm:col-span-3">
        <Label htmlFor={`${idPrefix}-recipient`}>{t.recipient}</Label>
        <Input
          id={`${idPrefix}-recipient`}
          value={values.recipient}
          onChange={(e) => onChange({ recipient: e.target.value })}
          placeholder={t.recipientPlaceholder}
          autoComplete="name"
          maxLength={255}
          disabled={disabled}
        />
        <p className="mt-1 text-xs text-muted-foreground">{t.recipientHint}</p>
      </div>
    </div>
  );
}

export function deliveryAddressValues(address: DeliveryAddress | null | undefined): DeliveryAddressValues {
  return {
    street: address?.street ?? "",
    postalCode: address?.postalCode ?? "",
    city: address?.city ?? "",
    recipient: address?.recipient ?? "",
  };
}

/**
 * Föreningens leveransadress under Inställningar. Samlad leverans är det
 * enda leveranssättet i piloten, så utan adress vet lagret inte vart
 * lådorna ska.
 */
export function AssociationDeliveryAddressCard() {
  const { locale } = useLocale();
  const t = associationFinance.deliveryAddress[locale];
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<DeliveryAddress | null>(null);
  const [values, setValues] = useState<DeliveryAddressValues>(deliveryAddressValues(null));

  useEffect(() => {
    let cancelled = false;
    apiFetch<{
      deliveryAddress?: DeliveryAddress | null;
      suggestion?: { postalCode: string | null; city: string | null };
    }>("/v1/association/delivery-address")
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok) {
          setLoadFailed(true);
          return;
        }
        const address = data.deliveryAddress ?? null;
        setSaved(address);
        const next = deliveryAddressValues(address);
        // Ett tomt formulär får postnummer och ort från föreningens uppgifter.
        if (!address?.street) {
          next.postalCode ||= data.suggestion?.postalCode ?? "";
          next.city ||= data.suggestion?.city ?? "";
        }
        setValues(next);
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

  // Checklistan och översikten länkar hit med #leverans. Kortet finns först
  // när sidan laddat klart, så webbläsaren hinner inte rulla dit själv.
  useEffect(() => {
    if (loading || window.location.hash !== "#leverans") return;
    document.getElementById("leverans")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [loading]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!deliveryAddressValid(values)) {
      toast(t.incomplete, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await apiFetch<{
        deliveryAddress?: DeliveryAddress;
        backInReview?: boolean;
        error?: string;
      }>(
        "/v1/association/delivery-address",
        { method: "PUT", body: { ...values, locale } }
      );
      if (!res.ok || !res.data.deliveryAddress) {
        toast(res.data?.error || t.saveFailed, "error");
        return;
      }
      setSaved(res.data.deliveryAddress);
      setValues(deliveryAddressValues(res.data.deliveryAddress));
      toast(res.data.backInReview ? t.backInReview : t.saved, "success");
    } catch {
      toast(t.saveFailed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card id="leverans" className="scroll-mt-24">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4" />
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
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {!saved?.complete ? (
              <p className="rounded-lg border border-warning-edge bg-warning-surface/40 px-3 py-2 text-sm">
                {t.missing}
              </p>
            ) : null}
            <DeliveryAddressFields
              idPrefix="delivery"
              values={values}
              disabled={saving}
              onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
            />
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
