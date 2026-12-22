"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api";
import { useLocale } from "@/i18n/locale-context";
import { associationFinance } from "@/i18n/dictionaries/association-finance";

type DeliveryType = "BULK" | "DIRECT" | "BOTH";
type GoalType = "AMOUNT" | "PACKAGES";

interface EditableCampaign {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
  deliveryDate: string | null;
  goalType: GoalType;
  goalValue: number;
  deliveryType: DeliveryType;
  editable: boolean;
}

const selectClass =
  "h-11 w-full rounded-lg border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300";

/**
 * Föreningen ändrar sin kampanj: ändamålet (kampanjens namn), slutdatum, mål
 * och leveranssätt. Backas av GET/PATCH /v1/association/campaigns/:id.
 */
export function AssociationCampaignEditDialog({
  campaignId,
  onOpenChange,
  onSaved,
}: {
  /** Null stänger dialogen. */
  campaignId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}) {
  const { locale } = useLocale();
  const t = associationFinance.campaignEdit[locale];
  const { toast } = useToast();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [campaign, setCampaign] = useState<EditableCampaign | null>(null);
  const [today, setToday] = useState("");
  const [homeDeliveryAvailable, setHomeDeliveryAvailable] = useState(false);

  const [name, setName] = useState("");
  const [endDate, setEndDate] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [goalType, setGoalType] = useState<GoalType>("AMOUNT");
  const [goalValue, setGoalValue] = useState("0");
  const [deliveryType, setDeliveryType] = useState<DeliveryType>("BULK");

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch<{
      campaign?: EditableCampaign;
      today?: string;
      homeDeliveryAvailable?: boolean;
      error?: string;
    }>(`/v1/association/campaigns/${campaignId}`)
      .then(({ ok, data }) => {
        if (cancelled) return;
        if (!ok || !data.campaign) {
          setError(data?.error || t.loadFailed);
          return;
        }
        const c = data.campaign;
        setCampaign(c);
        setToday(data.today ?? "");
        setHomeDeliveryAvailable(Boolean(data.homeDeliveryAvailable));
        setName(c.name);
        setEndDate(c.endDate);
        setDeliveryDate(c.deliveryDate ?? "");
        setGoalType(c.goalType);
        setGoalValue(String(c.goalValue));
        setDeliveryType(c.deliveryType);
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
  }, [campaignId, t.loadFailed]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!campaignId || !campaign || saving) return;
    const goal = Number.parseInt(goalValue, 10);
    setSaving(true);
    try {
      const res = await apiFetch<{ changed?: string[]; error?: string }>(
        `/v1/association/campaigns/${campaignId}`,
        {
          method: "PATCH",
          body: {
            name: name.trim(),
            endDate,
            deliveryDate,
            goalType,
            goalValue: Number.isFinite(goal) ? goal : -1,
            deliveryType,
            locale,
          },
        }
      );
      if (!res.ok) {
        toast(res.data?.error || t.saveFailed, "error");
        return;
      }
      toast((res.data.changed ?? []).length > 0 ? t.saved : t.unchanged, "success");
      onSaved?.();
      onOpenChange(false);
    } catch {
      toast(t.saveFailed, "error");
    } finally {
      setSaving(false);
    }
  }

  // Ett leveranssätt som redan gäller visas även när hemleverans inte går
  // att välja för nya kampanjer, så att det inte byts av misstag.
  const homeOptions = homeDeliveryAvailable || (campaign && campaign.deliveryType !== "BULK");
  const editable = campaign?.editable ?? false;

  return (
    <Dialog open={campaignId !== null} onOpenChange={(open) => !saving && onOpenChange(open)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t.title}</DialogTitle>
          <DialogDescription>{t.desc}</DialogDescription>
        </DialogHeader>
        <form onSubmit={save}>
          <DialogBody className="space-y-4">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-brand-400" />
              </div>
            ) : error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : campaign && !editable ? (
              <p className="text-sm text-muted-foreground">{t.notEditable}</p>
            ) : campaign ? (
              <>
                <div>
                  <Label htmlFor="edit-campaign-name">{t.purpose}</Label>
                  <Input
                    id="edit-campaign-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.purposePlaceholder}
                    maxLength={255}
                    disabled={saving}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">{t.purposeHint}</p>
                </div>
                <div>
                  <Label htmlFor="edit-campaign-end">{t.endDate}</Label>
                  <Input
                    id="edit-campaign-end"
                    type="date"
                    value={endDate}
                    min={today && today > campaign.startDate ? today : campaign.startDate}
                    onChange={(e) => e.target.value && setEndDate(e.target.value)}
                    disabled={saving}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">{t.endDateHint}</p>
                </div>
                <div>
                  <Label htmlFor="edit-campaign-delivery-date">{t.deliveryDate}</Label>
                  <Input
                    id="edit-campaign-delivery-date"
                    type="date"
                    value={deliveryDate}
                    min={campaign.startDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    disabled={saving}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">{t.deliveryDateHint}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="edit-campaign-goal-type">{t.goal}</Label>
                    <select
                      id="edit-campaign-goal-type"
                      value={goalType}
                      onChange={(e) => setGoalType(e.target.value as GoalType)}
                      className={selectClass}
                      disabled={saving}
                    >
                      <option value="AMOUNT">{t.goalAmount}</option>
                      <option value="PACKAGES">{t.goalPackages}</option>
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="edit-campaign-goal" className="sm:invisible">
                      {goalType === "AMOUNT" ? t.goalAmount : t.goalPackages}
                    </Label>
                    <Input
                      id="edit-campaign-goal"
                      type="number"
                      min={0}
                      step={goalType === "AMOUNT" ? 1000 : 1}
                      value={goalValue}
                      onChange={(e) => setGoalValue(e.target.value)}
                      disabled={saving}
                    />
                  </div>
                  <p className="-mt-2 text-xs text-muted-foreground sm:col-span-2">{t.goalHint}</p>
                </div>
                <div>
                  <Label htmlFor="edit-campaign-delivery">{t.delivery}</Label>
                  <select
                    id="edit-campaign-delivery"
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value as DeliveryType)}
                    className={selectClass}
                    disabled={saving}
                  >
                    <option value="BULK">{t.deliveryBulk}</option>
                    {homeOptions ? (
                      <>
                        <option value="DIRECT">{t.deliveryDirect}</option>
                        <option value="BOTH">{t.deliveryBoth}</option>
                      </>
                    ) : null}
                  </select>
                  {!homeDeliveryAvailable ? (
                    <p className="mt-1 text-xs text-muted-foreground">{t.deliveryHomeUnavailable}</p>
                  ) : null}
                </div>
              </>
            ) : null}
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {t.cancel}
            </Button>
            {editable ? (
              <Button type="submit" disabled={saving || loading || !campaign}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t.save}
              </Button>
            ) : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
