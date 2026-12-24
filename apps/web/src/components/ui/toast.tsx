"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";
import { errors } from "@/i18n/dictionaries/errors";
import { useLocale } from "@/i18n/locale-context";

type ToastVariant = "default" | "success" | "error";

interface Toast {
  id: string;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  toast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const { locale } = useLocale();
  const closeLabel = errors[locale].closeToast;
  const [toasts, setToasts] = useState<Toast[]>([]);

  // P3.68 (audit 2026-05-26): tidigare auto-dismissade vi ALLA toasts
  // efter 3s, även error-varianten. Det gjorde att validation-fel
  // försvann innan användaren hann läsa/agera. Vi differentierar nu:
  // success/default kvar på 4s, error på 7s. Ett längre besked får också 7s.
  const toast = useCallback((message: string, variant: ToastVariant = "default") => {
    const id = crypto.randomUUID();
    // Ett lyckat besked ersätter tidigare fel. Annars står "fel lösenord" kvar
    // bredvid "lösenordet är bytt".
    setToasts((prev) => [
      ...(variant === "success" ? prev.filter((t) => t.variant !== "error") : prev),
      { id, message, variant },
    ]);
    const ttl = variant === "error" || message.length > 60 ? 7000 : 4000;
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, ttl);
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 top-4 z-[100] flex flex-col items-end gap-2 sm:left-auto sm:right-4 sm:max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.variant === "error" ? "alert" : "status"}
            aria-live={t.variant === "error" ? "assertive" : "polite"}
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-[var(--shadow-elevated)] animate-slide-down",
              t.variant === "success" && "border-brand-200 bg-brand-50 text-brand-800",
              t.variant === "error" && "border-destructive/20 bg-[color-mix(in_srgb,var(--color-destructive)_5%,var(--color-background))] text-destructive",
              t.variant === "default" && "border-border bg-background text-foreground",
            )}
          >
            <span className="min-w-0 flex-1 break-words">{t.message}</span>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label={closeLabel}
              className="shrink-0 rounded-md p-0.5 opacity-60 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}
