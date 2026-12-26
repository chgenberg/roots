import { ChevronRight } from "lucide-react";
import { LocaleLink } from "@/components/locale-link";
import { getPage } from "@/i18n/get-dictionary";
import { getRequestLocale } from "@/i18n/request-locale";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

export async function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  const t = getPage("produkter", await getRequestLocale());

  return (
    <nav aria-label={t.breadcrumbNav} className="flex items-center gap-1 text-sm">
      {items.map((item, i) => {
        const isLast = i === items.length - 1;

        return (
          <span key={i} className="flex items-center gap-1">
            {i > 0 && (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
            )}
            {isLast || !item.href ? (
              <span className="text-muted-foreground">{item.label}</span>
            ) : (
              <LocaleLink
                href={item.href}
                className="text-muted-foreground transition-colors duration-150 hover:text-foreground"
              >
                {item.label}
              </LocaleLink>
            )}
          </span>
        );
      })}
    </nav>
  );
}
