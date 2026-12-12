"use client";

import { useParams } from "next/navigation";
import { SettlementStatement } from "@/components/settlement-statement";

/** Föreningens avräkningsnota för en kampanj, som går att skriva ut. */
export default function AssociationStatementPage() {
  const { campaignId } = useParams<{ campaignId: string }>();
  return <SettlementStatement campaignId={campaignId} backHref="/forening/avrakning" />;
}
