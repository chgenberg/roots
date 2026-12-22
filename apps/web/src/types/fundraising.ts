export type SellerGradeId = "starter" | "bronze" | "silver" | "gold" | "diamond";

export interface SellerGrade {
  grade: SellerGradeId;
  label: string;
  thresholdOre: number;
  nextGrade: {
    grade: SellerGradeId;
    label: string;
    remainingOre: number;
  } | null;
}

export interface Campaign {
  id: string;
  orgId: string;
  name: string;
  story: string | null;
  status: "DRAFT" | "ACTIVE" | "ENDED" | "SETTLED";
  startDate: string | null;
  endDate: string | null;
  goalType: "AMOUNT" | "PACKAGES" | null;
  goalValue: number | null;
  marginPercent: number;
  createdAt: string;
}

export interface Team {
  id: string;
  name: string;
  memberCount: number;
  leaderId: string;
  totalSalesOre: number;
  orderCount: number;
  goalValue: number;
  inviteToken?: string | null;
  hasInviteToken?: boolean;
}

export interface Seller {
  id: string;
  displayName: string;
  shopSlug: string;
  totalSalesOre: number;
  orderCount: number;
  individualGoal: number | null;
  grade?: SellerGrade;
  // Sprint E12: team leaders can pause sellers; paused sellers stay in
  // the list (for transparency) but are excluded from ranking + targets.
  // Optional so older API responses keep validating.
  status?: "ACTIVE" | "INACTIVE";
  /** Raderat konto eller nekat av vårdnadshavaren: visas inte hos laget. */
  accountClosed?: boolean;
  /** Saknas i äldre svar och betyder då att inget godkännande behövs. */
  guardianApproval?: GuardianApprovalStatus;
}

export type GuardianApprovalStatus = "NOT_REQUIRED" | "PENDING" | "APPROVED";

/** Vårdnadshavarens godkännande, som säljaren under 18 ser det. */
export interface SellerGuardianApproval {
  status: GuardianApprovalStatus;
  guardianName: string | null;
  guardianEmailMasked: string | null;
  lastSentAt: string | null;
  /** Länken i det senaste mejlet har gått ut. */
  linkExpired?: boolean;
  /** Mejlet till vårdnadshavaren går ut först när Roots godkänt föreningen. */
  waitingForOrgApproval: boolean;
}

export interface CustomerOrder {
  id: string;
  customerName: string;
  /** Saknas för lagledaren: bara föreningens admin och intern admin får den. */
  customerEmail?: string | null;
  /** Vad kunden betalade, inklusive eventuell frakt. */
  totalOre: number;
  shippingOre?: number;
  /** Summan som gått tillbaka till kunden. */
  refundedOre?: number;
  /**
   * Varuvärdet som försäljning och föreningens andel räknas på: utan frakt
   * och utan det som återbetalats.
   */
  goodsOre?: number;
  status: string;
  paymentMethod: string | null;
  selectedPaymentMethod?: string | null;
  deliveryType: string | null;
  sellerId: string | null;
  isManual?: boolean;
  countsTowardStats?: boolean;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  /**
   * Satt när någon behörig bekräftat att pengarna för en manuell order
   * faktiskt kommit in. Är den null räknas ordern i statistiken men hålls
   * utanför avräkningen.
   */
  verifiedAt?: string | null;
  /**
   * Om den inloggade användaren får bekräfta just den här ordern. Beräknas
   * på servern med samma villkor som verify-endpointen tillämpar, så vyn
   * inte behöver upprepa behörighetsreglerna.
   */
  canVerify?: boolean;
}

export interface Milestone {
  id: string;
  label: string;
  description: string;
}

export interface MilestoneNext {
  id?: string;
  label: string;
  remaining: string | number;
}

export interface AssociationDashboard {
  campaigns: Campaign[];
  teams: Team[];
  sellers: Array<{
    id: string;
    displayName: string;
    teamId: string;
    shopSlug: string;
  }>;
  stats: {
    totalSalesOre: number;
    totalOrders: number;
  };
  orders?: CustomerOrder[];
}

/** Läget för försäljningen, så som butiken ser det. Se `salesStatus` i dashboard.ts. */
export interface SalesStatus {
  state: "AWAITING_APPROVAL" | "NOT_STARTED" | "OPEN" | "ENDED" | null;
  /** Satt när säljperioden inte har börjat än (YYYY-MM-DD). */
  startDate: string | null;
  /** Föreningens andel för laget är utbetald. */
  payoutPaid: boolean;
}

export interface TeamDashboard {
  team: {
    id: string;
    name: string;
    campaignId: string;
    orgId: string;
    memberCount: number;
    inviteToken: string;
  };
  campaign: (Campaign & { marginPercent: number }) | null;
  sellers: Seller[];
  orders: CustomerOrder[];
  stats: {
    totalSalesOre: number;
    totalOrders: number;
    teamEarningsOre: number;
    marginPercent: number;
    /** Betalda manuella ordrar som ännu inte bekräftats, i öre. */
    unverifiedManualOre?: number;
    unverifiedManualCount?: number;
  };
  milestones: {
    achieved: Milestone[];
    next: MilestoneNext | null;
  };
  salesStatus?: SalesStatus;
}

export interface SellerDashboard {
  seller: {
    id: string;
    displayName: string;
    shopSlug: string;
    campaignId: string;
    teamId: string;
    individualGoal?: number | null;
    status?: "ACTIVE" | "INACTIVE";
  };
  team: { id: string; name: string } | null;
  campaign: { id: string; name: string; story: string | null; marginPercent: number } | null;
  stats: {
    totalSalesOre: number;
    orderCount: number;
    estimatedEarningsOre: number;
  };
  grade?: SellerGrade;
  milestones: {
    achieved: Milestone[];
    next: MilestoneNext | null;
  };
  orders: Array<{
    id: string;
    customerName: string;
    totalOre: number;
    /** Varuvärdet: utan frakt och utan det som återbetalats. */
    goodsOre?: number;
    refundedOre?: number;
    status: string;
    createdAt: string;
    isManual?: boolean;
    /** Null på en manuell order = väntar på lagledarens bekräftelse. */
    verifiedAt?: string | null;
  }>;
  salesStatus?: SalesStatus;
}
