import { eq, inArray, or } from "drizzle-orm";
import { customerOrders } from "@roots/db/schema";
import { REVENUE_ORDER_STATUSES } from "@roots/contracts";

/**
 * Ordrar som lag, förening och säljare får se i sina listor. Ett kortköp blir
 * en beställning först när det är betalt: väntande, nekade och avbrutna försök
 * är inget någon kan göra något åt. Äldre manuella ordrar visas i alla lägen.
 */
export const listedOrderSql = or(
  inArray(customerOrders.status, [...REVENUE_ORDER_STATUSES, "REFUNDED"]),
  eq(customerOrders.paymentMethod, "DIRECT_TO_LEADER")
);
