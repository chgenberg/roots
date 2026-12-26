"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  broadcastLogout,
  useCrossTabLogout,
} from "@/lib/use-cross-tab-logout";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useIsDesktop } from "@/lib/use-media-query";
import { useDocumentTitle, titleFromNav } from "@/lib/use-document-title";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Users,
  MessageCircle,
  Target,
  Building2,
  FileText,
  Activity,
  ShieldCheck,
  ShieldAlert,
  HelpCircle,
  Calculator,
  Radio,
  PackageCheck,
  Send,
  Inbox,
  Network,
  ListChecks,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  PortalUserProvider,
  type PortalUser,
} from "@/lib/portal-context";
import { getBrowserApiBase } from "@/lib/api-base";
import { apiFetch, rootsFetch } from "@/lib/api";
import { LoadError } from "@/components/load-error";
import NotificationBell from "@/components/notification-bell";
import { MfaSection } from "@/components/mfa-section";
import { Card, CardContent } from "@/components/ui/card";
import { RootsLogo } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LocaleLink } from "@/components/locale-link";
import { useLocale } from "@/i18n/locale-context";
import { appCommon } from "@/i18n/dictionaries/app-common";
import { portal as portalDict } from "@/i18n/dictionaries/portal";
import { stripLocalePrefix } from "@/i18n/paths";
import type { Locale } from "@/i18n/config";

const API_URL = getBrowserApiBase();

type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
};

function buildClubNav(t: (typeof portalDict)[Locale]): NavItem[] {
  return [
    { href: "/portal", label: t.navOverview, icon: LayoutDashboard },
    // "Beställningar", inte "Beställ": sidan visar bara tidigare beställningar.
    { href: "/portal/bestallningar", label: t.navOrders, icon: ShoppingCart },
    { href: "/portal/fakturor", label: t.navInvoices, icon: FileText },
    { href: "/portal/medlemmar", label: t.navMembers, icon: Users },
    { href: "/portal/produkter", label: t.navProducts, icon: Package },
    { href: "/portal/ai", label: t.navAi, icon: MessageCircle },
    { href: "/portal/installningar", label: t.navSettings, icon: Settings },
  ];
}

function buildSalesNav(t: (typeof portalDict)[Locale]): NavItem[] {
  return [
    { href: "/portal", label: t.navOverview, icon: LayoutDashboard },
    { href: "/portal/pipeline", label: t.navPipeline, icon: Target },
    { href: "/portal/klubbar", label: t.navClubs, icon: Building2 },
    { href: "/portal/lead-mejl", label: t.navLeadMail, icon: Send },
    { href: "/portal/offerter", label: t.navQuotes, icon: FileText },
    { href: "/portal/raknesnurra", label: t.navCalculator, icon: Calculator },
    { href: "/portal/statistik", label: t.navStats, icon: BarChart3 },
    { href: "/portal/ai", label: t.navAi, icon: MessageCircle },
    { href: "/portal/installningar", label: t.navSettings, icon: Settings },
  ];
}

type NavSections = { main: NavItem[]; more: NavItem[] };

/**
 * Intern admin startar på Idag och har det dagliga arbetet i huvudmenyn.
 * Resten ligger under "Mer" så att sidorna fortfarande nås.
 */
function buildAdminNav(t: (typeof portalDict)[Locale]): NavSections {
  return {
    main: [
      { href: "/portal", label: t.navToday, icon: ListChecks },
      { href: "/portal/kundordrar", label: t.navCustomerOrders, icon: PackageCheck },
      { href: "/portal/utbetalningar", label: t.navPayouts, icon: FileText },
      { href: "/portal/granskning", label: t.navReview, icon: ShieldAlert },
      { href: "/portal/klubbar", label: t.navAssociations, icon: Building2 },
      { href: "/portal/lead-mejl", label: t.navLeadMail, icon: Send },
      { href: "/portal/statistik", label: t.navStats, icon: BarChart3 },
      { href: "/portal/agenten", label: t.navAgenten, icon: Network },
      { href: "/portal/installningar", label: t.navSettings, icon: Settings },
    ],
    more: [
      { href: "/portal/feedback", label: t.navFeedback, icon: Inbox },
      { href: "/portal/saljare", label: t.navSellers, icon: Users },
      { href: "/portal/trafik", label: t.navTraffic, icon: Radio },
      { href: "/portal/system", label: t.navSystem, icon: Activity },
      { href: "/portal/audit-log", label: t.navAuditLog, icon: ShieldCheck },
      { href: "/portal/ai", label: t.navAi, icon: MessageCircle },
    ],
  };
}

