"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  computeCalculator,
  CALCULATOR_DEFAULTS,
  LOCKED_MARGIN_PERCENT,
  type CalculatorInputs,
  type CalculatorResult,
} from "@roots/contracts";
import { Card, CardContent } from "@/components/ui/card";
import { GoalGauge } from "@/components/charts";
import { cn } from "@/lib/utils";
import { Download, ImageDown, Lock } from "lucide-react";
import { formatKr, formatPercent } from "@/lib/format";
import { downloadCalculatorPdf } from "@/lib/calculator-pdf";
import { useLocale } from "@/i18n/locale-context";
import { marketingUi } from "@/i18n/dictionaries/marketing-ui";
import { tFill } from "@/i18n/format";
import { demo } from "@/i18n/dictionaries/demo";
import { absoluteLocaleUrl } from "@/i18n/paths";
import { ShareActions } from "@/components/share-actions";
import { getPublicSiteUrl } from "@/lib/site-url";
import { rememberCalc } from "@/lib/visitor-memory";

const MEMBER_PRESETS = [20, 50, 100, 200, 300, 500] as const;
const AVG_PRESETS = [1000, 1500, 2000, 2500, 3000, 4000] as const;

function krLabel(kr: number, locale: string, suffix: string): string {
  const tag = locale === "en" ? "en-GB" : "sv-SE";
  const amount = Math.round(kr).toLocaleString(tag);
  return locale === "en" ? `${suffix} ${amount}` : `${amount} ${suffix}`;
}

interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  hint?: string;
  locale: string;
  onChange: (v: number) => void;
}

