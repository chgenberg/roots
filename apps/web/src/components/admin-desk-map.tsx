"use client";

import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import {
  DESK_FLOW_STEPS,
  DESK_ROLES,
  type DeskRoleKey,
} from "@/lib/orchestrator/desk-map";
import { useLocale } from "@/i18n/locale-context";
import { agentDesks } from "@/i18n/dictionaries/agent-desks";
import { deskMap } from "@/i18n/dictionaries/desk-map";

const STEP_MS = 1700;

export function AdminDeskMap() {
  const { locale } = useLocale();
  const t = agentDesks[locale];
  const map = deskMap[locale];
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [picked, setPicked] = useState<DeskRoleKey | null>(null);

  const current = DESK_FLOW_STEPS[step] ?? DESK_FLOW_STEPS[0];

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setStep((prev) => (prev + 1) % DESK_FLOW_STEPS.length);
    }, STEP_MS);
    return () => window.clearInterval(id);
  }, [playing]);

  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-background">
      <div className="flex flex-col gap-4 px-5 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">
              {t.explainer}
            </p>
            <h2 className="mt-2 text-2xl font-semibold leading-tight sm:text-3xl">
              {t.explainerTitle}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              {t.explainerIntro}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm"
          >
            {playing ? (
              <Pause className="size-4" />
            ) : (
              <Play className="size-4" />
            )}
            {playing ? t.pause : t.play}
          </button>
        </div>

        <ol className="flex flex-wrap gap-2">
          {DESK_FLOW_STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  setStep(i);
                  setPicked(null);
                  setPlaying(false);
                }}
                className={`rounded-full px-3 py-1.5 text-[13px] ${
                  i === step
                    ? "bg-brand-700 text-white"
                    : "border border-border text-muted-foreground"
                }`}
              >
                {map.steps[s.id].title}
              </button>
            </li>
          ))}
        </ol>

        <p className="text-sm text-muted-foreground">{map.steps[current.id].note}</p>

        <div className="grid gap-3 sm:grid-cols-5">
          {DESK_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              onClick={() =>
                setPicked((prev) => (prev === role ? null : role))
              }
              className={`rounded-2xl border px-3 py-3 text-left ${
                current.hot === "desks" || picked === role
                  ? "border-brand-700 bg-brand-50"
                  : "border-border"
              }`}
            >
              <p className="text-sm font-medium">{map.roles[role].name}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">
                {picked === role ? map.roles[role].does : map.roles[role].watches}
              </p>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-4 text-[12px] text-muted-foreground">
          <p>
            {t.events}{" "}
            {Object.values(map.siteEvents).join(" · ")}
          </p>
          <p>
            {t.does}{" "}
            {Object.values(map.deskActions).join(" · ")}
          </p>
        </div>
      </div>
    </div>
  );
}
