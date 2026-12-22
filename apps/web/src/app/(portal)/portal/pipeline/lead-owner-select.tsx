"use client";

import { useEffect, useState } from "react";
import { portalFetch } from "@/lib/portal-api";
import { usePortalUser } from "@/lib/portal-context";
import { useLocale } from "@/i18n/locale-context";
import { portalPages } from "@/i18n/dictionaries/portal-pages";

type OwnerData = {
  assignedUserId: string | null;
  sellers: Array<{ id: string; name: string }>;
};

/** Säljchef och admin väljer vem som ska ringa ett lead. */
export function LeadOwnerSelect({
  orgId,
  onChanged,
}: {
  orgId: string;
  onChanged: () => void;
}) {
  const { locale } = useLocale();
  const t = portalPages.dealDialog[locale];
  const user = usePortalUser();
  const allowed = user.role === "SALES_ADMIN" || user.role === "INTERNAL_ADMIN";
  const [data, setData] = useState<OwnerData | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    setData(null);
    setError(null);
    portalFetch<OwnerData>(`/leads/${orgId}/owner`)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      // En kund är inget lead längre och har ingen väljare.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [allowed, orgId]);

  if (!allowed || !data) return null;

  async function save(userId: string | null) {
    if (!data) return;
    setSaving(true);
    setError(null);
    try {
      await portalFetch(`/leads/${orgId}/owner`, { method: "PATCH", body: { userId } });
      setData({ ...data, assignedUserId: userId });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.ownerSaveFail);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-1">
      <label htmlFor="lead-owner" className="text-xs font-medium text-muted-foreground">
        {t.ownerSelect}
      </label>
      <select
        id="lead-owner"
        value={data.assignedUserId ?? ""}
        disabled={saving}
        onChange={(e) => void save(e.target.value || null)}
        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring sm:w-72"
      >
        <option value="">{t.ownerNone}</option>
        {data.sellers.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <p className="text-xs text-muted-foreground">{t.ownerHint}</p>
      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
