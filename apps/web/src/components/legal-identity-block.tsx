"use client";

import { LEGAL_IDENTITY, contactPhone, formatAddressSingleLine } from "@/lib/legal-identity";
import { useLocale } from "@/i18n/locale-context";
import { ui } from "@/i18n/dictionaries/ui";

interface LegalIdentityBlockProps {
  /** "compact" = comma-separated inline; "block" = stacked multi-line. */
  variant?: "compact" | "block";
  className?: string;
  showContact?: boolean;
}

/**
 * Displays the company's legal identity — organisation number and
 * registered address. Must appear in footer, contract-like pages (villkor,
 * integritet) and order confirmations to satisfy Swedish disclosure rules
 * (Bokföringslagen, e-handelslagen) and build buyer trust.
 */
export function LegalIdentityBlock({
  variant = "compact",
  className,
  showContact = false,
}: LegalIdentityBlockProps) {
  const { locale } = useLocale();
  const orgLabel = ui[locale].orgNumber;
  const phone = contactPhone(locale);
  const phoneDigits = LEGAL_IDENTITY.contact.phoneE164;

  if (variant === "block") {
    return (
      <address
        className={
          className ??
          "not-italic text-xs leading-relaxed text-muted-foreground"
        }
      >
        <strong className="font-semibold not-italic text-foreground">
          {LEGAL_IDENTITY.legalName}
        </strong>
        <br />
        {LEGAL_IDENTITY.address.street}
        <br />
        {LEGAL_IDENTITY.address.postalCode} {LEGAL_IDENTITY.address.city}
        <br />
        {orgLabel} {LEGAL_IDENTITY.orgNumber}
        {showContact && (
          <>
            <br />
            <a
              href={`mailto:${LEGAL_IDENTITY.contact.email}`}
              className="hover:text-foreground"
            >
              {LEGAL_IDENTITY.contact.email}
            </a>
            {phone && (
              <>
                {" · "}
                <a
                  href={`tel:${phoneDigits}`}
                  className="hover:text-foreground"
                >
                  {phone}
                </a>
              </>
            )}
          </>
        )}
      </address>
    );
  }

  return (
    <span className={className ?? "text-xs text-muted-foreground"}>
      {LEGAL_IDENTITY.legalName} · {formatAddressSingleLine(locale)} · {orgLabel}{" "}
      {LEGAL_IDENTITY.orgNumber}
      {showContact && (
        <>
          {" · "}
          <a
            href={`mailto:${LEGAL_IDENTITY.contact.email}`}
            className="hover:text-foreground"
          >
            {LEGAL_IDENTITY.contact.email}
          </a>
          {phone && (
            <>
              {" · "}
              <a
                href={`tel:${phoneDigits}`}
                className="hover:text-foreground"
              >
                {phone}
              </a>
            </>
          )}
        </>
      )}
    </span>
  );
}