/**
 * När rollen kräver tvåfaktor men ingen app är registrerad svarar API:et 403
 * på i princip allt. Portalen visar då bara påslagningen, vilken sida man än
 * öppnar, tills tvåfaktor är på och reservkoderna är sparade.
 */
function MfaEnrollmentGate({ onDone }: { onDone: () => void }) {
  const { locale } = useLocale();
  const t = portalDict[locale];
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">{t.mfaTitle}</h1>
      <Card>
        <CardContent className="p-6">
          <MfaSection onDone={onDone} />
        </CardContent>
      </Card>
    </div>
  );
}

function getNavSections(role: string, t: (typeof portalDict)[Locale]): NavSections {
  if (role === "CLUB_ADMIN" || role === "CLUB_MEMBER") return { main: buildClubNav(t), more: [] };
  if (role === "SALES_REP") {
    // Säljarens siffror ligger på Pipeline. /portal/statistik bygger på
    // orderintäkter som en säljare inte äger — API:et svarar 403 för rollen,
    // så länken ledde till en sida som aldrig kunde fyllas med data.
    return {
      main: buildSalesNav(t).filter((i) => i.href !== "/portal/statistik"),
      more: [],
    };
  }
  if (role === "SALES_ADMIN") {
    const main = buildSalesNav(t);
    // Säljarnas resultat, direkt efter Lead-mejl.
    main.splice(4, 0, { href: "/portal/saljare", label: t.navSellers, icon: Users });
    return { main, more: [] };
  }
  return buildAdminNav(t);
}

const NO_NAV: NavSections = { main: [], more: [] };

function getRoleLabel(role: string, t: (typeof portalDict)[Locale]) {
  if (role === "CLUB_ADMIN" || role === "CLUB_MEMBER") return t.roleClub;
  if (role === "SALES_REP") return t.roleSeller;
  if (role === "SALES_ADMIN") return t.roleSalesAdmin;
  return t.roleAdmin;
}

