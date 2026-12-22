"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { portalFetch } from "@/lib/portal-api";
import { LoadError } from "@/components/load-error";
import {
  Activity,
  Server,
  Database,
  Cpu,
  Zap,
  Shield,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { useLocale } from "@/i18n/locale-context";
import { portalPages } from "@/i18n/dictionaries/portal-pages";
import { tFill } from "@/i18n/format";

interface ServiceRow {
  name: string;
  status: string;
  uptime: string;
  latency: string;
  ok: boolean;
  icon: typeof Server;
}

interface AiUsageRow {
  tokensToday: string | null;
  tokensMonth: string | null;
  sessions: string | null;
  avgResponseTime: string | null;
  model: string;
}

interface RateLimitRow {
  endpoint: string;
  limit: string;
  current: string | null;
  ok: boolean;
}

interface RecentEventRow {
  text: string;
  time: string;
  type: string;
}

/** Namnet API:t använder för raden om chattens OpenAI-nyckel. */
const CHAT_SERVICE = "AI / Open Claw";

const SERVICE_ICON_MAP: Record<string, typeof Server> = {
  "API (Hono)": Server,
  PostgreSQL: Database,
  Redis: Database,
  [CHAT_SERVICE]: Cpu,
};

/**
 * Bara de här raderna bygger på ett riktigt anrop med mätt svarstid. Övriga
 * rader säger bara om tjänsten är konfigurerad. De visas därför aldrig som
 * grön "Operativ" med en svarstid som ingen har mätt.
 */
const MEASURED_SERVICES = new Set(["PostgreSQL", "Redis"]);
/** API:t svarade, annars hade sidan inget att visa. Svarstiden mäts inte. */
const REACHED_SERVICE = "API (Hono)";

export default function SystemPage() {
  const { locale } = useLocale();
  const t = portalPages.system[locale];

  const [services, setServices] = useState<ServiceRow[]>([]);
  const [aiUsage, setAiUsage] = useState<AiUsageRow | null>(null);
  const [rateLimits, setRateLimits] = useState<RateLimitRow[]>([]);
  const [recentEvents, setRecentEvents] = useState<RecentEventRow[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    portalFetch<{
      services?: Array<Omit<ServiceRow, "icon">>;
      aiUsage?: AiUsageRow;
      rateLimits?: RateLimitRow[];
      recentEvents?: RecentEventRow[] | null;
    }>("/system")
      .then((data) => {
        setServices(
          (data.services ?? []).map((s) => ({
            ...s,
            icon: SERVICE_ICON_MAP[s.name] || Server,
          }))
        );
        setAiUsage(data.aiUsage ?? null);
        setRateLimits(data.rateLimits ?? []);
        setRecentEvents(data.recentEvents ?? null);
      })
      .catch(() => {
        setError(t.loadError);
      })
      .finally(() => setLoading(false));
  }, [t.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  // Rutor och fält utan mätvärden visas inte: streck ser ut som fel.
  const showAiUsage = Boolean(
    aiUsage?.tokensToday || aiUsage?.tokensMonth || aiUsage?.sessions || aiUsage?.avgResponseTime
  );
  const showRateLimits = rateLimits.some((r) => r.current !== null);

  return (
    <div className="page-enter space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t.subtitle}</p>
      </div>

      {error && <LoadError message={error} onRetry={load} inline />}

      {services.length > 0 ? (
        <div className="space-y-3">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((s) => {
              const measured = MEASURED_SERVICES.has(s.name);
              const checked = measured || s.name === REACHED_SERVICE;
              return (
                <Card key={s.name}>
                  <CardContent className="p-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div
                          className={`h-2.5 w-2.5 rounded-full ${
                            !s.ok
                              ? "bg-destructive"
                              : checked
                                ? "bg-success"
                                : "bg-muted-foreground/40"
                          }`}
                        />
                        <span className="text-sm font-medium">
                          {s.name === CHAT_SERVICE ? t.chatService : s.name}
                        </span>
                      </div>
                      <s.icon className="h-4 w-4 text-muted-foreground" />
                    </div>
                    {measured && (
                      <div className="mt-3">
                        <p className="text-[10px] uppercase text-muted-foreground">{t.latency}</p>
                        <p className="text-sm font-semibold">{s.latency}</p>
                      </div>
                    )}
                    {checked ? (
                      <Badge
                        variant={s.ok ? "success" : "destructive"}
                        className="mt-3 text-[10px]"
                      >
                        {s.status}
                      </Badge>
                    ) : (
                      <Badge
                        variant={s.ok ? "outline" : "destructive"}
                        className="mt-3 text-[10px]"
                      >
                        {s.ok ? t.configured : t.notConfigured}
                      </Badge>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">{t.statusLegend}</p>
        </div>
      ) : (
        <Card>
          <CardContent className="p-5 text-sm text-muted-foreground">
            {loading ? t.loading : t.unavailable}
          </CardContent>
        </Card>
      )}

      {(showAiUsage || showRateLimits) && (
      <div className="grid gap-6 lg:grid-cols-2">
        {showAiUsage && (
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-brand-500" />
              <h2 className="font-semibold">{t.aiUsage}</h2>
            </div>
            <Separator className="my-4" />
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-brand-50/50 p-3">
                <p className="text-xs text-muted-foreground">{t.tokensToday}</p>
                <p className="mt-1 text-lg font-bold">{aiUsage?.tokensToday ?? "—"}</p>
              </div>
              <div className="rounded-xl bg-brand-50/50 p-3">
                <p className="text-xs text-muted-foreground">{t.tokensMonth}</p>
                <p className="mt-1 text-lg font-bold">{aiUsage?.tokensMonth ?? "—"}</p>
              </div>
              <div className="rounded-xl bg-brand-50/50 p-3">
                <p className="text-xs text-muted-foreground">{t.sessionsToday}</p>
                <p className="mt-1 text-lg font-bold">{aiUsage?.sessions ?? "—"}</p>
              </div>
              <div className="rounded-xl bg-brand-50/50 p-3">
                <p className="text-xs text-muted-foreground">{t.avgResponse}</p>
                <p className="mt-1 text-lg font-bold">{aiUsage?.avgResponseTime ?? "—"}</p>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
              <Cpu className="h-3 w-3" />
              {tFill(t.model, { model: aiUsage?.model ?? "—" })}
            </div>
            {!aiUsage?.tokensToday && !loading && (
              <p className="mt-3 text-xs text-muted-foreground/80">
                {t.tokenNote}
              </p>
            )}
          </CardContent>
        </Card>
        )}

        {showRateLimits && (
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-brand-400" />
              <h2 className="font-semibold">{t.rateLimits}</h2>
            </div>
            <Separator className="my-4" />
            <div className="space-y-3">
              {rateLimits.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  {t.noRateLimits}
                </p>
              )}
              {rateLimits.map((r) => {
                const currentNum = r.current ? parseInt(r.current) : null;
                const limitNum = parseInt(r.limit);
                const pct =
                  currentNum !== null && Number.isFinite(currentNum) && limitNum > 0
                    ? Math.round((currentNum / limitNum) * 100)
                    : null;
                return (
                  <div key={r.endpoint}>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs">{r.endpoint}</span>
                      <span className="text-xs text-muted-foreground">
                        {r.current ?? "—"} / {r.limit}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-brand-100">
                      {pct !== null && (
                        <div
                          className={`h-1.5 rounded-full transition-all ${pct > 80 ? "bg-destructive" : pct > 50 ? "bg-brand-500" : "bg-success"}`}
                          style={{ width: `${pct}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        )}
      </div>
      )}

      <Card>
        <CardContent className="p-5">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-semibold">{t.recentEvents}</h2>
          </div>
          <div className="mt-4 space-y-3">
            {(recentEvents?.length ?? 0) === 0 ? (
              <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                {t.eventsEmpty}
              </p>
            ) : (
              recentEvents!.map((e, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between border-b border-border/50 pb-3 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    {e.type === "warning" ? (
                      <AlertTriangle className="h-4 w-4 text-brand-500" />
                    ) : (
                      <Activity className="h-4 w-4 text-brand-400" />
                    )}
                    <span className="text-sm">{e.text}</span>
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {e.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