function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  hint,
  locale,
  onChange,
}: SliderFieldProps) {
  function clamp(v: number) {
    if (Number.isNaN(v)) return min;
    const snapped = step > 1 ? Math.round(v / step) * step : v;
    return Math.min(max, Math.max(min, snapped));
  }
  const numberLocale = locale === "en" ? "en-GB" : "sv-SE";
  const inputId = useId();
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={inputId}
            type="number"
            inputMode="numeric"
            value={value}
            min={min}
            max={max}
            step={step}
            onChange={(e) => onChange(clamp(Number(e.target.value)))}
            className="w-28 rounded-lg border border-border bg-background px-3 py-2 text-right text-base font-semibold tabular-nums text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40"
          />
          {suffix && (
            <span className="text-sm text-muted-foreground">{suffix}</span>
          )}
        </div>
      </div>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(clamp(Number(e.target.value)))}
        className="h-2.5 w-full cursor-pointer appearance-none rounded-full bg-brand-100 accent-[#6D614D]"
        aria-label={label}
      />
      <div className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
        <span>
          {suffix
            ? krLabel(min, locale, suffix)
            : min.toLocaleString(numberLocale)}
        </span>
        <span>
          {suffix
            ? krLabel(max, locale, suffix)
            : max.toLocaleString(numberLocale)}
        </span>
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function PresetRow({
  label,
  values,
  format,
  active,
  onPick,
}: {
  label: string;
  values: readonly number[];
  format: (v: number) => string;
  active: number;
  onPick: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => {
          const selected = active === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => onPick(v)}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm tabular-nums transition-colors",
                selected
                  ? "bg-brand-700 text-white"
                  : "bg-brand-50 text-brand-800 hover:bg-brand-100"
              )}
            >
              {format(v)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface RevenueCalculatorProps {
  defaultInputs?: Partial<CalculatorInputs>;
  products?: { name: string; priceOre: number }[];
  onChange?: (inputs: CalculatorInputs, result: CalculatorResult) => void;
  className?: string;
  /** Föreningens namn i PDF-rubriken. */
  associationName?: string;
  /** Förifyllt namn i namnfältet, t.ex. från en delad länk. */
  initialClubName?: string;
  /** Visa "Skicka till lagets föräldragrupp" och spara resultatet lokalt. */
  shareable?: boolean;
}

export function RevenueCalculator({
  defaultInputs,
  onChange,
  className,
  associationName,
  initialClubName,
  shareable = false,
}: RevenueCalculatorProps) {
  const { locale } = useLocale();
  const t = marketingUi[locale].calculator;
  const [inputs, setInputs] = useState<CalculatorInputs>(() => {
    const merged: CalculatorInputs = {
      ...CALCULATOR_DEFAULTS,
      ...defaultInputs,
      marginPercent: LOCKED_MARGIN_PERCENT,
    };
    return {
      ...merged,
      sellers: Math.min(1000, Math.max(1, Math.round(merged.sellers || 50))),
      avgPerSellerKr: Math.min(5_000, Math.max(0, merged.avgPerSellerKr || 1500)),
    };
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showGoal, setShowGoal] = useState(Boolean(inputs.goalKr));
  const [ordersPerSeller, setOrdersPerSeller] = useState(3);
  const [avgOrderKr, setAvgOrderKr] = useState(500);
  const [pdfClubName, setPdfClubName] = useState(initialClubName ?? "");
  const [touched, setTouched] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const knownClubName = associationName?.trim() ?? "";
  const clubForShare = (knownClubName || pdfClubName).trim();
  const share = demo[locale];

  const result = useMemo(() => computeCalculator(inputs), [inputs]);
  const money = (kr: number) => krLabel(kr, locale, t.currencySuffix);
  const packagesApprox = Math.max(
    0,
    Math.round(inputs.avgPerSellerKr / 399)
  );

  useEffect(() => {
    onChange?.(inputs, result);
  }, [inputs, result, onChange]);

  useEffect(() => {
    if (!shareable) return;
    const p = new URLSearchParams({
      saljare: String(inputs.sellers),
      snitt: String(inputs.avgPerSellerKr),
    });
    if (inputs.goalKr) p.set("mal", String(inputs.goalKr));
    if (clubForShare) p.set("forening", clubForShare);
    setShareUrl(
      absoluteLocaleUrl(getPublicSiteUrl(), `/sa-fungerar-det?${p.toString()}#rakna`, locale)
    );
  }, [shareable, inputs.sellers, inputs.avgPerSellerKr, inputs.goalKr, clubForShare, locale]);

  useEffect(() => {
    if (!shareable || !touched) return;
    const id = window.setTimeout(() => rememberCalc(result.earningsKr, clubForShare), 600);
    return () => window.clearTimeout(id);
  }, [shareable, touched, result.earningsKr, clubForShare]);

  const imageQuery = new URLSearchParams({
    belopp: String(Math.round(result.earningsKr)),
    locale,
    ladda: "1",
  });
  if (clubForShare) imageQuery.set("forening", clubForShare);

  function set<K extends keyof CalculatorInputs>(
    key: K,
    value: CalculatorInputs[K]
  ) {
    setTouched(true);
    setInputs((prev) => ({ ...prev, [key]: value }));
  }

  function applyAdvanced(orders: number, avg: number) {
    setOrdersPerSeller(orders);
    setAvgOrderKr(avg);
    set("avgPerSellerKr", Math.min(5_000, Math.round(orders * avg)));
  }

  return (
    <div className={cn("grid gap-6 lg:grid-cols-5", className)}>
      <Card className="border-brand-100 lg:col-span-2">
        <CardContent className="space-y-7 p-6 sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700">
              {t.yourNumbers}
            </p>
          </div>

          <div className="space-y-4">
            <SliderField
              label={t.sellers}
              value={inputs.sellers}
              min={1}
              max={1000}
              step={1}
              locale={locale}
              onChange={(v) => set("sellers", v)}
              hint={t.sellersHint}
            />
            <PresetRow
              label={t.quickPick}
              values={MEMBER_PRESETS}
              format={(v) => String(v)}
              active={inputs.sellers}
              onPick={(v) => set("sellers", v)}
            />
          </div>

          {!showAdvanced ? (
            <div className="space-y-4">
              <SliderField
                label={t.avgPerSeller}
                value={inputs.avgPerSellerKr}
                min={0}
                max={5000}
                step={50}
                locale={locale}
                suffix={t.currencySuffix}
                onChange={(v) => set("avgPerSellerKr", v)}
                hint={tFill(t.packsApproxDefault, { n: String(packagesApprox) })}
              />
              <PresetRow
                label={t.quickPick}
                values={AVG_PRESETS}
                format={money}
                active={inputs.avgPerSellerKr}
                onPick={(v) => set("avgPerSellerKr", v)}
              />
            </div>
          ) : (
            <div className="space-y-6 rounded-xl border border-dashed border-brand-200 bg-brand-50/30 p-4">
              <SliderField
                label={t.ordersPerSeller}
                value={ordersPerSeller}
                min={1}
                max={50}
                locale={locale}
                onChange={(v) => applyAdvanced(v, avgOrderKr)}
              />
              <SliderField
                label={t.avgOrder}
                value={avgOrderKr}
                min={0}
                max={5000}
                step={50}
                locale={locale}
                suffix={t.currencySuffix}
                onChange={(v) => applyAdvanced(ordersPerSeller, v)}
              />
              <p className="text-xs text-muted-foreground">
                = {money(inputs.avgPerSellerKr)} {t.perSeller}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
          >
            {showAdvanced ? t.simpleMode : t.advancedMode}
          </button>

          <div className="rounded-xl bg-brand-50/60 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium text-foreground">
                {t.marginLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-700 px-3 py-1 text-sm font-semibold tabular-nums text-white">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatPercent(LOCKED_MARGIN_PERCENT, locale)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {t.marginBody.replace("{pct}", String(LOCKED_MARGIN_PERCENT))}
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => setShowGoal((v) => !v)}
              className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
            >
              {showGoal ? t.hideGoal : t.addGoal}
            </button>
            {showGoal && (
              <div className="mt-4">
                <SliderField
                  label={t.goal}
                  value={inputs.goalKr ?? 0}
                  min={0}
                  max={500000}
                  step={5000}
                  locale={locale}
                  suffix={t.currencySuffix}
                  onChange={(v) => set("goalKr", v)}
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4 lg:col-span-3">
        <Card className="overflow-hidden border-0 bg-[linear-gradient(160deg,#F7F3EA_0%,#EFE8DD_55%,#DDD2C6_100%)] text-[#5E5341] shadow-sm">
          <CardContent className="p-6 sm:p-8">
            <p className="text-sm font-medium text-[#7F715B]">
              {t.profit}
            </p>
            <p className="mt-2 text-5xl font-bold tabular-nums tracking-tight sm:text-6xl">
              {money(result.earningsKr)}
            </p>
            <p className="mt-3 text-sm text-[#7F715B]">
              {t.ofGross.replace("{gross}", money(result.grossKr))} ·{" "}
              {formatPercent(result.marginPercent, locale)}
            </p>
            {!knownClubName && (
              <div className="mt-6 max-w-sm space-y-1.5">
                <label
                  htmlFor="pdf-club-name"
                  className="text-xs font-medium text-[#7F715B]"
                >
                  {t.pdfClubLabel}
                </label>
                <input
                  id="pdf-club-name"
                  type="text"
                  value={pdfClubName}
                  maxLength={80}
                  autoComplete="organization"
                  placeholder={t.pdfClubPlaceholder}
                  onChange={(e) => {
                    setTouched(true);
                    setPdfClubName(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#D5CABF] bg-white/70 px-3 py-2 text-sm text-[#5E5341] placeholder:text-[#8B7E69] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6D614D]/40"
                />
              </div>
            )}
            <button
              type="button"
              onClick={() =>
                void downloadCalculatorPdf({
                  inputs,
                  result,
                  locale,
                  associationName: knownClubName || pdfClubName,
                })
              }
              className={cn(
                knownClubName ? "mt-6" : "mt-3",
                "inline-flex items-center gap-2 rounded-full bg-[#6D614D] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5E5341]"
              )}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {t.downloadPdf}
            </button>
            {shareable && (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#D5CABF]/70 pt-5">
                <ShareActions
                  url={shareUrl}
                  text={tFill(clubForShare ? share.calcShareText : share.calcShareTextNoClub, {
                    club: clubForShare,
                    amount: money(result.earningsKr),
                  })}
                  subject={share.calcShareSubject}
                  label={share.calcShareButton}
                  labels={share}
                  disabled={!shareUrl}
                  buttonClassName="bg-[#3F372B] hover:bg-[#2B2620]"
                  placement="top"
                />
                <a
                  href={`/og/kalkyl?${imageQuery.toString()}`}
                  download="roots-kalkyl.png"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5E5341] underline-offset-4 hover:underline"
                >
                  <ImageDown className="h-4 w-4" aria-hidden="true" />
                  {share.calcDownloadImage}
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="border-brand-100">
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">{t.perSellerLabel}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-brand-800">
                {money(result.earningsPerSellerKr)}
              </p>
            </CardContent>
          </Card>
          <Card className="border-brand-100">
            <CardContent className="p-5">
              <p className="text-sm text-muted-foreground">{t.totalSales}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-brand-800">
                {money(result.grossKr)}
              </p>
            </CardContent>
          </Card>
          <Card className="flex items-center justify-center border-brand-100">
            <CardContent className="flex items-center justify-center p-3">
              {result.goalKr ? (
                <GoalGauge
                  currentOre={result.earningsKr * 100}
                  goalOre={result.goalKr * 100}
                  format={formatKr}
                  size={170}
                />
              ) : (
                <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                  {t.setGoal}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <p className="text-xs text-muted-foreground">{t.disclaimer}</p>
      </div>
    </div>
  );
}
