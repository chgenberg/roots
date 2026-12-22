import { offeredDeliveryTypes, type ShippingSettings } from "@roots/contracts";

/**
 * Om en säljares shop tar emot beställningar just nu. Samma spärrar som
 * `POST /v1/checkout/create`, i samma ordning, så att shoppen bara visar en
 * köpknapp när kassan också släpper igenom köpet. Kassan är fortfarande den
 * som stoppar; det här styr bara vad köparen får se.
 */

export type ShopClosedReason =
  | "NO_CAMPAIGN"
  | "CAMPAIGN_NOT_STARTED"
  | "CAMPAIGN_ENDED"
  | "ORG_NOT_APPROVED"
  | "BEFORE_SALES_PERIOD"
  | "AFTER_SALES_PERIOD"
  | "NO_DELIVERY"
  /** Säljaren är under 18 år och vårdnadshavaren har inte godkänt än. */
  | "GUARDIAN_APPROVAL_PENDING";

export type ShopOrderAvailability =
  | { acceptsOrders: true; reason: null }
  | { acceptsOrders: false; reason: ShopClosedReason };

export interface CampaignSalesFields {
  status: string;
  startDate: string;
  endDate: string;
  allowSalesOutsidePeriod: boolean;
  deliveryType: string;
}

/** `today` och kampanjens datum är YYYY-MM-DD i Europe/Stockholm. */
export function isWithinSalesPeriod(
  campaign: { startDate: string; endDate: string },
  today: string
): boolean {
  return campaign.startDate <= today && today <= campaign.endDate;
}

/**
 * Kampanjens leveransdag när den är i dag eller senare, annars null. En dag
 * som passerat ska inte lovas till en köpare.
 */
export function upcomingDeliveryDate(
  deliveryDate: string | null | undefined,
  today: string
): string | null {
  return deliveryDate && deliveryDate >= today ? deliveryDate : null;
}

export function shopOrderAvailability(input: {
  campaign: CampaignSalesFields | null;
  orgApproved: boolean;
  shipping: ShippingSettings;
  today: string;
  guardianApprovalPending?: boolean;
}): ShopOrderAvailability {
  const { campaign, orgApproved, shipping, today } = input;
  const closed = (reason: ShopClosedReason): ShopOrderAvailability => ({
    acceptsOrders: false,
    reason,
  });

  if (input.guardianApprovalPending) return closed("GUARDIAN_APPROVAL_PENDING");
  if (!campaign) return closed("NO_CAMPAIGN");
  if (campaign.status !== "ACTIVE") {
    return closed(campaign.status === "DRAFT" ? "CAMPAIGN_NOT_STARTED" : "CAMPAIGN_ENDED");
  }
  if (!orgApproved) return closed("ORG_NOT_APPROVED");
  if (!campaign.allowSalesOutsidePeriod && !isWithinSalesPeriod(campaign, today)) {
    return closed(today < campaign.startDate ? "BEFORE_SALES_PERIOD" : "AFTER_SALES_PERIOD");
  }
  const offered = offeredDeliveryTypes(campaign.deliveryType, shipping);
  if (!offered.bulk && !offered.home) return closed("NO_DELIVERY");
  return { acceptsOrders: true, reason: null };
}