function NavLink({
  item,
  active,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <LocaleLink
      href={item.href}
      onClick={onNavigate}
      className={cn(
        "flex items-center gap-3 rounded-lg border-l-2 py-2 pl-3 pr-3 text-sm transition-colors",
        active
          ? "border-inverse-surface bg-brand-50 font-medium text-foreground"
          : "border-transparent text-muted-foreground hover:bg-brand-50/50 hover:text-foreground"
      )}
    >
      <item.icon className="h-4 w-4" />
      {item.label}
    </LocaleLink>
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { locale, href } = useLocale();
  const t = portalDict[locale];
  const c = appCommon[locale];
  const [user, setUser] = useState<PortalUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const isDesktop = useIsDesktop();
  const sidebarRef = useFocusTrap(sidebarOpen && !isDesktop, closeSidebar);
  const barePath = stripLocalePrefix(pathname || "/");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    rootsFetch(`${API_URL}/v1/auth/me`, {
      signal: controller.signal,
    })
      .then((r) => {
        if (r.status >= 500) throw new Error("unavailable");
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (!data.user) {
          router.replace(href("/login"));
        } else {
          setUser(data.user);
        }
      })
      .catch((err) => {
        if (cancelled || (err as Error)?.name === "AbortError") return;
        // Ett avbrott är ingen utloggning.
        setUnavailable(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [router, href]);

  async function handleLogout() {
    await apiFetch("/v1/auth/logout", { method: "POST" });
    broadcastLogout();
    router.replace(href("/login"));
  }

  const onCrossTabLogout = useCallback(() => {
    setUser(null);
    router.replace(href("/login"));
  }, [router, href]);
  useCrossTabLogout(onCrossTabLogout);

  const nav = useMemo(
    () => (user ? getNavSections(user.role, t) : NO_NAV),
    [user, t]
  );
  const navItems = useMemo(() => [...nav.main, ...nav.more], [nav]);
  const isActive = (item: NavItem) =>
    item.href === "/portal" ? barePath === "/portal" : barePath.startsWith(item.href);
  // "Mer" står öppen när sidan man är på ligger där, tills man själv fäller ihop den.
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const showMore = moreOpen ?? nav.more.some(isActive);
  // Intern admin når sidor som bara står i klubbens och säljarnas menyer
  // (pipeline, medlemmar, fakturor …). Utan deras rubriker föll titeln på
  // "/portal" och alla de sidorna hette "Idag".
  const titleItems = useMemo(
    () => [
      ...navItems,
      ...buildClubNav(t),
      ...buildSalesNav(t),
      { href: "/portal/intakter", label: t.navRevenue },
    ],
    [navItems, t]
  );
  const pageTitle = titleFromNav(pathname || "/", titleItems, "Portal");
  useDocumentTitle(pageTitle);

  // Internadmin når allt. Övriga roller stannar i sin egen meny — en inklistrad
  // länk till en intern sida ska leda hem, inte till en halvtom vy med 403.
  const offMenu =
    !!user &&
    user.role !== "INTERNAL_ADMIN" &&
    !navItems.some(
      (item) =>
        barePath === item.href ||
        (item.href !== "/portal" && barePath.startsWith(`${item.href}/`))
    );
  useEffect(() => {
    if (offMenu) router.replace(href("/portal"));
  }, [offMenu, router, href]);

  if (loading || offMenu) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-brand-50/30">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand-200 border-t-inverse-surface" />
      </div>
    );
  }

  if (!user) {
    return unavailable ? <LoadError message={c.serviceUnavailable} /> : null;
  }

  const roleLabel = getRoleLabel(user.role, t);

  return (
    <PortalUserProvider user={user}>
      <div className="flex min-h-screen bg-brand-50/30">
        {sidebarOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[2px] lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside
          id="portal-sidebar"
          ref={sidebarRef as React.RefObject<HTMLElement>}
          inert={!sidebarOpen && !isDesktop}
          className={cn(
            "fixed inset-y-0 left-0 z-50 flex w-72 flex-col lg:w-64 border-r border-border bg-background transition-transform duration-200 lg:static lg:translate-x-0",
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="flex h-16 items-center gap-2 border-b border-border px-3 lg:px-4">
            <LocaleLink
              href="/"
              aria-label={c.homeAria}
              className="inline-flex items-center transition-opacity duration-200 hover:opacity-70"
            >
              <RootsLogo variant="auto" className="h-7 w-[70px]" />
            </LocaleLink>
            <div className="ml-auto flex items-center gap-1">
              <LocaleLink
                href="/hjalp"
                aria-label={c.help}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-brand-50 hover:text-foreground"
              >
                <HelpCircle className="h-4 w-4" />
              </LocaleLink>
              <LanguageSwitcher />
              {/* Tills tvåfaktor är på svarar API:et 403 på notiserna. */}
              {!user.mfaEnrollmentRequired && <NotificationBell />}
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1 text-muted-foreground hover:text-foreground lg:hidden"
                aria-label={c.closeMenu}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 px-3 py-4" aria-label={c.mainMenu}>
            {nav.main.map((item) => (
              <NavLink
                key={item.href}
                item={item}
                active={isActive(item)}
                onNavigate={closeSidebar}
              />
            ))}
            {nav.more.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setMoreOpen(!showMore)}
                  aria-expanded={showMore}
                  aria-controls="portal-nav-more"
                  className="mt-2 flex w-full items-center gap-3 rounded-lg border-l-2 border-transparent py-2 pl-3 pr-3 text-sm text-muted-foreground transition-colors hover:bg-brand-50/50 hover:text-foreground"
                >
                  <ChevronDown
                    className={cn("h-4 w-4 transition-transform", showMore ? "rotate-0" : "-rotate-90")}
                  />
                  {t.navMore}
                </button>
                <div id="portal-nav-more" hidden={!showMore} className="space-y-0.5">
                  {nav.more.map((item) => (
                    <NavLink
                      key={item.href}
                      item={item}
                      active={isActive(item)}
                      onNavigate={closeSidebar}
                    />
                  ))}
                </div>
              </>
            )}
          </nav>

          <div className="border-t border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {user.orgName ? `${roleLabel} · ${user.orgName}` : roleLabel}
                </p>
              </div>
              <ThemeToggle />
              <button
                type="button"
                onClick={handleLogout}
                className="shrink-0 rounded-lg p-2 text-muted-foreground transition-colors hover:bg-brand-50 hover:text-foreground"
                aria-label={c.logout}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-16 min-h-16 items-center gap-4 border-b border-border bg-background px-6 lg:hidden">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2.5 text-muted-foreground hover:text-foreground"
              aria-expanded={sidebarOpen}
              aria-controls="portal-sidebar"
              aria-label={c.openMenu}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold tracking-tight min-[400px]:text-lg">
                {pageTitle}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {t.subtitle}
              </p>
            </div>
            <LanguageSwitcher />
            {!user.mfaEnrollmentRequired && <NotificationBell />}
          </header>
          <main id="main-content" className="flex-1 p-6 md:p-8">
            {user.mfaEnrollmentRequired ? (
              <MfaEnrollmentGate
                onDone={() => setUser({ ...user, mfaEnrollmentRequired: false })}
              />
            ) : (
              children
            )}
          </main>
        </div>
      </div>
    </PortalUserProvider>
  );
}
