"use client";

import { useRouter } from "next/navigation";
import { LogOut, Plus } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { RootsLogo } from "@/components/brand";
import { apiFetch } from "@/lib/api";
import { broadcastLogout } from "@/lib/use-cross-tab-logout";
import { useLocale } from "@/i18n/locale-context";
import { feedback } from "@/i18n/dictionaries/feedback";
import { REVIEWER_HOME } from "@roots/contracts";

export function ReviewerShell({
  name,
  onNewChat,
  children,
}: {
  name: string;
  onNewChat?: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { href, locale } = useLocale();
  const t = feedback[locale];

  async function logout() {
    await apiFetch("/v1/auth/logout", { method: "POST" });
    broadcastLogout();
    router.replace(href("/login"));
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh flex-col bg-brand-50/40">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-brand-50/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <a href={href(REVIEWER_HOME)} className="inline-flex items-center">
            <RootsLogo variant="auto" className="h-[22px] w-auto" />
          </a>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            {onNewChat && (
              <button
                type="button"
                onClick={onNewChat}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              >
                <Plus className="h-4 w-4" />
                {t.newChat}
              </button>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
              aria-label={t.logOut}
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">{name.split(" ")[0] || t.logOut}</span>
            </button>
          </div>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
