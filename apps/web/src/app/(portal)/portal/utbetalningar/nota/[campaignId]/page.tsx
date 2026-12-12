"use client";

import { useParams } from "next/navigation";
import { SettlementStatement } from "@/components/settlement-statement";

/** Samma avräkningsnota som föreningen ser, för intern admin. */
export default function AdminStatementPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  return <SettlementStatement campaignId={campaignId} backHref="/portal/utbetalningar" />;
}
